async function getBuildPushPayload() {
  const mod = await import('@block65/webcrypto-web-push');
  return mod.buildPushPayload;
}

function getAssigneeFilterSql(assigneeSetting, user_id) {
  const target = (assigneeSetting && assigneeSetting !== 'all') ? assigneeSetting : null;
  if (!target) return "";

  // Support both username ('Will'/'Jonathon') and user_id ('will', 'jonathon_mtkvfok9'), legacy 'me', AND unassigned tasks (NULL, empty, or 'unassigned')
  return `AND (
    assigned_to IS NULL 
    OR TRIM(assigned_to) = '' 
    OR LOWER(assigned_to) = 'unassigned'
    OR LOWER(assigned_to) = LOWER('${target}')
    OR ($2::TEXT IS NOT NULL AND LOWER(assigned_to) = LOWER($2))
    ${(target.toLowerCase() === 'will' || target.toLowerCase() === 'me') ? "OR assigned_to = 'me' OR LOWER(assigned_to) = 'will'" : ""}
  )`;
}

export async function sendDailyDigestReminders(env, client, localNow, isManual = false) {
  try {
    const year = localNow.getUTCFullYear();
    const month = String(localNow.getUTCMonth() + 1).padStart(2, '0');
    const day = String(localNow.getUTCDate()).padStart(2, '0');
    const todayLocalDateStr = `${year}-${month}-${day}`;

    // Get current local minutes since midnight
    const localHour = localNow.getUTCHours();
    const localMinute = localNow.getUTCMinutes();
    const currentLocalMinutes = localHour * 60 + localMinute;

    const subsRes = await client.query(`
      SELECT endpoint, keys_p256dh, keys_auth, user_id, settings
      FROM push_subscriptions
      WHERE (
        CASE 
          WHEN jsonb_typeof(settings::jsonb) = 'string' THEN (settings::jsonb#>>'{}')::jsonb->'todo'->>'digest_enabled'
          ELSE (settings::jsonb)->'todo'->>'digest_enabled'
        END
      )::boolean = TRUE
    `);

    if (subsRes.rows.length === 0) {
      return;
    }

    const vapid = {
      subject: env.VAPID_SUBJECT || 'mailto:will@example.com',
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY
    };

    for (const row of subsRes.rows) {
      try {
        let parsedSettings = row.settings;
        if (typeof parsedSettings === 'string') {
          try { parsedSettings = JSON.parse(parsedSettings); } catch (_) {}
        }
        const todoSettings = parsedSettings?.todo || {};
        let shouldTrigger = isManual;
        if (!shouldTrigger && todoSettings.digest_times) {
          for (const timeStr of todoSettings.digest_times) {
            const parts = timeStr.split(':');
            if (parts.length !== 2) continue;
            const hour = parseInt(parts[0], 10);
            const minute = parseInt(parts[1], 10);
            if (isNaN(hour) || isNaN(minute)) continue;

            const targetMinutes = hour * 60 + minute;
            const diff = targetMinutes - currentLocalMinutes;
            if (diff >= 0 && diff < 5) {
              shouldTrigger = true;
              break;
            }
          }
        }

        if (!shouldTrigger) {
          continue;
        }

        console.log(`[Push Worker] Triggering daily digest for subscription ${row.endpoint.substring(0, 30)}...`);
        const assigneeFilterSql = getAssigneeFilterSql(todoSettings.digest_assignee || 'all', row.user_id);
        const tasksRes = await client.query(`
          SELECT title FROM todos 
          WHERE due_date <= $1 AND completed_at IS NULL ${assigneeFilterSql}
        `, [todayLocalDateStr, row.user_id || null]);

        if (tasksRes.rows.length === 0) {
          continue;
        }

        const taskCount = tasksRes.rows.length;
        const taskTitles = tasksRes.rows.map(t => t.title).filter(Boolean);
        let bodyText = '';
        if (taskCount <= 3) {
          bodyText = taskTitles.join('\n');
        } else {
          const preview = taskTitles.slice(0, 3).join('\n');
          bodyText = `${preview}\n...and ${taskCount - 3} more`;
        }

        const message = {
          data: JSON.stringify({
            title: taskCount === 1 ? '1 Task Due Today' : `${taskCount} Tasks Due Today`,
            body: bodyText,
            url: '/todo'
          }),
          options: {
            ttl: 60 * 60 * 4 // 4 hours TTL
          }
        };

        const subscription = {
          endpoint: row.endpoint,
          keys: {
            p256dh: row.keys_p256dh,
            auth: row.keys_auth
          }
        };

        const buildPushPayload = await getBuildPushPayload();
        const payload = await buildPushPayload(message, subscription, vapid);
        const res = await fetch(subscription.endpoint, payload);
        if (res.status === 410 || res.status === 404) {
          console.log(`Deleting invalid subscription: ${row.endpoint.substring(0, 40)}...`);
          await client.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [row.endpoint]);
        }
      } catch (err) {
        console.error(`Failed to send daily digest push to ${row.endpoint.substring(0, 40)}...:`, err.message);
      }
    }
  } catch (pushErr) {
    console.error('Error sending daily digest reminders:', pushErr);
  }
}

