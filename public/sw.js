self.addEventListener('push', function(event) {
  if (event.data) {
    let data = {};
    try {
      data = event.data.json();
    } catch (e) {
      data = { title: 'CampusDex Notification', body: event.data.text() };
    }

    const options = {
      body: data.body || '',
      icon: data.icon || '/icon-512x512.png',
      badge: '/icon-192x192.png',
      vibrate: [100, 50, 100],
      // Unique per push: a shared tag makes each notification replace the last,
      // so a burst of announcements would leave only one on the lock screen.
      tag: data.tag || 'campusdex-' + Date.now(),
      renotify: true,
      data: {
        dateOfArrival: Date.now(),
        url: data.url || '/'
      }
    };

    event.waitUntil(
      self.registration.showNotification(data.title || 'CampusDex', options)
    );
  }
});

self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  const targetUrl = new URL(event.notification.data?.url || '/', self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if ('navigate' in client) {
            client.navigate(targetUrl);
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
