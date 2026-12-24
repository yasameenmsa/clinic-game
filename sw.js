const CACHE = 'clinic-game-v2';
// Relative to the service worker location so it also works under a sub-path
// such as GitHub Pages project sites (/clinic-game/).
const CORE = ['./', './index.html', './manifest.webmanifest', './icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(CORE.map((url) => new Request(url, { cache: 'reload' }))),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const stale = keys.filter((key) => key !== CACHE);
      await Promise.all(stale.map((key) => caches.delete(key)));
      await self.clients.claim();
      if (stale.length > 0) {
        // We just replaced an older cache (possibly with a stale index.html
        // pointing at deleted asset hashes). Reload open tabs once so they
        // pick up the fresh build instead of staying on a blank screen.
        const clients = await self.clients.matchAll({ type: 'window' });
        await Promise.all(
          clients.map((client) => client.navigate(client.url).catch(() => undefined)),
        );
      }
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) {
    return;
  }
  const url = new URL(request.url);

  // Let the browser handle media range requests directly.
  if (url.pathname.endsWith('.mp4')) {
    return;
  }

  // Network-first for navigations so a new deploy is picked up immediately;
  // fall back to the cached shell when offline.
  if (request.mode === 'navigate' || url.pathname.endsWith('/index.html')) {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => {
              cache.put('./index.html', copy.clone());
              cache.put('./', copy);
            });
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE);
          return (await cache.match('./index.html')) ?? (await cache.match('./')) ?? Response.error();
        }),
    );
    return;
  }

  // Hashed build assets are immutable: cache-first, fetch and cache on miss.
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ??
        fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => new Response('', { status: 504 })),
    ),
  );
});
