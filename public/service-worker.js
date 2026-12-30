const BASE_PATH = '/personal-finance/';
const CACHE_PREFIX = 'pfn-pwa-';
const CACHE_NAME = `${CACHE_PREFIX}v24`;

const APP_SHELL = [
  BASE_PATH,
  `${BASE_PATH}index.html`,
  `${BASE_PATH}manifest.webmanifest?v=5`,
  `${BASE_PATH}icons/icon-192-v5.png`,
  `${BASE_PATH}icons/icon-512-v5.png`,
  `${BASE_PATH}transactions`,
  `${BASE_PATH}finance`,
  `${BASE_PATH}life-notes`,
  `${BASE_PATH}categories`,
  `${BASE_PATH}transaction-descriptions`,
  `${BASE_PATH}liabilities`,
  `${BASE_PATH}investments`,
  `${BASE_PATH}savings`,
  `${BASE_PATH}emergency-fund`,
  `${BASE_PATH}notes`,
  `${BASE_PATH}note-categories`,
  `${BASE_PATH}agile`,
  `${BASE_PATH}settings`,
  `${BASE_PATH}backup`,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        APP_SHELL.map(async (url) => {
          try {
            const response = await fetch(url, { cache: 'reload' });
            if (response.ok) {
              await cache.put(url, response);
            }
          } catch {
            // Skip individual URL failures so SW installation still succeeds.
          }
        }),
      );
    }),
  );

  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(async (keys) => {
      await Promise.all(
        keys
          .filter(
            (key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME,
          )
          .map((key) => caches.delete(key)),
      );

      await self.clients.claim();
    }),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;

  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) {
    return;
  }

  if (!url.pathname.startsWith(BASE_PATH)) {
    return;
  }

  // Never cache the service worker script itself so updates apply promptly.
  if (url.pathname === `${BASE_PATH}service-worker.js`) {
    return;
  }

  // Navigation requests: Network-first (bypassing browser HTTP cache) with offline fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const cached =
            (await cache.match(request, { ignoreSearch: true })) ||
            (await cache.match(BASE_PATH)) ||
            (await cache.match(`${BASE_PATH}index.html`));

          if (cached) {
            return cached;
          }

          return new Response(
            'ไม่สามารถเชื่อมต่อได้ กรุณาเปิดแอปขณะออนไลน์อย่างน้อยหนึ่งครั้ง',
            {
              status: 503,
              headers: {
                'Content-Type': 'text/plain; charset=utf-8',
              },
            },
          );
        }),
    );

    return;
  }

  // Hashed Expo JS/CSS bundles, assets, and icons: Cache-first for instant offline loads.
  const isImmutableAsset =
    url.pathname.startsWith(`${BASE_PATH}_expo/static/`) ||
    url.pathname.startsWith(`${BASE_PATH}assets/`) ||
    url.pathname.startsWith(`${BASE_PATH}icons/`);

  if (isImmutableAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) {
          return cached;
        }

        try {
          const response = await fetch(request);
          if (response.ok) {
            await cache.put(request, response.clone());
          }
          return response;
        } catch {
          return new Response('', { status: 503 });
        }
      }),
    );

    return;
  }

  // Always fetch fresh manifest when online so PWA icons and metadata update immediately.
  if (url.pathname === `${BASE_PATH}manifest.webmanifest`) {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const cached = await cache.match(request, { ignoreSearch: true });
          return cached || new Response('', { status: 503 });
        }),
    );
    return;
  }

  // Other same-origin resources: Stale-While-Revalidate.
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);

      const networkPromise = fetch(request)
        .then(async (response) => {
          if (response.ok) {
            await cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      const networkResponse = await networkPromise;
      return networkResponse || new Response('', { status: 503 });
    }),
  );
});
