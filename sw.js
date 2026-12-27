/* the shell opens without a connection; music always comes from the network */
const BOX = 'spotix-3', SHELL = ['./', 'index.html', 'style.css', 'catalog.js', 'data.js', 'tv.js', 'smart.js', 'extras.js', 'audio.js', 'look.js', 'stage.js', 'app.js', 'icon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(BOX).then(c => c.addAll(SHELL)).then(() => skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('spotix-') && n !== BOX).map(n => caches.delete(n)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(BOX).then(b => b.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
