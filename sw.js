/* Panorama Factory Station — Shift Log · service worker (auto-generated from Vite manifest) */
const CACHE_NAME = "plantlog-v34-mwqghlhv";
const PRECACHE = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/assets/icon-192-CCHCalpI.png",
  "/assets/index-DaLv-r1U.js",
  "/assets/index-B6IY7nji.css",
  "/assets/manifest-BYsqPboY.webmanifest",
  "/assets/xlsx-5UHajvCp.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) =>
        Promise.all(
          ks
            .filter((k) => k !== CACHE_NAME) // Cleans up plantlog-v33 and any previous version
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return; // Never intercept Supabase or third-party requests

  e.respondWith(
    caches.match(r, { ignoreSearch: true }).then((cached) => {
      // Cache-first for hashed static assets, network-first for navigation
      if (cached && r.destination !== "document") {
        return cached;
      }
      return fetch(r)
        .then((res) => {
          if (res && res.status === 200) {
            const cp = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(r, cp));
          }
          return res;
        })
        .catch(() => cached || caches.match("/index.html") || caches.match("/"));
    })
  );
});
