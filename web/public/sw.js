// Shows notifications and opens the story behind one. It keeps no pages and touches no requests.
// The messages come from pipeline/notify/push.py.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let n = {};
  try {
    n = event.data.json().notification ?? {};
  } catch {
    // Something else arrived. A push must always show something, or the browser stops them.
  }
  event.waitUntil(
    self.registration.showNotification(n.title || "Goody", {
      body: n.body || "A story you follow has moved.",
      tag: n.tag,
      lang: "en",
      icon: "/icons/192.png",
      badge: "/icons/badge.png",
      data: { url: n.navigate || "/following" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Only ever a page of this site.
  const url = new URL(event.notification.data?.url ?? "/", self.location.origin);
  const page = new URL(url.pathname, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: "window" });
      if (!open) return self.clients.openWindow(page);
      await open.focus();
      return open.navigate(page).catch(() => self.clients.openWindow(page));
    })(),
  );
});
