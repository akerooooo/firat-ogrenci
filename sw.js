// Şablon: build.mjs bu dosyayı dist/sw.js olarak yazar ve sürüm ile varlık listesini doldurur.
const VERSION = '__VERSION__';
const ASSETS = /*__ASSETS__*/[];
const CACHE = `firat-${VERSION}`;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('firat-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function networkFirst(request, fallbackKey) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(fallbackKey || request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(fallbackKey || request);
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname.slice(new URL('./', self.location).pathname.length);
  if (request.mode === 'navigate' || path === '' || path === 'index.html') event.respondWith(networkFirst(request, new Request(new URL('index.html', self.location))));
  else if (path.startsWith('data/') && path.endsWith('.json')) event.respondWith(networkFirst(request));
  else if (path !== 'sw.js') event.respondWith(cacheFirst(request));
});
