const { google } = require('googleapis');
const { Pool } = require('pg');

const PRIVATE_KEY = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n');
const CLIENT_EMAIL = process.env.GOOGLE_CLIENT_EMAIL;

// Initialize Postgres connection
const pgPool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('localhost') ? false : { rejectUnauthorized: false }
});

// Check if tables exist, if not create them
async function initializeDatabase() {
  if (!process.env.DATABASE_URL) return;
  const client = await pgPool.connect();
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
async function getCalendar() {
  const auth = new google.auth.GoogleAuth({
    credentials: {
      private_key: PRIVATE_KEY,
      client_email: CLIENT_EMAIL,
    },
    scopes: ['https://www.googleapis.com/auth/calendar'],
  });

  return google.calendar({ version: 'v3', auth });
}

exports.handler = async (event, context) => {
  // Set CORS headers
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  };

  // Handle preflight OPTIONS request
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers,
      body: '',
    };
  }

  // Check if required environment variables are set
  if (!PRIVATE_KEY || !CLIENT_EMAIL) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: 'Missing required environment variables. Please check GOOGLE_PRIVATE_KEY and GOOGLE_CLIENT_EMAIL.',
      }),
    };
  }

  try {
    await initializeDatabase();
    const calendar = await getCalendar();

    // GET requests
    if (event.httpMethod === 'GET') {
      const { action, calendarId, timeMin, timeMax } = event.queryStringParameters || {};

      if (action === 'getServiceAccount') {
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ clientEmail: CLIENT_EMAIL }),
        };
      }

      if (action === 'listCalendars') {
        const client = await pgPool.connect();
        try {
          const result = await client.query('SELECT * FROM google_calendars ORDER BY name ASC');
          return {
            statusCode: 200,
            headers,
            body: JSON.stringify({ calendars: result.rows }),
          };
        } catch (err) {
          console.error('Error listing calendars:', err);
          return {
            statusCode: 500,
            headers,
            body: JSON.stringify({ error: 'Failed to list calendars', details: err.message }),
          };
        } finally {
          client.release();
        }
      }

      if (action === 'listEvents') {
        if (!calendarId) {
          return {
            statusCode: 400,
            headers,
            body: JSON.stringify({ error: 'Missing calendarId parameter' }),
          };
        }

        try {
          const response = await calendar.events.list({
            calendarId: calendarId,
            timeMin: timeMin || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(), // default 30 days ago
            timeMax: timeMax || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(), // default 1 year ahead
            singleEvents: true,
            orderBy: 'startTime',
          });

          return {
            statusCode: 200,
            headers,
            body: JSON.stringify({ events: response.data.items || [] }),
          };
        } catch (err) {
          console.error('Error fetching calendar events:', err);
          return {
            statusCode: 502,
            headers,
            body: JSON.stringify({
              error: 'Failed to fetch events from Google Calendar. Make sure you have shared your calendar with the service account and entered the correct Calendar ID.',
              details: err.message,
            }),
          };
        }
      }

      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Invalid action' }),
      };
    }

    // POST requests
    if (event.httpMethod === 'POST') {
      const body = JSON.parse(event.body);
      const { action, calendarId, event: eventData } = body;

      if (action === 'saveCalendar') {
        const { id, name, color, active } = body;
        if (!id || !name || !color) {
          return {
            statusCode: 400,
            headers,
            body: JSON.stringify({ error: 'Missing calendar parameters' }),
          };
        }
        const client = await pgPool.connect();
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
          return {
            statusCode: 200,
            headers,
            body: JSON.stringify({ calendar: result.rows[0] }),
          };
        } catch (err) {
          console.error('Error saving calendar:', err);
          return {
            statusCode: 500,
            headers,
            body: JSON.stringify({ error: 'Failed to save calendar', details: err.message }),
          };
        } finally {
          client.release();
        }
      }

      if (action === 'createEvent') {
        if (!calendarId || !eventData) {
          return {
            statusCode: 400,
            headers,
            body: JSON.stringify({ error: 'Missing calendarId or event data' }),
          };
        }

        const response = await calendar.events.insert({
          calendarId: calendarId,
          requestBody: eventData,
        });

        return {
          statusCode: 200,
          headers,
          body: JSON.stringify(response.data),
        };
      }

      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Invalid action' }),
      };
    }

    // PUT requests
    if (event.httpMethod === 'PUT') {
      const body = JSON.parse(event.body);
      const { action, calendarId, eventId, event: eventData } = body;

      if (action === 'updateEvent') {
        if (!calendarId || !eventId || !eventData) {
          return {
            statusCode: 400,
            headers,
            body: JSON.stringify({ error: 'Missing calendarId, eventId or event data' }),
          };
        }

        const response = await calendar.events.update({
          calendarId: calendarId,
          eventId: eventId,
          requestBody: eventData,
        });

        return {
          statusCode: 200,
          headers,
          body: JSON.stringify(response.data),
        };
      }

      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Invalid action' }),
      };
    }

    // DELETE requests
    if (event.httpMethod === 'DELETE') {
      const body = JSON.parse(event.body);
      const { action, calendarId, eventId } = body;

      if (action === 'deleteCalendar') {
        if (!calendarId) {
          return {
            statusCode: 400,
            headers,
            body: JSON.stringify({ error: 'Missing calendarId' }),
          };
        }
        const client = await pgPool.connect();
        try {
          await client.query('DELETE FROM google_calendars WHERE id = $1', [calendarId]);
          return {
            statusCode: 200,
            headers,
            body: JSON.stringify({ success: true }),
          };
        } catch (err) {
          console.error('Error deleting calendar:', err);
          return {
            statusCode: 500,
            headers,
            body: JSON.stringify({ error: 'Failed to delete calendar', details: err.message }),
          };
        } finally {
          client.release();
        }
      }

      if (action === 'deleteEvent') {
        if (!calendarId || !eventId) {
          return {
            statusCode: 400,
            headers,
            body: JSON.stringify({ error: 'Missing calendarId or eventId' }),
          };
        }

        await calendar.events.delete({
          calendarId: calendarId,
          eventId: eventId,
        });

        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ success: true }),
        };
      }

      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Invalid action' }),
      };
    }

    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  } catch (error) {
    console.error('Function error:', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: 'Internal server error',
        message: error.message,
      }),
    };
  }
};
