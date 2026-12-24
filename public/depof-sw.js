// Service worker de las apps (PWA) publicadas con depof: guarda una copia para abrirlas sin internet.
// Con ?cdn=1 (Depof Cloudflare → CDN) sirve imágenes, fuentes, CSS y JS desde la caché del
// dispositivo al instante y los actualiza en segundo plano (stale-while-revalidate).
const params = new URL(self.location.href).searchParams;
const CDN = params.get("cdn") === "1";
const PURGE = params.get("purge") || "0";
const CACHE = "depof-pwa-v1";
const CDN_CACHE = `depof-cdn-${PURGE}`;
const STATIC = /\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|css|js|mjs|mp3|mp4|webm|ogg|wav)(?:\?|$)/i;
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  // "Purgar caché": borra las copias CDN de versiones anteriores.
  for (const key of await caches.keys()) if (key.startsWith("depof-cdn-") && key !== CDN_CACHE) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener("message", (event) => {
  if (event.data === "depof-cdn-purge") event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("depof-cdn-")).map((k) => caches.delete(k)))));
});
const isStatic = (request) => ["image", "font", "style", "script", "audio", "video"].includes(request.destination) || STATIC.test(new URL(request.url).pathname);
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith("http")) return;
  if (CDN && request.mode !== "navigate" && !request.headers.has("range") && isStatic(request)) {
    event.respondWith((async () => {
      const cache = await caches.open(CDN_CACHE);
      const hit = await cache.match(request);
      const refresh = fetch(request).then((response) => {
        if (response.ok || response.type === "opaque") cache.put(request, response.clone()).catch(() => {});
        return response;
      });
      if (hit) { event.waitUntil(refresh.catch(() => {})); return hit; }
      return refresh.catch(async () => (await caches.match(request)) || Response.error());
    })());
    return;
  }
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(request, copy)); }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: request.mode === "navigate" });
        return cached || Response.error();
      }),
  );
});
