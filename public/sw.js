/* Tessera service worker — offline-first Grey Harbor shell.
   Cache-first for same-origin GETs; app shell, JS/CSS bundles, the sql.js
   WASM, and icons are cached on first load and served offline after.
   Bump CACHE_VERSION when the shell contract changes. */
const CACHE_VERSION = 'tessera-v7';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './sql-wasm.wasm',
  './pwa-192x192.png',
  './pwa-512x512.png',
  './favicon.ico',
  './brand/splash-horizontal.webp',
  './brand/splash-vertical.webp',
  './brand/icon-256.png',
  './brand/logo.webp',
  './brand/logo-512.webp',
  // Real CC0 sound effects (Kenney Interface Sounds 1.0 — see sfx/CREDITS.md)
  './sfx/drop_003.wav',
  './sfx/switch_002.wav',
  // Self-hosted fonts (SIL OFL 1.1, see fonts/OFL-*.txt)
  './fonts/fonts.css',
  './fonts/bricolage-grotesque-latin.woff2',
  './fonts/bricolage-grotesque-latin-ext.woff2',
  './fonts/plus-jakarta-sans-latin.woff2',
  './fonts/plus-jakarta-sans-latin-ext.woff2',
  './fonts/jetbrains-mono-latin.woff2',
  './fonts/jetbrains-mono-latin-ext.woff2',
  // Geo sandbox assets (textures + HDRI, CC0 — see textures/CREDITS.md)
  './env/harbor_sky_1k.hdr',
  './textures/wood_diff.jpg',
  './textures/wood_nor.jpg',
  './textures/wood_bump.jpg',
  './textures/wood_rough.jpg',
  './textures/stone_diff.jpg',
  './textures/stone_nor.jpg',
  './textures/stone_bump.jpg',
  './textures/stone_rough.jpg',
  './textures/steel_diff.jpg',
  './textures/steel_nor.jpg',
  './textures/steel_bump.jpg',
  './textures/steel_rough.jpg',
  './textures/rubber_diff.jpg',
  './textures/rubber_nor.jpg',
  './textures/rubber_bump.jpg',
  './textures/rubber_rough.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // never proxy third parties

  // Navigations / index.html are network-first: a stale cached shell
  // points at hashed chunks that no longer exist after a rebuild, which
  // broke Blast entry in a long-lived preview tab (2026-12-28). Hashed
  // assets stay stale-while-revalidate below.
  if (request.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/sw.js')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((c) => c || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached || (request.mode === 'navigate' ? caches.match('./index.html') : Response.error()));
      // Stale-while-revalidate: instant offline, fresh when online.
      return cached || network;
    })
  );
});
