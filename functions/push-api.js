async function getBuildPushPayload() {
  const mod = await import('@block65/webcrypto-web-push');
  return mod.buildPushPayload;
}

// Safely parse JSONB/JSON settings column
export function parseSubscriptionSettings(rawSettings) {
  if (!rawSettings) return {};
  if (typeof rawSettings === 'object') return rawSettings;
  try {
    const parsed = JSON.parse(rawSettings);
    return typeof parsed === 'string' ? JSON.parse(parsed) : parsed;
  } catch (_) {
    return {};
  }
}

// Single function to fetch all push subscriptions and return them with clean, parsed JSON settings
export async function getPushSubscriptions(client, filterFn = null) {
  const res = await client.query('SELECT endpoint, keys_p256dh, keys_auth, user_id, settings FROM push_subscriptions');
  const subs = (res.rows || []).map(row => ({
    endpoint: row.endpoint,
    user_id: row.user_id,
    keys: {
      p256dh: row.keys_p256dh,
      auth: row.keys_auth
    },
    settings: parseSubscriptionSettings(row.settings)
  }));
  return filterFn ? subs.filter(filterFn) : subs;
}

// Shared helper to dispatch a message payload to subscriptions and prune expired ones
export async function dispatchPushNotifications(env, client, subscriptions, message) {
  if (!subscriptions || subscriptions.length === 0) return;
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    console.warn('[Push] VAPID keys not configured. Skipping push delivery.');
    return;
  }

  const vapid = {
    subject: env.VAPID_SUBJECT || 'mailto:will@example.com',
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY
  };

  const buildPushPayload = await getBuildPushPayload();

  for (const sub of subscriptions) {
    try {
      const payload = await buildPushPayload(message, sub, vapid);

      // Apple Web Push requires explicit APNs alert headers to present immediate banners on iOS/macOS
      let requestHeaders = payload.headers;
      if (sub.endpoint.includes('push.apple.com')) {
        requestHeaders = new Headers(payload.headers);
        requestHeaders.set('apns-push-type', 'alert');
        requestHeaders.set('apns-priority', '10');
      }

      const res = await fetch(sub.endpoint, {
        method: 'POST',
        headers: requestHeaders,
        body: payload.body
      });
      console.log(`[Push] Delivered notification to ${sub.endpoint.substring(0, 40)}... - Status: ${res.status}`);
      if (res.status === 410 || res.status === 404) {
        console.log(`[Push] Pruning expired subscription: ${sub.endpoint.substring(0, 40)}...`);
        await client.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [sub.endpoint]);
      }
    } catch (err) {
      console.error(`[Push] Failed to send push to ${sub.endpoint.substring(0, 40)}...:`, err.message);
    }
  }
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

    // Current local minutes since midnight
    const localHour = localNow.getUTCHours();
    const localMinute = localNow.getUTCMinutes();
    const currentLocalMinutes = localHour * 60 + localMinute;

    const subscriptions = await getPushSubscriptions(
      client,
      sub => sub.settings?.todo?.digest_enabled === true
    );
    if (subscriptions.length === 0) return;

    for (const sub of subscriptions) {
      try {
        const todoSettings = sub.settings?.todo || {};
        const lastSent = todoSettings.last_digest_sent || {}; // e.g. { "2026-10-12": ["09:00"] }
        const sentToday = Array.isArray(lastSent[todayLocalDateStr]) ? lastSent[todayLocalDateStr] : [];

        let shouldTrigger = isManual;
        let triggeredSlot = null;

        if (!shouldTrigger && Array.isArray(todoSettings.digest_times)) {
          for (const timeStr of todoSettings.digest_times) {
            const parts = timeStr.split(':');
            if (parts.length !== 2) continue;
            const hour = parseInt(parts[0], 10);
            const minute = parseInt(parts[1], 10);
            if (isNaN(hour) || isNaN(minute)) continue;

            const targetMinutes = hour * 60 + minute;
            // Check if this time slot has passed today, hasn't been sent yet, and is within a 2-hour catch-up window
            const diff = currentLocalMinutes - targetMinutes;
            if (diff >= 0 && diff <= 120 && !sentToday.includes(timeStr)) {
              shouldTrigger = true;
              triggeredSlot = timeStr;
              break;
            }
          }
        }

        if (!shouldTrigger) continue;

        console.log(`[Push Worker] Triggering daily digest for subscription ${sub.endpoint.substring(0, 30)}... (slot: ${triggeredSlot || 'manual'})`);
        const assigneeFilterSql = getAssigneeFilterSql(todoSettings.digest_assignee || 'all', sub.user_id);
        const tasksRes = await client.query(`
          SELECT title FROM todos 
          WHERE due_date <= $1 
            AND completed_at IS NULL 
            AND (
              tags IS NULL 
              OR NOT ('Flexible' = ANY(tags)) 
              OR due_date = $1
            )
            ${assigneeFilterSql}
        `, [todayLocalDateStr, sub.user_id || null]);

        // Even if there are 0 tasks, record that this slot was processed for today so we don't re-check repeatedly
        if (triggeredSlot && !isManual) {
          const updatedSettings = {
            ...sub.settings,
            todo: {
              ...todoSettings,
              last_digest_sent: {
                [todayLocalDateStr]: Array.from(new Set([...sentToday, triggeredSlot]))
              }
            }
          };
          await client.query(
            'UPDATE push_subscriptions SET settings = $1 WHERE endpoint = $2',
            [JSON.stringify(updatedSettings), sub.endpoint]
          );
        }

        if (tasksRes.rows.length === 0) continue;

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

        await dispatchPushNotifications(env, client, [sub], message);
      } catch (err) {
        console.error(`[Push Worker] Failed processing digest for subscription ${sub.endpoint.substring(0, 30)}:`, err);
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

    // Current local minutes since midnight
    const localHour = localNow.getUTCHours();
    const localMinute = localNow.getUTCMinutes();
    const currentLocalMinutes = localHour * 60 + localMinute;

    const subscriptions = await getPushSubscriptions(
      client,
      sub => sub.settings?.todo?.due_time_enabled === true
    );
    if (subscriptions.length === 0) return;

    // Query incomplete tasks with due_time for today
    const tasksRes = await client.query(`
      SELECT id, title, assigned_to, due_time 
      FROM todos 
      WHERE due_date = $1 AND completed_at IS NULL AND due_time IS NOT NULL AND due_time != ''
    `, [todayLocalDateStr]);

    if (tasksRes.rows.length === 0) return;

    for (const sub of subscriptions) {
      const todoSettings = sub.settings?.todo || {};
      const lastAlerts = todoSettings.last_due_alerts_sent || {}; // e.g. { "2026-10-12": [123, 456] }
      const alertedToday = Array.isArray(lastAlerts[todayLocalDateStr]) ? lastAlerts[todayLocalDateStr] : [];
      const newAlertedToday = [...alertedToday];

      for (const task of tasksRes.rows) {
        // Skip if already alerted today for this task
        if (newAlertedToday.includes(task.id)) continue;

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

        if (!isAssigneeMatch) continue;

        // Parse due_time: HH:MM
        const parts = task.due_time.split(':');
        if (parts.length !== 2) continue;
        const taskHour = parseInt(parts[0], 10);
        const taskMinute = parseInt(parts[1], 10);
        if (isNaN(taskHour) || isNaN(taskMinute)) continue;

        const taskDueMinutes = taskHour * 60 + taskMinute;
        const offsetMinutes = todoSettings.due_time_offset_minutes ?? 15;
        const alertMinutes = taskDueMinutes - offsetMinutes;

        // Check if alert time has arrived/passed and is within a 60-minute catch-up window
        const diff = currentLocalMinutes - alertMinutes;
        if (diff >= 0 && diff <= 60) {
          console.log(`Alert triggered! Task "${task.title}" (due at ${task.due_time}) matches offset ${offsetMinutes} min for subscription ${sub.endpoint.substring(0, 30)}...`);
          newAlertedToday.push(task.id);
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

            await dispatchPushNotifications(env, client, [sub], message);
          } catch (err) {
            console.error(`Failed to send due time alert to ${sub.endpoint.substring(0, 40)}...:`, err.message);
          }
        }
      }

      // Persist newly alerted task IDs for today so duplicate alerts are never sent
      if (newAlertedToday.length > alertedToday.length) {
        try {
          const updatedSettings = {
            ...sub.settings,
            todo: {
              ...todoSettings,
              last_due_alerts_sent: {
                [todayLocalDateStr]: newAlertedToday
              }
            }
          };
          await client.query(
            'UPDATE push_subscriptions SET settings = $1 WHERE endpoint = $2',
            [JSON.stringify(updatedSettings), sub.endpoint]
          );
        } catch (dbErr) {
          console.error(`Failed to persist last_due_alerts_sent for ${sub.endpoint.substring(0, 30)}:`, dbErr);
        }
      }
    }
  } catch (err) {
    console.error('Error sending due time alerts:', err);
  }
}

