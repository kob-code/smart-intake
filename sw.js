// Service worker מינימלי: מאפשר התקנה, ושומר את מעטפת האפליקציה לפתיחה מהירה.
// בקשות ל-Firebase ול-Google לא נשמרות במטמון, כדי שהכניסה תמיד תהיה עדכנית.
const CACHE = "smart-intake-v18";
const SHELL = ["./", "index.html", "app.js", "flow.js", "events.js", "admin.js", "catalog.js", "questions.js", "qui.js", "specs.js", "views.js", "firebase-config.js", "manifest.webmanifest", "icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) =>
    // cache:"reload" עוקף את מטמון ה-HTTP, כדי שהמעטפת תמיד תהיה הגרסה העדכנית
    Promise.all(SHELL.map((u) => fetch(new Request(u, { cache: "reload" })).then((r) => r.ok && c.put(u, r)).catch(() => {})))));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  // רשת קודם, ואם אין חיבור אז המטמון
  event.respondWith(
    fetch(req, { cache: "no-cache" })
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("./")))
  );
});
