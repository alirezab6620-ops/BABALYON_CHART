/* Babylon Chart PWA shell. Only the standalone application document and public icons/manifest are cached. */
const CACHE_PREFIX = 'babylon-chart-shell-';
const CACHE_VERSION = 'v1-20261128';
const CACHE = CACHE_PREFIX + CACHE_VERSION;
const APP_FILE = 'Babylon_Chart_Standalone_TEST.html';
const CORE_STATIC = ['./manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];
function isAppDocument(response) {
  if (!response || !response.ok || response.type !== 'basic' || response.redirected) return false;
  try {
    const u = new URL(response.url);
    return u.origin === self.location.origin && u.pathname.endsWith('/' + APP_FILE) &&
      String(response.headers.get('content-type') || '').toLowerCase().includes('text/html');
  } catch (_) { return false; }
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE_STATIC);
    // redirect:error avoids accidentally storing an OAuth/login page under the app-shell cache key.
    const shell = await fetch('./' + APP_FILE, { credentials: 'same-origin', redirect: 'error', cache: 'no-store' });
    if (!isAppDocument(shell)) throw new Error('App shell was not a verified same-origin HTML document');
    await cache.put('./' + APP_FILE, shell);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // API, auth, live prices, market data, and all dynamic resources remain network-only.
  const path = url.pathname;
  const isShellDoc = req.mode === 'navigate' && (path.endsWith('/' + APP_FILE) || path.endsWith('/'));
  const isStatic = /\/(manifest\.webmanifest|icons\/icon-(192|512)\.png)$/.test(path);
  if (!isShellDoc && !isStatic) return;
  if (isShellDoc) {
    event.respondWith(fetch(req).then(response => {
      if (isAppDocument(response)) caches.open(CACHE).then(c => c.put('./' + APP_FILE, response.clone()));
      return response; // auth/login redirects are returned, never cached or replaced with app content
    }).catch(async () => (await caches.match('./' + APP_FILE)) || Response.error()));
  } else {
    event.respondWith(caches.match(req).then(hit => hit || fetch(req)));
  }
});
