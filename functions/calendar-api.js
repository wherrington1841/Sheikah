import { getGoogleAccessToken, getUserAccessToken, checkOAuthStatus, disconnectOAuth } from './google-auth.js';
import pg from 'pg';
const { Client } = pg;

function getClient(env) {
  return new Client({
    connectionString: env.DATABASE_URL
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

let dbInitialized = false;

async function invalidateCalendarsCache() {
  try {
    const cache = caches.default;
    await cache.delete('https://local-cache.internal/google-calendars-list');
  } catch (err) {
    console.error('Failed to invalidate calendars list cache:', err);
  }
}

async function invalidateTokenCache() {
  try {
    const cache = caches.default;
    await cache.delete('https://local-cache.internal/google-access-token');
  } catch (err) {
    console.error('Failed to invalidate access token cache:', err);
  }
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

  let dbClient;
  let pool;
  const getLazyPool = async () => {
    if (!dbClient) {
      dbClient = getClient(env);
      await dbClient.connect();
      pool = {
        connect: async () => ({
          query: (sql, params) => dbClient.query(sql, params),
          release: () => {}
        })
      };
    }
    if (!dbInitialized) {
      await initializeDatabase(pool);
      dbInitialized = true;
    }
    return pool;
  };

  try {
    if (!env.DATABASE_URL) {
      return new Response(JSON.stringify({ error: 'Database connection string not configured' }), {
        status: 500,
        headers,
      });
    }

    let token;
    const cache = caches.default;
    const tokenCacheKey = 'https://local-cache.internal/google-access-token';
    const cachedTokenRes = await cache.match(tokenCacheKey);

    if (cachedTokenRes) {
      token = await cachedTokenRes.text();
    } else {
      const activePool = await getLazyPool();
      try {
        token = await getUserAccessToken(env, activePool);
      } catch (e) {
        token = await getGoogleAccessToken(privateKey, clientEmail, ['https://www.googleapis.com/auth/calendar']);
      }
      // Cache token for 50 minutes (3000 seconds)
      await cache.put(tokenCacheKey, new Response(token, {
        headers: { 'Cache-Control': 'max-age=3000' }
      }));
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
        try {
          const activePool = await getLazyPool();
          const status = await checkOAuthStatus(activePool);
          return new Response(JSON.stringify(status), { status: 200, headers });
        } catch (err) {
          console.error('Error checking OAuth status:', err);
          return new Response(JSON.stringify({ error: 'Failed to check OAuth status', details: err.message }), {
            status: 500,
            headers,
          });
        }
      }

      if (action === 'listCalendars') {
        const calendarsCacheKey = 'https://local-cache.internal/google-calendars-list';
        const cachedCalsRes = await cache.match(calendarsCacheKey);
        if (cachedCalsRes) {
          return new Response(await cachedCalsRes.text(), { status: 200, headers });
        }

        const activePool = await getLazyPool();
        const client = await activePool.connect();
        try {
          const result = await client.query('SELECT * FROM google_calendars ORDER BY name ASC');
          const responseBody = JSON.stringify({ calendars: result.rows });
          await cache.put(calendarsCacheKey, new Response(responseBody, {
            headers: { 'Cache-Control': 'max-age=86400' }
          }));
          return new Response(responseBody, { status: 200, headers });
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
        const activePool = await getLazyPool();
        const client = await activePool.connect();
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
          
          await invalidateCalendarsCache();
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
        try {
          const activePool = await getLazyPool();
          const result = await disconnectOAuth(activePool);
          await invalidateCalendarsCache();
          await invalidateTokenCache();
          return new Response(JSON.stringify(result), { status: 200, headers });
        } catch (err) {
          console.error('Error disconnecting OAuth:', err);
          return new Response(JSON.stringify({ error: 'Failed to disconnect OAuth', details: err.message }), {
            status: 500,
            headers,
          });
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
        const activePool = await getLazyPool();
        const client = await activePool.connect();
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
          await invalidateCalendarsCache();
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
        const activePool = await getLazyPool();
        const client = await activePool.connect();
        try {
          await client.query('DELETE FROM google_calendars WHERE id = $1', [calendarId]);
          await invalidateCalendarsCache();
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
    if (dbClient) {
      await dbClient.end().catch(() => {});
    }
  }
}

export async function getCalendarEventsForDay(env, localDate, timezoneOffset, pool) {
  if (!pool) return [];
  const client = await pool.connect();
  try {
    const calRes = await client.query('SELECT id, name FROM google_calendars WHERE active = true');
    const activeCals = calRes.rows || [];
    if (activeCals.length === 0) return [];

    let token;
    try {
      token = await getUserAccessToken(env, pool);
    } catch (err) {
      const privateKey = env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n');
      const clientEmail = env.GOOGLE_CLIENT_EMAIL;
      if (!privateKey || !clientEmail) {
        throw new Error('Google OAuth is not connected and service account key is missing.');
      }
      token = await getGoogleAccessToken(privateKey, clientEmail, ['https://www.googleapis.com/auth/calendar']);
    }

    const startLocalMs = new Date(`${localDate}T03:00:00Z`).getTime();
    const endLocalMs = startLocalMs + 24 * 60 * 60 * 1000 - 1;
    const startUtc = new Date(startLocalMs + timezoneOffset * 60 * 1000);
    const endUtc = new Date(endLocalMs + timezoneOffset * 60 * 1000);

    const timeMin = startUtc.toISOString();
    const timeMax = endUtc.toISOString();

    const allEvents = [];
    for (const cal of activeCals) {
      try {
        const query = new URLSearchParams();
        query.set('timeMin', timeMin);
        query.set('timeMax', timeMax);
        query.set('singleEvents', 'true');
        query.set('orderBy', 'startTime');

        const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal.id)}/events?${query.toString()}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) {
          console.error(`Google Calendar API error for calendar ${cal.id}: ${res.statusText}`);
          continue;
        }
        const data = await res.json();
        let items = data.items || [];

        if (cal.id !== 'addressbook#contacts@group.v.calendar.google.com') {
          items = items.filter(evt => !evt.id?.startsWith('gcontacts_'));
        }
        items = items.map(evt => ({
          ...evt,
          calendarId: cal.id,
          calendarName: cal.name
        }));
        allEvents.push(...items);
      } catch (err) {
        console.error(`Failed to fetch events for calendar ${cal.id}:`, err);
      }
    }

    const contactBirthdayKeys = new Set(
      allEvents
        .filter(evt => evt.calendarId === 'addressbook#contacts@group.v.calendar.google.com')
        .map(evt => {
          const dateStr = evt.start?.dateTime ? evt.start.dateTime.split('T')[0] : evt.start?.date;
          return `${evt.summary?.trim().toLowerCase()}_${dateStr}`;
        })
    );

    const deduplicatedEvents = allEvents.filter(evt => {
      if (evt.calendarId === 'addressbook#contacts@group.v.calendar.google.com') return true;
      const dateStr = evt.start?.dateTime ? evt.start.dateTime.split('T')[0] : evt.start?.date;
      const key = `${evt.summary?.trim().toLowerCase()}_${dateStr}`;
      return !contactBirthdayKeys.has(key);
    });

    const filteredEvents = [];
    for (const item of deduplicatedEvents) {
      if (item.start && item.start.dateTime) {
        const playTimeMs = new Date(item.start.dateTime).getTime();
        const localTimeMs = playTimeMs - (timezoneOffset * 60 * 1000);
        const effectiveLocalTimeMs = localTimeMs - (3 * 60 * 60 * 1000);
        const eventLocalDate = new Date(effectiveLocalTimeMs).toISOString().split('T')[0];
        if (eventLocalDate === localDate) {
          filteredEvents.push(item);
        }
      } else if (item.start && item.start.date) {
        if (item.start.date === localDate) {
          filteredEvents.push(item);
        }
      }
    }

    return filteredEvents;
  } finally {
    client.release();
  }
}

