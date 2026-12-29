// Offline support: the app shell is cached, but the network always wins,
// so a new deploy shows up right away. API calls are never cached.
const CACHE = "akhada-v18";
const SHELL = ["/", "/phone", "/static/style.css", "/static/theme.js", "/static/frame.html", "/static/frame.css", "/static/frame.js", "/static/frame-boot.js", "/static/icons.js", "/static/voicecard.js", "/static/app.js", "/static/demos.js", "/static/home.js",
  "/static/gym.js", "/static/tour.js", "/static/demo.js", "/static/coach-tips.js", "/static/coach-tips.json", "/static/coach-tips-i18n.json", "/static/coach3d.js",
  "/static/vendor/three/three.module.js", "/static/vendor/three/three.core.js", "/static/auth.js", "/static/spotter-core.js", "/static/spotter.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request).then((m) => m || caches.match("/")))
  );
});
