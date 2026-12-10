// Service worker מינימלי: מאפשר התקנה, ושומר את מעטפת האפליקציה לפתיחה מהירה.
// בקשות ל-Firebase ול-Google לא נשמרות במטמון, כדי שהכניסה תמיד תהיה עדכנית.
const CACHE = "smart-intake-v36";
const SHELL = ["./", "index.html", "app.js", "flow.js", "events.js", "admin.js", "catalog.js", "questions.js", "qui.js", "specs.js", "views.js", "contacts.js", "firebase-config.js", "manifest.webmanifest", "icons/icon-192.png"];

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
  if (req.method !== "GET") return;
  // ספריות Firebase בגרסה קבועה: מהמטמון מיד, בלי לחכות לרשת
  if (url.hostname === "www.gstatic.com" && url.pathname.includes("/firebasejs/")) {
    event.respondWith(caches.open(CACHE).then((c) => c.match(req).then((hit) =>
      hit || fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }))));
    return;
  }
  if (url.origin !== self.location.origin) return;
  // לני (/leni/) היא אפליקציה נפרדת: לא נשמרת במטמון של אפיון בקליק
  if (url.pathname.startsWith("/leni/") || url.pathname === "/leni") return;
  // קבצי האפליקציה: מהמטמון מיד, ומתעדכנים ברקע (הגרסה החדשה נטענת בכניסה הבאה)
  event.respondWith(caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true }).then((hit) => {
    const net = fetch(req, { cache: "no-cache" }).then((res) => { if (res.ok) c.put(req, res.clone()); return res; });
    if (hit) { net.catch(() => {}); return hit; }
    return net.catch(() => c.match("./"));
  })));
});
