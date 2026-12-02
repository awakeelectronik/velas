// Hasta diciembre de 2026 esta dirección sirvió la app, y su service worker quedó instalado en
// quien la abrió aquí. Este lo reemplaza: borra lo que tenía en caché, se da de baja y recarga las
// pestañas abiertas para que vean esta página. Lo que la app guardó (lista, dibujos) no se toca.
// La landing no registra ningún service worker.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
})()));
