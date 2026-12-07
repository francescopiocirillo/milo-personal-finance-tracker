const CACHE = 'ledger-shell-v14';
const shell = ['./index.html', './style.css', './app.mjs', './ui.mjs', './model.mjs', './store.mjs', './drive.mjs', './investments.mjs',
  './manifest.webmanifest', './icons/ledger.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/maskable-512.png'];
const absolute = path => new URL(path, self.registration.scope).href;
const paths = new Set(shell.map(absolute));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(async cache => {
    await cache.addAll(shell.map(path => new Request(absolute(path), { cache: 'reload' })));
  }));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('ledger-shell-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try { return await fetch(request); }
      catch { return (await caches.match(absolute('./index.html'), { cacheName: CACHE })) ?? Response.error(); }
    })());
  } else if (paths.has(request.url)) {
    event.respondWith((async () => (await caches.match(request, { cacheName: CACHE })) ?? fetch(request))());
  }
});
