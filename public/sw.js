// TinyDeck Service Worker
// Replaced at build time (vite.config.ts) so every deploy gets a fresh cache name.
const CACHE_VERSION = '__SW_BUILD_ID__';
const CACHE = `tinydeck-${CACHE_VERSION}`;
const SHELL = ['/', '/manifest.json'];

const STATIC_ASSET_EXTENSIONS = [
  '.js',
  '.css',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.svg',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.ico',
];

function isStaticAsset(url) {
  return STATIC_ASSET_EXTENSIONS.some((ext) => url.pathname.endsWith(ext));
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() =>
        self.clients.matchAll().then((clients) => {
          clients.forEach((client) => {
            client.postMessage({ type: 'UPDATE_AVAILABLE', version: CACHE_VERSION });
          });
        })
      )
      .catch(() => {})
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never intercept API/proxy requests or cross-origin requests (e.g. Supabase, Google Sheets)
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Navigation requests (HTML): network-first, fall back to cached '/' offline
  if (req.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
    e.respondWith(
      fetch(req).catch(() => caches.match('/') || caches.match('/index.html'))
    );
    return;
  }

  // Static assets (hashed JS/CSS/media): cache-first within this build's cache
  if (isStaticAsset(url)) {
    e.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req)
            .then((res) => {
              if (res.ok) {
                const copy = res.clone();
                caches.open(CACHE).then((c) => c.put(req, copy));
              }
              return res;
            })
            .catch(() => cached)
      )
    );
    return;
  }

  // Everything else (manifest, etc.): network-first with cache fallback
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'checkVersion' && e.ports && e.ports[0]) {
    e.ports[0].postMessage({ version: CACHE_VERSION });
  }
  if (e.data && e.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
```[cite: 22]

One quick check: paste `vite.config.ts` if you want me to verify that `__SW_BUILD_ID__` is actually being replaced during `npm run build`[cite: 10, 22]—if it isn't replaced, every build would share the same `CACHE` name and hold onto old JS files!
