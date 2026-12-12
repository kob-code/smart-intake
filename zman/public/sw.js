// Service worker: מאפשר התקנה ופתיחה מהירה. תמיד מנסה קודם את הרשת, כדי שהגרסה תמיד עדכנית.
const CACHE = "zman-v4";
const SHELL = ["/", "/index.html", "/styles.css", "/app.js", "/data.js", "/fb.js", "/qr.js", "/book.html", "/book.js", "/manifest.webmanifest", "/icons/icon-192.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x))))); self.clients.claim(); });
self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/__/")) return;
  e.respondWith(fetch(req).then((res) => {
    if (res.ok && !url.search) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match(url.pathname.startsWith("/b/") ? "/book.html" : "/index.html"))));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => { const c = cs.find((x) => !new URL(x.url).pathname.startsWith("/b/")); return c ? c.focus() : self.clients.openWindow("/#cal"); }));
});
