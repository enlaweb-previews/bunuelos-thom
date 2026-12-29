/* Buñuelos THOM – panel privado (PIN): vender, gastos, balance del día, mes y captura de productos. */
(function () {
  'use strict';
  var C = window.CONFIG || {}, $ = function (s, r) { return (r || document).querySelector(s); };
  var S = { pin: '', tab: 'vender', productos: [], ticket: {}, medio: 'Efectivo', tipo: 'Compra de insumos', cat: '', dia: hoyIso(), mes: hoyIso().slice(0, 7), vistaMes: 'diario', editando: null, fotoBlob: null, fechaVenta: '', valores: {} };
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
    var escritura = ['registrarVenta', 'anularVenta', 'registrarGasto', 'anularGasto', 'guardarProducto', 'eliminarProducto'].indexOf(accion) >= 0;
    return fetch(C.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }).then(function (d) {
        if (escritura && d && d.ok) invalidarReportes();
        return d;
      }, function (e) {
        if (escritura) invalidarReportes();
        throw e;
      });
  }
  // ---------- Caché del panel: memoria + almacenamiento, con actualización en segundo plano ----------
  var CACHE_KEY = 'thom_panel_cache_v1', FRESCO_MS = 30000, MAX_CACHE_MS = 24 * 3600e3;
  var memoria = null, enCurso = null, generacion = 0, legado = false, sesion = 0;
  function limpiarCache() {
    memoria = null; enCurso = null; generacion++;
    try { localStorage.removeItem(CACHE_KEY); } catch (e) {}
  }
  function leerCache() {
    if (memoria) return memoria;
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (c && c.api === C.API_URL && c.datos && c.datos.ok && Date.now() - c.t < MAX_CACHE_MS) memoria = c;
    } catch (e) {}
    return memoria;
  }
  function guardarCache(d) {
    memoria = { api: C.API_URL, t: Date.now(), datos: d, sucio: false };
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(memoria)); }
    catch (e) { try { localStorage.removeItem(CACHE_KEY); } catch (e2) {} }
    return memoria;
  }
  function invalidarReportes() {
    generacion++; enCurso = null;
    var c = leerCache();
    if (c) {
      c.sucio = true;
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch (e) {}
    }
  }
  function expandirDatos(d) {
    var tx = d.textos, tickets = {}, gastos = {};
    Object.keys(d.tickets).forEach(function (k) {
      tickets[k] = d.tickets[k].map(function (t) { return { ticket: t[0], hora: t[1], total: t[2], medio: tx[t[3]], detalle: t[4].map(function (i) { return tx[i]; }), anulada: !!t[5] }; });
    });
    Object.keys(d.gastos).forEach(function (k) {
      gastos[k] = d.gastos[k].map(function (g) { return { id: g[0], tipo: tx[g[1]], categoria: tx[g[2]], valor: g[3], nota: tx[g[4]] }; });
    });
    d.tickets = tickets; d.gastos = gastos; delete d.textos; delete d.compacto;
    return d;
  }
  function cargarDatos(forzar) {
    if (enCurso && !forzar) return enCurso;
    if (forzar) { generacion++; enCurso = null; }
    var g = generacion, se = sesion;
    var promesa = api('datosPanel', forzar ? { forzar: true, compacto: true } : { compacto: true }).then(function (d) {
      if (d.ok && d.compacto) d = expandirDatos(d);
      if (se !== sesion) throw new Error('Sesión cerrada');
      if (!d.ok) {
        if (d.error === 'Acción no válida') { legado = true; return { legado: true }; }
        if (d.error === 'PIN incorrecto') limpiarCache();
        throw new Error(d.error || 'No se pudieron cargar los datos');
      }
      if (g !== generacion) return cargarDatos(false);
      guardarCache(d);
      return { datos: d };
    });
    enCurso = promesa;
    var terminar = function () { if (enCurso === promesa) enCurso = null; };
    promesa.then(terminar, terminar);
    return promesa;
  }
  function baseLocal() { return { valor: 0, costo: 0, ub: 0, gastosOp: 0, uo: 0, otrosIng: 0, otrosGas: 0, consumo: 0, un: 0, compras: 0, caja: 0, unidades: 0, tickets: 0, cant: {} }; }
  function sumarLocal(lista) {
    var t = baseLocal();
    lista.forEach(function (o) {
      ['valor', 'costo', 'gastosOp', 'otrosIng', 'otrosGas', 'consumo', 'compras', 'unidades', 'tickets'].forEach(function (k) { t[k] += Number(o[k] || 0); });
      Object.keys(o.cant || {}).forEach(function (c) { t.cant[c] = (t.cant[c] || 0) + o.cant[c]; });
    });
    t.ub = t.valor - t.costo; t.uo = t.ub - t.gastosOp; t.un = t.uo + t.otrosIng - t.otrosGas - t.consumo;
    t.caja = t.valor + t.otrosIng - t.compras - t.gastosOp - t.otrosGas;
    return t;
  }
  function rangoLocal(x, desde, hasta) {
    var lista = Object.keys(x.dias).filter(function (d) { return d >= desde && d <= hasta; }).sort().map(function (d) { return x.dias[d]; });
    var t = sumarLocal(lista), n = lista.filter(function (o) { return o.valor > 0; }).length, div = n || 1;
    return { ok: true, desde: desde, hasta: hasta, total: t, diasConVenta: n,
      promedioDia: { valor: Math.round(t.valor / div), unidades: Math.round(t.unidades / div * 10) / 10, un: Math.round(t.un / div) } };
  }
  function nombreSigla(c, nombres) {
    var p = S.productos.filter(function (x) { return x.codigo === c; })[0];
    if (p) return p.nombre;
    if (nombres && nombres[c]) return nombres[c];
    var m = leerCache();
    return (m && m.datos.nombres && m.datos.nombres[c]) || c;
  }
  function calcularLocal(tipo, q, x) {
    if (tipo === 'hoy') {
      var d = q.fecha || hoyIso(), o = x.dias[d] || sumarLocal([]), vistos = {}, porProd = [];
      x.productos.concat(x.productosEliminados || []).forEach(function (p) {
        if (!vistos[p.codigo] && o.cant[p.codigo]) { vistos[p.codigo] = 1; porProd.push({ codigo: p.codigo, nombre: p.nombre, unidades: o.cant[p.codigo] }); }
      });
      Object.keys(o.cant).forEach(function (c) {
        if (!vistos[c] && o.cant[c]) porProd.push({ codigo: c, nombre: (x.nombres || {})[c] || c, unidades: o.cant[c] });
      });
      porProd.sort(function (a, b) { return b.unidades - a.unidades; });
      return { ok: true, dia: d, balance: o, tickets: x.tickets[d] || [], totalTickets: (x.totalTickets && x.totalTickets[d]) || (x.tickets[d] || []).length, gastos: x.gastos[d] || [], porProducto: porProd };
    }
    if (tipo === 'rango') return rangoLocal(x, q.desde, q.hasta);
    if (tipo === 'mes') {
      var m = q.mes, y = Number(m.slice(0, 4)), mm = Number(m.slice(5, 7)), ult = new Date(Date.UTC(y, mm, 0)).getUTCDate(), filas = [];
      for (var i = 1; i <= ult; i++) { var k = m + '-' + (i < 10 ? '0' : '') + i; filas.push({ dia: i, fecha: k, datos: x.dias[k] || null }); }
      var r = rangoLocal(x, m + '-01', m + '-' + (ult < 10 ? '0' : '') + ult), codigos = [];
      x.productos.concat(x.productosEliminados || []).forEach(function (p) {
        if ((!p.eliminado || r.total.cant[p.codigo]) && codigos.indexOf(p.codigo) < 0) codigos.push(p.codigo);
      });
      Object.keys(r.total.cant).forEach(function (c) { if (codigos.indexOf(c) < 0) codigos.push(c); });
      return { ok: true, mes: m, nombreMes: MESES[mm - 1].toUpperCase() + ' ' + y, codigos: codigos, nombres: x.nombres || {},
        filas: filas, total: r.total, diasConVenta: r.diasConVenta, promedioDia: r.promedioDia };
    }
    var meses = {}, todos = [];
    Object.keys(x.dias).sort().forEach(function (d) {
      if (d < '2000-01-01' || d > '2999-12-31') return;
      var m = d.slice(0, 7); (meses[m] = meses[m] || []).push(x.dias[d]); todos.push(x.dias[d]);
    });
    var convertir = function (t) {
      return { venta: t.valor, costo: t.costo, margen: t.ub, cantidad: t.unidades,
        precioU: t.unidades ? Math.round(t.valor / t.unidades) : 0, costoU: t.unidades ? Math.round(t.costo / t.unidades) : 0,
        costoSobreVentas: t.valor ? Math.round(t.costo / t.valor * 1000) / 10 : 0, gastosOp: t.gastosOp, uo: t.uo, un: t.un, compras: t.compras };
    };
    var lista = Object.keys(meses).sort().map(function (m) { return Object.assign({ mes: m, nombre: MESES[Number(m.slice(5, 7)) - 1].toUpperCase() }, convertir(sumarLocal(meses[m]))); });
    var cp = lista.length ? Math.round(lista.reduce(function (s, a) { return s + a.costoU; }, 0) / lista.length) : 0;
    return { ok: true, meses: lista, total: convertir(sumarLocal(todos)), costoPromedio: cp };
  }
  function estadoCache(el, texto, tipo, q, render) {
    if (!el || !el.parentNode || tipo === 'gastos') return;
    var prev = el.parentNode.querySelector('.estado-cache');
    if (!prev) { prev = document.createElement('div'); prev.className = 'estado-cache'; el.parentNode.insertBefore(prev, el); }
    prev.innerHTML = '<span>' + esc(texto) + '</span><button type="button" class="actualizar-reporte">Actualizar</button>';
    $('.actualizar-reporte', prev).onclick = function () {
      consultarReporte(tipo, q, el, render, true);
    };
  }
  function horaCache(t) { return new Date(t).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit' }); }
  function consultarReporte(tipo, q, el, render, forzar) {
    if (!el) return;
    var activo = function () { return document.documentElement.contains(el) && !!S.pin; };
    var pintado = null;
    var pintar = function (d) {
      if (!activo()) return;
      var firma = JSON.stringify(d);
      if (firma !== pintado) { render(d); pintado = firma; }
    };
    var usarLegado = function () {
      var accion = tipo === 'gastos' ? 'hoy' : tipo;
      return api(accion, q).then(function (d) {
        if (!activo()) return;
        if (!d.ok) throw new Error(d.error || 'No se pudieron cargar los datos');
        pintar(d);
      });
    };
    var c = leerCache();
    if (c && !forzar) {
      pintar(calcularLocal(tipo === 'gastos' ? 'hoy' : tipo, q, c.datos));
      if (!c.sucio && Date.now() - c.t < FRESCO_MS) {
        estadoCache(el, 'Actualizado a las ' + horaCache(c.t), tipo, q, render);
        return;
      }
      estadoCache(el, 'Mostrando datos guardados · actualizando…', tipo, q, render);
    } else if (forzar) {
      estadoCache(el, 'Actualizando…', tipo, q, render);
    }
    var promesa = legado ? Promise.resolve({ legado: true }) : cargarDatos(!!forzar);
    promesa.then(function (r) {
      if (!activo()) return;
      if (r.legado) return usarLegado();
      pintar(calcularLocal(tipo === 'gastos' ? 'hoy' : tipo, q, r.datos));
      estadoCache(el, 'Actualizado a las ' + horaCache(leerCache().t), tipo, q, render);
    }).catch(function (e) {
      if (!activo()) return;
      var actual = leerCache();
      if (actual) {
        estadoCache(el, 'No se pudo actualizar. Se muestran los datos guardados a las ' + horaCache(actual.t) + '.', tipo, q, render);
      } else if (tipo !== 'gastos') {
        el.innerHTML = '<p class="vacio">' + esc(e instanceof TypeError ? 'No se pudo conectar.' : (e.message || 'No se pudo conectar.')) + '</p>';
        estadoCache(el, '', tipo, q, render);
      }
    });
  }
  function refrescarTrasCambio() {
    if (!S.pin || legado) return;
    if (S.tab === 'hoy') { vHoy(); return; }
    if (S.tab === 'mes') { vMes(); return; }
    if (S.tab === 'gastos') { cargarMovHoy(); return; }
    cargarDatos(false).catch(function () {});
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
    var inicial = (location.hash || '').slice(1);
    var consolidado = !legado && ['hoy', 'mes', 'gastos'].indexOf(inicial) >= 0;
    var entrada = consolidado ? cargarDatos(false).then(function (r) {
      if (r.legado) return api('productos');
      return { ok: true, productos: r.datos.productos };
    }).catch(function (e) {
      // Conserva el manejo de errores y el acceso sin conexión del inicio de sesión.
      throw e;
    }) : api('productos');
    return entrada.then(function (d) {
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
    // Leer el parámetro antes de que ir() limpie la URL.
    var compartido = new URLSearchParams(location.search).get('compartido') === '1';
    var h = (location.hash || '').slice(1); ir(['vender', 'gastos', 'hoy', 'mes', 'productos'].indexOf(h) >= 0 ? h : 'vender');
    enviarPendientes();
    if (compartido) recibirCompartido();
    setTimeout(function () {
      if (!S.pin || legado) return;
      var c = leerCache();
      if (!c || c.sucio || Date.now() - c.t >= FRESCO_MS) cargarDatos(false).catch(function () {});
    }, 300);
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
  var MAX_CANT = 9999, MAX_VALOR = 50000000;
  function cantDe(id) { var n = Math.floor(Number(S.ticket[id]) || 0); return n > 0 ? n : 0; }
  function calculado(id) { var p = prod(id); return p ? p.precio * cantDe(id) : 0; }
  function esManual(id) { return S.valores[id] != null && S.valores[id] !== calculado(id); }
  function valorLinea(id) { return S.valores[id] != null ? S.valores[id] : calculado(id); }
  function totalTicket() { var t = 0, u = 0; Object.keys(S.ticket).forEach(function (id) { var p = prod(id); if (p) { t += valorLinea(id); u += cantDe(id); } }); return { t: t, u: u }; }
  function fechaVenta() { var h = hoyIso(); if (!S.fechaVenta || S.fechaVenta > h) S.fechaVenta = h; return S.fechaVenta; }
  function selectorFechaVenta() {
    var f = fechaVenta(), otra = f !== hoyIso();
    return '<div class="fecha-venta' + (otra ? ' otra' : '') + '" id="fecha-venta"><label for="v-fecha"><span>Día de la venta</span><b id="v-fecha-txt">' + (otra ? esc(fechaLarga(f)) : 'Hoy · ' + esc(fechaCorta(f))) + '</b></label>' +
      '<input type="date" id="v-fecha" value="' + f + '" max="' + hoyIso() + '">' + (otra ? '<button type="button" class="btn-borde" id="v-hoy">Volver a hoy</button>' : '') + '</div>' +
      (otra ? '<p class="aviso-fecha" id="aviso-fecha">Estás registrando ventas del ' + esc(fechaLarga(f)) + ', no de hoy.</p>' : '');
  }
  function pintarFechaVenta() { var el = $('#fecha-venta'); if (!el) return; var tmp = document.createElement('div'); tmp.innerHTML = selectorFechaVenta(); var aviso = $('#aviso-fecha'); if (aviso) aviso.remove(); var nuevoAviso = tmp.querySelector('#aviso-fecha'); el.replaceWith(tmp.querySelector('#fecha-venta')); if (nuevoAviso) $('#fecha-venta').insertAdjacentElement('afterend', nuevoAviso); }
  function vVender() {
    var activos = S.productos.filter(function (p) { return p.activo; }), pend = pendientes().length;
    $('#vista').innerHTML = selectorFechaVenta() + (pend ? '<div class="pendientes">' + pend + ' venta(s) guardada(s) en el teléfono, pendientes de enviar. <button class="btn-borde" id="reenviar" style="min-height:34px;margin-left:6px">Enviar</button></div>' : '') +
      '<div class="botones" id="botones">' + activos.map(function (p) {
        var n = S.ticket[p.id] || 0;
        return '<button class="bp' + (n ? ' on' : '') + '" data-sumar="' + p.id + '"><img src="' + esc(foto(p)) + '" alt="" loading="lazy">' + (n ? '<span class="badge">' + n + '</span>' : '') + '<span class="n">' + esc(p.nombre) + '</span><span class="pr">' + pesos(p.precio) + '</span></button>';
      }).join('') + '</div><div class="ticket" id="ticket"></div>';
    pintarTicket();
  }
  function pintarTicket() {
    var el = $('#ticket'); if (!el) return; var r = totalTicket(), ids = Object.keys(S.ticket);
    el.innerHTML = (ids.length ? '<div class="lineas">' + ids.map(function (id) {
      var p = prod(id), man = esManual(id);
      return '<div class="tl" data-linea="' + esc(id) + '"><div class="n">' + esc(p.nombre) + '<small>' + pesos(p.precio) + ' c/u</small>' +
        '<label class="vl' + (man ? ' manual' : '') + '"><span>Valor</span><input class="v-valor" data-valor="' + esc(id) + '" inputmode="numeric" autocomplete="off" value="' + pesos(valorLinea(id)) + '" aria-label="Valor de ' + esc(p.nombre) + '"></label>' +
        '<button type="button" class="v-calc' + (man ? '' : ' oculto') + '" data-calc="' + esc(id) + '">Volver al calculado (' + pesos(calculado(id)) + ')</button></div>' +
        '<div class="mm"><button data-restar="' + esc(id) + '" aria-label="Quitar uno">−</button><input class="cant" data-cant="' + esc(id) + '" inputmode="numeric" pattern="[0-9]*" autocomplete="off" value="' + cantDe(id) + '" aria-label="Cantidad de ' + esc(p.nombre) + '"><button data-sumar="' + esc(id) + '" aria-label="Agregar uno">+</button></div></div>';
    }).join('') + '</div>' : '<p class="vacio">Toca los productos para armar la venta</p>') +
      '<div class="medios">' + ['Efectivo', 'Nequi', 'Daviplata', 'Transferencia'].map(function (m) { return '<button data-medio="' + m + '" class="' + (S.medio === m ? 'on' : '') + '">' + (m === 'Transferencia' ? 'Transf.' : m) + '</button>'; }).join('') + '</div>' +
      '<div style="display:flex;gap:8px;align-items:center">' + (ids.length ? '<button class="limpiar" id="limpiar">Borrar</button>' : '') +
      '<button class="btn-grande" id="registrar"' + (r.u ? '' : ' disabled') + '>' + (r.u ? 'Registrar venta · ' + pesos(r.t) : 'Registrar venta') + '</button></div>';
    actualizarBotones();
  }
  function actualizarBotones() {
    Array.prototype.forEach.call(document.querySelectorAll('.bp'), function (b) {
      var n = S.ticket[b.dataset.sumar] || 0, badge = $('.badge', b); b.classList.toggle('on', !!n);
      if (n && !badge) { badge = document.createElement('span'); badge.className = 'badge'; b.insertBefore(badge, b.children[1]); }
      if (badge) { if (n) badge.textContent = n; else badge.remove(); }
    });
  }
  // Actualiza totales sin volver a dibujar los campos (no se pierde el foco al escribir).
  function refrescarTotales(origen) {
    var r = totalTicket();
    Object.keys(S.ticket).forEach(function (id) {
      var linea = $('.tl[data-linea="' + id + '"]'); if (!linea) return;
      var man = esManual(id), vi = $('.v-valor', linea), ci = $('.cant', linea);
      if (vi && vi !== origen && document.activeElement !== vi) vi.value = pesos(valorLinea(id));
      if (ci && ci !== origen && document.activeElement !== ci) ci.value = cantDe(id);
      $('.vl', linea).classList.toggle('manual', man);
      var bc = $('.v-calc', linea); bc.classList.toggle('oculto', !man); bc.textContent = 'Volver al calculado (' + pesos(calculado(id)) + ')';
    });
    var b = $('#registrar'); if (b) { b.disabled = !r.u; b.textContent = r.u ? 'Registrar venta · ' + pesos(r.t) : 'Registrar venta'; }
    actualizarBotones();
  }
  function fijarCantidad(id, n, origen) {
    n = Math.max(0, Math.min(MAX_CANT, Math.floor(n) || 0));
    if (n) S.ticket[id] = n; else delete S.ticket[id];
    delete S.valores[id];   // al cambiar la cantidad se vuelve a cantidad × precio
    if (!n || !$('.tl[data-linea="' + id + '"]')) pintarTicket(); else refrescarTotales(origen);
  }
  function nuevoTicket() { var d = new Date(new Date().getTime() - 5 * 3600e3).toISOString(); return 'T' + d.slice(2, 4) + d.slice(5, 7) + d.slice(8, 10) + d.slice(11, 13) + d.slice(14, 16) + d.slice(17, 19) + Math.random().toString(36).slice(2, 5).toUpperCase(); }
  function pendientes() { try { return JSON.parse(localStorage.getItem('thom_pend')) || []; } catch (e) { return []; } }
  function guardarPend(l) { try { localStorage.setItem('thom_pend', JSON.stringify(l)); } catch (e) {} }
  function registrar() {
    var act = document.activeElement; if (act && act.blur && /v-valor|cant/.test(act.className || '')) act.blur();
    var r = totalTicket(); if (!r.u) return;
    var f = fechaVenta();
    var venta = { ticket: nuevoTicket(), fechaCliente: new Date().toISOString(), fecha: f, medio: S.medio, items: Object.keys(S.ticket).map(function (id) {
      var it = { id: id, cantidad: cantDe(id) }; if (esManual(id)) it.valor = valorLinea(id); return it;
    }) };
    var b = $('#registrar'); b.disabled = true; b.textContent = 'Guardando…';
    var cuando = f !== hoyIso() ? ' · ' + fechaCorta(f) : '';
    api('registrarVenta', venta).then(function (d) {
      if (!d.ok) throw new Error(d.error);
      S.ticket = {}; S.valores = {}; if (S.tab === 'vender') vVender(); else refrescarTrasCambio();
      if (S.tab === 'vender' && !legado) cargarDatos(false).catch(function () {});
      toast('Venta registrada' + (d.dia && d.dia !== hoyIso() ? ' · ' + fechaCorta(d.dia) : cuando) + ' · ' + pesos(d.total != null ? d.total : r.t), 'ok', 'Deshacer', function () { anular(venta.ticket); });
    }).catch(function (e) {
      if (e instanceof TypeError) { var l = pendientes(); l.push(venta); guardarPend(l); S.ticket = {}; S.valores = {}; vVender(); toast('Sin señal: venta guardada en el teléfono' + cuando + '. Se enviará al volver la conexión.', 'mal'); }
      else { toast(e.message || 'No se pudo registrar', 'mal'); pintarTicket(); }
    });
  }
  function anular(t) { api('anularVenta', { ticket: t }).then(function (d) { toast(d.ok ? 'Venta anulada' : d.error, d.ok ? '' : 'mal'); if (d.ok) refrescarTrasCambio(); }); }
  function enviarPendientes() {
    var l = pendientes(); if (!l.length) return;
    var sig = function () {
      if (!l.length) { guardarPend([]); if (S.tab === 'vender') vVender(); else refrescarTrasCambio(); toast('Ventas pendientes enviadas', 'ok'); return; }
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
    consultarReporte('gastos', { fecha: hoyIso() }, $('#g-lista'), function (d) {
      var el = $('#g-lista'); if (!el || !d.ok) return;
      el.innerHTML = d.gastos.length ? d.gastos.map(function (g) {
        var ing = g.tipo === 'Otros ingresos';
        return '<div class="mov"><div class="n"><b>' + esc(g.categoria) + '</b><small>' + esc(g.tipo) + (g.nota ? ' · ' + esc(g.nota) : '') + '</small></div><span class="v ' + (ing ? 'pos' : 'neg') + '">' + (ing ? '+' : '−') + pesos(g.valor).replace('$ ', '$ ') + '</span><button data-anulag="' + g.id + '">Anular</button></div>';
      }).join('') : '<p class="vacio">Aún no hay gastos ni compras hoy.</p>';
    }, false);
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
  function selectorHoy() {
    return '<div class="seg2"><button data-vh="dia" class="' + (S.vistaHoy !== 'rango' ? 'on' : '') + '">Un día</button><button data-vh="rango" class="' + (S.vistaHoy === 'rango' ? 'on' : '') + '">Rango de fechas</button></div>';
  }
  function vRango() {
    S.desde = S.desde || (S.dia.slice(0, 7) + '-01');
    S.hasta = S.hasta || S.dia;
    $('#vista').innerHTML = selectorHoy() + '<div class="tarjeta rango"><label class="campo"><span>Desde</span><input type="date" id="r-desde" value="' + S.desde + '" max="' + hoyIso() + '"></label><label class="campo"><span>Hasta</span><input type="date" id="r-hasta" value="' + S.hasta + '" max="' + hoyIso() + '"></label></div><div id="r-cuerpo"><p class="vacio">Cargando…</p></div>';
    if (S.desde > S.hasta) { $('#r-cuerpo').innerHTML = '<p class="vacio">La fecha inicial debe ser anterior o igual a la fecha final.</p>'; return; }
    consultarReporte('rango', { desde: S.desde, hasta: S.hasta }, $('#r-cuerpo'), function (d) {
      var t = d.total, cods = Object.keys(t.cant).filter(function (c) { return t.cant[c]; });
      $('#r-cuerpo').innerHTML = '<p class="leyenda">' + fechaCorta(d.desde) + ' a ' + fechaCorta(d.hasta) + ' · ' + t.tickets + ' ventas · ' + t.unidades + ' unidades</p>' +
        '<div class="kpis">' + kpi('venta', 'Venta', t.valor) + kpi('costo', 'Costo', t.costo) + kpi('ub', 'Utilidad bruta', t.ub) + kpi('gas', 'Gastos operacionales', t.gastosOp) +
        kpi('uo', 'Utilidad operacional', t.uo) + kpi('cons', 'Otros ingr. − gastos − consumo', t.otrosIng - t.otrosGas - t.consumo) + kpi('un', 'Utilidad neta del rango', t.un) + kpi('caja', 'Caja del rango', t.caja) + '</div>' +
        '<div class="tarjeta" style="margin-top:12px"><h3>Productos vendidos en el rango</h3>' + (cods.length ? '<div class="tabla-wrap"><table class="xl"><thead><tr><th>SIGLA</th><th>CANTIDAD</th></tr></thead><tbody>' +
        cods.map(function (c) { return '<tr><td>' + sigla(c) + '</td><td>' + t.cant[c] + '</td></tr>'; }).join('') + '</tbody></table></div>' + leyendaSiglas(cods) : '<p class="vacio">Sin ventas en este rango.</p>') + '</div>';
    });
  }
  function vHoy() {
    if (S.vistaHoy === 'rango') return vRango();
    $('#vista').innerHTML = selectorHoy() + '<div class="titulo"><div class="fecha-sel"><button data-dia="-1" aria-label="Día anterior">‹</button><input type="date" id="h-fecha" value="' + S.dia + '" max="' + hoyIso() + '"><button data-dia="1" aria-label="Día siguiente">›</button></div></div><div id="h-cuerpo"><p class="vacio">Cargando…</p></div>';
    consultarReporte('hoy', { fecha: S.dia }, $('#h-cuerpo'), function (d) {
      if (!d.ok) { toast(d.error, 'mal'); return; }
      var b = d.balance, max = Math.max.apply(null, [1].concat(d.porProducto.map(function (x) { return x.unidades; })));
      $('#h-cuerpo').innerHTML = '<p class="leyenda" style="margin-top:0">' + fechaLarga(d.dia) + ' · ' + b.tickets + ' ventas · ' + b.unidades + ' unidades</p>' +
        '<div class="kpis">' + kpi('venta', 'Venta', b.valor) + kpi('costo', 'Costo', b.costo) + kpi('ub', 'Utilidad bruta', b.ub) + kpi('gas', 'Gastos operacionales', b.gastosOp) +
        kpi('uo', 'Utilidad operacional', b.uo) + kpi('cons', 'Otros ingr. − gastos − consumo', b.otrosIng - b.otrosGas - b.consumo) + kpi('un', 'Utilidad neta del día', b.un) +
        kpi('caja', 'Caja del día (venta + ingresos − compras − gastos)', b.caja) + '</div>' +
        '<div class="tarjeta" style="margin-top:12px"><h3>Lo más vendido</h3><div class="barras">' + (d.porProducto.length ? d.porProducto.map(function (x) {
          return '<div class="b"><span>' + esc(x.nombre) + '</span><i style="width:' + Math.max(4, x.unidades / max * 100 * 0.55) + '%"></i><em>' + x.unidades + '</em></div>'; }).join('') : '<p class="vacio">Sin ventas este día</p>') + '</div></div>' +
        '<div class="tarjeta"><h3>Ventas del día</h3>' + (d.tickets.length ? d.tickets.map(function (t) {
          return '<div class="mov' + (t.anulada ? ' anulada' : '') + '"><div class="n"><b>' + t.hora + ' · ' + pesos(t.total) + '</b><small>' + esc(t.detalle.join(', ')) + ' · ' + esc(t.medio) + '</small></div>' + (!t.anulada ? '<button data-anular="' + t.ticket + '">Anular</button>' : '') + '</div>';
        }).join('') : '<p class="vacio">Sin ventas</p>') + '</div>' +
        '<div class="tarjeta"><h3>Gastos y compras</h3>' + (d.gastos.length ? d.gastos.map(function (g) { return '<div class="mov"><div class="n"><b>' + esc(g.categoria) + '</b><small>' + esc(g.tipo) + '</small></div><span class="v ' + (g.tipo === 'Otros ingresos' ? 'pos' : 'neg') + '">' + pesos(g.valor) + '</span></div>'; }).join('') : '<p class="vacio">Sin movimientos</p>') + '</div>';
    });
  }
  // ---------- Siglas de productos ----------
  var siglaActiva = null;
  function sigla(c, nombres) {
    var n = nombreSigla(c, nombres);
    return '<button type="button" class="sigla" data-sigla="' + esc(c) + '" data-nombre="' + esc(n) + '" title="' + esc(c + ' = ' + n) + '" aria-label="' + esc(c + ': ' + n) + '">' + esc(c) + '</button>';
  }
  function celdaSigla(c, valor, nombres) {
    var n = nombreSigla(c, nombres);
    return '<td class="celda-sigla" data-sigla="' + esc(c) + '" data-nombre="' + esc(n) + '" title="' + esc(c + ' = ' + n) + '">' + valor + '</td>';
  }
  function leyendaSiglas(codigos, nombres) {
    return '<details class="leyenda-siglas"><summary>Ver nombres de las siglas</summary><dl>' + codigos.map(function (c) {
      return '<div><dt>' + esc(c) + '</dt><dd>' + esc(nombreSigla(c, nombres)) + '</dd></div>';
    }).join('') + '</dl></details>';
  }
  function cerrarSigla() {
    var t = $('#tooltip-sigla'); if (t) t.remove();
    if (siglaActiva) siglaActiva.removeAttribute('aria-describedby');
    siglaActiva = null;
  }
  function mostrarSigla(el) {
    cerrarSigla();
    var t = document.createElement('div'); t.id = 'tooltip-sigla'; t.setAttribute('role', 'tooltip');
    var b = document.createElement('b'); b.textContent = el.dataset.sigla;
    t.appendChild(b); t.appendChild(document.createTextNode(' = ' + el.dataset.nombre));
    document.body.appendChild(t); siglaActiva = el; el.setAttribute('aria-describedby', 'tooltip-sigla');
    var r = el.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
    var left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    var top = r.top - h - 8; if (top < 8) top = r.bottom + 8;
    t.style.left = left + 'px'; t.style.top = top + 'px';
  }
  document.addEventListener('mouseover', function (e) {
    var el = e.target.closest('[data-sigla]');
    if (el && el !== siglaActiva) mostrarSigla(el);
  });
  document.addEventListener('mouseout', function (e) {
    var el = e.target.closest('[data-sigla]');
    if (el && (!e.relatedTarget || !el.contains(e.relatedTarget))) {
      if (!siglaActiva || siglaActiva.dataset.fijada !== '1') cerrarSigla();
    }
  });
  document.addEventListener('focusin', function (e) {
    var el = e.target.closest('button[data-sigla]'); if (el) mostrarSigla(el);
  });
  document.addEventListener('focusout', function (e) {
    if (e.target.closest && e.target.closest('button[data-sigla]')) cerrarSigla();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrarSigla(); });
  window.addEventListener('scroll', cerrarSigla, true);
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-sigla]');
    if (el) {
      if (siglaActiva && siglaActiva !== el) delete siglaActiva.dataset.fijada;
      mostrarSigla(el); el.dataset.fijada = '1';
      return;
    }
    if (siglaActiva) delete siglaActiva.dataset.fijada;
    cerrarSigla();
  });

  // ---------- Mes ----------
  function vMes() {
    var p = S.mes.split('-');
    $('#vista').innerHTML = '<div class="seg2"><button data-vm="diario" class="' + (S.vistaMes === 'diario' ? 'on' : '') + '">Diario del mes</button><button data-vm="resumen" class="' + (S.vistaMes === 'resumen' ? 'on' : '') + '">Resumen por meses</button></div>' +
      (S.vistaMes === 'diario' ? '<div class="titulo"><div class="fecha-sel"><button data-mesd="-1" aria-label="Mes anterior">‹</button><b style="min-width:150px;text-align:center;font-size:18px;text-transform:capitalize">' + MESES[Number(p[1]) - 1] + ' ' + p[0] + '</b><button data-mesd="1" aria-label="Mes siguiente">›</button></div></div>' : '') +
      '<div id="m-cuerpo"><p class="vacio">Cargando…</p></div>';
    if (S.vistaMes === 'resumen') return pintarResumen();
    consultarReporte('mes', { mes: S.mes }, $('#m-cuerpo'), function (d) {
      if (!d.ok) { toast(d.error, 'mal'); return; }
      var t = d.total, td = function (v, c) { return '<td class="' + (c || '') + (v < 0 ? ' neg' : '') + '">' + (v === '' ? '' : pesos(v)) + '</td>'; };
      var dineros = function (o) { return td(o.valor, 'c-valor') + td(o.costo, 'c-costo') + td(o.ub, 'c-ub') + td(o.gastosOp) + td(o.uo, 'c-uo') + td(o.otrosIng) + td(o.otrosGas) + td(o.consumo, 'c-cons') + td(o.un, 'c-un'); };
      var nd = d.diasConVenta || 1, prom = {}; ['valor', 'costo', 'ub', 'gastosOp', 'uo', 'otrosIng', 'otrosGas', 'consumo', 'un'].forEach(function (k) { prom[k] = t[k] / nd; });
      $('#m-cuerpo').innerHTML = '<div class="kpis">' + kpi('venta', 'Venta mensual', t.valor) + kpi('ub', 'Utilidad bruta', t.ub) + kpi('uo', 'Utilidad operacional', t.uo) + kpi('venta', 'Promedio por día', d.promedioDia.valor) + kpi('un', 'Utilidad neta del mes', t.un) + '</div>' +
        '<p class="leyenda">Igual a tu Excel: un renglón por día, cantidades por producto y columnas de valor, costo y utilidades. Desliza la tabla hacia la derecha. Pasa el cursor o toca una sigla para ver el nombre del producto. ' + d.diasConVenta + ' días con venta.</p>' +
        '<div class="tabla-wrap"><table class="xl"><thead><tr><th>DÍA</th>' + d.codigos.map(function (c) { return '<th title="' + esc(c + ' = ' + nombreSigla(c, d.nombres)) + '">' + sigla(c, d.nombres) + '</th>'; }).join('') + '<th>VALOR</th><th>COSTO</th><th>UTILIDAD BRUTA</th><th>GASTOS OPERAC.</th><th>UTILIDAD OPERAC.</th><th>OTROS INGRESOS</th><th>OTROS GASTOS</th><th>CONSUMO</th><th>UTILIDAD NETA</th></tr></thead><tbody>' +
        '<tr class="tot"><td>TOTAL MES</td>' + d.codigos.map(function (c) { return celdaSigla(c, t.cant[c] || 0, d.nombres); }).join('') + dineros(t) + '</tr>' +
        '<tr class="tot"><td>PROMEDIO DÍA</td>' + d.codigos.map(function (c) { return celdaSigla(c, Math.round((t.cant[c] || 0) / nd * 10) / 10, d.nombres); }).join('') + dineros(prom) + '</tr>' +
        d.filas.map(function (f) { var o = f.datos; return '<tr><td>' + f.dia + '</td>' + d.codigos.map(function (c) { return celdaSigla(c, o ? (o.cant[c] || '') : '', d.nombres); }).join('') + (o ? dineros(o) : new Array(10).join('<td></td>')) + '</tr>'; }).join('') +
        '</tbody></table></div>' + leyendaSiglas(d.codigos, d.nombres) + (C.SHEET_URL ? '<p style="margin-top:12px"><a class="btn-borde" style="display:flex;align-items:center;justify-content:center;text-decoration:none;color:var(--rey)" href="' + C.SHEET_URL + '" target="_blank" rel="noopener">Abrir la hoja de Google</a></p>' : '');
    });
  }
  function pintarResumen() {
    consultarReporte('resumen', {}, $('#m-cuerpo'), function (d) {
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
  var GUIA_FOTO = '<div class="guia-foto"><b>Fotos de productos</b><p>Todas las fotos del catálogo se muestran en formato vertical <b>4:5</b>. Recomendado: <b>800 × 1000 px</b> (ancho × alto), con el producto en el centro. Las fotos horizontales se recortan automáticamente desde el centro para quedar verticales, y las fotos muy grandes se reducen sin deformarse. Así todas las tarjetas quedan del mismo tamaño.</p></div>';
  function normalCat(c) { return String(c == null ? '' : c).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }
  function categoriasProducto(actual) {
    var cats = ['Combos', 'Temporada', 'Buñuelos', 'Salados', 'Bebidas'];
    S.productos.map(function (p) { return p.categoria; }).concat([actual || '']).forEach(function (c) {
      c = String(c || '').trim();
      if (c && normalCat(c) !== 'otros' && !cats.some(function (x) { return normalCat(x) === normalCat(c); })) cats.push(c);
    });
    cats.push('Otros');
    return cats;
  }
  function guardarProductosLocales() { try { localStorage.setItem('thom_prod', JSON.stringify(S.productos)); } catch (e) {} }
  function eliminarProducto(id, boton) {
    var p = prod(id); if (!p) return;
    if (!confirm('¿Eliminar el producto «' + p.nombre + '»?\n\nDejará de aparecer en el catálogo y en Vender. Las ventas anteriores se conservarán en los informes.')) return;
    if (boton) { boton.disabled = true; boton.textContent = 'Eliminando…'; }
    api('eliminarProducto', { id: id, confirmar: true }).then(function (d) {
      if (!d.ok) throw new Error(d.error === 'Acción no válida' ? 'Para eliminar productos, primero hay que actualizar el servidor del panel.' : (d.error || 'No se pudo eliminar'));
      S.productos = S.productos.filter(function (x) { return x.id !== id; });
      delete S.ticket[id]; guardarProductosLocales();
      if (S.editando && S.editando.id === id) { S.editando = null; S.fotoBlob = null; S.fotoUrl = null; }
      if (S.tab === 'productos') vProductos();
      toast('Producto eliminado. Las ventas anteriores se conservan.', 'ok');
      cargarDatos(false).catch(function () {});
    }).catch(function (e) {
      if (boton) { boton.disabled = false; boton.textContent = 'Eliminar'; }
      toast(e instanceof TypeError ? 'No se pudo conectar. Intenta de nuevo.' : (e.message || 'No se pudo eliminar'), 'mal');
    });
  }
  function vProductos() {
    if (S.editando) return vEditor();
    $('#vista').innerHTML = '<button class="btn-grande amarillo" id="nuevo">+ Nuevo producto con foto</button>' + GUIA_FOTO +
      '<div class="tarjeta lista-p" style="margin-top:12px"><h3>Productos (' + S.productos.length + ')</h3>' + S.productos.map(function (p) {
        return '<div class="it' + (p.activo ? '' : ' inactivo') + '"><img src="' + esc(foto(p)) + '" alt=""><div class="n">' + esc(p.nombre) + '<small>' + pesos(p.precio) + ' · costo ' + pesos(p.costo) + ' · ' + esc(p.categoria) + (p.activo ? '' : ' · oculto') + (p.bajoPedido ? ' · Bajo pedido (1 día antes)' : '') + '</small></div><div class="acciones-p"><button class="btn-borde" data-editar="' + esc(p.id) + '">Editar</button><button class="btn-borde btn-eliminar" data-eliminar="' + esc(p.id) + '" aria-label="Eliminar ' + esc(p.nombre) + '">Eliminar</button></div></div>';
      }).join('') + '</div><p class="leyenda">En Android puedes compartir una foto desde WhatsApp o la galería directo a «THOM Ventas». En iPhone usa «Tomar foto» o «Elegir de galería».</p>';
  }
  function vEditor() {
    var p = S.editando, cats = categoriasProducto(p.categoria), esOtros = normalCat(p.categoria) === 'otros';
    $('#vista').innerHTML = '<div class="tarjeta"><div class="titulo" style="margin-top:0"><h2>' + (p.id ? 'Editar producto' : 'Nuevo producto') + '</h2><button class="btn-borde" id="cancelar">Cancelar</button></div>' +
      '<div class="foto-zona" id="foto-zona">' + (S.fotoUrl || p.foto ? '<img id="foto-prev" src="' + esc(S.fotoUrl || foto(p)) + '" alt="">' : '<div class="ph">Agrega una foto del producto<br><small>Se ajusta sola al formato vertical 4:5</small></div>') + '</div>' +
      '<div class="foto-btns"><label>📷 Tomar foto<input type="file" accept="image/*" capture="environment" id="f-camara"></label><label class="sec">🖼️ Elegir de galería<input type="file" accept="image/*" id="f-galeria"></label></div>' +
      '' + GUIA_FOTO + '<label class="campo"><span>Título</span><input id="p-nombre" maxlength="60" value="' + esc(p.nombre) + '" placeholder="Ej.: Combo natilla y buñuelos"></label>' +
      '<label class="campo"><span>Descripción</span><textarea id="p-desc" rows="3" maxlength="400" placeholder="Qué trae, tamaño, para cuántas personas…">' + esc(p.descripcion) + '</textarea></label>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><label class="campo valor-grande"><span>Precio de venta</span><input id="p-precio" inputmode="numeric" value="' + (p.precio ? pesos(p.precio) : '') + '" placeholder="$ 0"></label>' +
      '<label class="campo valor-grande"><span>Costo unitario</span><input id="p-costo" inputmode="numeric" value="' + (p.costo ? pesos(p.costo) : '') + '" placeholder="$ 0"></label></div>' +
      '<label class="campo"><span>Categoría</span><select id="p-cat">' + cats.map(function (c) { return '<option value="' + esc(c) + '"' + (normalCat(p.categoria) === normalCat(c) ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<label class="campo' + (esOtros ? '' : ' oculto') + '" id="p-cat-nueva-campo"><span>Nombre de la nueva categoría</span><input id="p-cat-nueva" maxlength="30" value="" placeholder="Ej.: Postres" autocomplete="off"><small>Se guardará con este nombre y aparecerá como categoría en el panel y en el catálogo.</small></label>' +
      '<label class="campo"><span>Etiqueta (opcional)</span><input id="p-etq" maxlength="30" value="' + esc(p.etiqueta) + '" placeholder="Ej.: Especial navideño"></label>' +
      '<label class="interruptor">Producto bajo pedido (1 día antes)<input type="checkbox" id="p-pedido"' + (p.bajoPedido ? ' checked' : '') + '></label>' +
      '<p class="leyenda">Si lo activas, el catálogo indicará que el cliente debe pedirlo con 1 día de anticipación.</p>' +
      '<label class="interruptor">Mostrar en el catálogo y en Vender<input type="checkbox" id="p-activo"' + (p.activo !== false ? ' checked' : '') + '></label>' +
      '<div style="margin-top:16px"><button class="btn-grande azul" id="p-guardar">Guardar producto</button></div>' +
      (p.id ? '<div style="margin-top:10px"><button class="btn-borde btn-eliminar" style="width:100%" data-eliminar="' + esc(p.id) + '">Eliminar producto</button></div>' : '') + '</div>';
  }
  function editar(p) { S.editando = p ? Object.assign({}, p) : { nombre: '', descripcion: '', precio: 0, costo: 0, categoria: 'Combos', etiqueta: '', activo: true, bajoPedido: false }; S.fotoBlob = null; S.fotoUrl = null; vEditor(); window.scrollTo(0, 0); }
  function reducir(file) {
    return new Promise(function (ok, mal) {
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, proporcion = 4 / 5;
        var sw = w, sh = h;
        if (w / h > proporcion) sw = h * proporcion; else sh = w * proporcion;
        var sx = (w - sw) / 2, sy = (h - sh) / 2;
        var c = document.createElement('canvas');
        c.width = 800; c.height = 1000;
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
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
    var datos = { id: p.id || '', nombre: $('#p-nombre').value.trim(), descripcion: $('#p-desc').value.trim(), precio: num('#p-precio'), costo: num('#p-costo'), categoria: $('#p-cat').value, etiqueta: $('#p-etq').value.trim(), activo: $('#p-activo').checked, bajoPedido: $('#p-pedido').checked };
    if (normalCat(datos.categoria) === 'otros') {
      var nueva = $('#p-cat-nueva').value.replace(/\s+/g, ' ').trim();
      if (!nueva || ['otros', 'todos'].indexOf(normalCat(nueva)) >= 0) {
        toast('Escribe un nombre para la nueva categoría, distinto de Otros o Todos', 'mal'); $('#p-cat-nueva').focus(); return;
      }
      var existente = categoriasProducto('').filter(function (c) { return normalCat(c) === normalCat(nueva); })[0];
      datos.categoria = existente || nueva;
      datos.categoriaNueva = datos.categoria;
    }
    if (!datos.nombre) { toast('Escribe el título', 'mal'); return; }
    if (!datos.precio) { toast('Escribe el precio', 'mal'); return; }
    var b = $('#p-guardar'); b.disabled = true; b.textContent = S.fotoBlob ? 'Subiendo foto…' : 'Guardando…';
    (S.fotoBlob ? aBase64(S.fotoBlob) : Promise.resolve('')).then(function (b64) {
      if (b64) { datos.imagenBase64 = b64; datos.imagenTipo = 'image/jpeg'; }
      return api('guardarProducto', datos);
    }).then(function (d) {
      if (!d.ok) throw new Error(d.error);
      var terminar = function () {
        guardarProductosLocales(); S.editando = null; S.fotoBlob = null;
        if (S.tab === 'productos') vProductos();
        toast(d.nuevo ? 'Producto creado: ya aparece en el catálogo' : 'Producto actualizado', 'ok');
      };
      if (d.producto) {
        var encontrado = false;
        S.productos = S.productos.map(function (x) { if (x.id === d.producto.id) { encontrado = true; return d.producto; } return x; });
        if (!encontrado) S.productos.push(d.producto);
        S.productos.sort(function (a, b) { return a.orden - b.orden || a.nombre.localeCompare(b.nombre); });
        terminar();
        cargarDatos(false).catch(function () {});
        return;
      }
      return api('productos').then(function (x) { if (x.ok) S.productos = x.productos; terminar(); });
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
    if (d.tab) { cerrarSigla(); S.editando = null; ir(d.tab); return; }
    if (d.sumar) { fijarCantidad(d.sumar, cantDe(d.sumar) + 1); if (navigator.vibrate) navigator.vibrate(12); return; }
    if (d.restar) { fijarCantidad(d.restar, cantDe(d.restar) - 1); return; }
    if (d.calc) { delete S.valores[d.calc]; refrescarTotales(); return; }
    if (b.id === 'v-hoy') { S.fechaVenta = hoyIso(); pintarFechaVenta(); return; }
    if (d.medio) { S.medio = d.medio; pintarTicket(); return; }
    if (b.id === 'limpiar') { S.ticket = {}; S.valores = {}; pintarTicket(); return; }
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
    if (d.eliminar) { eliminarProducto(d.eliminar, b); return; }
    if (d.vh) { S.vistaHoy = d.vh; vHoy(); return; }
    if (b.id === 'cancelar') { S.editando = null; vProductos(); return; }
    if (b.id === 'p-guardar') { guardarProducto(); return; }
    if (b.id === 'salir') { sesion++; limpiarCache(); cerrarSigla(); localStorage.removeItem('thom_pin'); localStorage.removeItem('thom_prod'); S.pin = ''; $('#vista').innerHTML = ''; digitos = ''; pintarPuntos(); $('#app').classList.add('oculto'); $('#tabs').classList.add('oculto'); $('#pin').classList.remove('oculto'); $('#pin-error').textContent = ''; return; }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'f-camara' || e.target.id === 'f-galeria') ponerFoto(e.target.files[0]);
    if (e.target.id === 'h-fecha' && e.target.value) { S.dia = e.target.value; vHoy(); }
    if (e.target.id === 'v-fecha') { var v = e.target.value; S.fechaVenta = (v && v <= hoyIso()) ? v : hoyIso(); pintarFechaVenta(); }
    if (e.target.id === 'p-cat') {
      var otros = normalCat(e.target.value) === 'otros';
      $('#p-cat-nueva-campo').classList.toggle('oculto', !otros);
      if (otros) $('#p-cat-nueva').focus();
    }
    if (e.target.id === 'r-desde' && e.target.value) { S.desde = e.target.value; vRango(); }
    if (e.target.id === 'r-hasta' && e.target.value) { S.hasta = e.target.value; vRango(); }
  });
  document.addEventListener('input', function (e) {
    if (['g-valor', 'p-precio', 'p-costo'].indexOf(e.target.id) >= 0) { var n = Number(e.target.value.replace(/\D/g, '')); e.target.value = n ? pesos(n) : ''; }
    var t = e.target;
    if (t.classList && t.classList.contains('cant')) {
      var idc = t.dataset.cant, txt = t.value.replace(/\D/g, '').slice(0, 4);
      if (txt !== t.value) t.value = txt;
      if (txt === '') return;            // deja escribir; se corrige al salir del campo
      var nc = Math.min(MAX_CANT, Number(txt));
      if (nc < 1) return;
      S.ticket[idc] = nc; delete S.valores[idc];
      refrescarTotales(t);
      return;
    }
    if (t.classList && t.classList.contains('v-valor')) {
      var idv = t.dataset.valor, tv = t.value.replace(/\D/g, '');
      var nv = tv === '' ? null : Math.min(MAX_VALOR, Number(tv));
      t.value = nv == null ? '' : pesos(nv);
      if (nv == null) delete S.valores[idv]; else S.valores[idv] = nv;
      refrescarTotales(t);
    }
  });
  document.addEventListener('focusout', function (e) {
    var t = e.target;
    if (t.classList && t.classList.contains('cant')) {
      var id = t.dataset.cant, n = Number(String(t.value).replace(/\D/g, ''));
      if (!S.ticket[id] && !n) return;
      if (!n) { delete S.ticket[id]; delete S.valores[id]; pintarTicket(); return; }
      t.value = cantDe(id);
    }
    if (t.classList && t.classList.contains('v-valor') && t.value === '') { delete S.valores[t.dataset.valor]; refrescarTotales(); }
  });
  // ---------- Inicio ----------
  pintarTeclado();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
  var guardado = localStorage.getItem('thom_pin');
  if (guardado) { digitos = guardado; pintarPuntos(); probarPin(guardado); }
})();
