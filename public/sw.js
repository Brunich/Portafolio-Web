// Estante sin señal: primero la red y, si falla, lo último que se bajó.
// Sólo las páginas de /proyectos/inventario se guardan y se sirven de respaldo; el resto del sitio navega normal.
// No hay servidor de datos: esto sólo deja abrir la app; los movimientos viven en el teléfono.
const CACHE = 'estante-v1';
const mine = url => url.pathname.startsWith('/proyectos/inventario');
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
 const req = e.request, url = new URL(req.url);
 if (req.method !== 'GET' || url.origin !== location.origin) return;
 if (req.mode === 'navigate' && !mine(url)) return;
 e.respondWith(fetch(req).then(res => {
  if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
  return res;
 }).catch(async () => (await caches.match(req, { ignoreVary: true }))
  || (await caches.match(req, { ignoreSearch: true, ignoreVary: true }))
  || (req.mode === 'navigate' ? await caches.match('/proyectos/inventario/app', { ignoreSearch: true }) : undefined)
  || Response.error()));
});
