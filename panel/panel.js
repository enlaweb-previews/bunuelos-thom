/* Buñuelos THOM – panel privado (PIN): vender, gastos, balance del día, mes y captura de productos. */
(function () {
  'use strict';
  var C = window.CONFIG || {}, $ = function (s, r) { return (r || document).querySelector(s); };
  var S = { pin: '', tab: 'vender', productos: [], ticket: {}, medio: 'Efectivo', tipo: 'Compra de insumos', cat: '', dia: hoyIso(), mes: hoyIso().slice(0, 7), vistaMes: 'diario', editando: null, fotoBlob: null };
  var CATS = {
    'Compra de insumos': ['Queso', 'Harina / almidón', 'Aceite', 'Desechables', 'Leche, arroz y avena', 'Azúcar y panela', 'Limones', 'Carne y pollo', 'Otro insumo'],
    'Gasto operacional': ['Ayudante', 'Gas', 'Transporte', 'Arriendo / espacio', 'Servicios', 'Mantenimiento', 'Otro gasto'],
    'Otros gastos': ['Cuota crédito', 'Bancarios', 'Otro'],
    'Otros ingresos': ['Pedido para evento', 'Otro ingreso'],
    'Consumo': ['Consumo familiar']
  };
  var AYUDA = {
    'Compra de insumos': 'Lo que compras para preparar: queso, harina, aceite, desechables… (sale de la caja).',
    'Gasto operacional': 'Gastos para operar el tráiler: ayudante, gas, transporte, arriendo.',
    'Otros gastos': 'Gastos que no son de la operación: cuotas de crédito, bancarios.',
    'Otros ingresos': 'Dinero que entra por fuera de la venta diaria: pedidos especiales.',
    'Consumo': 'Productos que se consumen en casa (valor a costo).'
  };
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function hoyIso(d) { d = d || new Date(); var z = new Date(d.getTime() - 5 * 3600e3); return z.toISOString().slice(0, 10); }
  function pesos(n) { n = Math.round(n || 0); return (n < 0 ? '-' : '') + '$ ' + Math.abs(n).toLocaleString('es-CO').replace(/,/g, '.'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fechaCorta(iso) { var p = iso.split('-'), d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])); return d.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''); }
  function fechaLarga(iso) { var p = iso.split('-'), d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])); return d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' }); }
  function foto(p) { return p.foto && /\/img\/p\//.test(p.foto) ? '../img/p/' + p.id + '-t.webp' : (p.foto || '../img/logo.png'); }
  // ---------- API ----------
  function api(accion, datos) {
    var body = Object.assign({ accion: accion, pin: S.pin }, datos || {});
    return fetch(C.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }
  var toastT;
  function toast(t, tipo, boton, accion) {
    var el = $('#toast'); $('#toast-t').textContent = t; el.className = 'toast on ' + (tipo || '');
    var b = $('#toast-b'); if (boton) { b.textContent = boton; b.classList.remove('oculto'); b.onclick = function () { el.classList.remove('on'); accion(); }; } else b.classList.add('oculto');
    clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, boton ? 7000 : 2600);
  }
  // ---------- PIN ----------
  var digitos = '';
  function pintarTeclado() {
    var t = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
    $('#teclado').innerHTML = t.map(function (k) { return k ? '<button data-k="' + k + '"' + (k === '⌫' ? ' class="sin" aria-label="Borrar"' : '') + '>' + k + '</button>' : '<span></span>'; }).join('');
  }
  function pintarPuntos() { Array.prototype.forEach.call($('#puntos').children, function (i, n) { i.classList.toggle('on', n < digitos.length); }); }
  function probarPin(pin) {
    $('#pin-error').textContent = 'Verificando…';
    S.pin = pin;
    return api('productos').then(function (d) {
      if (!d.ok) throw new Error(d.error || 'PIN incorrecto');
      S.productos = d.productos; try { localStorage.setItem('thom_pin', pin); localStorage.setItem('thom_prod', JSON.stringify(d.productos)); } catch (e) {}
      entrar();
    }).catch(function (e) {
      var cache = localStorage.getItem('thom_prod');
      if (e instanceof TypeError && cache && localStorage.getItem('thom_pin') === pin) { S.productos = JSON.parse(cache); entrar(); toast('Sin conexión: las ventas se guardan en el teléfono y se envían después', 'mal'); return; }
      S.pin = ''; digitos = ''; pintarPuntos(); $('#pin-error').textContent = e.message === 'PIN incorrecto' ? 'PIN incorrecto. Intenta de nuevo.' : 'No se pudo conectar. Revisa la señal.';
    });
  }
  function entrar() {
    $('#pin').classList.add('oculto'); $('#app').classList.remove('oculto'); $('#tabs').classList.remove('oculto');
    var h = (location.hash || '').slice(1); ir(['vender', 'gastos', 'hoy', 'mes', 'productos'].indexOf(h) >= 0 ? h : 'vender');
    enviarPendientes();
    if (/compartido=1/.test(location.search)) recibirCompartido();
  }
  // ---------- Navegación ----------
  var TITULOS = { vender: 'Vender', gastos: 'Gastos y compras', hoy: 'Balance del día', mes: 'Mes', productos: 'Productos' };
  function ir(tab) {
    S.tab = tab; $('#toast').classList.remove('on'); $('#top-titulo').textContent = TITULOS[tab]; $('#top-fecha').textContent = fechaCorta(hoyIso());
    Array.prototype.forEach.call(document.querySelectorAll('.tabs button'), function (b) { b.classList.toggle('on', b.dataset.tab === tab); });
    try { history.replaceState(null, '', location.pathname + '#' + tab); } catch (e) {}
    window.scrollTo(0, 0);
    ({ vender: vVender, gastos: vGastos, hoy: vHoy, mes: vMes, productos: vProductos })[tab]();
  }
  // ---------- Vender ----------
  function prod(id) { for (var i = 0; i < S.productos.length; i++) if (S.productos[i].id === id) return S.productos[i]; return null; }
  function totalTicket() { var t = 0, u = 0; Object.keys(S.ticket).forEach(function (id) { var p = prod(id); if (p) { t += p.precio * S.ticket[id]; u += S.ticket[id]; } }); return { t: t, u: u }; }
  function vVender() {
    var activos = S.productos.filter(function (p) { return p.activo; }), pend = pendientes().length;
    $('#vista').innerHTML = (pend ? '<div class="pendientes">' + pend + ' venta(s) guardada(s) en el teléfono, pendientes de enviar. <button class="btn-borde" id="reenviar" style="min-height:34px;margin-left:6px">Enviar</button></div>' : '') +
      '<div class="botones" id="botones">' + activos.map(function (p) {
        var n = S.ticket[p.id] || 0;
        return '<button class="bp' + (n ? ' on' : '') + '" data-sumar="' + p.id + '"><img src="' + esc(foto(p)) + '" alt="" loading="lazy">' + (n ? '<span class="badge">' + n + '</span>' : '') + '<span class="n">' + esc(p.nombre) + '</span><span class="pr">' + pesos(p.precio) + '</span></button>';
      }).join('') + '</div><div class="ticket" id="ticket"></div>';
    pintarTicket();
  }
  function pintarTicket() {
    var el = $('#ticket'); if (!el) return; var r = totalTicket(), ids = Object.keys(S.ticket);
    el.innerHTML = (ids.length ? '<div class="lineas">' + ids.map(function (id) {
      var p = prod(id); return '<div class="tl"><div class="n">' + esc(p.nombre) + '<small>' + pesos(p.precio * S.ticket[id]) + '</small></div><div class="mm"><button data-restar="' + id + '" aria-label="Quitar uno">−</button><b>' + S.ticket[id] + '</b><button data-sumar="' + id + '" aria-label="Agregar uno">+</button></div></div>';
    }).join('') + '</div>' : '<p class="vacio">Toca los productos para armar la venta</p>') +
      '<div class="medios">' + ['Efectivo', 'Nequi', 'Daviplata', 'Transferencia'].map(function (m) { return '<button data-medio="' + m + '" class="' + (S.medio === m ? 'on' : '') + '">' + (m === 'Transferencia' ? 'Transf.' : m) + '</button>'; }).join('') + '</div>' +
      '<div style="display:flex;gap:8px;align-items:center">' + (ids.length ? '<button class="limpiar" id="limpiar">Borrar</button>' : '') +
      '<button class="btn-grande" id="registrar"' + (r.u ? '' : ' disabled') + '>' + (r.u ? 'Registrar venta · ' + pesos(r.t) : 'Registrar venta') + '</button></div>';
    Array.prototype.forEach.call(document.querySelectorAll('.bp'), function (b) {
      var n = S.ticket[b.dataset.sumar] || 0, badge = $('.badge', b); b.classList.toggle('on', !!n);
      if (n && !badge) { badge = document.createElement('span'); badge.className = 'badge'; b.insertBefore(badge, b.children[1]); }
      if (badge) { if (n) badge.textContent = n; else badge.remove(); }
    });
  }
  function nuevoTicket() { var d = new Date(new Date().getTime() - 5 * 3600e3).toISOString(); return 'T' + d.slice(2, 4) + d.slice(5, 7) + d.slice(8, 10) + d.slice(11, 13) + d.slice(14, 16) + d.slice(17, 19) + Math.random().toString(36).slice(2, 5).toUpperCase(); }
  function pendientes() { try { return JSON.parse(localStorage.getItem('thom_pend')) || []; } catch (e) { return []; } }
  function guardarPend(l) { try { localStorage.setItem('thom_pend', JSON.stringify(l)); } catch (e) {} }
  function registrar() {
    var r = totalTicket(); if (!r.u) return;
    var venta = { ticket: nuevoTicket(), fechaCliente: new Date().toISOString(), medio: S.medio, items: Object.keys(S.ticket).map(function (id) { return { id: id, cantidad: S.ticket[id] }; }) };
    var b = $('#registrar'); b.disabled = true; b.textContent = 'Guardando…';
    api('registrarVenta', venta).then(function (d) {
      if (!d.ok) throw new Error(d.error);
      S.ticket = {}; vVender();
      toast('Venta registrada · ' + pesos(d.total || r.t), 'ok', 'Deshacer', function () { anular(venta.ticket); });
    }).catch(function (e) {
      if (e instanceof TypeError) { var l = pendientes(); l.push(venta); guardarPend(l); S.ticket = {}; vVender(); toast('Sin señal: venta guardada en el teléfono. Se enviará al volver la conexión.', 'mal'); }
      else { toast(e.message || 'No se pudo registrar', 'mal'); pintarTicket(); }
    });
  }
  function anular(t) { api('anularVenta', { ticket: t }).then(function (d) { toast(d.ok ? 'Venta anulada' : d.error, d.ok ? '' : 'mal'); if (S.tab === 'hoy') vHoy(); }); }
  function enviarPendientes() {
    var l = pendientes(); if (!l.length) return;
    var sig = function () {
      if (!l.length) { guardarPend([]); if (S.tab === 'vender') vVender(); toast('Ventas pendientes enviadas', 'ok'); return; }
      api('registrarVenta', l[0]).then(function (d) { if (d.ok || d.duplicado) { l.shift(); guardarPend(l); sig(); } }).catch(function () {});
    };
    sig();
  }
  window.addEventListener('online', enviarPendientes);
  // ---------- Gastos ----------
  function vGastos() {
    var cats = CATS[S.tipo]; if (cats.indexOf(S.cat) < 0) S.cat = cats[0];
    $('#vista').innerHTML = '<div class="tarjeta"><h3>¿Qué vas a registrar?</h3><div class="tipos">' + Object.keys(CATS).map(function (t) { return '<button data-tipo="' + t + '" class="' + (S.tipo === t ? 'on' : '') + '">' + t + '</button>'; }).join('') + '</div>' +
      '<p class="leyenda">' + AYUDA[S.tipo] + '</p>' +
      '<div class="campo"><span>Categoría</span><div class="chips">' + cats.map(function (c) { return '<button data-cat="' + esc(c) + '" class="' + (S.cat === c ? 'on' : '') + '">' + esc(c) + '</button>'; }).join('') + '</div></div>' +
      '<label class="campo valor-grande"><span>Valor</span><input id="g-valor" inputmode="numeric" placeholder="$ 0" autocomplete="off"></label>' +
      '<div class="rapidos">' + [5000, 10000, 20000, 50000].map(function (v) { return '<button data-sumav="' + v + '">+' + (v / 1000) + ' mil</button>'; }).join('') + '</div>' +
      '<label class="campo"><span>Nota (opcional)</span><input id="g-nota" maxlength="120" placeholder="Ej.: 2 kilos de queso costeño"></label>' +
      '<label class="campo"><span>Fecha</span><input id="g-fecha" type="date" value="' + hoyIso() + '" max="' + hoyIso() + '"></label>' +
      '<div style="margin-top:14px"><button class="btn-grande azul" id="g-guardar">Guardar movimiento</button></div></div>' +
      '<div class="tarjeta"><h3>Movimientos de hoy</h3><div id="g-lista"><p class="vacio">Cargando…</p></div></div>';
    cargarMovHoy();
  }
  function leerValor() { return Number(String(($('#g-valor') || {}).value || '').replace(/\D/g, '')) || 0; }
  function ponerValor(v) { $('#g-valor').value = v ? pesos(v) : ''; }
  function cargarMovHoy() {
    api('hoy', { fecha: hoyIso() }).then(function (d) {
      var el = $('#g-lista'); if (!el || !d.ok) return;
      el.innerHTML = d.gastos.length ? d.gastos.map(function (g) {
        var ing = g.tipo === 'Otros ingresos';
        return '<div class="mov"><div class="n"><b>' + esc(g.categoria) + '</b><small>' + esc(g.tipo) + (g.nota ? ' · ' + esc(g.nota) : '') + '</small></div><span class="v ' + (ing ? 'pos' : 'neg') + '">' + (ing ? '+' : '−') + pesos(g.valor).replace('$ ', '$ ') + '</span><button data-anulag="' + g.id + '">Anular</button></div>';
      }).join('') : '<p class="vacio">Aún no hay gastos ni compras hoy.</p>';
    }).catch(function () {});
  }
  function guardarGasto() {
    var v = leerValor(); if (!v) { toast('Escribe el valor', 'mal'); $('#g-valor').focus(); return; }
    var b = $('#g-guardar'); b.disabled = true; b.textContent = 'Guardando…';
    api('registrarGasto', { tipo: S.tipo, categoria: S.cat, valor: v, nota: $('#g-nota').value, fecha: $('#g-fecha').value }).then(function (d) {
      b.disabled = false; b.textContent = 'Guardar movimiento';
      if (!d.ok) { toast(d.error, 'mal'); return; }
      toast(S.tipo + ' guardado · ' + pesos(v), 'ok'); ponerValor(0); $('#g-nota').value = ''; cargarMovHoy();
    }).catch(function () { b.disabled = false; b.textContent = 'Guardar movimiento'; toast('No se pudo conectar. Intenta de nuevo.', 'mal'); });
  }
  // ---------- Hoy ----------
  function kpi(cls, t, v) { return '<div class="kpi ' + cls + '"><small>' + t + '</small><b class="' + (v < 0 ? 'neg' : '') + '">' + pesos(v) + '</b></div>'; }
  function vHoy() {
    $('#vista').innerHTML = '<div class="titulo"><div class="fecha-sel"><button data-dia="-1" aria-label="Día anterior">‹</button><input type="date" id="h-fecha" value="' + S.dia + '" max="' + hoyIso() + '"><button data-dia="1" aria-label="Día siguiente">›</button></div></div><div id="h-cuerpo"><p class="vacio">Cargando…</p></div>';
    api('hoy', { fecha: S.dia }).then(function (d) {
      if (!d.ok) { toast(d.error, 'mal'); return; }
      var b = d.balance, max = Math.max.apply(null, [1].concat(d.porProducto.map(function (x) { return x.unidades; })));
      $('#h-cuerpo').innerHTML = '<p class="leyenda" style="margin-top:0">' + fechaLarga(d.dia) + ' · ' + b.tickets + ' ventas · ' + b.unidades + ' unidades</p>' +
        '<div class="kpis">' + kpi('venta', 'Venta', b.valor) + kpi('costo', 'Costo', b.costo) + kpi('ub', 'Utilidad bruta', b.ub) + kpi('gas', 'Gastos operacionales', b.gastosOp) +
        kpi('uo', 'Utilidad operacional', b.uo) + kpi('cons', 'Otros ingr. − gastos − consumo', b.otrosIng - b.otrosGas - b.consumo) + kpi('un', 'Utilidad neta del día', b.un) +
        kpi('caja', 'Caja del día (venta + ingresos − compras − gastos)', b.caja) + '</div>' +
        '<div class="tarjeta" style="margin-top:12px"><h3>Lo más vendido</h3><div class="barras">' + (d.porProducto.length ? d.porProducto.map(function (x) {
          return '<div class="b"><span>' + esc(x.nombre) + '</span><i style="width:' + Math.max(4, x.unidades / max * 100 * 0.55) + '%"></i><em>' + x.unidades + '</em></div>'; }).join('') : '<p class="vacio">Sin ventas este día</p>') + '</div></div>' +
        '<div class="tarjeta"><h3>Ventas del día</h3>' + (d.tickets.length ? d.tickets.slice(0, 15).map(function (t) {
          return '<div class="mov' + (t.anulada ? ' anulada' : '') + '"><div class="n"><b>' + t.hora + ' · ' + pesos(t.total) + '</b><small>' + esc(t.detalle.join(', ')) + ' · ' + esc(t.medio) + '</small></div>' + (!t.anulada && d.dia === hoyIso() ? '<button data-anular="' + t.ticket + '">Anular</button>' : '') + '</div>';
        }).join('') + (d.tickets.length > 15 ? '<p class="leyenda">Mostrando las 15 ventas más recientes de ' + b.tickets + '.</p>' : '') : '<p class="vacio">Sin ventas</p>') + '</div>' +
        '<div class="tarjeta"><h3>Gastos y compras</h3>' + (d.gastos.length ? d.gastos.map(function (g) { return '<div class="mov"><div class="n"><b>' + esc(g.categoria) + '</b><small>' + esc(g.tipo) + '</small></div><span class="v ' + (g.tipo === 'Otros ingresos' ? 'pos' : 'neg') + '">' + pesos(g.valor) + '</span></div>'; }).join('') : '<p class="vacio">Sin movimientos</p>') + '</div>';
    }).catch(function () { $('#h-cuerpo').innerHTML = '<p class="vacio">No se pudo conectar.</p>'; });
  }
  // ---------- Mes ----------
  function vMes() {
    var p = S.mes.split('-');
    $('#vista').innerHTML = '<div class="seg2"><button data-vm="diario" class="' + (S.vistaMes === 'diario' ? 'on' : '') + '">Diario del mes</button><button data-vm="resumen" class="' + (S.vistaMes === 'resumen' ? 'on' : '') + '">Resumen por meses</button></div>' +
      (S.vistaMes === 'diario' ? '<div class="titulo"><div class="fecha-sel"><button data-mesd="-1" aria-label="Mes anterior">‹</button><b style="min-width:150px;text-align:center;font-size:18px;text-transform:capitalize">' + MESES[Number(p[1]) - 1] + ' ' + p[0] + '</b><button data-mesd="1" aria-label="Mes siguiente">›</button></div></div>' : '') +
      '<div id="m-cuerpo"><p class="vacio">Cargando…</p></div>';
    if (S.vistaMes === 'resumen') return pintarResumen();
    api('mes', { mes: S.mes }).then(function (d) {
      if (!d.ok) { toast(d.error, 'mal'); return; }
      var t = d.total, td = function (v, c) { return '<td class="' + (c || '') + (v < 0 ? ' neg' : '') + '">' + (v === '' ? '' : pesos(v)) + '</td>'; };
      var dineros = function (o) { return td(o.valor, 'c-valor') + td(o.costo, 'c-costo') + td(o.ub, 'c-ub') + td(o.gastosOp) + td(o.uo, 'c-uo') + td(o.otrosIng) + td(o.otrosGas) + td(o.consumo, 'c-cons') + td(o.un, 'c-un'); };
      var nd = d.diasConVenta || 1, prom = {}; ['valor', 'costo', 'ub', 'gastosOp', 'uo', 'otrosIng', 'otrosGas', 'consumo', 'un'].forEach(function (k) { prom[k] = t[k] / nd; });
      $('#m-cuerpo').innerHTML = '<div class="kpis">' + kpi('venta', 'Venta mensual', t.valor) + kpi('ub', 'Utilidad bruta', t.ub) + kpi('uo', 'Utilidad operacional', t.uo) + kpi('venta', 'Promedio por día', d.promedioDia.valor) + kpi('un', 'Utilidad neta del mes', t.un) + '</div>' +
        '<p class="leyenda">Igual a tu Excel: un renglón por día, cantidades por producto y columnas de valor, costo y utilidades. Desliza la tabla hacia la derecha. ' + d.diasConVenta + ' días con venta.</p>' +
        '<div class="tabla-wrap"><table class="xl"><thead><tr><th>DÍA</th>' + d.codigos.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '<th>VALOR</th><th>COSTO</th><th>UTILIDAD BRUTA</th><th>GASTOS OPERAC.</th><th>UTILIDAD OPERAC.</th><th>OTROS INGRESOS</th><th>OTROS GASTOS</th><th>CONSUMO</th><th>UTILIDAD NETA</th></tr></thead><tbody>' +
        '<tr class="tot"><td>TOTAL MES</td>' + d.codigos.map(function (c) { return '<td>' + (t.cant[c] || 0) + '</td>'; }).join('') + dineros(t) + '</tr>' +
        '<tr class="tot"><td>PROMEDIO DÍA</td>' + d.codigos.map(function (c) { return '<td>' + Math.round((t.cant[c] || 0) / nd * 10) / 10 + '</td>'; }).join('') + dineros(prom) + '</tr>' +
        d.filas.map(function (f) { var o = f.datos; return '<tr><td>' + f.dia + '</td>' + d.codigos.map(function (c) { return '<td>' + (o ? (o.cant[c] || '') : '') + '</td>'; }).join('') + (o ? dineros(o) : new Array(10).join('<td></td>')) + '</tr>'; }).join('') +
        '</tbody></table></div>' + (C.SHEET_URL ? '<p style="margin-top:12px"><a class="btn-borde" style="display:flex;align-items:center;justify-content:center;text-decoration:none;color:var(--rey)" href="' + C.SHEET_URL + '" target="_blank" rel="noopener">Abrir la hoja de Google</a></p>' : '');
    }).catch(function () { $('#m-cuerpo').innerHTML = '<p class="vacio">No se pudo conectar.</p>'; });
  }
  function pintarResumen() {
    api('resumen').then(function (d) {
      if (!d.ok) return;
      var cols = d.meses.concat([Object.assign({ nombre: 'TOTAL' }, d.total)]);
      var fila = function (et, k, cls, f) { return '<tr><td class="' + (cls || '') + '"><b>' + et + '</b></td>' + cols.map(function (m) { var v = m[k]; return '<td class="' + (cls || '') + (v < 0 ? ' neg' : '') + '">' + (f ? f(v) : pesos(v)) + '</td>'; }).join('') + '</tr>'; };
      $('#m-cuerpo').innerHTML = '<p class="leyenda" style="margin-top:0">Como tu hoja de resumen: una columna por mes y el total.</p><div class="tabla-wrap"><table class="xl resumen"><thead><tr><th></th>' + cols.map(function (m) { return '<th>' + m.nombre + '</th>'; }).join('') + '</tr></thead><tbody>' +
        fila('VENTA', 'venta', 'c-valor') + fila('COSTO', 'costo', 'c-costo') + fila('MARGEN', 'margen', 'c-ub') + fila('CANTIDAD', 'cantidad', '', function (v) { return Number(v).toLocaleString('es-CO').replace(/,/g, '.'); }) +
        fila('PRECIO VENTA (u)', 'precioU') + fila('COSTO (u)', 'costoU', 'c-costo') + fila('COSTO SOBRE VENTAS', 'costoSobreVentas', '', function (v) { return String(v).replace('.', ',') + ' %'; }) +
        fila('GASTOS OPERACIONALES', 'gastosOp') + fila('UTILIDAD OPERACIONAL', 'uo', 'c-uo') + fila('UTILIDAD NETA', 'un', 'c-un') + fila('COMPRAS DE INSUMOS', 'compras') +
        '<tr class="tot"><td>COSTO PROMEDIO (u)</td><td>' + pesos(d.costoPromedio) + '</td>' + new Array(cols.length).join('<td></td>') + '</tr></tbody></table></div>' +
        '<p class="leyenda">Las compras de insumos se muestran aparte (salida de caja). El costo de cada venta se calcula con el costo unitario de cada producto.</p>';
    });
  }
  // ---------- Productos y captura ----------
  function vProductos() {
    if (S.editando) return vEditor();
    $('#vista').innerHTML = '<button class="btn-grande amarillo" id="nuevo">+ Nuevo producto con foto</button>' +
      '<div class="tarjeta lista-p" style="margin-top:12px"><h3>Productos (' + S.productos.length + ')</h3>' + S.productos.map(function (p) {
        return '<div class="it' + (p.activo ? '' : ' inactivo') + '"><img src="' + esc(foto(p)) + '" alt=""><div class="n">' + esc(p.nombre) + '<small>' + pesos(p.precio) + ' · costo ' + pesos(p.costo) + ' · ' + esc(p.categoria) + (p.activo ? '' : ' · oculto') + '</small></div><button class="btn-borde" data-editar="' + p.id + '">Editar</button></div>';
      }).join('') + '</div><p class="leyenda">En Android puedes compartir una foto desde WhatsApp o la galería directo a «THOM Ventas». En iPhone usa «Tomar foto» o «Elegir de galería».</p>';
  }
  function vEditor() {
    var p = S.editando, cats = ['Combos', 'Temporada', 'Buñuelos', 'Salados', 'Bebidas', 'Otros'];
    $('#vista').innerHTML = '<div class="tarjeta"><div class="titulo" style="margin-top:0"><h2>' + (p.id ? 'Editar producto' : 'Nuevo producto') + '</h2><button class="btn-borde" id="cancelar">Cancelar</button></div>' +
      '<div class="foto-zona" id="foto-zona">' + (S.fotoUrl || p.foto ? '<img id="foto-prev" src="' + esc(S.fotoUrl || foto(p)) + '" alt="">' : '<div class="ph">Agrega una foto del producto<br><small>Se ajusta sola al tamaño del catálogo</small></div>') + '</div>' +
      '<div class="foto-btns"><label>📷 Tomar foto<input type="file" accept="image/*" capture="environment" id="f-camara"></label><label class="sec">🖼️ Elegir de galería<input type="file" accept="image/*" id="f-galeria"></label></div>' +
      '<label class="campo"><span>Título</span><input id="p-nombre" maxlength="60" value="' + esc(p.nombre) + '" placeholder="Ej.: Combo natilla y buñuelos"></label>' +
      '<label class="campo"><span>Descripción</span><textarea id="p-desc" rows="3" maxlength="400" placeholder="Qué trae, tamaño, para cuántas personas…">' + esc(p.descripcion) + '</textarea></label>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><label class="campo valor-grande"><span>Precio de venta</span><input id="p-precio" inputmode="numeric" value="' + (p.precio ? pesos(p.precio) : '') + '" placeholder="$ 0"></label>' +
      '<label class="campo valor-grande"><span>Costo unitario</span><input id="p-costo" inputmode="numeric" value="' + (p.costo ? pesos(p.costo) : '') + '" placeholder="$ 0"></label></div>' +
      '<label class="campo"><span>Categoría</span><select id="p-cat">' + cats.map(function (c) { return '<option' + (p.categoria === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></label>' +
      '<label class="campo"><span>Etiqueta (opcional)</span><input id="p-etq" maxlength="30" value="' + esc(p.etiqueta) + '" placeholder="Ej.: Especial navideño"></label>' +
      '<label class="interruptor">Mostrar en el catálogo y en Vender<input type="checkbox" id="p-activo"' + (p.activo !== false ? ' checked' : '') + '></label>' +
      '<div style="margin-top:16px"><button class="btn-grande azul" id="p-guardar">Guardar producto</button></div></div>';
  }
  function editar(p) { S.editando = p ? Object.assign({}, p) : { nombre: '', descripcion: '', precio: 0, costo: 0, categoria: 'Combos', etiqueta: '', activo: true }; S.fotoBlob = null; S.fotoUrl = null; vEditor(); window.scrollTo(0, 0); }
  function reducir(file) {
    return new Promise(function (ok, mal) {
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () {
        var max = 1200, w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        c.toBlob(function (b) { b ? ok(b) : mal(new Error('No se pudo leer la foto')); }, 'image/jpeg', 0.84);
      };
      img.onerror = function () { mal(new Error('Formato de foto no compatible')); }; img.src = u;
    });
  }
  function ponerFoto(file) {
    if (!file) return;
    reducir(file).then(function (b) {
      S.fotoBlob = b; S.fotoUrl = URL.createObjectURL(b);
      $('#foto-zona').innerHTML = '<img id="foto-prev" src="' + S.fotoUrl + '" alt="">';
    }).catch(function (e) { toast(e.message, 'mal'); });
  }
  function aBase64(b) { return new Promise(function (ok) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1]); }; r.readAsDataURL(b); }); }
  function guardarProducto() {
    var p = S.editando, num = function (id) { return Number(String($(id).value).replace(/\D/g, '')) || 0; };
    var datos = { id: p.id || '', nombre: $('#p-nombre').value.trim(), descripcion: $('#p-desc').value.trim(), precio: num('#p-precio'), costo: num('#p-costo'), categoria: $('#p-cat').value, etiqueta: $('#p-etq').value.trim(), activo: $('#p-activo').checked };
    if (!datos.nombre) { toast('Escribe el título', 'mal'); return; }
    if (!datos.precio) { toast('Escribe el precio', 'mal'); return; }
    var b = $('#p-guardar'); b.disabled = true; b.textContent = S.fotoBlob ? 'Subiendo foto…' : 'Guardando…';
    (S.fotoBlob ? aBase64(S.fotoBlob) : Promise.resolve('')).then(function (b64) {
      if (b64) { datos.imagenBase64 = b64; datos.imagenTipo = 'image/jpeg'; }
      return api('guardarProducto', datos);
    }).then(function (d) {
      if (!d.ok) throw new Error(d.error);
      return api('productos').then(function (x) { if (x.ok) S.productos = x.productos; S.editando = null; S.fotoBlob = null; vProductos(); toast(d.nuevo ? 'Producto creado: ya aparece en el catálogo' : 'Producto actualizado', 'ok'); });
    }).catch(function (e) { b.disabled = false; b.textContent = 'Guardar producto'; toast(e.message || 'No se pudo guardar', 'mal'); });
  }
  function recibirCompartido() {
    if (!('caches' in window)) return;
    caches.open('thom-compartido').then(function (c) {
      return Promise.all([c.match('foto'), c.match('texto')]).then(function (r) {
        if (!r[0]) return;
        return Promise.all([r[0].blob(), r[1] ? r[1].text() : '']).then(function (x) {
          c.delete('foto'); c.delete('texto');
          ir('productos'); editar(null); if (x[1]) $('#p-desc').value = x[1].slice(0, 400);
          ponerFoto(new File([x[0]], 'compartida.jpg', { type: x[0].type || 'image/jpeg' }));
          toast('Foto recibida. Completa título y precio.', 'ok');
          try { history.replaceState(null, '', location.pathname + '#productos'); } catch (e) {}
        });
      });
    });
  }
  // ---------- Eventos ----------
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; var d = b.dataset;
    if (d.k) { if (d.k === '⌫') digitos = digitos.slice(0, -1); else if (digitos.length < 4) digitos += d.k; pintarPuntos(); $('#pin-error').textContent = ''; if (digitos.length === 4) probarPin(digitos); return; }
    if (d.tab) { S.editando = null; ir(d.tab); return; }
    if (d.sumar) { S.ticket[d.sumar] = Math.min(99, (S.ticket[d.sumar] || 0) + 1); if (navigator.vibrate) navigator.vibrate(12); pintarTicket(); return; }
    if (d.restar) { S.ticket[d.restar]--; if (S.ticket[d.restar] <= 0) delete S.ticket[d.restar]; pintarTicket(); return; }
    if (d.medio) { S.medio = d.medio; pintarTicket(); return; }
    if (b.id === 'limpiar') { S.ticket = {}; pintarTicket(); return; }
    if (b.id === 'registrar') { registrar(); return; }
    if (b.id === 'reenviar') { enviarPendientes(); return; }
    if (d.anular) { if (confirm('¿Anular esta venta?')) anular(d.anular); return; }
    if (d.tipo) { var v = leerValor(), n = $('#g-nota').value; S.tipo = d.tipo; vGastos(); ponerValor(v); $('#g-nota').value = n; return; }
    if (d.cat) { S.cat = d.cat; Array.prototype.forEach.call(document.querySelectorAll('[data-cat]'), function (x) { x.classList.toggle('on', x.dataset.cat === S.cat); }); return; }
    if (d.sumav) { ponerValor(leerValor() + Number(d.sumav)); return; }
    if (b.id === 'g-guardar') { guardarGasto(); return; }
    if (d.anulag) { if (confirm('¿Anular este movimiento?')) api('anularGasto', { id: d.anulag }).then(function (x) { toast(x.ok ? 'Movimiento anulado' : x.error, x.ok ? '' : 'mal'); cargarMovHoy(); }); return; }
    if (d.dia) { var f = new Date(S.dia + 'T12:00:00-05:00'); f.setDate(f.getDate() + Number(d.dia)); var iso = hoyIso(f); if (iso <= hoyIso()) { S.dia = iso; vHoy(); } return; }
    if (d.vm) { S.vistaMes = d.vm; vMes(); return; }
    if (d.mesd) { var p = S.mes.split('-').map(Number), m = p[1] + Number(d.mesd), y = p[0]; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } var nm = y + '-' + (m < 10 ? '0' : '') + m; if (nm <= hoyIso().slice(0, 7)) { S.mes = nm; vMes(); } return; }
    if (b.id === 'nuevo') { editar(null); return; }
    if (d.editar) { editar(prod(d.editar)); return; }
    if (b.id === 'cancelar') { S.editando = null; vProductos(); return; }
    if (b.id === 'p-guardar') { guardarProducto(); return; }
    if (b.id === 'salir') { localStorage.removeItem('thom_pin'); S.pin = ''; digitos = ''; pintarPuntos(); $('#app').classList.add('oculto'); $('#tabs').classList.add('oculto'); $('#pin').classList.remove('oculto'); $('#pin-error').textContent = ''; return; }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'f-camara' || e.target.id === 'f-galeria') ponerFoto(e.target.files[0]);
    if (e.target.id === 'h-fecha' && e.target.value) { S.dia = e.target.value; vHoy(); }
  });
  document.addEventListener('input', function (e) {
    if (['g-valor', 'p-precio', 'p-costo'].indexOf(e.target.id) >= 0) { var n = Number(e.target.value.replace(/\D/g, '')); e.target.value = n ? pesos(n) : ''; }
  });
  // ---------- Inicio ----------
  pintarTeclado();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
  var guardado = localStorage.getItem('thom_pin');
  if (guardado) { digitos = guardado; pintarPuntos(); probarPin(guardado); }
})();
