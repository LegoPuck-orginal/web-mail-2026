/**
 * NeoMail Service Worker — basic offline shell.
 * Strategy:
 *   - GET /api/* and /auth/*: network-only (live data, never cache).
 *   - Other GET (HTML/CSS/JS/icons): network-first with cache fallback.
 *   - Non-GET: pass through to network.
 */
const CACHE = 'neomail-shell-v2';
const SHELL = [
  '/',
  '/index.html',
  '/css/theme.css',
  '/css/layout.css',
  '/css/components.css',
  '/js/icons.js',
  '/js/api.js',
  '/js/app.js',
  '/js/components/toast.js',
  '/js/components/modal.js',
  '/js/components/contextmenu.js',
  '/manifest.webmanifest'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))
  )));
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return;

  e.respondWith((async () => {
    try {
      const fresh = await fetch(req);
      if (fresh && fresh.ok) {
        const copy = fresh.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return fresh;
    } catch (err) {
      const cached = await caches.match(req);
      if (cached) return cached;
      if (req.mode === 'navigate') {
        return caches.match('/index.html');
      }
      throw err;
    }
  })());
});
