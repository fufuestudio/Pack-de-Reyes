import { CONFIG } from './catalogo.js';

const ESTADOS = ['Pendiente de pago', 'Pagado', 'En preparación', 'Enviado', 'Entregado', 'Cancelado'];
const CLASE = {
  'Pendiente de pago': 'e-pendiente', 'Pagado': 'e-pagado', 'En preparación': 'e-preparacion',
  'Enviado': 'e-enviado', 'Entregado': 'e-entregado', 'Cancelado': 'e-cancelado',
};
const LS = 'fufu-panel-clave';
const DEMO = !CONFIG.urlPedidos;

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let clave = '';
let pedidos = [];      // pedidos agrupados
let filtro = 'Todos';
let busqueda = '';
const abiertos = new Set();
let avisoTimer;

// Importe en formato es-ES: 29,95 €
function dineroTxt(v) {
  if (v === '' || v == null) return '';
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^\d,.-]/g, '').replace(',', '.'));
  return Number.isFinite(n) ? `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : String(v);
}

// ---------- Datos de demostración ----------
function datosDemo() {
  const d = (dias) => new Date(Date.now() - dias * 864e5).toISOString();
  const base = (id, dias, cli, email, tel, pack, estado, ninos, extra = {}) => ninos.map((n) => ({
    'Fecha': d(dias), 'Código': id, 'Pack': pack, 'Niño': n[0], 'Apellidos': n[1], 'Niño/niña': n[2], 'Logro': n[3],
    'Color corona': n[4], 'Diseño corona': n[5], 'Libro': n[6], 'Cliente': cli, 'Email': email, 'Teléfono': tel,
    'Dirección': extra.dir ?? 'Calle de Alcalá 123, 2.º B', 'CP': extra.cp ?? '28009', 'Ciudad': extra.ciudad || 'Madrid',
    'Provincia': extra.prov ?? 'Madrid', 'Urgente': extra.envio === 'Envío urgente por Correos' ? 'Sí' : 'No', 'Envío': extra.envio || 'Envío normal por Correos', 'Notas': extra.notas || '',
    'Foto': n[7] || '', 'Estado': estado, 'Notas internas': extra.interna || '', 'Total': extra.total, 'Cód. descuento': extra.cod || '', 'Descuento': extra.dto || '',
  }));
  return [
    ...base('FUFU-26-A1B2', 0.2, 'Laura Martín', 'laura@ejemplo.es', '612 34 56 78', 'Pack Reyes · 1 niño', 'Pendiente de pago',
      [['Lucía', 'Pérez Gómez', 'niña', 'Luz amable — ayuda a los demás', 'Dorado', 'Clásica', 'El camino de la estrella', 'Título: https://drive.google.com/file/d/ejemplo1\nCorona: https://drive.google.com/file/d/ejemplo2']], { total: 29.95 }),
    ...base('FUFU-26-C3D4', 1, 'Javier Ruiz', 'javier.ruiz@ejemplo.es', '+34 699 11 22 33', 'Pack Reyes · 2 niños', 'Pagado',
      [['Mateo', 'Ruiz Soto', 'niño', 'Luz valiente — superó el miedo a la oscuridad', 'Azul', 'Estrellas', 'El pastor y la luz'],
        ['Valeria', 'Ruiz Soto', 'niña', 'Personalizado: aprendió a nadar', 'Rojo', 'Flores', 'La noche de los regalos']],
      { total: 42.95, envio: 'Envío urgente por Correos', dir: 'Avenida de la Constitución 8', cp: '41004', ciudad: 'Sevilla', prov: 'Sevilla', notas: 'Llamar antes de entregar.' }),
    ...base('FUFU-26-E5F6', 3, 'Marta Olmos', 'marta.olmos@ejemplo.es', '0034 655 44 33 22', 'Pack Reyes · 2 niños', 'En preparación',
      [['Hugo', 'Olmos Vega', 'niño', 'Luz generosa — compartió sus juguetes', 'Verde', 'Clásica', 'El camino de la estrella'],
        ['Carmen', 'Olmos Vega', 'niña', 'Luz curiosa — le encanta leer', 'Morado', 'Estrellas', 'El pastor y la luz']],
      { total: 35, envio: 'Entrega en mano en Valladolid', dir: '', cp: '', ciudad: 'Valladolid', prov: '', interna: 'Falta confirmar el diseño de corona de Carmen.' }),
    ...base('FUFU-26-G7H8', 6, 'Pablo Herrero', 'pablo.h@ejemplo.es', '644556677', 'Pack Reyes · 1 niño', 'Enviado',
      [['Sofía', 'Herrero Díaz', 'niña', 'Luz serena — duerme sola', 'Plata', 'Clásica', 'La noche de los regalos']],
      { total: 24.95, cod: 'YOPAL-DEMO42', dto: 5, dir: 'Plaza del Ayuntamiento 1', cp: '15001', ciudad: 'A Coruña', prov: 'A Coruña' }),
    ...base('FUFU-26-J9K0', 10, 'Elena Navarro', 'elena.navarro@ejemplo.es', '+34 677 88 99 00', 'Pack Reyes · 2 niños', 'Cancelado',
      [['Daniel', 'Navarro Ríos', 'niño', 'Luz tranquila — espera con paciencia', 'Dorado', 'Estrellas', 'El pastor y la luz'],
        ['Irene', 'Navarro Ríos', 'niña', 'Luz bondadosa — cuida de su hermano', 'Rosa', 'Flores', 'El camino de la estrella']],
      { total: 39.95, interna: 'Cancelado por la clienta.' }),
  ];
}

// ---------- Agrupar filas (una por niño) en pedidos ----------
function agrupar(filas) {
  const mapa = new Map();
  filas.forEach((f) => {
    const id = String(f['Código'] || '').trim() || `FILA-${f.fila || mapa.size + 1}`;
    if (!mapa.has(id)) {
      mapa.set(id, {
        id, fecha: f['Fecha'], pack: f['Pack'], cliente: f['Cliente'], email: f['Email'], telefono: f['Teléfono'],
        direccion: f['Dirección'], cp: f['CP'], ciudad: f['Ciudad'], provincia: f['Provincia'], urgente: f['Urgente'] === 'Sí', envio: f['Envío'] || (f['Urgente'] === 'Sí' ? 'Envío urgente por Correos' : ''),
        notasCliente: f['Notas'], estado: f['Estado'] || ESTADOS[0], notas: f['Notas internas'] || '',
        total: f['Total'] !== undefined && f['Total'] !== '' ? f['Total'] : (f['Precio'] || ''), ninos: [],
        codigoDescuento: String(f['Cód. descuento'] || '').trim(), descuento: Number(f['Descuento']) || 0,
      });
    }
    const p = mapa.get(id);
    if (f['Notas internas'] && !p.notas) p.notas = f['Notas internas'];
    p.ninos.push({
      nombre: f['Niño'], apellidos: f['Apellidos'], genero: f['Niño/niña'], logro: f['Logro'], color: f['Color corona'],
      diseno: f['Diseño corona'], historia: f['Libro'], foto: f['Foto'],
    });
  });
  const lista = [...mapa.values()];
  lista.forEach((p) => { p.t = Date.parse(p.fecha) || 0; });
  return lista.sort((a, b) => b.t - a.t);
}

// ---------- Utilidades ----------
const fechaTxt = (iso) => {
  const t = new Date(iso);
  return isNaN(t) ? String(iso || '') : t.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
function telefonoIntl(tel) {
  let t = String(tel || '').replace(/[^\d+]/g, '');
  if (!t) return '';
  if (t.startsWith('00')) t = '+' + t.slice(2);
  if (!t.startsWith('+')) t = '+34' + t;
  return t;
}
const norm = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function enlacesFoto(texto) {
  return String(texto || '').split('\n').map((l) => {
    const m = l.match(/^(.*?):?\s*(https?:\/\/\S+)\s*$/);
    return m ? { et: m[1].trim() || 'Foto', url: m[2] } : null;
  }).filter(Boolean);
}
function aviso(txt, error = false) {
  const g = $('#guardado');
  g.textContent = txt;
  g.classList.toggle('err', error);
  clearTimeout(avisoTimer);
  if (!error) avisoTimer = setTimeout(() => { g.textContent = ''; }, 2500);
}

// ---------- Red ----------
async function cargar() {
  $('#msg').textContent = 'Cargando…';
  if (DEMO) { pedidos = pedidos.length ? pedidos : agrupar(datosDemo()); pintar(); return; }
  try {
    const r = await fetch(`${CONFIG.urlPedidos}?accion=pedidos&clave=${encodeURIComponent(clave)}`);
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'error');
    pedidos = agrupar(j.pedidos || []);
    pintar();
  } catch (err) {
    if (err.message === 'clave') { salir('La clave no es correcta.'); return; }
    if (err.message === 'sin_clave_configurada') { salir('El panel aún no tiene clave: configúrala en el Apps Script (función configurarClavePanel).'); return; }
    $('#msg').textContent = 'No se han podido cargar los pedidos. Revisa la conexión y pulsa Actualizar.';
  }
}
async function guardar(id, cambios) {
  const p = pedidos.find((x) => x.id === id);
  if (!p) return;
  if (DEMO) { Object.assign(p, cambios); aviso('Guardado ✓ (demo)'); return true; }
  aviso('Guardando…');
  try {
    const r = await fetch(CONFIG.urlPedidos, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ accion: 'estado', clave, id, ...cambios }),
    });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'error');
    Object.assign(p, cambios);
    aviso('Guardado ✓');
    return true;
  } catch (err) {
    aviso('Error al guardar. Inténtalo de nuevo.', true);
    return false;
  }
}

async function borrar(id) {
  if (DEMO) return true;
  try {
    const r = await fetch(CONFIG.urlPedidos, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ accion: 'borrar', clave, id }),
    });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'error');
    return true;
  } catch (err) {
    return err.message === 'clave' ? 'La clave no es correcta.' : 'No se ha podido eliminar el pedido. Inténtalo de nuevo.';
  }
}

// ---------- Pintar ----------
function visibles() {
  const q = norm(busqueda.trim());
  return pedidos.filter((p) => (filtro === 'Todos' || p.estado === filtro)
    && (!q || norm([p.cliente, p.id, p.email, p.telefono, ...p.ninos.map((n) => `${n.nombre} ${n.apellidos}`)].join(' ')).includes(q)));
}
function pintarFiltros() {
  const cuenta = (e) => (e === 'Todos' ? pedidos.length : pedidos.filter((p) => p.estado === e).length);
  $('#filtros').innerHTML = ['Todos', ...ESTADOS].map((e) =>
    `<button type="button" class="filtro" role="tab" data-f="${esc(e)}" aria-selected="${e === filtro}">${esc(e)}<b>${cuenta(e)}</b></button>`).join('');
}
function opcionesEstado(actual) {
  return ESTADOS.map((e) => `<option${e === actual ? ' selected' : ''}>${e}</option>`).join('');
}
function detalleHtml(p) {
  const tel = telefonoIntl(p.telefono);
  const ninos = p.ninos.map((n) => {
    const fotos = enlacesFoto(n.foto);
    return `<div class="nino"><strong>${esc(n.nombre)} ${esc(n.apellidos)}</strong><dl>
      <dt>Género</dt><dd>${esc(n.genero)}</dd><dt>Logro</dt><dd>${esc(n.logro)}</dd>
      <dt>Corona</dt><dd>${esc(n.diseno)} · ${esc(n.color)}</dd><dt>Historia</dt><dd>${esc(n.historia)}</dd>
      <dt>Fotos</dt><dd>${fotos.length ? `<span class="fotos">${fotos.map((f) => `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.et)}</a>`).join('')}</span>` : esc(n.foto || 'Sin foto')}</dd></dl></div>`;
  }).join('');
  return `<div class="detalle">
    <section><h2>Niños (${p.ninos.length})</h2>${ninos}</section>
    <section><h2>Envío</h2><div>${esc(p.cliente)}<br>${esc(p.direccion)}<br>${esc(p.cp)} ${esc(p.ciudad)}${p.provincia ? ` (${esc(p.provincia)})` : ''}${p.envio ? `<br><strong>${esc(p.envio)}</strong>` : ''}${p.total !== '' ? `<br>Total: <strong>${esc(dineroTxt(p.total))}</strong>` : ''}${p.codigoDescuento ? `<br>Código de descuento: ${esc(p.codigoDescuento)} (−${esc(dineroTxt(p.descuento || 0))})` : ''}</div>
      ${p.notasCliente ? `<p class="dato">Nota del cliente: ${esc(p.notasCliente)}</p>` : ''}</section>
    <section><h2>Contacto</h2><div class="dato">${esc(p.email)} · ${esc(p.telefono)}</div><div class="contacto">
      ${p.email ? `<a href="mailto:${esc(p.email)}">Correo</a>` : ''}
      ${tel ? `<a href="tel:${esc(tel)}">Llamar</a><a href="https://wa.me/${esc(tel.slice(1))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div></section>
    <section><h2>Notas internas</h2><textarea rows="3" data-notas="${esc(p.id)}" aria-label="Notas internas">${esc(p.notas)}</textarea>
      <div class="notas-acc"><button type="button" class="btn" data-guardar="${esc(p.id)}">Guardar</button></div></section>
    <section class="zona-peligro" data-peligro="${esc(p.id)}">
      <button type="button" class="btn btn-peligro" data-eliminar="${esc(p.id)}">Eliminar pedido</button>
    </section>
  </div>`;
}
function tarjeta(p) {
  const nombres = p.ninos.map((n) => n.nombre).filter(Boolean).join(', ');
  const abierto = abiertos.has(p.id);
  return `<article class="pedido" data-id="${esc(p.id)}">
    <button type="button" class="x-eliminar" data-eliminar-x="${esc(p.id)}" aria-label="Eliminar pedido ${esc(p.id)}" title="Eliminar pedido">✕</button>
    <div class="resumen" role="button" tabindex="0" aria-expanded="${abierto}">
      <div class="fila-1"><span class="id">${esc(p.id)}</span><span class="fecha">${esc(fechaTxt(p.fecha))}</span></div>
      <div class="cliente">${esc(p.cliente)}</div>
      <div class="dato">Niños: ${esc(nombres)}</div>
      <div class="dato">${esc(p.pack)}${p.total !== '' ? ` · <strong>${esc(dineroTxt(p.total))}</strong>` : ''}${p.codigoDescuento ? ` <span class="distintivo-dto" title="${esc(p.codigoDescuento)}">YOPAL −${esc(String(p.descuento || 5).replace('.', ','))} €</span>` : ''}</div>
      ${p.envio ? `<div class="dato">${esc(p.envio)}</div>` : ''}
      <div class="fila-estado"><select class="estado ${CLASE[p.estado] || ''}" data-estado="${esc(p.id)}" aria-label="Estado del pedido">${opcionesEstado(p.estado)}</select></div>
    </div>
    <div class="confirma-tarjeta" hidden></div>${abierto ? detalleHtml(p) : ''}</article>`;
}
function pintar() {
  pintarFiltros();
  const v = visibles();
  $('#msg').textContent = v.length ? '' : (pedidos.length ? 'Ningún pedido coincide con el filtro.' : 'Aún no hay pedidos.');
  $('#lista').innerHTML = v.map(tarjeta).join('');
}

