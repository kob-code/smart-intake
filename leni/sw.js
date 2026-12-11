// Service Worker של לני: מגיש מהמטמון מיד (טעינה מהירה) ומעדכן ברקע מהרשת.
const CACHE = "leni-v15";
// הכתובת הישנה (/leni/ באתר של אפיון בקליק): מסירים את עצמנו ושולחים לכתובת החדשה.
const OLD = self.location.pathname.indexOf("/leni/") === 0;
if (OLD) {
  self.addEventListener("install", () => self.skipWaiting());
  self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k))))
    .then(() => self.registration.unregister()).then(() => self.clients.matchAll({ type: "window" }))
    .then((cs) => cs.forEach((c) => c.navigate("https://leni-anglit.web.app/")))));
}
const SHELL = ["./", "index.html", "config.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
if (!OLD) self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => fetch(new Request(u, { cache: "reload" })).then((r) => r.ok && c.put(u, r)).catch(() => {})))));
  self.skipWaiting();
});
if (!OLD) self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("leni-") && k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
if (!OLD) self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || !req.url.startsWith(self.registration.scope)) return;
  // הדף עצמו: קודם רשת (עד 2.5 שניות) כדי שעדכונים יופיעו מיד, ואם אין רשת – מהמטמון.
  if (req.mode === "navigate") {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const net = fetch(req, { cache: "no-cache" }).then((res) => { if (res.ok) c.put("./", res.clone()); return res; });
      const slow = new Promise((r) => setTimeout(() => r(null), 2500));
      const first = await Promise.race([net.catch(() => null), slow]);
      if (first) return first;
      const hit = await c.match("./", { ignoreSearch: true });
      return hit || net;
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const key = req;
    const hit = await c.match(key, { ignoreSearch: true });
    const net = fetch(req, { cache: "no-cache" }).then((res) => { if (res.ok) c.put(key, res.clone()); return res; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net.catch(() => c.match("./"));
  }));
});