export async function sendFlexibleTaskReminders(env, client, localNow, isManual = false) {
  try {
    const year = localNow.getUTCFullYear();
    const month = String(localNow.getUTCMonth() + 1).padStart(2, '0');
    const day = String(localNow.getUTCDate()).padStart(2, '0');
    const todayLocalDateStr = `${year}-${month}-${day}`;

    const localHour = localNow.getUTCHours();
    const localMinute = localNow.getUTCMinutes();
    const currentLocalMinutes = localHour * 60 + localMinute;
    const localDayOfWeek = localNow.getUTCDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday

    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const currentDayName = dayNames[localDayOfWeek];

    const subscriptions = await getPushSubscriptions(
      client,
      sub => sub.settings?.todo?.flexible_reminder_enabled === true
    );
    if (subscriptions.length === 0) return;

    for (const sub of subscriptions) {
      try {
        const todoSettings = sub.settings?.todo || {};
        const lastSentDate = todoSettings.last_flexible_sent;
        const targetDay = todoSettings.flexible_reminder_day || 'Sunday';
        const targetTime = todoSettings.flexible_reminder_time || '10:00';

        let shouldTrigger = isManual;

        if (!shouldTrigger) {
          const isTargetDay = targetDay.toLowerCase() === currentDayName.toLowerCase();
          if (isTargetDay && lastSentDate !== todayLocalDateStr) {
            const parts = targetTime.split(':');
            if (parts.length === 2) {
              const hour = parseInt(parts[0], 10);
              const minute = parseInt(parts[1], 10);
              if (!isNaN(hour) && !isNaN(minute)) {
                const targetMinutes = hour * 60 + minute;
                const diff = currentLocalMinutes - targetMinutes;
                if (diff >= 0 && diff <= 120) {
                  shouldTrigger = true;
                }
              }
            }
          }
        }

        if (!shouldTrigger) continue;

        console.log(`[Push Worker] Triggering flexible task check-in for subscription ${sub.endpoint.substring(0, 30)}...`);

        const assigneeFilterSql = getAssigneeFilterSql(todoSettings.flexible_reminder_assignee || 'all', sub.user_id);

        const tasksRes = await client.query(`
          SELECT title FROM todos 
          WHERE completed_at IS NULL 
            AND ('Flexible' = ANY(tags))
            AND (due_date IS NULL OR due_date <= $1)
            ${assigneeFilterSql}
          ORDER BY due_date ASC NULLS LAST, created_at ASC
        `, [todayLocalDateStr, sub.user_id || null]);

        // Record that today was processed
        if (!isManual) {
          const updatedSettings = {
            ...sub.settings,
            todo: {
              ...todoSettings,
              last_flexible_sent: todayLocalDateStr
            }
          };
          await client.query(
            'UPDATE push_subscriptions SET settings = $1 WHERE endpoint = $2',
            [JSON.stringify(updatedSettings), sub.endpoint]
          );
        }

        if (tasksRes.rows.length === 0) continue;

        const taskCount = tasksRes.rows.length;
        const taskTitles = tasksRes.rows.map(t => t.title).filter(Boolean);
        let bodyText = '';
        if (taskCount <= 3) {
          bodyText = taskTitles.join('\n');
        } else {
          const preview = taskTitles.slice(0, 3).join('\n');
          bodyText = `${preview}\n...and ${taskCount - 3} more`;
        }

        const titleText = taskCount === 1
          ? 'Weekly Check-in: 1 Flexible Task'
          : `Weekly Check-in: ${taskCount} Flexible Tasks`;

        const message = {
          data: JSON.stringify({
            title: titleText,
            body: bodyText,
            url: '/todo'
          }),
          options: {
            ttl: 60 * 60 * 6 // 6 hours TTL
          }
        };

        await dispatchPushNotifications(env, client, [sub], message);
      } catch (subErr) {
        console.error(`[Push Worker] Failed processing flexible reminder for subscription:`, subErr);
      }
    }
  } catch (pushErr) {
    console.error('Error sending flexible task reminders:', pushErr);
  }
}

