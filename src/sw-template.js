/* WaveMentor service worker. The precache list and version are filled in at build time (vite.config.ts). */
const VERSION = '__VERSION__';
const SHELL = `wm-shell-${VERSION}`;
const DATA = 'wm-data-v1';
const PRECACHE = __PRECACHE__;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith('wm-shell-') && k !== SHELL).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Page loads: try the network, fall back to the cached app shell when offline.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('/index.html', { ignoreVary: true })));
    return;
  }
  // Hashed code and styles never change: cache first.
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(req, { ignoreVary: true }).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  // Heart models, real ECGs and the rhythm bank: keep what the student has opened, refresh in the background.
  if (/^\/(models|ptbxl|chapman|icons)\//.test(url.pathname)) {
    e.respondWith(caches.open(DATA).then(c => c.match(req, { ignoreVary: true }).then(hit => {
      const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; });
      if (hit) { net.catch(() => {}); return hit; }
      return net;
    })));
  }
});
