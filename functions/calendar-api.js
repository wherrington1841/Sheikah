import { getGoogleAccessToken, getUserAccessToken } from './google-auth.js';
import { Pool } from '@neondatabase/serverless';

function getPool(env) {
  return new Pool({
    connectionString: env.DATABASE_URL,
  });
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
    await client.query(`
      CREATE TABLE IF NOT EXISTS google_oauth_tokens (
        id VARCHAR(50) PRIMARY KEY DEFAULT 'default',
        refresh_token TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Database tables initialized successfully.');
  } catch (error) {
    console.error('Error initializing database:', error);
    throw error;
  } finally {
    client.release();
  }
}

// Initialize Google Calendar API
async function getCalendar(accessToken) {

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

  let pool;
  try {
    if (!env.DATABASE_URL) {
      return new Response(JSON.stringify({ error: 'Database connection string not configured' }), {
        status: 500,
        headers,
      });
    }

    pool = getPool(env);
    await initializeDatabase(pool);
    
    let token;
    try {
      token = await getUserAccessToken(env, pool);
    } catch (e) {
      token = await getGoogleAccessToken(privateKey, clientEmail, ['https://www.googleapis.com/auth/calendar']);
    }
    const calendar = await getCalendar(token);

    const url = new URL(request.url);
    const queryStringParameters = Object.fromEntries(url.searchParams);

    // GET requests
    if (request.method === 'GET') {
      const { action, calendarId, timeMin, timeMax } = queryStringParameters;

      if (action === 'getServiceAccount') {
        return new Response(JSON.stringify({ clientEmail }), { status: 200, headers });
      }

      if (action === 'checkOAuthStatus') {
        const client = await pool.connect();
        try {
          const result = await client.query("SELECT created_at FROM google_oauth_tokens WHERE id = 'default'");
          const connected = result.rows.length > 0;
          return new Response(JSON.stringify({ connected, createdAt: connected ? result.rows[0].created_at : null }), { status: 200, headers });
        } catch (err) {
          console.error('Error checking OAuth status:', err);
          return new Response(JSON.stringify({ error: 'Failed to check OAuth status', details: err.message }), {
            status: 500,
            headers,
          });
        } finally {
          client.release();
        }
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
          const query = new URLSearchParams();
          if (timeMin) query.set('timeMin', timeMin);
          if (timeMax) query.set('timeMax', timeMax);
          query.set('singleEvents', 'true');
          query.set('orderBy', 'startTime');

          const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${query.toString()}`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (!res.ok) throw new Error(`Google Calendar API error: ${res.statusText} (${await res.text()})`);
          const responseData = await res.json();
          let events = responseData.items || [];

          // Filter out duplicate contact birthdays from non-contacts calendars
          if (calendarId !== 'addressbook#contacts@group.v.calendar.google.com') {
            events = events.filter(evt => !evt.id?.startsWith('gcontacts_'));
          }

          return new Response(JSON.stringify({ events }), { status: 200, headers });
        } catch (err) {
          console.error('Error fetching calendar events:', err);
          return new Response(JSON.stringify({
            error: 'Failed to fetch events from Google Calendar. Make sure your Google Account is connected in the Settings page, or the calendar is shared with the service account and the ID is correct.',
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

      if (action === 'importOAuthCalendars') {
        const client = await pool.connect();
        try {
          const res = await fetch('https://www.googleapis.com/calendar/v3/users/me/calendarList', {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (!res.ok) throw new Error(`Google Calendar API error: ${res.statusText} (${await res.text()})`);
          const data = await res.json();
          const googleCalendars = data.items || [];
          
          const imported = [];
          for (const cal of googleCalendars) {
            const color = cal.backgroundColor || '#0d6efd';
            const name = cal.summary || 'Google Calendar';
            
            const result = await client.query(`
              INSERT INTO google_calendars (id, name, color, active)
              VALUES ($1, $2, $3, $4)
              ON CONFLICT (id)
              DO UPDATE SET
                name = EXCLUDED.name,
                color = EXCLUDED.color
              RETURNING *
            `, [cal.id, name, color, true]);
            
            imported.push(result.rows[0]);
          }
          
          return new Response(JSON.stringify({ success: true, calendars: imported }), { status: 200, headers });
        } catch (err) {
          console.error('Error importing OAuth calendars:', err);
          return new Response(JSON.stringify({ error: 'Failed to import OAuth calendars', details: err.message }), {
            status: 500,
            headers,
          });
        } finally {
          client.release();
        }
      }

      if (action === 'disconnectOAuth') {
        const client = await pool.connect();
        try {
          await client.query("DELETE FROM google_oauth_tokens WHERE id = 'default'");
          return new Response(JSON.stringify({ success: true }), { status: 200, headers });
        } catch (err) {
          console.error('Error disconnecting OAuth:', err);
          return new Response(JSON.stringify({ error: 'Failed to disconnect OAuth', details: err.message }), {
            status: 500,
            headers,
          });
        } finally {
          client.release();
        }
      }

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
  } finally {
    if (pool) {
      context.waitUntil(pool.end());
    }
  }
}
