// Velas: guarda la cáscara de la app para que abra sin red. Siempre intenta la red primero, así
// una versión nueva se ve al recargar; los datos (Binance y /api/) no pasan por aquí.
const CACHE = 'velas-v3';
const SHELL = ['./', 'app.js', 'i18n.js', 'indicators.js', 'vendor/lightweight-charts.standalone.production.js', 'manifest.webmanifest', 'icons/icon-192.png'];
// La cáscara se guarda al instalar: así abre sin red desde la primera visita y no desde la segunda.
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).catch(() => {}));
});
// Solo se borran las cachés viejas de Velas: el dominio las comparte con otros sitios.
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('velas-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()),
));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Los instaladores (/descargas/) tampoco: pesan decenas de MB y no son parte de la app.
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/') || url.pathname.includes('/descargas/')) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || Response.error())),
  );
});
