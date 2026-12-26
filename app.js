/* Buñuelos THOM – catálogo y pedido por WhatsApp (demo ZASCA). */
(function () {
  'use strict';
  var C = window.CONFIG || {}, T = window.THOM || {}, BASE = T.base || './';
  var estaticos = {}; (T.productos || []).forEach(function (p) { estaticos[p.id] = 1; });
  var productos = (T.productos || []).slice(), filtro = 'Todos';
  var CLAVE = 'thom_pedido_v1', pedido = leer(), entrega = 'Para llevar';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var WA = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3a2.6 2.6 0 0 0-.8 1.9c0 1.1.8 2.2 1 2.4.1.1 1.6 2.5 3.9 3.5 1.5.6 2 .7 2.7.6.4-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2 0-.1-.2-.2-.4-.3Z"/></svg>';
  function leer() { try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch (e) { return {}; } }
  function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(pedido)); } catch (e) {} }
  function pesos(n) { return '$ ' + Math.round(n || 0).toLocaleString('es-CO').replace(/,/g, '.'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function prod(id) { for (var i = 0; i < productos.length; i++) if (productos[i].id === id) return productos[i]; return null; }
  function foto(p, grande) {
    if (estaticos[p.id] && !p.fotoNueva) return BASE + 'img/p/' + p.id + (grande ? '.webp' : '-t.webp');
    return p.foto || BASE + 'img/logo.png';
  }
  function enlace(p) { return estaticos[p.id] ? BASE + 'p/' + p.id + '/' : BASE + 'p/?id=' + encodeURIComponent(p.id); }
  function etiqueta(p) { return p.etiqueta ? '<span class="etq' + (/navide/i.test(p.etiqueta) ? ' navidad' : '') + '">' + esc(p.etiqueta) + '</span>' : ''; }
  function toast(t) { var el = $('#toast'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('on'); }, 1800); }

  function sumar(id, d) {
    var n = (pedido[id] || 0) + d; if (n <= 0) delete pedido[id]; else pedido[id] = Math.min(n, 99);
    guardar(); pintarBarra(); if (T.pagina === 'catalogo') pintarGrilla();
    if ($('#hoja').classList.contains('on')) pintarHoja();
  }
  function resumen() {
    var und = 0, total = 0, lineas = [];
    Object.keys(pedido).forEach(function (id) { var p = prod(id); if (!p) return; und += pedido[id]; total += pedido[id] * p.precio; lineas.push({ p: p, n: pedido[id] }); });
    return { und: und, total: total, lineas: lineas };
  }
  // ---------- Catálogo ----------
  var FILTRO_PEDIDO = '\u0000bajo-pedido';
  function avisoPedido() { return '<span class="bajo-pedido">Bajo pedido · pedir con 1 día de anticipación</span>'; }
  function pintarFiltros() {
    var cats = ['Todos']; productos.forEach(function (p) { if (p.categoria && cats.indexOf(p.categoria) < 0) cats.push(p.categoria); });
    var hayPedidos = productos.some(function (p) { return p.bajoPedido; });
    if (filtro !== 'Todos' && ((filtro === FILTRO_PEDIDO && !hayPedidos) || (filtro !== FILTRO_PEDIDO && cats.indexOf(filtro) < 0))) filtro = 'Todos';
    $('#filtros').innerHTML = cats.map(function (c) { return '<button class="filtro' + (c === filtro ? ' on' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') +
      (hayPedidos ? '<button class="filtro filtro-pedido' + (filtro === FILTRO_PEDIDO ? ' on' : '') + '" data-filtro-pedido="1">Bajo pedido</button>' : '');
  }
  function tarjetaProducto(p) {
      var n = pedido[p.id] || 0;
      return '<article class="tarjeta"><a class="foto" href="' + enlace(p) + '"><img loading="lazy" decoding="async" src="' + esc(foto(p)) + '" alt="' + esc(p.nombre) + '">' + etiqueta(p) + '</a>' +
        '<div class="info"><h3>' + esc(p.nombre) + '</h3><p class="corta">' + esc(p.corta || p.descripcion) + '</p>' + (p.bajoPedido ? avisoPedido() : '') + '<div class="fila-precio"><span class="precio">' + pesos(p.precio) + '</span>' +
        (n ? '<span class="contador"><button data-menos="' + p.id + '" aria-label="Quitar uno">−</button><span>' + n + '</span><button data-mas="' + p.id + '" aria-label="Agregar uno">+</button></span>'
           : '<button class="btn-mas" data-mas="' + p.id + '" aria-label="Agregar ' + esc(p.nombre) + '">+</button>') + '</div></div></article>';
  }
  function pintarGrilla() {
    var lista = productos.filter(function (p) { return filtro === 'Todos' || (filtro === FILTRO_PEDIDO ? p.bajoPedido : p.categoria === filtro); });
    var pedidos = lista.filter(function (p) { return p.bajoPedido; }), normales = lista.filter(function (p) { return !p.bajoPedido; });
    var h = '';
    if (pedidos.length) {
      h += '<section class="seccion-pedidos" id="productos-bajo-pedido"><h2>Productos bajo pedido</h2><p>Pide estos productos con <b>1 día de anticipación</b>, es decir, el día anterior a cuando los necesites.</p></section>' + pedidos.map(tarjetaProducto).join('');
    }
    if (normales.length) {
      if (pedidos.length) h += '<h2 class="seccion-disponibles">Productos disponibles</h2>';
      h += normales.map(tarjetaProducto).join('');
    }
    $('#grilla').innerHTML = h || '<p class="vacio">No hay productos en esta categoría.</p>';
  }
  function pintarBarra() {
    var r = resumen(), b = $('#barra'); if (!b) return;
    if (T.pagina === 'ficha') { var cb = $('#cant-ficha'); if (cb) cb.textContent = Math.max(1, Number(cb.dataset.n || 1)); }
    b.innerHTML = r.und ? '<button class="btn-wa" id="ver-pedido">' + WA + 'Ver pedido y enviar <span class="cant">' + r.und + ' · ' + pesos(r.total) + '</span></button>'
      : (T.pagina === 'catalogo' ? '<button class="btn-wa" id="ver-pedido">' + WA + 'Pedir por WhatsApp</button>' : '');
    b.style.display = b.innerHTML ? '' : 'none';
  }
  // ---------- Hoja de pedido ----------
  function abrirHoja() { pintarHoja(); $('#velo').classList.add('on'); $('#hoja').classList.add('on'); }
  function cerrarHoja() { $('#velo').classList.remove('on'); $('#hoja').classList.remove('on'); }
  function pintarHoja() {
    var r = resumen(), h = $('#hoja-cuerpo'), dat = leerDatos();
    if (!r.und) { h.innerHTML = '<h2>Tu pedido</h2><p class="vacio">Aún no has agregado productos.<br>Toca <b>+</b> en los que quieras pedir.</p><button class="btn-sec" data-cerrar>Ver el catálogo</button>'; return; }
    h.innerHTML = '<h2>Tu pedido</h2>' + r.lineas.map(function (l) {
      return '<div class="linea"><img src="' + esc(foto(l.p)) + '" alt=""><div class="n">' + esc(l.p.nombre) + '<small>' + pesos(l.p.precio) + ' c/u</small>' + (l.p.bajoPedido ? avisoPedido() : '') + '</div>' +
        '<span class="contador"><button data-menos="' + l.p.id + '">−</button><span>' + l.n + '</span><button data-mas="' + l.p.id + '">+</button></span></div>';
    }).join('') + '<div class="total"><span>Total</span><b>' + pesos(r.total) + '</b></div>' +
      '<div class="seg" role="group" aria-label="Tipo de entrega"><button data-entrega="Para llevar" class="' + (entrega === 'Para llevar' ? 'on' : '') + '">Para llevar</button><button data-entrega="Domicilio" class="' + (entrega === 'Domicilio' ? 'on' : '') + '">Domicilio</button></div>' +
      '<label class="campo"><span>Tu nombre</span><input id="f-nombre" autocomplete="name" maxlength="40" value="' + esc(dat.nombre) + '" placeholder="Ej.: Laura"></label>' +
      (entrega === 'Domicilio' ? '<label class="campo"><span>Dirección y barrio</span><input id="f-dir" autocomplete="street-address" maxlength="90" value="' + esc(dat.dir) + '" placeholder="Ej.: Calle 15 # 20-30, barrio El Centro"></label><p class="nota">El valor del domicilio se confirma por WhatsApp.</p>'
        : '<p class="nota">Te avisamos por WhatsApp cuando tu pedido esté listo para recoger.</p>') +
      '<label class="campo"><span>Nota (opcional)</span><input id="f-nota" maxlength="120" placeholder="Ej.: buñuelos bien calienticos"></label>' +
      '<button class="btn-wa" id="enviar">' + WA + 'Enviar pedido por WhatsApp</button>';
  }
  function leerDatos() { try { return JSON.parse(localStorage.getItem('thom_datos')) || {}; } catch (e) { return {}; } }
  function mensaje() {
    var r = resumen(), nombre = ($('#f-nombre') || {}).value || '', dir = ($('#f-dir') || {}).value || '', nota = ($('#f-nota') || {}).value || '';
    try { localStorage.setItem('thom_datos', JSON.stringify({ nombre: nombre, dir: dir || leerDatos().dir || '' })); } catch (e) {}
    var t = 'Hola, Buñuelos THOM. Quiero hacer este pedido:\n' + r.lineas.map(function (l) { return '• ' + l.n + ' × ' + l.p.nombre + ' – ' + pesos(l.n * l.p.precio) + (l.p.bajoPedido ? ' (bajo pedido, con 1 día de anticipación)' : ''); }).join('\n') +
      '\nTotal: ' + pesos(r.total) + '\nEntrega: ' + entrega + (entrega === 'Domicilio' && dir ? '\nDirección: ' + dir.trim() : '') +
      (nombre.trim() ? '\nNombre: ' + nombre.trim() : '') + (nota.trim() ? '\nNota: ' + nota.trim() : '') + '\n(Pedido desde el catálogo web)';
    return t;
  }
  function enviar() {
    if (entrega === 'Domicilio' && !(($('#f-dir') || {}).value || '').trim()) { toast('Escribe la dirección de entrega'); $('#f-dir').focus(); return; }
    var t = mensaje(), num = String(C.WHATSAPP || '').replace(/\D/g, '');
    if (C.WHATSAPP_DEMO || !num) {
      $('#hoja-cuerpo').innerHTML = '<h2>Vista previa del mensaje</h2><div class="aviso-demo"><b>Modo demostración.</b> En la versión final este mensaje llega directo al WhatsApp de Buñuelos THOM. Aquí puedes abrir WhatsApp y elegir a quién enviarlo.</div>' +
        '<div class="previa" id="previa">' + esc(t) + '</div><div style="display:grid;gap:10px;margin-top:14px"><a class="btn-wa" id="abrir-wa" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(t) + '">' + WA + 'Abrir WhatsApp</a><button class="btn-sec" id="editar">Volver al pedido</button></div>';
      return;
    }
    location.href = 'https://wa.me/' + num + '?text=' + encodeURIComponent(t);
  }
  // ---------- Ficha ----------
  function pintarFichaDinamica() {
    var id = new URLSearchParams(location.search).get('id'), p = prod(id), el = $('#ficha-dinamica'); if (!el) return;
    if (!p) { el.innerHTML = '<p class="vacio">Cargando producto…</p>'; return; }
    document.title = p.nombre + ' – Buñuelos THOM';
    el.innerHTML = '<div class="ficha-top"><img src="' + esc(foto(p, true)) + '" alt="' + esc(p.nombre) + '"><a class="volver" href="../">← Catálogo</a></div><section class="ficha"><h1>' + esc(p.nombre) + '</h1>' + (p.bajoPedido ? '<p>' + avisoPedido() + '</p>' : '') +
      '<p class="precio">' + pesos(p.precio) + '</p><p class="desc">' + esc(p.descripcion) + '</p><div class="acciones"><button class="btn-wa" data-pedir="' + esc(p.id) + '">' + WA + 'Pedir por WhatsApp</button><button class="btn-sec" data-mas="' + esc(p.id) + '">Agregar al pedido</button></div></section>';
  }
  function actualizarFicha() {
    var f = $('.ficha'); if (!f) return;
    var p = prod(T.id), aviso = $('#aviso-ficha');
    if (aviso) aviso.remove();
    if (!p) {
      f.innerHTML = '<h1>Producto no disponible</h1><p class="desc">Este producto ya no está en el catálogo.</p><a class="btn-sec" style="display:block;text-align:center;line-height:48px" href="' + BASE + '">Volver al catálogo</a>';
    } else {
      var h = $('h1', f), precio = $('.precio', f), desc = $('.desc', f);
      if (h) h.textContent = p.nombre;
      if (precio) precio.textContent = pesos(p.precio);
      if (desc) desc.textContent = p.descripcion;
      if (p.fotoNueva) { var im = $('.ficha-top img'); if (im) im.src = p.foto; }
      if (p.bajoPedido) {
        aviso = document.createElement('p'); aviso.id = 'aviso-ficha'; aviso.innerHTML = avisoPedido();
        f.insertBefore(aviso, precio);
      }
    }
    Array.prototype.forEach.call(document.querySelectorAll('.carrusel a'), function (a) {
      var m = a.getAttribute('href').match(/p\/([^/]+)\/$/);
      if (m && !prod(m[1])) a.remove();
    });
  }
  // ---------- Eventos ----------
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button,a'); if (!b) return;
    if (b.dataset.filtroPedido) { filtro = FILTRO_PEDIDO; pintarFiltros(); pintarGrilla(); return; }
    if (b.dataset.cat) { filtro = b.dataset.cat; pintarFiltros(); pintarGrilla(); return; }
    if (b.dataset.mas) { e.preventDefault(); var n0 = pedido[b.dataset.mas] || 0; sumar(b.dataset.mas, 1); if (!n0 && T.pagina !== 'catalogo') toast('Agregado al pedido'); return; }
    if (b.dataset.menos) { sumar(b.dataset.menos, -1); return; }
    if (b.dataset.pedir) { var cf = $('#cant-ficha'); if (!pedido[b.dataset.pedir]) sumar(b.dataset.pedir, cf ? Number(cf.dataset.n || 1) : 1); abrirHoja(); return; }
    if (b.dataset.entrega) { entrega = b.dataset.entrega; var nom = ($('#f-nombre') || {}).value; pintarHoja(); if (nom != null) $('#f-nombre').value = nom; return; }
    if (b.id === 'ver-pedido') { abrirHoja(); return; }
    if (b.id === 'enviar') { enviar(); return; }
    if (b.id === 'editar') { pintarHoja(); return; }
    if (b.id === 'abrir-wa') { setTimeout(function () { pedido = {}; guardar(); pintarBarra(); if (T.pagina === 'catalogo') pintarGrilla(); }, 400); return; }
    if (b.hasAttribute('data-cerrar')) { cerrarHoja(); return; }
    if (b.id === 'cant-menos' || b.id === 'cant-mas') { var c = $('#cant-ficha'), v = Math.max(1, Math.min(99, Number(c.dataset.n || 1) + (b.id === 'cant-mas' ? 1 : -1))); c.dataset.n = v; c.textContent = v; return; }
    if (b.id === 'agregar-ficha') { var id = b.dataset.id; sumar(id, Number($('#cant-ficha').dataset.n || 1)); toast('Agregado al pedido'); return; }
    if (b.id === 'compartir') { var u = location.href; if (navigator.share) navigator.share({ title: document.title, url: u }).catch(function () {}); else { (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { toast('Enlace copiado'); }, function () { prompt('Copia el enlace', u); }); } }
  });
  $('#velo') && $('#velo').addEventListener('click', cerrarHoja);
  // ---------- Inicio ----------
  function pintarTodo() { if (T.pagina === 'catalogo') { pintarFiltros(); pintarGrilla(); } if (T.pagina === 'ficha-dinamica') pintarFichaDinamica(); pintarBarra(); }
  pintarTodo();
  // Precios y productos nuevos en vivo desde la hoja (si la API está configurada).
  if (C.API_URL && C.CATALOGO_EN_VIVO !== false && /^https?:/.test(C.API_URL)) {
    fetch(C.API_URL + (C.API_URL.indexOf('?') < 0 ? '?' : '&') + 'accion=catalogo').then(function (r) { return r.json(); }).then(function (d) {
      if (!d.ok || !Array.isArray(d.productos)) return;
      var viejos = {}; productos.forEach(function (p) { viejos[p.id] = p; });
      productos = d.productos.map(function (p) { var v = viejos[p.id] || {}; p.corta = v.corta || p.descripcion; p.fotoNueva = !!(p.foto && !/\/img\/p\//.test(p.foto)); return p; });
      Object.keys(pedido).forEach(function (id) { if (!prod(id)) delete pedido[id]; });
      guardar();
      if (T.pagina === 'ficha') actualizarFicha();
      if (T.pagina === 'ficha-dinamica' && !prod(new URLSearchParams(location.search).get('id'))) {
        var fd = $('#ficha-dinamica'); if (fd) fd.innerHTML = '<p class="vacio">Este producto ya no está disponible. <a href="../">Volver al catálogo</a></p>';
        pintarBarra(); return;
      }
      pintarTodo();
    }).catch(function () {});
  }
})();
