/* Royal Casino — service worker : tout est mis en cache pour jouer hors connexion */
const CACHE = 'royal-casino-v1.0.0';
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest',
  'css/styles.css', 'css/games.css',
  'js/core.js', 'js/app.js',
  'js/games/blackjack.js', 'js/games/chicken.js', 'js/games/dice.js', 'js/games/roulette.js', 'js/games/slots.js',
  'js/games/coinflip.js', 'js/games/crash.js', 'js/games/mines.js', 'js/games/plinko.js',
  'fonts/bodoni-normal.woff2', 'fonts/bodoni-italic.woff2', 'fonts/figtree.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon.svg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok && new URL(e.request.url).origin === location.origin) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
