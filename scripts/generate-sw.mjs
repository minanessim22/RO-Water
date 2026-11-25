import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export function generateServiceWorker() {
  const distDir = path.resolve('dist');
  const manifestPath = path.join(distDir, '.vite/manifest.json');
  
  if (!fs.existsSync(manifestPath)) {
    console.warn('[SW Generator] Manifest not found at', manifestPath);
    return;
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
  const precacheFiles = new Set([
    '/',
    '/index.html',
    '/manifest.webmanifest',
    '/icon-192.png',
    '/icon-512.png',
    // Self-hosted fonts: the PWA must render offline without any CDN request.
    '/fonts/inter-latin.woff2',
    '/fonts/cairo-arabic.woff2',
    '/fonts/cairo-latin.woff2',
  ]);

  for (const item of Object.values(manifest)) {
    if (item.file) precacheFiles.add('/' + item.file);
    if (item.css) item.css.forEach(c => precacheFiles.add('/' + c));
    if (item.assets) item.assets.forEach(a => precacheFiles.add('/' + a));
  }

  const fileList = Array.from(precacheFiles);
  const sortedPrecache = Array.from(fileList).sort();
  const hash = crypto.createHash('sha256')
    .update(JSON.stringify(sortedPrecache))
    .digest('hex')
    .slice(0, 12);
  const cacheName = `plantlog-v34-${hash}`;

  const swContent = `/* Panorama Factory Station — Shift Log · service worker (auto-generated from Vite manifest) */
const CACHE_NAME = "${cacheName}";
const PRECACHE = ${JSON.stringify(fileList, null, 2)};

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
  if (u.origin !== location.origin) return; // never intercept Supabase or CDN requests

  const isNavigation = r.mode === "navigate" || r.destination === "document";
  const isHashedAsset = u.pathname.startsWith("/assets/");

  // 1) Navigations: network-first, cached shell as the offline fallback.
  if (isNavigation) {
    e.respondWith(
      fetch(r)
        .then((res) => {
          if (res && res.status === 200) {
            const cp = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(r, cp));
          }
          return res;
        })
        .catch(() =>
          caches
            .match(r, { ignoreSearch: true })
            .then((m) => m || caches.match("/index.html") || caches.match("/"))
        )
    );
    return;
  }

  // 2) Hashed build assets are immutable: cache-first.
  if (isHashedAsset) {
    e.respondWith(
      caches.match(r).then((cached) => {
        if (cached) return cached;
        return fetch(r).then((res) => {
          if (res && res.status === 200) {
            const cp = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(r, cp));
          }
          return res;
        });
      })
    );
    return;
  }

  // 3) Everything else same-origin (manifest, icons, CNAME, updates): stale-while-revalidate.
  e.respondWith(
    caches.match(r, { ignoreSearch: true }).then((cached) => {
      const network = fetch(r)
        .then((res) => {
          if (res && res.status === 200) {
            const cp = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(r, cp));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
`;

  fs.writeFileSync(path.join(distDir, 'sw.js'), swContent);
  console.log(`[SW Generator] Generated dist/sw.js with ${fileList.length} precached assets into ${cacheName}`);
}

generateServiceWorker();
