const CACHE = 'ledger-shell-v38';
const shell = ['./index.html', './style.css', './app.mjs', './lock.mjs', './passkey.mjs', './ui.mjs', './model.mjs', './store.mjs', './drive.mjs', './investments.mjs',
  './manifest.webmanifest', './icons/ledger.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/maskable-512.png'];
const absolute = path => new URL(path, self.registration.scope).href;
const paths = new Set(shell.map(absolute));
const index = absolute('./index.html');
const entryPaths = new Set([absolute('./'), index].map(url => new URL(url).pathname));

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
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Open the installed shell immediately, even when the network is slow to report a failure.
  // The worker installation updates this HTML and its assets together.
  const isEntry = request.mode === 'navigate' && entryPaths.has(url.pathname);
  if (isEntry || paths.has(request.url)) {
    event.respondWith((async () => {
      const cached = await caches.match(isEntry ? index : request, { cacheName: CACHE });
      return cached ?? fetch(request);
    })());
  }
});
