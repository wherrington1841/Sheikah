import { transcribeAndParseTodo } from './gemini-utils.js';
import { handleOnRequest } from './api/_api-utils.js';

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

// ─── Action Handlers ─────────────────────────────────────────────────────────

async function handleParseTodoAudio(body, env, pool, headers) {
  const { audioData, mimeType, currentLocalDateStr } = body.data || {};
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

async function handleGetTodos(body, env, pool, headers) {
  const client = await pool.connect();
  const res = await client.query('SELECT * FROM todos ORDER BY (completed_at IS NOT NULL) ASC, due_date ASC NULLS LAST, id ASC');
  client.release();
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

async function handleCreateTodo(body, env, pool, headers) {
  const client = await pool.connect();
  const { title, assigned_to, repeat_type, repeat_value, due_date, due_time, depends_on_id, completed_at, completed_date_local, last_completed_at, tags } = body.data || {};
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
    const nextDueDate = advanceDueDate(completionDateStr, repeat_type, repeat_value || 1);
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

  client.release();
  return new Response(JSON.stringify({
    todo: newTodo,
    newTodo: spawnedTodo,
    wasRepeatingAdvanced: (isCompleted && (repeat_type || 'one-time') !== 'one-time')
  }), { status: 201, headers });
}

async function handleUpdateTodo(body, env, pool, headers) {
  const client = await pool.connect();
  const data = body.data || {};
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
    // It is a repeating task: Keep original task completed at targetCompletedAt, and spawn a new uncompleted task with advanced due date based on the completion date
    const completionDateStr = completed_date_local || (targetCompletedAt ? targetCompletedAt.split('T')[0] : new Date().toISOString().split('T')[0]);
    const nextDueDate = advanceDueDate(completionDateStr, currentRepeatType, currentRepeatValue);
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

  client.release();
  return new Response(JSON.stringify({
    todo: updatedTodo,
    newTodo: spawnedTodo,
    wasRepeatingAdvanced: (isTransitioningToCompleted && currentRepeatType !== 'one-time')
  }), { status: 200, headers });
}

async function handleDeleteTodo(body, env, pool, headers) {
  const client = await pool.connect();
  const { id } = body.data || {};
  if (!id) {
    client.release();
    return new Response(JSON.stringify({ error: 'Missing todo ID' }), { status: 400, headers });
  }
  await client.query('DELETE FROM todos WHERE id = $1', [id]);
  client.release();
  return new Response(JSON.stringify({ success: true }), { status: 200, headers });
}

async function handleSubscribePush(body, env, pool, headers) {
  const client = await pool.connect();
  const { endpoint, keys_p256dh, keys_auth, user_id } = body.data || {};
  if (!endpoint || !keys_p256dh || !keys_auth) {
    client.release();
    return new Response(JSON.stringify({ error: 'Missing subscription details' }), { status: 400, headers });
  }

  // If user_id is provided, check if user has existing preferences on another device/endpoint to inherit
  let inheritSettings = null;
  if (user_id) {
    const existingUserSub = await client.query(
      `SELECT settings
       FROM push_subscriptions
       WHERE user_id = $1
       ORDER BY created_at DESC LIMIT 1`,
      [user_id]
    );
    if (existingUserSub.rows.length > 0) {
      inheritSettings = existingUserSub.rows[0];
    }
  }

  if (inheritSettings && inheritSettings.settings) {
    await client.query(
      `INSERT INTO push_subscriptions (
        endpoint, keys_p256dh, keys_auth, user_id, settings
      )
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (endpoint) DO UPDATE SET
        keys_p256dh = EXCLUDED.keys_p256dh,
        keys_auth = EXCLUDED.keys_auth,
        user_id = COALESCE(EXCLUDED.user_id, push_subscriptions.user_id),
        settings = COALESCE(push_subscriptions.settings, EXCLUDED.settings)`,
      [
        endpoint,
        keys_p256dh,
        keys_auth,
        user_id || null,
        JSON.stringify(inheritSettings.settings)
      ]
    );
  } else {
    await client.query(
      `INSERT INTO push_subscriptions (endpoint, keys_p256dh, keys_auth, user_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (endpoint) DO UPDATE SET
         keys_p256dh = EXCLUDED.keys_p256dh,
         keys_auth = EXCLUDED.keys_auth,
         user_id = COALESCE(EXCLUDED.user_id, push_subscriptions.user_id)`,
      [endpoint, keys_p256dh, keys_auth, user_id || null]
    );
  }

  client.release();
  return new Response(JSON.stringify({ success: true }), { status: 200, headers });
}

async function handleUnsubscribePush(body, env, pool, headers) {
  const client = await pool.connect();
  const { endpoint, user_id } = body.data || {};
  if (!endpoint && !user_id) {
    client.release();
    return new Response(JSON.stringify({ error: 'Missing endpoint or user_id' }), { status: 400, headers });
  }
  if (endpoint) {
    await client.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [endpoint]);
  } else if (user_id) {
    await client.query('DELETE FROM push_subscriptions WHERE user_id = $1', [user_id]);
  }
  client.release();
  return new Response(JSON.stringify({ success: true }), { status: 200, headers });
}

async function handleGetVapidPublicKey(body, env, pool, headers) {
  const publicKey = env.VAPID_PUBLIC_KEY;
  return new Response(JSON.stringify({ publicKey }), { status: 200, headers });
}

async function handleGetPushSettings(body, env, pool, headers) {
  const client = await pool.connect();
  const { endpoint, user_id } = body.data || {};
  if (!endpoint && !user_id) {
    client.release();
    return new Response(JSON.stringify({ error: 'Missing endpoint or user_id' }), { status: 400, headers });
  }

  let res;
  if (endpoint) {
    res = await client.query(
      `SELECT settings, user_id FROM push_subscriptions WHERE endpoint = $1`,
      [endpoint]
    );
  } else {
    res = await client.query(
      `SELECT settings, user_id FROM push_subscriptions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [user_id]
    );
  }

  client.release();
  if (res.rows.length === 0) {
    return new Response(JSON.stringify({
      user_id: user_id || null,
      settings: {
        todo: {
          due_time_enabled: false,
          due_time_assignee: user_id || 'all',
          due_time_offset_minutes: 15,
          digest_enabled: false,
          digest_times: ['09:00', '18:00'],
          digest_assignee: user_id || 'all'
        },
        budget: {
          enabled: false,
          notify_new_transactions: true
        },
        fortnite: {
          enabled: false
        },
        stremio: {
          enabled: false
        },
        system: {
          worker_errors: false
        }
      }
    }), { status: 200, headers });
  }

  const row = res.rows[0];
  let settings = row.settings || {};
  if (typeof settings === 'string') {
    try { settings = JSON.parse(settings); } catch (_) { settings = {}; }
  }

  const todoSettings = settings.todo || {
    due_time_enabled: false,
    due_time_assignee: user_id || 'all',
    due_time_offset_minutes: 15,
    digest_enabled: false,
    digest_times: ['09:00', '18:00'],
    digest_assignee: user_id || 'all'
  };
  const budgetSettings = settings.budget || {
    enabled: false,
    notify_new_transactions: true
  };
  const fortniteSettings = settings.fortnite || {
    enabled: false
  };
  const stremioSettings = settings.stremio || {
    enabled: false
  };
  const systemSettings = settings.system || {
    worker_errors: false
  };

  return new Response(JSON.stringify({
    ...row,
    settings: {
      todo: todoSettings,
      budget: budgetSettings,
      fortnite: fortniteSettings,
      stremio: stremioSettings,
      system: systemSettings
    },
    // Keep backward-compatible top-level keys for any client relying on them
    due_time_enabled: todoSettings.due_time_enabled,
    due_time_assignee: todoSettings.due_time_assignee,
    due_time_offset_minutes: todoSettings.due_time_offset_minutes,
    digest_enabled: todoSettings.digest_enabled,
    digest_times: todoSettings.digest_times,
    digest_assignee: todoSettings.digest_assignee
  }), { status: 200, headers });
}

async function handleUpdatePushSettings(body, env, pool, headers) {
  const client = await pool.connect();
  const {
    endpoint,
    user_id,
    due_time_enabled,
    due_time_assignee,
    due_time_offset_minutes,
    digest_enabled,
    digest_times,
    digest_assignee,
    settings: incomingSettings
  } = body.data || {};

  if (!endpoint && !user_id) {
    client.release();
    return new Response(JSON.stringify({ error: 'Missing endpoint or user_id' }), { status: 400, headers });
  }

  // Fetch current row to merge settings accurately
  let existingSettings = {};
  let currentSub = null;
  if (endpoint) {
    currentSub = await client.query('SELECT settings FROM push_subscriptions WHERE endpoint = $1', [endpoint]);
  } else if (user_id) {
    currentSub = await client.query('SELECT settings FROM push_subscriptions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1', [user_id]);
  }

  if (currentSub && currentSub.rows.length > 0) {
    existingSettings = currentSub.rows[0].settings || {};
    if (typeof existingSettings === 'string') {
      try { existingSettings = JSON.parse(existingSettings); } catch (_) { existingSettings = {}; }
    }
  }

  const existingTodo = existingSettings.todo || {
    due_time_enabled: false,
    due_time_assignee: 'all',
    due_time_offset_minutes: 15,
    digest_enabled: false,
    digest_times: ['09:00', '18:00'],
    digest_assignee: 'all'
  };

  const existingBudget = existingSettings.budget || {
    enabled: false,
    notify_new_transactions: true
  };

  const existingFortnite = existingSettings.fortnite || {
    enabled: false
  };

  const existingStremio = existingSettings.stremio || {
    enabled: false
  };

  const existingSystem = existingSettings.system || {
    worker_errors: false
  };

  const mergedTodo = {
    ...existingTodo,
    ...(incomingSettings?.todo || {}),
    ...(due_time_enabled !== undefined ? { due_time_enabled } : {}),
    ...(due_time_assignee !== undefined ? { due_time_assignee } : {}),
    ...(due_time_offset_minutes !== undefined ? { due_time_offset_minutes } : {}),
    ...(digest_enabled !== undefined ? { digest_enabled } : {}),
    ...(digest_times !== undefined ? { digest_times } : {}),
    ...(digest_assignee !== undefined ? { digest_assignee } : {})
  };

  const mergedBudget = {
    ...existingBudget,
    ...(incomingSettings?.budget || {})
  };

  const mergedFortnite = {
    ...existingFortnite,
    ...(incomingSettings?.fortnite || {})
  };

  const mergedStremio = {
    ...existingStremio,
    ...(incomingSettings?.stremio || {})
  };

  const mergedSystem = {
    ...existingSystem,
    ...(incomingSettings?.system || {})
  };

  const finalSettings = {
    todo: mergedTodo,
    budget: mergedBudget,
    fortnite: mergedFortnite,
    stremio: mergedStremio,
    system: mergedSystem
  };

  // Update specific endpoint, and if user_id is provided, also sync all active subscriptions for this user
  if (endpoint) {
    await client.query(
      `UPDATE push_subscriptions SET
        settings = $2,
        user_id = COALESCE($3, user_id)
       WHERE endpoint = $1`,
      [
        endpoint,
        JSON.stringify(finalSettings),
        user_id || null
      ]
    );

    if (user_id) {
      await client.query(
        `UPDATE push_subscriptions SET
          settings = $2
         WHERE user_id = $1 AND endpoint != $3`,
        [
          user_id,
          JSON.stringify(finalSettings),
          endpoint
        ]
      );
    }
  } else if (user_id) {
    await client.query(
      `UPDATE push_subscriptions SET
        settings = $2
       WHERE user_id = $1`,
      [
        user_id,
        JSON.stringify(finalSettings)
      ]
    );
  }

  client.release();
  return new Response(JSON.stringify({ success: true, settings: finalSettings }), { status: 200, headers });
}

async function handleSendTestPush(body, env, pool, headers) {
  const { endpoint, user_id } = body.data || {};

  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    return new Response(JSON.stringify({ error: 'Push notifications are not configured on server (missing VAPID keys).' }), { status: 400, headers });
  }

  const client = await pool.connect();
  try {
    let res;
    if (endpoint) {
      res = await client.query('SELECT endpoint, keys_p256dh, keys_auth FROM push_subscriptions WHERE endpoint = $1', [endpoint]);
    } else if (user_id) {
      res = await client.query('SELECT endpoint, keys_p256dh, keys_auth FROM push_subscriptions WHERE user_id = $1 ORDER BY updated_at DESC, created_at DESC LIMIT 1', [user_id]);
    } else {
      res = await client.query('SELECT endpoint, keys_p256dh, keys_auth FROM push_subscriptions ORDER BY created_at DESC LIMIT 1');
    }

    if (!res.rows || res.rows.length === 0) {
      return new Response(JSON.stringify({ error: 'No active push subscription found for this device or user.' }), { status: 404, headers });
    }

    const subRow = res.rows[0];
    const { buildPushPayload } = await import('@block65/webcrypto-web-push');

    const vapid = {
      subject: env.VAPID_SUBJECT || 'mailto:will@example.com',
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY
    };

    const message = {
      data: JSON.stringify({
        title: '🔔 Test Notification',
        body: 'Push notifications are working perfectly on this device!',
        url: '/control'
      }),
      options: {
        ttl: 60 * 5 // 5 minutes TTL
      }
    };

    const subscription = {
      endpoint: subRow.endpoint,
      keys: {
        p256dh: subRow.keys_p256dh,
        auth: subRow.keys_auth
      }
    };

    const payload = await buildPushPayload(message, subscription, vapid);
    const pushResponse = await fetch(subscription.endpoint, payload);

    if (pushResponse.status === 410 || pushResponse.status === 404) {
      await client.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [subRow.endpoint]);
      return new Response(JSON.stringify({ error: 'Subscription is no longer valid or has expired on the push service.' }), { status: 410, headers });
    }

    if (!pushResponse.ok) {
      const errText = await pushResponse.text().catch(() => '');
      return new Response(JSON.stringify({ error: `Push service rejected request (${pushResponse.status}): ${errText}` }), { status: pushResponse.status, headers });
    }

    return new Response(JSON.stringify({ success: true, message: 'Test notification sent successfully!' }), { status: 200, headers });
  } catch (err) {
    console.error('Error sending test push notification:', err);
    return new Response(JSON.stringify({ error: err.message || 'Failed to send test notification.' }), { status: 500, headers });
  } finally {
    client.release();
  }
}

// ─── Action Dispatch Map ──────────────────────────────────────────────────────

const ACTION_HANDLERS = {
  'parse-todo-audio': handleParseTodoAudio,
  'get-todos': handleGetTodos,
  'create-todo': handleCreateTodo,
  'update-todo': handleUpdateTodo,
  'delete-todo': handleDeleteTodo,
  'subscribe-push': handleSubscribePush,
  'unsubscribe-push': handleUnsubscribePush,
  'get-vapid-public-key': handleGetVapidPublicKey,
  'get-push-settings': handleGetPushSettings,
  'update-push-settings': handleUpdatePushSettings,
  'send-test-push': handleSendTestPush,
};

// ─── Entry Point ──────────────────────────────────────────────────────────────

export function onRequest(context) {
  return handleOnRequest(context, { postActions: ACTION_HANDLERS });
}