// Generic push notification helper for worker monitoring
export async function sendPushNotification(env, client, { title, body, url = '/journal', assignee = 'Will' }) {
  try {
    const subscriptions = await getPushSubscriptions(client, sub => {
      if (!assignee || assignee === 'all') return true;
      const subAssignee = (sub.settings?.todo?.digest_assignee || '').toLowerCase();
      const subUserId = (sub.user_id || '').toLowerCase();
      const targetLower = assignee.toLowerCase();

      if (targetLower === 'will' || targetLower === 'me') {
        return subAssignee === 'will' || subAssignee === 'me' || subUserId === 'will';
      }
      return subAssignee === targetLower || subUserId === targetLower;
    });

    if (subscriptions.length === 0) {
      console.log(`[Push] No push subscriptions found in database for assignee: ${assignee || 'all'}.`);
      return;
    }

    const message = {
      data: JSON.stringify({ title, body, url }),
      options: { ttl: 60 * 60 }
    };

    await dispatchPushNotifications(env, client, subscriptions, message);
  } catch (err) {
    console.error('[Push] Error in sendPushNotification:', err);
  }
}

export async function sendBudgetTransactionsNotification(env, client, { userId, count, transactions = [] }) {
  try {
    if (!userId || !count || count <= 0) return;

    const targetUser = String(userId).trim().toLowerCase();
    const subscriptions = await getPushSubscriptions(client, sub => {
      const subUser = String(sub.user_id || '').trim().toLowerCase();
      const isUserMatch = subUser === targetUser || 
                          ((targetUser === 'will' || targetUser === 'me') && (subUser === 'will' || subUser === 'me'));
      if (!isUserMatch) return false;

      const budget = sub.settings?.budget;
      return budget?.enabled === true && budget?.notify_new_transactions !== false;
    });

    if (subscriptions.length === 0) {
      console.log(`[Push] No active budget push subscriptions for user ${userId}.`);
      return;
    }

    const title = count === 1 ? '1 New Transaction' : `${count} New Transactions`;

    let bodyText = '';
    if (Array.isArray(transactions) && transactions.length > 0) {
      const lines = transactions.map(tx => {
        const amt = Math.abs(parseFloat(tx.amount || 0)).toFixed(2);
        const name = tx.name || tx.description || 'Transaction';
        return `$${amt} ${name}`;
      });

      if (count <= 3) {
        bodyText = lines.join('\n');
      } else {
        const preview = lines.slice(0, 3).join('\n');
        bodyText = `${preview}\n...and ${count - 3} more`;
      }
    } else {
      bodyText = `${count} new transaction${count === 1 ? '' : 's'} need reviewing`;
    }

    const message = {
      data: JSON.stringify({
        title,
        body: bodyText,
        url: '/budget'
      }),
      options: { ttl: 60 * 60 * 24 } // 24 hour TTL
    };

    await dispatchPushNotifications(env, client, subscriptions, message);
  } catch (err) {
    console.error('[Push] Error in sendBudgetTransactionsNotification:', err);
  }
}

