import { useCallback, useState } from 'react';

export function useBrowserNotifications() {
  const isSupported = typeof window !== 'undefined' && 'Notification' in window;
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    isSupported ? window.Notification.permission : 'unsupported',
  );

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (!isSupported) return false;
    const result = await window.Notification.requestPermission();
    setPermission(result);
    return result === 'granted';
  }, [isSupported]);

  const showNotification = useCallback(
    (title: string, body: string) => {
      if (!isSupported) return;
      if (window.Notification.permission !== 'granted') return;
      if (document.visibilityState === 'visible') return;
      try {
        new window.Notification(title, { body });
      } catch {
        // Ignore browser notification errors in restricted contexts
      }
    },
    [isSupported],
  );

  return { isSupported, permission, requestPermission, showNotification };
}