export async function sendDueTimeAlerts(env, client, localNow) {
  try {
    const year = localNow.getUTCFullYear();
    const month = String(localNow.getUTCMonth() + 1).padStart(2, '0');
    const day = String(localNow.getUTCDate()).padStart(2, '0');
    const todayLocalDateStr = `${year}-${month}-${day}`;

    // Get current local minutes since midnight
    const localHour = localNow.getUTCHours();
    const localMinute = localNow.getUTCMinutes();
    const currentLocalMinutes = localHour * 60 + localMinute;

    // Query active due_time subscriptions
    const subsRes = await client.query(`
      SELECT endpoint, keys_p256dh, keys_auth, user_id, settings
      FROM push_subscriptions
      WHERE (
        CASE 
          WHEN jsonb_typeof(settings::jsonb) = 'string' THEN (settings::jsonb#>>'{}')::jsonb->'todo'->>'due_time_enabled'
          ELSE (settings::jsonb)->'todo'->>'due_time_enabled'
        END
      )::boolean = TRUE
    `);
    if (subsRes.rows.length === 0) {
      return;
    }

    // Query incomplete tasks with due_time for today
    const tasksRes = await client.query(`
      SELECT id, title, assigned_to, due_time 
      FROM todos 
      WHERE due_date = $1 AND completed_at IS NULL AND due_time IS NOT NULL AND due_time != ''
    `, [todayLocalDateStr]);

    if (tasksRes.rows.length === 0) {
      return;
    }

    const vapid = {
      subject: env.VAPID_SUBJECT || 'mailto:will@example.com',
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY
    };

    for (const sub of subsRes.rows) {
      let parsedSettings = sub.settings;
      if (typeof parsedSettings === 'string') {
        try { parsedSettings = JSON.parse(parsedSettings); } catch (_) {}
      }
      const todoSettings = parsedSettings?.todo || {};
      for (const task of tasksRes.rows) {
        // Filter by assignee
        const targetAssignee = todoSettings.due_time_assignee || 'all';
        const taskAssignee = task.assigned_to ? task.assigned_to.trim().toLowerCase() : '';
        const targetLower = targetAssignee.toLowerCase();
        const userLower = sub.user_id ? sub.user_id.toLowerCase() : '';

        const isAssigneeMatch =
          !targetAssignee ||
          targetLower === 'all' ||
          !taskAssignee ||
          taskAssignee === 'unassigned' ||
          taskAssignee === targetLower ||
          (userLower && taskAssignee === userLower) ||
          ((targetLower === 'will' || targetLower === 'me' || userLower === 'will') && (taskAssignee === 'will' || taskAssignee === 'me'));

        if (!isAssigneeMatch) {
          continue;
        }

        // Parse due_time: HH:MM
        const parts = task.due_time.split(':');
        if (parts.length !== 2) continue;
        const taskHour = parseInt(parts[0], 10);
        const taskMinute = parseInt(parts[1], 10);
        if (isNaN(taskHour) || isNaN(taskMinute)) continue;

        const taskDueMinutes = taskHour * 60 + taskMinute;
        const offsetMinutes = todoSettings.due_time_offset_minutes ?? 15;
        const alertMinutes = taskDueMinutes - offsetMinutes;

        // Check if alertMinutes falls into the current 5-minute window [currentLocalMinutes, currentLocalMinutes + 5)
        const diff = alertMinutes - currentLocalMinutes;
        if (diff >= 0 && diff < 5) {
          console.log(`Alert triggered! Task "${task.title}" (due at ${task.due_time}) matches offset ${offsetMinutes} min for subscription ${sub.endpoint.substring(0, 30)}...`);
          try {
            let offsetText = offsetMinutes === 0
              ? 'now'
              : `in ${offsetMinutes} minutes`;
            if (offsetMinutes === 60) offsetText = 'in 1 hour';

            let displayTime = task.due_time;
            const hour12 = taskHour % 12 || 12;
            const ampm = taskHour >= 12 ? 'PM' : 'AM';
            displayTime = `${hour12}:${String(taskMinute).padStart(2, '0')} ${ampm}`;

            const message = {
              data: JSON.stringify({
                title: 'Task Reminder',
                body: `Reminder: "${task.title}" is due ${offsetText} (at ${displayTime})`,
                url: '/todo'
              }),
              options: {
                ttl: 60 * 60 // 1 hour TTL
              }
            };

            const subscription = {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.keys_p256dh,
                auth: sub.keys_auth
              }
            };

            const buildPushPayload = await getBuildPushPayload();
            const payload = await buildPushPayload(message, subscription, vapid);
            const res = await fetch(sub.endpoint, payload);
            console.log(`Sent due time push for task ${task.id} to ${sub.endpoint.substring(0, 40)}... - Status: ${res.status}`);
            if (res.status === 410 || res.status === 404) {
              console.log(`Deleting invalid subscription: ${sub.endpoint.substring(0, 40)}...`);
              await client.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [sub.endpoint]);
            }
          } catch (err) {
            console.error(`Failed to send due time alert to ${sub.endpoint.substring(0, 40)}...:`, err.message);
          }
        }
      }
    }
  } catch (err) {
    console.error('Error sending due time alerts:', err);
  }
}

