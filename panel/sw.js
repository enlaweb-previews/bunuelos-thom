/* Service worker del panel THOM: recibe fotos compartidas desde WhatsApp/Galería (Android) y guarda la app para abrir rápido. */
var VERSION = 'thom-panel-202612091304', COMPARTIDO = 'thom-compartido';
var ARCHIVOS = ['./', 'panel.css?v=202612091304', 'panel.js?v=202612091304', '../config.js?v=202612091304', '../img/logo.png', 'manifest.webmanifest'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(ARCHIVOS); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== VERSION && k !== COMPARTIDO; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  // Web Share Target: Android envía aquí la foto (POST multipart). La guardamos y abrimos la pestaña Productos.
  if (e.request.method === 'POST' && /\/compartir\/?$/.test(url.pathname)) {
    e.respondWith((async function () {
      var datos = await e.request.formData(), c = await caches.open(COMPARTIDO), f = datos.get('foto');
      if (f && f.size) await c.put('foto', new Response(f, { headers: { 'Content-Type': f.type || 'image/jpeg' } }));
      var texto = [datos.get('title'), datos.get('text'), datos.get('url')].filter(Boolean).join(' ').trim();
      await c.put('texto', new Response(texto));
      return Response.redirect('./?compartido=1#productos', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(function (r) {
    if (r.ok) { var copia = r.clone(); caches.open(VERSION).then(function (c) { c.put(e.request, copia); }); }
    return r;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: url.pathname.slice(-1) === '/' }); }));
});
