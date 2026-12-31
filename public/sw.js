/* VibeLink service worker - Web Push order alerts for admins.
   Registered site-wide from components/push/service-worker-register.tsx.
   Only handles push + notification clicks; no fetch caching, so it
   never serves stale pages. */

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = {};
  }

  const title = payload.title || "VibeLink";
  const url = payload.url || "/admin/orders";

  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "",
      icon: "/icon-192.jpg",
      badge: "/icon-192.jpg",
      tag: payload.tag || "vibelink",
      renotify: true,
      vibrate: [200, 100, 200],
      data: { url: url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/admin/orders";
  const target = new URL(url, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url === target && "focus" in client) {
            return client.focus();
          }
        }
        // Focus any open VibeLink window and take it to the target.
        for (const client of windowClients) {
          if ("focus" in client && "navigate" in client) {
            return client.focus().then(() => client.navigate(target));
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(target);
        }
        return undefined;
      })
  );
});