export async function sendFortniteMatchNotification(env, client, { title, body, url = '/journal' }) {
  try {
    const subscriptions = await getPushSubscriptions(
      client,
      sub => sub.settings?.fortnite?.enabled === true
    );

    if (subscriptions.length === 0) {
      console.log('[Push] No active push subscriptions with Fortnite notifications enabled.');
      return;
    }

    const message = {
      data: JSON.stringify({ title, body, url }),
      options: { ttl: 60 * 60 * 4 } // 4 hours TTL
    };

    await dispatchPushNotifications(env, client, subscriptions, message);
  } catch (err) {
    console.error('[Push] Error in sendFortniteMatchNotification:', err);
  }
}

export async function sendStremioWatchNotification(env, client, { title, body, url = '/journal' }) {
  try {
    const subscriptions = await getPushSubscriptions(
      client,
      sub => sub.settings?.stremio?.enabled === true
    );

    if (subscriptions.length === 0) {
      console.log('[Push] No active push subscriptions with Stremio notifications enabled.');
      return;
    }

    const message = {
      data: JSON.stringify({ title, body, url }),
      options: { ttl: 60 * 60 * 4 } // 4 hours TTL
    };

    await dispatchPushNotifications(env, client, subscriptions, message);
  } catch (err) {
    console.error('[Push] Error in sendStremioWatchNotification:', err);
  }
}