// TEMPORARY: Generic push notification helper for worker monitoring
export async function sendPushNotification(env, client, { title, body, url = '/journal', assignee = 'Will' }) {
  try {
    if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
      console.warn('[Push] VAPID keys not configured. Skipping push notification.');
      return;
    }
    const vapid = {
      subject: env.VAPID_SUBJECT || 'mailto:will@example.com',
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY
    };

    let query = 'SELECT endpoint, keys_p256dh, keys_auth, settings, user_id FROM push_subscriptions';
    const params = [];
    if (assignee && assignee !== 'all') {
      query += ` WHERE LOWER(settings->'todo'->>'digest_assignee') = LOWER($1) OR (user_id IS NOT NULL AND LOWER(user_id) = LOWER($1))`;
      if (assignee.toLowerCase() === 'will' || assignee.toLowerCase() === 'me') {
        query += ` OR settings->'todo'->>'digest_assignee' = 'me' OR LOWER(settings->'todo'->>'digest_assignee') = 'will'`;
      }
      params.push(assignee);
    }

    const subsRes = await client.query(query, params);
    if (!subsRes.rows || subsRes.rows.length === 0) {
      console.log(`[Push] No push subscriptions found in database for assignee: ${assignee || 'all'}.`);
      return;
    }

    for (const sub of subsRes.rows) {
      try {
        const message = {
          data: JSON.stringify({ title, body, url }),
          options: { ttl: 60 * 60 }
        };

        const subscription = {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.keys_p256dh,
            auth: sub.keys_auth
          }
        };

        const buildPushPayload = await getBuildPushPayload();
        const payload = await buildPushPayload(message, subscription, vapid);
        const res = await fetch(sub.endpoint, payload);
        console.log(`[Push] Sent notification to ${sub.endpoint.substring(0, 40)}... - Status: ${res.status}`);
        if (res.status === 410 || res.status === 404) {
          console.log(`[Push] Deleting invalid subscription: ${sub.endpoint.substring(0, 40)}...`);
          await client.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [sub.endpoint]);
        }
      } catch (err) {
        console.error(`[Push] Failed to send push notification to ${sub.endpoint.substring(0, 40)}...:`, err.message);
      }
    }
  } catch (err) {
    console.error('[Push] Error in sendPushNotification:', err);
  }
}

export async function sendBudgetTransactionsNotification(env, client, { userId, count }) {
  try {
    if (!userId || !count || count <= 0) return;

    if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
      console.warn('[Push] VAPID keys not configured in worker environment. Skipping budget push.');
      return;
    }

    const vapid = {
      subject: env.VAPID_SUBJECT || 'mailto:will@example.com',
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY
    };

    // Query active subscriptions for this user where budget push notifications are enabled
    const subsRes = await client.query(
      `SELECT endpoint, keys_p256dh, keys_auth, settings
       FROM push_subscriptions
       WHERE user_id = $1
         AND (
           (settings->'budget'->>'enabled')::boolean = true
           AND (settings->'budget'->>'notify_new_transactions')::boolean IS NOT FALSE
         )`,
      [userId]
    );

    if (!subsRes.rows || subsRes.rows.length === 0) {
      console.log(`[Push] No active budget push subscriptions for user ${userId}.`);
      return;
    }

    const title = 'Sheikah Budget';
    const body = `${count} new transaction${count === 1 ? '' : 's'} need reviewing`;
    const message = {
      data: JSON.stringify({
        title,
        body,
        url: '/budget'
      }),
      options: { ttl: 60 * 60 * 24 } // 24 hour TTL
    };

    const buildPushPayload = await getBuildPushPayload();

    for (const sub of subsRes.rows) {
      try {
        const subscription = {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.keys_p256dh,
            auth: sub.keys_auth
          }
        };

        const payload = await buildPushPayload(message, subscription, vapid);
        const res = await fetch(sub.endpoint, payload);
        console.log(`[Push] Sent budget notification (${count} new) to ${sub.endpoint.substring(0, 40)}... - Status: ${res.status}`);
        if (res.status === 410 || res.status === 404) {
          console.log(`[Push] Deleting invalid subscription: ${sub.endpoint.substring(0, 40)}...`);
          await client.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [sub.endpoint]);
        }
      } catch (err) {
        console.error(`[Push] Failed to send budget push notification to ${sub.endpoint.substring(0, 40)}...:`, err.message);
      }
    }
  } catch (err) {
    console.error('[Push] Error in sendBudgetTransactionsNotification:', err);
  }
}
