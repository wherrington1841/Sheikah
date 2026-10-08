// Service Worker for Push Notifications

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(clients.claim());
});

self.addEventListener('push', (event) => {
  let data = { title: 'Todo App', body: 'You have pending tasks!' };

  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data = { title: 'Todo App', body: event.data.text() };
    }
  }

  const options = {
    body: data.body,
    icon: '/icon-192.svg', // Fallback to PWA icon
    badge: '/icon-192.svg',
    vibrate: [100, 50, 100],
    data: {
      url: data.url || '/todo'
    }
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetUrl = event.notification.data?.url || '/todo';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If a window client is already open, navigate/focus it
      for (const client of clientList) {
        const url = new URL(client.url);
        if (url.pathname === targetUrl || url.pathname + url.search === targetUrl) {
          return client.focus();
        }
      }
      // Otherwise, open a new window
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

// Handle push subscription change/refresh when credentials expire or change on deployment
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        let newSub = event.newSubscription;
        if (!newSub) {
          // Re-subscribe if the browser didn't provide newSubscription
          const res = await fetch('/api/push-api', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'get-vapid-public-key', data: {} })
          });
          const keyData = await res.json();
          if (keyData?.publicKey) {
            const padding = '='.repeat((4 - keyData.publicKey.length % 4) % 4);
            const base64 = (keyData.publicKey + padding).replace(/\-/g, '+').replace(/_/g, '/');
            const rawData = atob(base64);
            const outputArray = new Uint8Array(rawData.length);
            for (let i = 0; i < rawData.length; ++i) {
              outputArray[i] = rawData.charCodeAt(i);
            }
            newSub = await self.registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: outputArray
            });
          }
        }

        if (newSub) {
          const subJson = newSub.toJSON();
          await fetch('/api/push-api', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'subscribe-push',
              data: {
                endpoint: subJson.endpoint,
                keys_p256dh: subJson.keys?.p256dh,
                keys_auth: subJson.keys?.auth
              }
            })
          });
        }
      } catch (err) {
        console.error('[SW] Error during pushsubscriptionchange:', err);
      }
    })()
  );
});
