import { buildPushPayload } from '@block65/webcrypto-web-push';

export async function sendPendingTasksReminders(env, client, localNow) {
  try {
    const year = localNow.getUTCFullYear();
    const month = String(localNow.getUTCMonth() + 1).padStart(2, '0');
    const day = String(localNow.getUTCDate()).padStart(2, '0');
    const todayLocalDateStr = `${year}-${month}-${day}`;

    const incompleteRes = await client.query(`
      SELECT COUNT(*) FROM todos 
      WHERE due_date <= $1 AND completed_at IS NULL
    `, [todayLocalDateStr]);

    const count = parseInt(incompleteRes.rows[0].count, 10);
    console.log(`Found ${count} incomplete task(s) due today (${todayLocalDateStr}).`);

    if (count === 0) {
      return;
    }

    console.log('Fetching push subscriptions...');
    const subsRes = await client.query('SELECT * FROM push_subscriptions');
    console.log(`Found ${subsRes.rows.length} push subscription(s).`);

    if (subsRes.rows.length === 0) {
      return;
    }

    const vapid = {
      subject: env.VAPID_SUBJECT || 'mailto:will@example.com',
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY
    };

    const message = {
      data: JSON.stringify({
        title: 'Pending Tasks Reminder',
        body: `You have ${count} pending or overdue task${count > 1 ? 's' : ''} that ${count > 1 ? 'are' : 'is'} not done yet!`,
        url: '/todo'
      }),
      options: {
        ttl: 60 * 60 * 4 // 4 hours TTL
      }
    };

    for (const row of subsRes.rows) {
      try {
        const subscription = {
          endpoint: row.endpoint,
          keys: {
            p256dh: row.keys_p256dh,
            auth: row.keys_auth
          }
        };

        const payload = await buildPushPayload(message, subscription, vapid);
        const res = await fetch(subscription.endpoint, payload);
        console.log(`Sent push to ${row.endpoint.substring(0, 40)}... - Status: ${res.status}`);
        if (res.status === 410 || res.status === 404) {
          console.log(`Deleting invalid subscription: ${row.endpoint.substring(0, 40)}...`);
          await client.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [row.endpoint]);
        }
      } catch (err) {
        console.error(`Failed to send push to ${row.endpoint.substring(0, 40)}...:`, err.message);
      }
    }
  } catch (pushErr) {
    console.error('Error sending push notifications:', pushErr);
  }
}
