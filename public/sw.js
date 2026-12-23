/*
 * Grohub POS service worker — makes the till app open and run with no internet.
 * Strategy:
 *   - app shell / navigation: network-first, fall back to cached index.html (SPA)
 *   - static assets (/assets/*, icons, fonts files): stale-while-revalidate
 *   - Supabase and every other cross-origin call: pass straight to the network
 *     (never cached — data must be live or fail so the app queues it)
 *
 * Bump CACHE when the app ships so old bundles are cleared.
 */
const CACHE = "grohub-pos-v4";
const SHELL = ["/", "/index.html", "/favicon.svg", "/manifest.webmanifest"];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // Only handle our own origin. Supabase, Google Fonts CSS, etc. go to network.
  if (url.origin !== self.location.origin) return;

  // SPA navigations: try network, fall back to the cached shell when offline.
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          caches.open(CACHE).then((c) => c.put("/index.html", res.clone())).catch(() => {});
          return res;
        })
        .catch(() => caches.match("/index.html").then((r) => r || caches.match("/"))),
    );
    return;
  }

  // Static assets: serve cache immediately, refresh in the background.
  e.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200) caches.open(CACHE).then((c) => c.put(req, res.clone())).catch(() => {});
          return res;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
