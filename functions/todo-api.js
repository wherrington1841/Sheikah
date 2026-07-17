import pg from 'pg';
import { transcribeAndParseTodo } from './gemini-utils.js';
const { Client } = pg;


function getClient(env) {
  return new Client({
    connectionString: env.DATABASE_URL
  });
}

function advanceDueDate(dueDateStr, repeatType, repeatValue) {
  // dueDateStr is YYYY-MM-DD
  if (!dueDateStr) {
    dueDateStr = new Date().toISOString().split('T')[0];
  }
  const parts = dueDateStr.split('T')[0].split('-');
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  
  const date = new Date(Date.UTC(year, month - 1, day));
  
  if (repeatType === 'days') {
    date.setUTCDate(date.getUTCDate() + repeatValue);
  } else if (repeatType === 'weeks') {
    date.setUTCDate(date.getUTCDate() + repeatValue * 7);
  } else if (repeatType === 'months') {
    date.setUTCMonth(date.getUTCMonth() + repeatValue);
  } else if (repeatType === 'years') {
    date.setUTCFullYear(date.getUTCFullYear() + repeatValue);
  }
  
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function onRequest(context) {
  const { request, env } = context;

  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Content-Type': 'application/json',
  };

  if (request.method === 'OPTIONS') {
    return new Response('', { status: 200, headers });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed. Use POST.' }), {
      status: 405,
      headers,
    });
  }

  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({
      error: 'Database not configured',
      message: 'DATABASE_URL environment variable is missing on the server.',
    }), {
      status: 500,
      headers,
    });
  }

  const client = getClient(env);
  await client.connect();

  try {
    const bodyText = await request.text();
    const body = JSON.parse(bodyText);
    const { action, data } = body;

    switch (action) {
      case 'parse-todo-audio': {
        const { audioData, mimeType, currentLocalDateStr } = data;
        if (!audioData) {
          return new Response(JSON.stringify({ error: 'Missing audioData' }), { status: 400, headers });
        }
        try {
          const parsedTodo = await transcribeAndParseTodo(env, audioData, mimeType, currentLocalDateStr);
          return new Response(JSON.stringify({ todo: parsedTodo }), { status: 200, headers });
        } catch (err) {
          return new Response(JSON.stringify({ error: err.message }), { status: 500, headers });
        }
      }

      case 'get-todos': {
        const res = await client.query('SELECT * FROM todos ORDER BY (completed_at IS NOT NULL) ASC, due_date ASC NULLS LAST, id ASC');
        // Format dates as YYYY-MM-DD
        const todos = res.rows.map(row => {
          if (row.due_date instanceof Date) {
            row.due_date = row.due_date.toISOString().split('T')[0];
          } else if (typeof row.due_date === 'string') {
            row.due_date = row.due_date.split('T')[0];
          }
          return row;
        });
        return new Response(JSON.stringify({ todos }), { status: 200, headers });
      }

      case 'create-todo': {
        const { title, assigned_to, repeat_type, repeat_value, due_date, due_time, depends_on_id, completed_at, completed_date_local, last_completed_at, tags } = data;
        if (!title) {
          return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400, headers });
        }

        const res = await client.query(
          `INSERT INTO todos (title, assigned_to, repeat_type, repeat_value, due_date, due_time, depends_on_id, completed_at, last_completed_at, tags)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING *`,
          [title, assigned_to || null, repeat_type || 'one-time', repeat_value || 1, due_date || null, due_time || null, depends_on_id || null, completed_at || null, last_completed_at || null, tags || []]
        );

        const newTodo = res.rows[0];
        if (newTodo.due_date instanceof Date) {
          newTodo.due_date = newTodo.due_date.toISOString().split('T')[0];
        } else if (typeof newTodo.due_date === 'string') {
          newTodo.due_date = newTodo.due_date.split('T')[0];
        }

        const isCompleted = completed_at !== undefined && completed_at !== null;
        let spawnedTodo = null;
        if (isCompleted && (repeat_type || 'one-time') !== 'one-time') {
          const completionDateStr = completed_date_local || (completed_at ? completed_at.split('T')[0] : new Date().toISOString().split('T')[0]);
          const parsedDueDate = due_date ? due_date.split('T')[0] : null;
          const baseDateForAdvance = (parsedDueDate && parsedDueDate < completionDateStr) ? completionDateStr : due_date;
          const nextDueDate = advanceDueDate(baseDateForAdvance, repeat_type, repeat_value || 1);
          const newRes = await client.query(
            `INSERT INTO todos (title, assigned_to, repeat_type, repeat_value, due_date, due_time, completed_at, last_completed_at, tags)
             VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, $8)
             RETURNING *`,
            [
              title,
              assigned_to || null,
              repeat_type,
              repeat_value || 1,
              nextDueDate,
              due_time || null,
              completed_at,
              tags || []
            ]
          );
          spawnedTodo = newRes.rows[0];
          if (spawnedTodo.due_date instanceof Date) {
            spawnedTodo.due_date = spawnedTodo.due_date.toISOString().split('T')[0];
          } else if (typeof spawnedTodo.due_date === 'string') {
            spawnedTodo.due_date = spawnedTodo.due_date.split('T')[0];
          }
        }

        return new Response(JSON.stringify({
          todo: newTodo,
          newTodo: spawnedTodo,
          wasRepeatingAdvanced: (isCompleted && (repeat_type || 'one-time') !== 'one-time')
        }), { status: 201, headers });
      }

      case 'update-todo': {
        const { id, title, assigned_to, repeat_type, repeat_value, due_date, due_time, completed, completed_at, completed_date_local, depends_on_id, last_completed_at, tags } = data;
        if (!id) {
          return new Response(JSON.stringify({ error: 'Missing todo ID' }), { status: 400, headers });
        }

        // Fetch current state to see if completed transitions from false to true
        const currentRes = await client.query('SELECT * FROM todos WHERE id = $1', [id]);
        if (currentRes.rows.length === 0) {
          return new Response(JSON.stringify({ error: 'Todo not found' }), { status: 404, headers });
        }
        const currentTodo = currentRes.rows[0];

        let targetCompletedAt = currentTodo.completed_at;
        if (completed !== undefined) {
          targetCompletedAt = completed ? new Date().toISOString() : null;
        } else if (completed_at !== undefined) {
          targetCompletedAt = completed_at;
        }

        let targetDueDate = due_date !== undefined ? (due_date || null) : (currentTodo.due_date instanceof Date ? currentTodo.due_date.toISOString().split('T')[0] : currentTodo.due_date);
        let targetDueTime = due_time !== undefined ? (due_time || null) : currentTodo.due_time;

        // If transitioning to completed, check if repeating
        const isTransitioningToCompleted =
          ((completed === true) && (currentTodo.completed_at === null)) ||
          ((completed_at !== undefined && completed_at !== null) && (currentTodo.completed_at === null));
        const currentRepeatType = repeat_type || currentTodo.repeat_type;
        const currentRepeatValue = repeat_value !== undefined ? repeat_value : currentTodo.repeat_value;

        let spawnedTodo = null;
        if (isTransitioningToCompleted && currentRepeatType !== 'one-time') {
          // It is a repeating task: Keep original task completed at targetCompletedAt, and spawn a new uncompleted task with advanced due date
          const completionDateStr = completed_date_local || (targetCompletedAt ? targetCompletedAt.split('T')[0] : new Date().toISOString().split('T')[0]);
          const parsedDueDate = targetDueDate ? targetDueDate.split('T')[0] : null;
          const baseDateForAdvance = (parsedDueDate && parsedDueDate < completionDateStr) ? completionDateStr : targetDueDate;
          const nextDueDate = advanceDueDate(baseDateForAdvance, currentRepeatType, currentRepeatValue);
          const newRes = await client.query(
            `INSERT INTO todos (title, assigned_to, repeat_type, repeat_value, due_date, due_time, completed_at, last_completed_at, tags)
             VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, $8)
             RETURNING *`,
            [
              title !== undefined ? title : currentTodo.title,
              data.hasOwnProperty('assigned_to') ? (assigned_to || null) : currentTodo.assigned_to,
              repeat_type !== undefined ? repeat_type : currentTodo.repeat_type,
              repeat_value !== undefined ? repeat_value : currentTodo.repeat_value,
              nextDueDate,
              targetDueTime,
              targetCompletedAt,
              tags !== undefined ? tags : (currentTodo.tags || [])
            ]
          );
          spawnedTodo = newRes.rows[0];
          if (spawnedTodo.due_date instanceof Date) {
            spawnedTodo.due_date = spawnedTodo.due_date.toISOString().split('T')[0];
          } else if (typeof spawnedTodo.due_date === 'string') {
            spawnedTodo.due_date = spawnedTodo.due_date.split('T')[0];
          }
        }

        // Build updates dynamically so that partial updates don't clear values, but explicit values can be null
        const updates = [];
        const values = [id];
        let idx = 2;

        if (title !== undefined) {
          updates.push(`title = $${idx++}`);
          values.push(title);
        }
        if (data.hasOwnProperty('assigned_to')) {
          updates.push(`assigned_to = $${idx++}`);
          values.push(assigned_to || null);
        }
        if (repeat_type !== undefined) {
          updates.push(`repeat_type = $${idx++}`);
          values.push(repeat_type);
        }
        if (repeat_value !== undefined) {
          updates.push(`repeat_value = $${idx++}`);
          values.push(repeat_value);
        }
        if (targetDueDate !== undefined) {
          updates.push(`due_date = $${idx++}`);
          values.push(targetDueDate);
        }
        if (targetDueTime !== undefined) {
          updates.push(`due_time = $${idx++}`);
          values.push(targetDueTime);
        }
        if (completed !== undefined || completed_at !== undefined) {
          updates.push(`completed_at = $${idx++}`);
          values.push(targetCompletedAt);
        }
        if (data.hasOwnProperty('depends_on_id')) {
          updates.push(`depends_on_id = $${idx++}`);
          values.push(depends_on_id || null);
        }
        if (data.hasOwnProperty('last_completed_at')) {
          updates.push(`last_completed_at = $${idx++}`);
          values.push(last_completed_at || null);
        }
        if (tags !== undefined) {
          updates.push(`tags = $${idx++}`);
          values.push(tags || []);
        }

        let res;
        if (updates.length > 0) {
          res = await client.query(
            `UPDATE todos
             SET ${updates.join(', ')}
             WHERE id = $1
             RETURNING *`,
            values
          );
        } else {
          res = await client.query('SELECT * FROM todos WHERE id = $1', [id]);
        }

        const updatedTodo = res.rows[0];
        if (updatedTodo.due_date instanceof Date) {
          updatedTodo.due_date = updatedTodo.due_date.toISOString().split('T')[0];
        } else if (typeof updatedTodo.due_date === 'string') {
          updatedTodo.due_date = updatedTodo.due_date.split('T')[0];
        }

        return new Response(JSON.stringify({
          todo: updatedTodo,
          newTodo: spawnedTodo,
          wasRepeatingAdvanced: (isTransitioningToCompleted && currentRepeatType !== 'one-time')
        }), { status: 200, headers });
      }

      case 'delete-todo': {
        const { id } = data;
        if (!id) {
          return new Response(JSON.stringify({ error: 'Missing todo ID' }), { status: 400, headers });
        }

        await client.query('DELETE FROM todos WHERE id = $1', [id]);
        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
      }

      case 'subscribe-push': {
        const { endpoint, keys_p256dh, keys_auth } = data;
        if (!endpoint || !keys_p256dh || !keys_auth) {
          return new Response(JSON.stringify({ error: 'Missing subscription details' }), { status: 400, headers });
        }
        await client.query(
          `INSERT INTO push_subscriptions (endpoint, keys_p256dh, keys_auth)
           VALUES ($1, $2, $3)
           ON CONFLICT (endpoint) DO UPDATE SET
             keys_p256dh = EXCLUDED.keys_p256dh,
             keys_auth = EXCLUDED.keys_auth`,
          [endpoint, keys_p256dh, keys_auth]
        );
        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
      }

      case 'unsubscribe-push': {
        const { endpoint } = data;
        if (!endpoint) {
          return new Response(JSON.stringify({ error: 'Missing endpoint' }), { status: 400, headers });
        }
        await client.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [endpoint]);
        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
      }

      case 'get-vapid-public-key': {
        const publicKey = env.VAPID_PUBLIC_KEY;
        return new Response(JSON.stringify({ publicKey }), { status: 200, headers });
      }

      case 'get-push-settings': {
        const { endpoint } = data;
        if (!endpoint) {
          return new Response(JSON.stringify({ error: 'Missing endpoint' }), { status: 400, headers });
        }
        const res = await client.query('SELECT due_time_enabled, due_time_assignee, due_time_offset_minutes, digest_enabled, digest_times, digest_assignee FROM push_subscriptions WHERE endpoint = $1', [endpoint]);
        if (res.rows.length === 0) {
          return new Response(JSON.stringify({
            due_time_enabled: false,
            due_time_assignee: 'all',
            due_time_offset_minutes: 15,
            digest_enabled: false,
            digest_times: ['09:00', '18:00'],
            digest_assignee: 'all'
          }), { status: 200, headers });
        }
        return new Response(JSON.stringify(res.rows[0]), { status: 200, headers });
      }

      case 'update-push-settings': {
        const {
          endpoint,
          due_time_enabled,
          due_time_assignee,
          due_time_offset_minutes,
          digest_enabled,
          digest_times,
          digest_assignee
        } = data;
        if (!endpoint) {
          return new Response(JSON.stringify({ error: 'Missing endpoint' }), { status: 400, headers });
        }
        await client.query(
          `UPDATE push_subscriptions SET
            due_time_enabled = $2,
            due_time_assignee = $3,
            due_time_offset_minutes = $4,
            digest_enabled = $5,
            digest_times = $6,
            digest_assignee = $7
           WHERE endpoint = $1`,
          [
            endpoint,
            due_time_enabled ?? false,
            due_time_assignee ?? 'all',
            due_time_offset_minutes ?? 15,
            digest_enabled ?? false,
            digest_times ?? ['09:00', '18:00'],
            digest_assignee ?? 'all'
          ]
        );
        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
      }

      default:
        return new Response(JSON.stringify({ error: `Unknown action: ${action}` }), { status: 400, headers });
    }
  } catch (error) {
    console.error('Todo API execution failed:', error);
    return new Response(JSON.stringify({
      error: 'Server error',
      message: error.message,
    }), {
      status: 500,
      headers,
    });
  } finally {
    await client.end();
  }
}