export async function sendSteamNotification(env, client, { title, body, url = '/journal' }) {
  try {
    const subscriptions = await getPushSubscriptions(
      client,
      sub => sub.settings?.steam?.enabled === true || sub.settings?.steam === undefined
    );

    if (subscriptions.length === 0) {
      console.log('[Push] No active push subscriptions for Steam notifications.');
      return;
    }

    const message = {
      data: JSON.stringify({ title, body, url }),
      options: { ttl: 60 * 60 * 4 }
    };

    await dispatchPushNotifications(env, client, subscriptions, message);
  } catch (err) {
    console.error('[Push] Error in sendSteamNotification:', err);
  }
}

export async function sendNintendoNotification(env, client, { title, body, url = '/journal' }) {
  try {
    const subscriptions = await getPushSubscriptions(
      client,
      sub => sub.settings?.nintendo?.enabled === true
    );

    if (subscriptions.length === 0) {
      console.log('[Push] No active push subscriptions for Nintendo notifications.');
      return;
    }

    const message = {
      data: JSON.stringify({ title, body, url }),
      options: { ttl: 60 * 60 * 4 }
    };

    await dispatchPushNotifications(env, client, subscriptions, message);
  } catch (err) {
    console.error('[Push] Error in sendNintendoNotification:', err);
  }
}

export async function sendWorkerErrorNotification(env, client, workerName, error) {
  try {
    const errorMessage = error?.stack || error?.message || String(error);
    console.error(`[${workerName}] Sending worker error push notification...`, errorMessage);

    const subscriptions = await getPushSubscriptions(
      client,
      sub => sub.settings?.system?.worker_errors === true
    );
    if (subscriptions.length === 0) return;

    const message = {
      data: JSON.stringify({
        title: `⚠️ ${workerName} Error`,
        body: errorMessage.length > 200 ? `${errorMessage.substring(0, 197)}...` : errorMessage,
        url: '/control'
      }),
      options: { ttl: 60 * 60 * 24 }
    };

    await dispatchPushNotifications(env, client, subscriptions, message);
  } catch (pushErr) {
    console.error(`[Push] Failed to send worker error alert for ${workerName}:`, pushErr);
  }
}

