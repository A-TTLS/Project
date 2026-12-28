/* CalorieSnap Service Worker — Handles real background Web Push notifications
   even when the browser tab or installed PWA is completely closed. */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'CalorieSnap Reminder',
    body: "Gentle reminder to log your meal and water intake today 💧",
    tag: 'caloriesnap-reminder',
    url: '/',
    slotId: 'meal',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const options = {
    body: payload.body,
    icon: '/assets/72efe.png',
    badge: '/assets/72efe.png',
    tag: payload.tag || `caloriesnap-${payload.slotId || 'reminder'}`,
    renotify: true,
    vibrate: [120, 60, 120],
    data: {
      url: payload.url || '/',
      slotId: payload.slotId || 'meal',
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
