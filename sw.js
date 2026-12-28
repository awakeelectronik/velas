// Velas: guarda la cáscara de la app para que abra sin red. Siempre intenta la red primero, así
// una versión nueva se ve al recargar; los datos (Binance y /api/) no pasan por aquí.
const CACHE = 'velas-v4';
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
// Una página se guarda y se busca por su dirección sin lo que va tras el «?»: las apps de las tiendas
// abren ./?tienda=…, y con dos copias de la misma página, sin red salía la más vieja, con el app.js nuevo.
const keyOf = (req, url) => (req.mode === 'navigate' ? url.origin + url.pathname : req);
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Los instaladores (/descargas/) tampoco: pesan decenas de MB y no son parte de la app.
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/') || url.pathname.includes('/descargas/')) return;
  const key = keyOf(e.request, url);
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy)).catch(() => {})); }
      return res;
    }).catch(() => caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: true })).then((hit) => hit || Response.error())),
  );
});
