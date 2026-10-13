import { handleOnRequest } from './_api-utils.js';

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
          digest_assignee: user_id || 'all',
          flexible_reminder_enabled: true,
          flexible_reminder_day: 'Sunday',
          flexible_reminder_time: '10:00',
          flexible_reminder_assignee: user_id || 'all'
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
    digest_assignee: user_id || 'all',
    flexible_reminder_enabled: true,
    flexible_reminder_day: 'Sunday',
    flexible_reminder_time: '10:00',
    flexible_reminder_assignee: user_id || 'all'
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
    digest_assignee: 'all',
    flexible_reminder_enabled: true,
    flexible_reminder_day: 'Sunday',
    flexible_reminder_time: '10:00',
    flexible_reminder_assignee: 'all'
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

  const existingSteam = existingSettings.steam || {
    enabled: true
  };

  const mergedSteam = {
    ...existingSteam,
    ...(incomingSettings?.steam || {})
  };

  const existingNintendo = existingSettings.nintendo || {
    enabled: true
  };

  const mergedNintendo = {
    ...existingNintendo,
    ...(incomingSettings?.nintendo || {})
  };

  const finalSettings = {
    todo: mergedTodo,
    budget: mergedBudget,
    fortnite: mergedFortnite,
    stremio: mergedStremio,
    steam: mergedSteam,
    nintendo: mergedNintendo,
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

const ACTION_HANDLERS = {
  'subscribe-push': handleSubscribePush,
  'unsubscribe-push': handleUnsubscribePush,
  'get-vapid-public-key': handleGetVapidPublicKey,
  'get-push-settings': handleGetPushSettings,
  'update-push-settings': handleUpdatePushSettings,
  'send-test-push': handleSendTestPush,
};

export function onRequest(context) {
  return handleOnRequest(context, { postActions: ACTION_HANDLERS });
}
