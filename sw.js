/* ASAX CLOUD - IMEI Management Suite service worker
 * Bump VERSION whenever you deploy new files so users get the update. */
const VERSION = 'v1';
const SHELL_CACHE = 'asax-shell-' + VERSION;
const RUNTIME_CACHE = 'asax-runtime-' + VERSION;

const SHELL = [
  './',
  './index.html',
  './offline.html',
  './manifest.webmanifest',
  './styles/app.css?v=4',
  './scripts/config.js?v=4',
  './scripts/asax-auth.js?v=6',
  './scripts/app.js',
  './scripts/link-manager.js?v=4',
  './scripts/report-viewer.js?v=4',
  './scripts/pwa.js',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

/* Never cache: backend API, sign-in, AI calls */
const NETWORK_ONLY_HOSTS = [
  'script.google.com',
  'script.googleusercontent.com',
  'accounts.asax.co.ke',
  'generativelanguage.googleapis.com'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(cache =>
      // add one by one so a single missing file does not break the install
      Promise.all(SHELL.map(url => cache.add(url).catch(() => {})))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(k => k.startsWith('asax-') && k !== SHELL_CACHE && k !== RUNTIME_CACHE)
        .map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (NETWORK_ONLY_HOSTS.includes(url.hostname)) return;   // let the browser handle it
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Page loads (also ?share=ID links): network first, fall back to cached shell, then offline page
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(SHELL_CACHE).then(c => c.put('./index.html', copy));
        return res;
      }).catch(async () =>
        (await caches.match('./index.html', { ignoreSearch: true })) ||
        (await caches.match('./offline.html'))
      )
    );
    return;
  }

  // Same-origin files: network first so deployments show up, cache as fallback
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(SHELL_CACHE).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // CDN libraries, fonts, icons: cache first, refresh in background
  event.respondWith(
    caches.match(req).then(hit => {
      const refresh = fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(RUNTIME_CACHE).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || refresh;
    })
  );
});
