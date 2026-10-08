// Helper utilities for managing Web Push subscriptions associated with users

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

const PUSH_STORAGE_KEY = 'sheikah_push_enabled';

/**
 * Checks and auto-re-establishes push notifications for the current user.
 * Called automatically when user logs in or loads the app, or manually when toggled.
 *
 * @param {string} userId - ID of current logged-in user
 * @param {boolean} forcePrompt - If true, will request permission and mark user intent as enabled.
 * @returns {Promise<{ success: boolean, subscribed: boolean, error?: string }>}
 */
export async function syncPushSubscription(userId, forcePrompt = false) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return { success: false, subscribed: false, error: 'Push not supported' };
  }

  // If forcePrompt is false (auto-sync on page load/deploy), only proceed if user previously enabled it
  const isEnabledLocally = localStorage.getItem(PUSH_STORAGE_KEY) === 'true';
  if (!forcePrompt && !isEnabledLocally) {
    return { success: true, subscribed: false };
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();

    // Check notification permission
    const currentPermission = Notification.permission;

    if (currentPermission !== 'granted') {
      if (!forcePrompt) {
        // Don't disturb user if permission isn't granted yet and forcePrompt is false
        return { success: true, subscribed: false };
      }
      const requested = await Notification.requestPermission();
      if (requested !== 'granted') {
        localStorage.setItem(PUSH_STORAGE_KEY, 'false');
        return { success: false, subscribed: false, error: 'Notification permission not granted' };
      }
    }

    // Mark intent as enabled
    localStorage.setItem(PUSH_STORAGE_KEY, 'true');

    // If permission is granted but subscription is missing (or invalidated on new deploy), create it
    if (!subscription) {
      const vapidRes = await fetch('/api/push-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'get-vapid-public-key', data: {} })
      });
      const vapidData = await vapidRes.json();
      if (!vapidRes.ok || !vapidData.publicKey) {
        return { success: false, subscribed: false, error: 'Could not fetch VAPID key' };
      }

      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidData.publicKey)
      });
    }

    // Now sync this subscription and user_id with the backend
    if (subscription) {
      const subJson = subscription.toJSON();
      const saveRes = await fetch('/api/push-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'subscribe-push',
          data: {
            endpoint: subJson.endpoint,
            keys_p256dh: subJson.keys?.p256dh,
            keys_auth: subJson.keys?.auth,
            user_id: userId || null
          }
        })
      });

      if (!saveRes.ok) {
        const errData = await saveRes.json().catch(() => ({}));
        return { success: false, subscribed: false, error: errData.error || 'Failed to save subscription' };
      }

      return { success: true, subscribed: true, subscription };
    }

    return { success: true, subscribed: false };
  } catch (err) {
    console.warn('[PushSync] Error syncing push subscription:', err);
    return { success: false, subscribed: false, error: err.message };
  }
}

/**
 * Unsubscribes from push notifications on device and removes record from backend.
 */
export async function unsubscribePush(userId = null) {
  // Clear intent flag
  localStorage.setItem(PUSH_STORAGE_KEY, 'false');

  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return { success: true };
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      const endpoint = subscription.endpoint;
      await subscription.unsubscribe();

      await fetch('/api/push-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'unsubscribe-push',
          data: { endpoint, user_id: userId }
        })
      });
    }
    return { success: true };
  } catch (err) {
    console.error('[PushSync] Error unsubscribing:', err);
    return { success: false, error: err.message };
  }
}
