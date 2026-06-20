import { getGoogleAccessToken } from './google-auth.js';
import { Pool } from '@neondatabase/serverless';

let pgPool;
function getPool(env) {
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: env.DATABASE_URL,
    });
  }
  return pgPool;
}

// Check if tables exist, if not create them
async function initializeDatabase(pool) {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS google_calendars (
        id VARCHAR(255) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        color VARCHAR(50) NOT NULL,
        active BOOLEAN NOT NULL DEFAULT TRUE
      );
    `);
    console.log('google_calendars table initialized successfully.');
  } catch (error) {
    console.error('Error initializing google_calendars database:', error);
    throw error;
  } finally {
    client.release();
  }
}

// Initialize Google Calendar API
async function getCalendar(privateKey, clientEmail) {
  const accessToken = await getGoogleAccessToken(privateKey, clientEmail, ['https://www.googleapis.com/auth/calendar']);

  return {
    events: {
      list: async ({ calendarId, timeMin, timeMax, singleEvents, orderBy }) => {
        const query = new URLSearchParams();
        if (timeMin) query.set('timeMin', timeMin);
        if (timeMax) query.set('timeMax', timeMax);
        if (singleEvents !== undefined) query.set('singleEvents', singleEvents);
        if (orderBy) query.set('orderBy', orderBy);

        const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${query.toString()}`, {
          headers: { Authorization: `Bearer ${accessToken}` }
        });
        if (!res.ok) throw new Error(`Google Calendar API error: ${res.statusText} (${await res.text()})`);
        return { data: await res.json() };
      },
      insert: async ({ calendarId, requestBody }) => {
        const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(requestBody)
        });
        if (!res.ok) throw new Error(`Google Calendar API error: ${res.statusText} (${await res.text()})`);
        return { data: await res.json() };
      },
      update: async ({ calendarId, eventId, requestBody }) => {
        const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(requestBody)
        });
        if (!res.ok) throw new Error(`Google Calendar API error: ${res.statusText} (${await res.text()})`);
        return { data: await res.json() };
      },
      delete: async ({ calendarId, eventId }) => {
        const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` }
        });
        if (!res.ok) throw new Error(`Google Calendar API error: ${res.statusText} (${await res.text()})`);
        return { success: true };
      }
    }
  };
}

export async function onRequest(context) {
  const { request, env } = context;

  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Content-Type': 'application/json',
  };

  // Handle preflight OPTIONS request
  if (request.method === 'OPTIONS') {
    return new Response('', { status: 200, headers });
  }

  const privateKey = env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const clientEmail = env.GOOGLE_CLIENT_EMAIL;

  // Check if required environment variables are set
  if (!privateKey || !clientEmail) {
    return new Response(JSON.stringify({
      error: 'Missing required environment variables. Please check GOOGLE_PRIVATE_KEY and GOOGLE_CLIENT_EMAIL.',
    }), {
      status: 500,
      headers,
    });
  }

  try {
    if (!env.DATABASE_URL) {
      return new Response(JSON.stringify({ error: 'Database connection string not configured' }), {
        status: 500,
        headers,
      });
    }

    const pool = getPool(env);
    await initializeDatabase(pool);
    const calendar = await getCalendar(privateKey, clientEmail);

    const url = new URL(request.url);
    const queryStringParameters = Object.fromEntries(url.searchParams);

    // GET requests
    if (request.method === 'GET') {
      const { action, calendarId, timeMin, timeMax } = queryStringParameters;

      if (action === 'getServiceAccount') {
        return new Response(JSON.stringify({ clientEmail }), { status: 200, headers });
      }

      if (action === 'listCalendars') {
        const client = await pool.connect();
        try {
          const result = await client.query('SELECT * FROM google_calendars ORDER BY name ASC');
          return new Response(JSON.stringify({ calendars: result.rows }), { status: 200, headers });
        } catch (err) {
          console.error('Error listing calendars:', err);
          return new Response(JSON.stringify({ error: 'Failed to list calendars', details: err.message }), {
            status: 500,
            headers,
          });
        } finally {
          client.release();
        }
      }

      if (action === 'listEvents') {
        if (!calendarId) {
          return new Response(JSON.stringify({ error: 'Missing calendarId parameter' }), {
            status: 400,
            headers,
          });
        }

        try {
          const response = await calendar.events.list({
            calendarId: calendarId,
            timeMin: timeMin || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
            timeMax: timeMax || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
            singleEvents: true,
            orderBy: 'startTime',
          });

          return new Response(JSON.stringify({ events: response.data.items || [] }), { status: 200, headers });
        } catch (err) {
          console.error('Error fetching calendar events:', err);
          return new Response(JSON.stringify({
            error: 'Failed to fetch events from Google Calendar. Make sure you have shared your calendar with the service account and entered the correct Calendar ID.',
            details: err.message,
          }), {
            status: 502,
            headers,
          });
        }
      }

      return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers });
    }

    // POST requests
    if (request.method === 'POST') {
      const bodyText = await request.text();
      const body = JSON.parse(bodyText);
      const { action, calendarId, event: eventData } = body;

      if (action === 'saveCalendar') {
        const { id, name, color, active } = body;
        if (!id || !name || !color) {
          return new Response(JSON.stringify({ error: 'Missing calendar parameters' }), {
            status: 400,
            headers,
          });
        }
        const client = await pool.connect();
        try {
          const result = await client.query(`
            INSERT INTO google_calendars (id, name, color, active)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (id)
            DO UPDATE SET
              name = EXCLUDED.name,
              color = EXCLUDED.color,
              active = EXCLUDED.active
            RETURNING *
          `, [id, name, color, active !== undefined ? active : true]);
          return new Response(JSON.stringify({ calendar: result.rows[0] }), { status: 200, headers });
        } catch (err) {
          console.error('Error saving calendar:', err);
          return new Response(JSON.stringify({ error: 'Failed to save calendar', details: err.message }), {
            status: 500,
            headers,
          });
        } finally {
          client.release();
        }
      }

      if (action === 'createEvent') {
        if (!calendarId || !eventData) {
          return new Response(JSON.stringify({ error: 'Missing calendarId or event data' }), {
            status: 400,
            headers,
          });
        }

        const response = await calendar.events.insert({
          calendarId: calendarId,
          requestBody: eventData,
        });

        return new Response(JSON.stringify(response.data), { status: 200, headers });
      }

      return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers });
    }

    // PUT requests
    if (request.method === 'PUT') {
      const bodyText = await request.text();
      const body = JSON.parse(bodyText);
      const { action, calendarId, eventId, event: eventData } = body;

      if (action === 'updateEvent') {
        if (!calendarId || !eventId || !eventData) {
          return new Response(JSON.stringify({ error: 'Missing calendarId, eventId or event data' }), {
            status: 400,
            headers,
          });
        }

        const response = await calendar.events.update({
          calendarId: calendarId,
          eventId: eventId,
          requestBody: eventData,
        });

        return new Response(JSON.stringify(response.data), { status: 200, headers });
      }

      return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers });
    }

    // DELETE requests
    if (request.method === 'DELETE') {
      const bodyText = await request.text();
      const body = JSON.parse(bodyText);
      const { action, calendarId, eventId } = body;

      if (action === 'deleteCalendar') {
        if (!calendarId) {
          return new Response(JSON.stringify({ error: 'Missing calendarId' }), {
            status: 400,
            headers,
          });
        }
        const client = await pool.connect();
        try {
          await client.query('DELETE FROM google_calendars WHERE id = $1', [calendarId]);
          return new Response(JSON.stringify({ success: true }), { status: 200, headers });
        } catch (err) {
          console.error('Error deleting calendar:', err);
          return new Response(JSON.stringify({ error: 'Failed to delete calendar', details: err.message }), {
            status: 500,
            headers,
          });
        } finally {
          client.release();
        }
      }

      if (action === 'deleteEvent') {
        if (!calendarId || !eventId) {
          return new Response(JSON.stringify({ error: 'Missing calendarId or eventId' }), {
            status: 400,
            headers,
          });
        }

        await calendar.events.delete({
          calendarId: calendarId,
          eventId: eventId,
        });

        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
      }

      return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers });
    }

    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
  } catch (error) {
    console.error('Function error:', error);
    return new Response(JSON.stringify({
      error: 'Internal server error',
      message: error.message,
    }), {
      status: 500,
      headers,
    });
  }
}
