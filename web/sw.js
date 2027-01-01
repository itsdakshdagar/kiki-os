// Lets the app open without a connection. Always tries the network first, so updates arrive straight away. Never touches /api.
const CACHE = 'kiki-1.0';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/app/', '/css/base.css', '/css/app.css', '/js/app.js', '/js/world.js', '/js/land.js', '/playbook.json']))); });
self.addEventListener('activate', (e) => e.waitUntil(Promise.all([self.clients.claim(), caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== 'kiki-voices').map((k) => caches.delete(k))))])));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(u.pathname, copy))); } return r; }).catch(async () => (await caches.match(u.pathname)) || Response.error()));
});
