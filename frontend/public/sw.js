const CACHE_NAME = 'wednesday-shell-v1';
const APP_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/logo.png'
];

// Install: pre-cache core shell immediately
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_ASSETS).catch(() => {}))
  );
});

// Activate: clean up old caches and claim open clients immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

// Fetch: Cache-first for static UI shell & Vite bundles, Network-only for API calls
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never cache backend API streams, health checks, or live tokens
  if (
    url.pathname.startsWith('/api/') ||
    url.hostname.includes('onrender.com') ||
    url.hostname.includes('googleapis.com')
  ) {
    return;
  }

  // Navigation requests (opening app icon): serve cached index.html instantly if network is slow
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match('/index.html').then((cachedPage) => {
        const networkFetch = fetch(request)
          .then((res) => {
            if (res && res.ok) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', clone));
            }
            return res;
          })
          .catch(() => cachedPage);

        return cachedPage || networkFetch;
      })
    );
    return;
  }

  // Static assets (JS bundles, CSS, fonts, icons): Cache-first with background refresh
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cachedAsset) => {
        if (cachedAsset) {
          // Silently update cache in background when network permits
          fetch(request)
            .then((res) => {
              if (res && res.ok) {
                caches.open(CACHE_NAME).then((cache) => cache.put(request, res.clone()));
              }
            })
            .catch(() => {});
          return cachedAsset;
        }

        return fetch(request).then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return res;
        });
      })
    );
  }
});
