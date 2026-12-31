// Notificaciones «Activar notificaciones novedades» de Depof (segundo plano, también con Depof cerrado).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : "" }; }
  const title = typeof data.title === "string" && data.title ? data.title : "Novedades de Depof";
  event.waitUntil(self.registration.showNotification(title, {
    body: typeof data.body === "string" ? data.body : "",
    icon: "/favicon.ico",
    badge: "/favicon.ico",
    tag: typeof data.tag === "string" ? data.tag : "depof-novedad",
    data: { url: typeof data.url === "string" ? data.url : "/" },
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  let url = "/";
  try {
    const target = new URL(event.notification.data?.url || "/", self.location.origin);
    // Solo abre enlaces de Depof.
    if (target.origin === self.location.origin || target.hostname === "depof.lovable.app") url = target.href;
  } catch { /* enlace inválido */ }
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) if (client.url === url && "focus" in client) return client.focus();
    return self.clients.openWindow(url);
  })());
});
