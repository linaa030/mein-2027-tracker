// Macht die App offline nutzbar. Bei jeder Änderung an einer Datei VERSION erhöhen.
const VERSION = 'tracker-2027-v40';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'core.js', 'colors.js', 'store.js', 'book.js', 'icons.js', 'nunito.woff2', 'fredoka.woff2', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => Promise.all(FILES.map(async (f) => {
  // Eigene Adresse je Version: So kann kein Zwischenspeicher unterwegs noch alte Dateien liefern.
  const r = await fetch(`${f}?v=${VERSION}`, { cache: 'reload' });
  if (!r.ok) throw new Error(f);
  await c.put(f, r);
}))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('tracker-2027-') && n !== VERSION).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
