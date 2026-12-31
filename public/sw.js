// Keeps the last copy of the page so Gatefold opens without a connection. It never touches Spotify, lyrics or music.
const CACHE = 'gatefold-page';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  // Stored under one plain address, so nothing from a sign-in address is ever kept.
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(self.registration.scope, copy))); }
    return r;
  }).catch(async () => (await caches.match(self.registration.scope)) ?? Response.error()));
});