// ---------- Acceso ----------
function mostrarAcceso(error) {
  $('#panel').hidden = true;
  $('#acceso').hidden = false;
  const e = $('#acceso-error');
  e.hidden = !error;
  e.textContent = error || '';
}
function salir(error) {
  try { localStorage.removeItem(LS); } catch { /* nada */ }
  clave = '';
  pedidos = [];
  mostrarAcceso(error);
}
async function entrar() {
  $('#acceso').hidden = true;
  $('#panel').hidden = false;
  await cargar();
}

$('#form-acceso').addEventListener('submit', (e) => {
  e.preventDefault();
  clave = $('#clave').value.trim();
  if (!clave) return;
  try { localStorage.setItem(LS, clave); } catch { /* nada */ }
  $('#clave').value = '';
  entrar();
});
$('#salir').addEventListener('click', () => salir());
$('#actualizar').addEventListener('click', cargar);
$('#buscar').addEventListener('input', (e) => { busqueda = e.target.value; pintar(); });
$('#filtros').addEventListener('click', (e) => {
  const b = e.target.closest('[data-f]');
  if (b) { filtro = b.dataset.f; pintar(); }
});
const alternar = (res) => {
  const id = res.closest('.pedido').dataset.id;
  if (abiertos.has(id)) abiertos.delete(id); else abiertos.add(id);
  pintar();
};
$('#lista').addEventListener('click', async (e) => {
  const avisoHtml = (id) => `<p class="aviso-peligro" role="alert">¿Seguro? Se borrará el pedido ${esc(id)} de la Hoja y no se puede deshacer.</p>
      <div class="acc-peligro"><button type="button" class="btn btn-peligro-fuerte" data-eliminar-si="${esc(id)}">Sí, eliminar</button>
      <button type="button" class="btn btn-linea" data-eliminar-no="${esc(id)}">Cancelar</button></div>`;
  const x = e.target.closest('[data-eliminar-x]');
  if (x) {
    const art = x.closest('.pedido');
    art.classList.add('confirmando');
    const c = art.querySelector(':scope > .confirma-tarjeta');
    c.innerHTML = avisoHtml(x.dataset.eliminarX);
    c.hidden = false;
    return;
  }
  const el = e.target.closest('[data-eliminar]');
  if (el) {
    const id = el.dataset.eliminar;
    el.closest('.zona-peligro').innerHTML = avisoHtml(id);
    return;
  }
  const no = e.target.closest('[data-eliminar-no]');
  if (no) {
    const id = no.dataset.eliminarNo;
    const c = no.closest('.confirma-tarjeta');
    if (c) {
      c.innerHTML = '';
      c.hidden = true;
      c.closest('.pedido').classList.remove('confirmando');
    } else {
      no.closest('.zona-peligro').innerHTML = `<button type="button" class="btn btn-peligro" data-eliminar="${esc(id)}">Eliminar pedido</button>`;
    }
    return;
  }
  const si = e.target.closest('[data-eliminar-si]');
  if (si) {
    const id = si.dataset.eliminarSi;
    const botones = si.closest('.zona-peligro, .confirma-tarjeta').querySelectorAll('button');
    botones.forEach((b) => { b.disabled = true; });
    si.textContent = 'Eliminando…';
    const res = await borrar(id);
    if (res === true) {
      pedidos = pedidos.filter((x) => x.id !== id);
      abiertos.delete(id);
      pintar();
      aviso('Pedido eliminado');
    } else {
      botones.forEach((b) => { b.disabled = false; });
      si.textContent = 'Sí, eliminar';
      aviso(res, true);
    }
    return;
  }
  const g = e.target.closest('[data-guardar]');
  if (g) {
    const id = g.dataset.guardar;
    guardar(id, { notas: $(`[data-notas="${CSS.escape(id)}"]`).value });
    return;
  }
  if (e.target.closest('select, a, textarea, .detalle, .confirma-tarjeta, [data-eliminar-x]')) return;
  const res = e.target.closest('.resumen');
  if (res) alternar(res);
});
$('#lista').addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('resumen')) { e.preventDefault(); alternar(e.target); }
});
$('#lista').addEventListener('change', async (e) => {
  const s = e.target.closest('[data-estado]');
  if (!s) return;
  const p = pedidos.find((x) => x.id === s.dataset.estado);
  const previo = p.estado;
  s.className = `estado ${CLASE[s.value] || ''}`;
  const ok = await guardar(p.id, { estado: s.value });
  if (ok === false) { s.value = previo; s.className = `estado ${CLASE[previo] || ''}`; return; }
  pintarFiltros();
  if (filtro !== 'Todos') pintar();
});

// ---------- Inicio ----------
if (typeof document !== 'undefined') {
  if (DEMO) {
    const b = $('#banda');
    b.hidden = false;
    b.textContent = 'Modo demostración: pedidos de ejemplo; los cambios no se guardan.';
    entrar();
  } else {
    try { clave = localStorage.getItem(LS) || ''; } catch { clave = ''; }
    if (clave) entrar(); else mostrarAcceso();
  }
}
