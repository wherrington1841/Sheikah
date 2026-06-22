import { useEffect, useState, useRef } from 'react';

/**
 * A custom hook that manages the Screen Wake Lock API.
 * Returns:
 * - supported: whether the browser supports Screen Wake Lock.
 * - isEnabled: whether the user wants the wake lock active.
 * - toggleWakeLock: function to turn the wake lock on/off with success/failure alerts.
 * - isActive: whether the wake lock is currently active.
 * - errorMessage: any error message if acquiring the lock fails.
 */
export function useWakeLock() {
  const [supported] = useState(() => typeof navigator !== 'undefined' && 'wakeLock' in navigator);
  const [isEnabled, setIsEnabled] = useState(() => {
    if (typeof window === 'undefined') return false;
    const stored = localStorage.getItem('calendar_wake_lock_enabled');
    // Default to false (off) instead of true
    return stored === 'true';
  });
  const [isActive, setIsActive] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const wakeLockRef = useRef(null);

  // Keep localStorage in sync with user's preference
  useEffect(() => {
    localStorage.setItem('calendar_wake_lock_enabled', isEnabled);
  }, [isEnabled]);

  // Internal helper to request wake lock without alerting (used on mount/visibility changes)
  const requestWakeLockSilently = async () => {
    if (!supported || !isEnabled) return;
    if (wakeLockRef.current) return;

    try {
      const wl = await navigator.wakeLock.request('screen');
      wakeLockRef.current = wl;
      setIsActive(true);
      setErrorMessage(null);
      console.log('Screen Wake Lock acquired silently.');

      wl.addEventListener('release', () => {
        setIsActive(false);
        wakeLockRef.current = null;
      });
    } catch (err) {
      console.error(`Silent wake lock acquisition failed: ${err.message}`);
      setErrorMessage(err.message || 'Failed to acquire wake lock');
      setIsActive(false);
      wakeLockRef.current = null;
    }
  };

  // Manual toggle handler with user feedback alerts
  const toggleWakeLock = async () => {
    if (!supported) {
      alert('Screen Wake Lock is not supported on this browser or device.');
      return;
    }

    if (isEnabled) {
      // Turn Off
      setIsEnabled(false);
      if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch (err) {
          console.error('Error releasing wake lock:', err);
        }
        wakeLockRef.current = null;
        setIsActive(false);
      }
      alert('Keep Awake disabled. Your screen may now sleep.');
    } else {
      // Turn On
      setIsEnabled(true);
      try {
        const wl = await navigator.wakeLock.request('screen');
        wakeLockRef.current = wl;
        setIsActive(true);
        setErrorMessage(null);
        alert('Keep Awake active! Your screen will stay awake.');

        wl.addEventListener('release', () => {
          setIsActive(false);
          wakeLockRef.current = null;
        });
      } catch (err) {
        const msg = err.message || 'Unknown error';
        setErrorMessage(msg);
        setIsActive(false);
        wakeLockRef.current = null;
        // Revert setting if it failed
        setIsEnabled(false);
        alert(`Failed to activate Keep Awake: ${msg}`);
      }
    }
  };

  useEffect(() => {
    if (!supported) return;

    // Handle release if disabled
    if (!isEnabled && wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
      setIsActive(false);
    }

    // Attempt to acquire if enabled
    if (isEnabled) {
      requestWakeLockSilently();
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isEnabled) {
        requestWakeLockSilently();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [isEnabled, supported]);

  return {
    supported,
    isEnabled,
    toggleWakeLock,
    isActive,
    errorMessage
  };
}
