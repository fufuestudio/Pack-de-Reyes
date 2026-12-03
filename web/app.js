import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import opentype from 'opentype.js';
import { generaCorona, aSTL, caracterDisponible, perfilesCorona } from './lib/crown.mjs';
import { svgCoronaIlustrada } from './lib/ilustracion.js';
import { CONFIG, PACKS, ENVIOS, PAGO, LOGROS, COLORES, DISENOS_CORONA, MAX_LETRAS_NOMBRE, CERTIFICADO_DORSO } from './catalogo.js';
import { HISTORIAS, historiasDelPack } from './historias.js';
import { svgNombre } from './lib/titulo.js';
import { NARRADORA } from './narradora.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dinero = (n) => `${Number(n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${CONFIG.moneda}`;
const MODO_TALLER = new URLSearchParams(location.search).has('taller');
const CLAVE = `fufu-pack-reyes-${CONFIG.anio}-v2`;

// =====================================================================
//  Estado
// =====================================================================
const ninoNuevo = () => ({ nombre: '', apellidos: '', genero: '', logro: '', logroTexto: '', color: 'Amarillo', diseno: 'clasica' });
let estado = { idx: 0, pack: null, ninos: [], envio: {}, pagina: 0, vista: 'corona', enviado: null, descuento: null };
try {
  const g = JSON.parse(localStorage.getItem(CLAVE) || 'null');
  if (g && typeof g === 'object') estado = { ...estado, ...g, enviado: null, idx: g.enviado ? 0 : (g.idx || 0) };
} catch { /* sin almacenamiento */ }
// Migra pedidos guardados con la casilla antigua «urgente»
if (estado.envio && !estado.envio.modalidad && estado.envio.urgente) estado.envio.modalidad = 'urgente';
const guarda = () => { try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch { /* nada */ } };

const packActual = () => PACKS.find((p) => p.id === estado.pack);

// Fechas, modalidades y totales
const fechaDe = (iso) => new Date(iso + 'T00:00:00');
const fmtFecha = (d) => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
const hoy0 = () => { const h = new Date(); h.setHours(0, 0, 0, 0); return h; };
const envioDe = (id) => ENVIOS.find((e) => e.id === id);
const envioCerrado = (id) => (id === 'normal' && hoy0() > fechaDe(CONFIG.fechaLimite)) || (id === 'urgente' && hoy0() > fechaDe(CONFIG.fechaLimiteUrgente));
const detalleEnvio = (e) => e.detalle.replaceAll('{fechaLimite}', fmtFecha(fechaDe(CONFIG.fechaLimite))).replaceAll('{fechaLimiteUrgente}', fmtFecha(fechaDe(CONFIG.fechaLimiteUrgente)));
const envioDesde = () => !!modalidadActual()?.desde;
const modalidadActual = () => (estado.envio.modalidad && envioDe(estado.envio.modalidad)) || null;
const importes = () => {
  const pack = packActual()?.precio ?? 0;
  const envio = modalidadActual()?.precio ?? 0;
  // Código de descuento (solo con la Hoja de pedidos conectada; el servidor lo revalida al enviar)
  const descuento = CONFIG.urlPedidos && estado.descuento ? Math.min(Number(estado.descuento.importe) || 0, pack + envio) : 0;
  return { pack, envio, descuento, total: Math.max(0, Math.round((pack + envio - descuento) * 100) / 100) };
};
const logroDe = (n) => {
  if (!n) return null;
  if (n.logro === 'propio') {
    const c = COLORES.find((x) => x.color === n.color) || COLORES[0];
    let t = (n.logroTexto || '').trim().replace(/\.$/, '');
    if (t) t = t.charAt(0).toLowerCase() + t.slice(1);
    return { id: 'propio', luz: c.luz, color: c.color, hex: c.hex, resumen: n.logroTexto, texto: t ? `Significa que ${t}.` : 'Significa que ha tenido un año muy especial.' };
  }
  return LOGROS.find((l) => l.id === n.logro) || null;
};

// Lista de pantallas del configurador (una pregunta por pantalla)
const TITULOS = { pack: 'Elige tu pack', datos: '¿Cómo se llama?', logro: 'Su logro del año', corona: 'Su Corona Real', vista: 'Así queda su pack', envio: 'Datos de envío', resumen: 'Revisa tu pedido' };
function pantallas() {
  const l = [{ id: 'pack' }];
  estado.ninos.forEach((_, i) => ['datos', 'logro', 'corona', 'vista'].forEach((id) => l.push({ id, i })));
  l.push({ id: 'envio' }, { id: 'resumen' });
  return l;
}
const pantallaActual = () => pantallas()[Math.min(estado.idx, pantallas().length - 1)];
const indiceNino = () => pantallaActual().i ?? 0;
const ninoActual = () => estado.ninos[indiceNino()] || estado.ninos[0];

// =====================================================================
//  Portada
// =====================================================================
function pintaPlazo() {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const lim = new Date(CONFIG.fechaLimite + 'T00:00:00');
  const urg = new Date(CONFIG.fechaLimiteUrgente + 'T00:00:00');
  const dias = Math.round((lim - hoy) / 864e5);
  const diasU = Math.round((urg - hoy) / 864e5);
  const fmt = (d) => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
  let html, mini;
  if (dias >= 0) {
    html = `<span>Pedidos hasta el <strong>${fmt(lim)}</strong></span><span><b>${dias}</b> ${dias === 1 ? 'día' : 'días'} para que llegue a tiempo</span>`;
    mini = `Quedan ${dias} días para pedir`;
  } else if (diasU >= 0) {
    html = `<span>Último plazo con <strong>envío urgente</strong> hasta el ${fmt(urg)}</span>`;
    mini = 'Solo envío urgente';
  } else {
    html = '<span>El plazo para Reyes ha terminado. ¡Gracias!</span>';
    mini = 'Plazo cerrado';
  }
  $('#plazo').innerHTML = html;
  $('#plazo-mini').textContent = mini;
  $('#anio-pie').textContent = CONFIG.anio;
  const precios = PACKS.filter((p) => p.disponible && p.precio != null).map((p) => p.precio);
  const desde = $('#desde-precio');
  if (desde && precios.length) { desde.innerHTML = `Desde <strong>${dinero(Math.min(...precios)).replace(',00', '')}</strong>`; desde.hidden = false; }
}

function preparaCarrusel() {
  const c = $('#carrusel'), p = $('#puntos');
  const n = c.children.length;
  p.innerHTML = '<i></i>'.repeat(n);
  const marca = () => {
    const i = Math.round(c.scrollLeft / (c.children[0].getBoundingClientRect().width + 12));
    [...p.children].forEach((d, k) => d.classList.toggle('activo', k === Math.min(i, n - 1)));
  };
  c.addEventListener('scroll', () => requestAnimationFrame(marca), { passive: true });
  marca();
}

function textoBotonAbrir() {
  const t = estado.pack ? 'Continuar mi pedido' : 'Personalizar mi pack';
  $$('[data-abrir]').forEach((b) => { if (!b.closest('#estela-portada')) b.textContent = t; });
  $$('.reiniciar-portada').forEach((a) => { a.hidden = !estado.pack; });
  const rr = $('#reiniciar');
  if (rr) rr.hidden = !(estado.idx > 0 || estado.pack);
}

function reinicia(e) {
  e?.preventDefault?.();
  if (!confirm('¿Empezar de nuevo? Se borrarán los datos y las fotos de este pedido.')) return;
  estado = { idx: 0, pack: null, ninos: [], envio: {}, pagina: 0, vista: 'corona', enviado: null, descuento: null };
  guarda();
  if (three) three.clave = '';
  textoBotonAbrir();
  if (!$('#app').hidden) muestra(0);
}
$$('.reiniciar-portada').forEach((a) => a.addEventListener('click', reinicia));
$('#reiniciar').addEventListener('click', reinicia);

// =====================================================================
//  Estela, la paje narradora (voz grabada con ElevenLabs en audio/<clave>.mp3)
// =====================================================================
const CLAVE_VOZ = 'fufu-voz';
let vozActiva = true;
try { vozActiva = localStorage.getItem(CLAVE_VOZ) !== 'no'; } catch { /* nada */ }
const voz = new Audio();
voz.preload = 'auto';
let fraseActual = null, temporizadorTexto = null;

function escribe(el, texto, msTotal) {
  clearInterval(temporizadorTexto);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = texto; return; }
  let i = 0;
  const paso = Math.max(12, Math.min(70, msTotal / texto.length));
  el.textContent = '';
  temporizadorTexto = setInterval(() => {
    i += 2;
    el.textContent = texto.slice(0, i);
    el.scrollTop = el.scrollHeight; // el texto sube solo mientras habla
    if (i >= texto.length) { el.textContent = texto; clearInterval(temporizadorTexto); }
  }, paso * 2);
}

function habla(clave, el, caja) {
  const texto = NARRADORA.frases[clave];
  if (!texto || !el) return;
  fraseActual = { clave, el, caja };
  voz.pause();
  caja?.classList.remove('hablando');
  if (!vozActiva) { escribe(el, texto, texto.length * 22); return; }
  voz.src = `audio/${clave}.mp3`;
  let empezado = false;
  const arranca = () => {
    if (empezado) return; empezado = true;
    escribe(el, texto, (voz.duration && isFinite(voz.duration) ? voz.duration * 1000 * 0.92 : texto.length * 55));
  };
  voz.onloadedmetadata = arranca;
  setTimeout(arranca, 400); // por si el audio tarda o no existe
  caja?.classList.add('hablando');
  voz.play().catch(() => caja?.classList.remove('hablando'));
}
const callaEstela = () => { voz.pause(); $$('.hablando').forEach((e) => e.classList.remove('hablando')); };
voz.addEventListener('ended', callaEstela);
voz.addEventListener('error', callaEstela);

function pintaBotonVoz() {
  const b = $('#narradora-voz');
  b.textContent = vozActiva ? '🔊' : '🔇';
  b.setAttribute('aria-pressed', String(!vozActiva));
  b.setAttribute('aria-label', vozActiva ? 'Silenciar la voz' : 'Activar la voz');
}
$('#narradora-voz').addEventListener('click', () => {
  vozActiva = !vozActiva;
  try { localStorage.setItem(CLAVE_VOZ, vozActiva ? 'si' : 'no'); } catch { /* nada */ }
  pintaBotonVoz();
  if (!vozActiva) callaEstela();
  else if (fraseActual) habla(fraseActual.clave, fraseActual.el, fraseActual.caja);
});
$('#narradora-repetir').addEventListener('click', () => {
  if (!vozActiva) { vozActiva = true; try { localStorage.setItem(CLAVE_VOZ, 'si'); } catch { /* nada */ } pintaBotonVoz(); }
  if (fraseActual) habla(fraseActual.clave, fraseActual.el, fraseActual.caja);
});
// En la portada
$('#estela-boton').addEventListener('click', () => {
  $('#estela-boton').hidden = true;
  $('#estela-portada').hidden = false;
  if (!vozActiva) { vozActiva = true; try { localStorage.setItem(CLAVE_VOZ, 'si'); } catch { /* nada */ } }
  habla('bienvenida', $('#estela-portada-texto'), $('#estela-portada'));
});
$('#estela-cerrar').addEventListener('click', () => {
  callaEstela();
  $('#estela-portada').hidden = true;
  $('#estela-boton').hidden = false;
});

// =====================================================================
//  Abrir / cerrar el configurador (con el botón atrás del móvil)
// =====================================================================
let cerrandoApp = false;
function abreApp() {
  $('#estela-portada').hidden = true;
  $('#estela-boton').hidden = false;
  $('#app').hidden = false;
  document.body.classList.add('app-abierta');
  history.pushState({ fufu: true }, '');
  muestra(estado.idx);
}
function cierraApp() {
  callaEstela();
  $('#app').hidden = true;
  document.body.classList.remove('app-abierta');
  textoBotonAbrir();
}
$$('[data-abrir]').forEach((b) => b.addEventListener('click', abreApp));
$('#cerrar').addEventListener('click', () => {
  if (history.state?.fufu) { cerrandoApp = true; history.back(); } else cierraApp();
});
window.addEventListener('popstate', () => {
  if ($('#app').hidden) return;
  if (cerrandoApp) { cerrandoApp = false; cierraApp(); return; }
  if (estado.idx > 0) {
    muestra(estado.idx - 1);
    history.pushState({ fufu: true }, '');
  } else cierraApp();
});

// =====================================================================
//  Pantallas
// =====================================================================
function muestra(idx) {
  const lista = pantallas();
  estado.idx = Math.max(0, Math.min(idx, lista.length - 1));
  guarda();
  textoBotonAbrir();
  const p = lista[estado.idx];
  const n = ninoActual();

  // Cabecera
  const total = lista.length;
  $('#app-paso').textContent = p.i != null && estado.ninos.length > 1
    ? `Paso ${estado.idx + 1} de ${total} · Niño ${p.i + 1} de ${estado.ninos.length}`
    : `Paso ${estado.idx + 1} de ${total}`;
  $('#app-titulo').textContent = TITULOS[p.id];
  $('#barra').style.width = `${((estado.idx + 1) / total) * 100}%`;
  const chip = $('#chip-nino');
  if (p.i != null && n?.nombre.trim() && p.id !== 'datos') {
    const l = logroDe(n);
    chip.innerHTML = `<i style="background:${l ? l.hex : 'var(--linea)'}"></i>${esc(n.nombre.trim())}`;
    chip.hidden = false;
  } else chip.hidden = true;

  // Cuerpo
  $$('.pantalla').forEach((s) => s.classList.toggle('visible', s.dataset.p === p.id));
  $('#cuerpo').scrollTop = 0;

  // Botones
  $('#atras').hidden = estado.idx === 0;
  $('#siguiente').hidden = p.id === 'resumen';
  const sig = lista[estado.idx + 1];
  $('#siguiente').textContent =
    p.id === 'envio' ? 'Ver resumen'
      : p.id === 'vista' && sig?.id === 'datos' ? 'Siguiente niño'
        : p.id === 'vista' ? 'Datos de envío' : 'Siguiente';
  limpiaError();

  // Contenido de cada pantalla
  if (p.id === 'pack') pintaPacks();
  if (p.id === 'datos') { pintaDatos(); estado.pagina = 0; }
  if (p.id === 'logro') pintaLogros();
  if (p.id === 'corona') pintaDisenos();
  if (p.id === 'vista') pintaVistaTexto();
  if (p.id === 'envio') pintaEnvio();
  if (p.id === 'resumen') pintaResumen();
  pintaEscenario();
  habla(p.id, $('#narradora-texto'), $('#narradora'));
}

// Vista previa de arriba según la pantalla
function pintaEscenario() {
  const p = pantallaActual();
  const esc_ = $('#escenario');
  const modos = { datos: 'libro', logro: 'ilus', corona: 'corona3d', vista: 'vista' };
  const modo = modos[p.id] || 'ninguno';
  esc_.dataset.modo = modo;
  $('#esc-tabs').hidden = modo !== 'vista';
  let item = modo;
  if (modo === 'vista') {
    item = { corona: 'corona3d', cuento: 'libro', cert: 'cert' }[estado.vista];
    $$('#esc-tabs [data-vista]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.vista === estado.vista)));
  }
  $$('.esc-item').forEach((el) => el.classList.toggle('visible', el.dataset.item === item));
  $('.esc-item[data-item="libro"]').classList.toggle('solo-portada', p.id === 'datos');
  if (item === 'libro') pintaLibro();
  if (item === 'ilus') pintaIlusLogro();
  if (item === 'cert') pintaCertificado();
  if (item === 'corona3d') actualizaCorona();
  mideEncogible();
}

// ---------- Vista previa que se encoge al hacer scroll (móvil) ----------
// #escenario es la caja sticky (altura --h); su interior se escala con --s (sin cambiar el tamaño del canvas 3D);
// #esc-hueco reserva la altura completa H en el flujo; #esc-cola añade el relleno necesario para poder encogerla del todo.
const mqAncho = window.matchMedia('(min-width: 900px)');
const ENC_MIN = 120; // altura mínima (px) de la vista previa encogida
const MODOS_ENCOGIBLES = ['libro', 'ilus']; // en corona3d y vista la vista previa es un bloque normal
const esEncogible = () => MODOS_ENCOGIBLES.includes($('#escenario').dataset.modo);
const encogible = { H: 0, hMin: ENC_MIN, raf: 0 };
const prefiereMenosMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// En móvil el escenario vive dentro del cuerpo con scroll; en escritorio es la columna izquierda de la cuadrícula.
function colocaEscenario() {
  const esc_ = $('#escenario'), cuerpo = $('#cuerpo'), hueco = $('#esc-hueco');
  if (mqAncho.matches) {
    if (esc_.parentNode === cuerpo) cuerpo.before(esc_);
  } else if (esc_.parentNode !== cuerpo) {
    cuerpo.prepend(hueco);
    cuerpo.prepend(esc_);
  }
}

function mideEncogible() {
  colocaEscenario();
  const esc_ = $('#escenario'), cuerpo = $('#cuerpo'), hueco = $('#esc-hueco'), cola = $('#esc-cola');
  if (mqAncho.matches) {
    esc_.style.cssText = '';
    esc_.classList.toggle('encogida', false);
    esc_.classList.remove('no-encogible');
    hueco.style.height = ''; cola.style.height = '';
    encogible.H = 0;
    return;
  }
  const H = esc_.dataset.modo === 'ninguno' ? 0 : $('#esc-interior').offsetHeight;
  encogible.H = H;
  encogible.hMin = Math.min(ENC_MIN, H * 0.7);
  hueco.style.height = `${H}px`;
  esc_.classList.toggle('no-encogible', !esEncogible());
  const top = cuerpo.scrollTop;
  cola.style.height = '0px';
  if (!esEncogible()) {
    esc_.style.setProperty('--s', '1');
    esc_.style.setProperty('--h', `${H}px`);
    esc_.classList.remove('encogida');
    return;
  }
  if (H > 0 && cuerpo.clientHeight > 0) {
    const resto = cola.getBoundingClientRect().top - hueco.getBoundingClientRect().bottom;
    const falta = cuerpo.clientHeight - encogible.hMin - resto - 10;
    cola.style.height = `${Math.max(0, Math.ceil(falta))}px`;
  }
  cuerpo.scrollTop = top;
  actualizaEncogible();
}

function actualizaEncogible() {
  const { H, hMin } = encogible;
  const esc_ = $('#escenario');
  if (mqAncho.matches || !H) return;
  if (!esEncogible()) {
    esc_.style.setProperty('--s', '1');
    esc_.style.setProperty('--h', `${H}px`);
    esc_.classList.remove('encogida');
    return;
  }
  const t = $('#cuerpo').scrollTop;
  const h = Math.max(hMin, H - t);
  esc_.style.setProperty('--h', `${h.toFixed(1)}px`);
  esc_.style.setProperty('--s', (h / H).toFixed(4));
  esc_.classList.toggle('encogida', t > 8);
}

$('#cuerpo').addEventListener('scroll', () => {
  if (encogible.raf) return;
  encogible.raf = requestAnimationFrame(() => { encogible.raf = 0; actualizaEncogible(); });
}, { passive: true });
window.addEventListener('resize', mideEncogible);
mqAncho.addEventListener('change', mideEncogible);
{
  const ro = new ResizeObserver(mideEncogible);
  ro.observe($('#cuerpo'));
  $$('.pantalla').forEach((el) => ro.observe(el));
  ro.observe($('#narradora'));
}
// Encogida: el toque solo la agranda (no gira la corona, no pasa de página…)
['pointerdown', 'mousedown', 'touchstart', 'click'].forEach((tipo) => {
  $('#escenario').addEventListener(tipo, (e) => {
    if (mqAncho.matches || !esEncogible() || !$('#escenario').classList.contains('encogida')) return;
    e.stopPropagation();
    if (tipo === 'click') {
      e.preventDefault();
      $('#cuerpo').scrollTo({ top: 0, behavior: prefiereMenosMovimiento() ? 'auto' : 'smooth' });
    }
  }, true);
});
$('#esc-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-vista]');
  if (!b) return;
  estado.vista = b.dataset.vista; estado.pagina = 0; guarda(); pintaEscenario();
});

// ---------- Pack ----------
function pintaPacks() {
  $('#packs').innerHTML = PACKS.map((p) => `
    <button type="button" class="opcion pack" data-pack="${p.id}" aria-pressed="${estado.pack === p.id}" ${p.disponible ? '' : 'disabled'}>
      ${p.nota ? `<span class="etiqueta">${esc(p.nota)}</span>` : ''}
      <img src="${esc(p.imagen || 'img/pack-uno.webp')}" alt="" loading="lazy" width="96" height="96">
      <span>
        <span class="titulo">${esc(p.titulo)}</span>
        <span class="sub">${p.ninos === 1 ? 'Corona, libro, certificado, carta y pegatinas' : `${p.ninos} coronas, ${p.ninos} libros que se leen juntos, ${p.ninos} certificados, cartas y pegatinas`}</span>
        ${p.precio != null ? `<span class="precio">${dinero(p.precio)}</span>` : ''}
      </span>
    </button>`).join('');
}
$('#packs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-pack]');
  if (!b || b.disabled) return;
  estado.pack = b.dataset.pack;
  const n = packActual().ninos;
  while (estado.ninos.length < n) estado.ninos.push(ninoNuevo());
  estado.ninos.length = n;
  guarda(); pintaPacks(); limpiaError();
});

// ---------- Datos del niño ----------
const formDatos = $('#form-datos');
function pintaDatos() {
  const n = ninoActual();
  formDatos.nombre.value = n.nombre;
  formDatos.apellidos.value = n.apellidos;
  $$('input[name="genero"]', formDatos).forEach((r) => { r.checked = r.value === n.genero; });
  avisoNombre();
  pintaFoto();
}
const RECORTE0 = { x: 50, y: 50, zoom: 1 };
const recorteDe = (r) => ({ ...RECORTE0, ...(r || {}) });
const estiloImg = (r) => {
  const { x, y, zoom } = recorteDe(r);
  return `width:100%;height:100%;display:block;object-fit:cover;object-position:${x}% ${y}%;transform:scale(${zoom});transform-origin:${x}% ${y}%`;
};
// Foto redonda con su encuadre; la misma en el formulario, el libro y el resumen
function htmlFoto(dataUrl, recorte, clase, estilo) {
  return `<div class="${clase}" style="overflow:hidden;border-radius:50%;${estilo || ''}"><img src="${esc(dataUrl)}" alt="" style="${estiloImg(recorte)}"></div>`;
}
// Las dos fotos posibles de cada niño
const FOTOS = [
  { foto: 'foto', rec: 'fotoRecorte', id: 'foto', textoAnadir: '📷 Añadir su foto', textoCambiar: '📷 Cambiar su foto' },
  { foto: 'foto2', rec: 'foto2Recorte', id: 'foto2', textoAnadir: '📷 Añadir otra foto', textoCambiar: '📷 Cambiar esta foto' },
];
function pintaFoto() {
  const n = ninoActual();
  FOTOS.forEach((f) => {
    const hay = !!n[f.foto];
    const mini = $(`#${f.id}-mini`);
    mini.innerHTML = hay ? htmlFoto(n[f.foto], n[f.rec], 'foto-mini', '') : '';
    mini.hidden = !hay;
    $(`#${f.id}-quitar`).hidden = !hay;
    $(`#${f.id}-ajustar`).hidden = !hay;
    $(`#${f.id}-boton`).textContent = hay ? f.textoCambiar : f.textoAnadir;
  });
  $('#foto2-bloque').hidden = !n.foto;
  $('#foto-privacidad').hidden = !n.foto;
  $('#foto-consentimiento').checked = !!n.fotoOk;
}

// ---------- Editor de encuadre ----------
let edicion = null; // { f, rec }
const circuloEditor = $('#editor-circulo');
function abreEditor(f) {
  const n = ninoActual();
  if (!n[f.foto]) return;
  edicion = { f, rec: recorteDe(n[f.rec]) };
  circuloEditor.innerHTML = htmlFoto(n[f.foto], edicion.rec, 'foto-redonda', 'width:100%;height:100%');
  $('#editor-zoom').value = edicion.rec.zoom;
  $('#editor-foto').hidden = false;
  $('#editor-listo').focus();
}
const pintaEditor = () => { const im = circuloEditor.querySelector('img'); if (im && edicion) im.style.cssText = estiloImg(edicion.rec); };
const limita = (v) => Math.max(0, Math.min(100, v));
let arrastre = null;
circuloEditor.addEventListener('pointerdown', (e) => {
  if (!edicion) return;
  arrastre = { id: e.pointerId, px: e.clientX, py: e.clientY };
  circuloEditor.setPointerCapture?.(e.pointerId);
  e.preventDefault();
});
circuloEditor.addEventListener('pointermove', (e) => {
  if (!arrastre || e.pointerId !== arrastre.id || !edicion) return;
  const lado = circuloEditor.getBoundingClientRect().width || 1;
  const r = edicion.rec;
  r.x = limita(r.x - ((e.clientX - arrastre.px) / lado) * 100 / r.zoom);
  r.y = limita(r.y - ((e.clientY - arrastre.py) / lado) * 100 / r.zoom);
  arrastre.px = e.clientX; arrastre.py = e.clientY;
  pintaEditor();
});
const sueltaArrastre = (e) => { if (arrastre && e.pointerId === arrastre.id) arrastre = null; };
circuloEditor.addEventListener('pointerup', sueltaArrastre);
circuloEditor.addEventListener('pointercancel', sueltaArrastre);
$('#editor-zoom').addEventListener('input', (e) => {
  if (!edicion) return;
  edicion.rec.zoom = Math.max(1, Math.min(3, parseFloat(e.target.value) || 1));
  pintaEditor();
});
function cierraEditor() {
  if (!edicion) return;
  const n = ninoActual(), r = edicion.rec;
  n[edicion.f.rec] = { x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, zoom: Math.round(r.zoom * 100) / 100 };
  edicion = null; arrastre = null;
  $('#editor-foto').hidden = true;
  try { guarda(); } catch { /* nada */ }
  pintaFoto(); pintaLibro();
}
$('#editor-listo').addEventListener('click', cierraEditor);
$('#editor-foto').addEventListener('click', (e) => { if (e.target.id === 'editor-foto') cierraEditor(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && edicion) cierraEditor(); });
function redimensionaFoto(archivo) {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(archivo);
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.naturalWidth * k));
      c.height = Math.max(1, Math.round(im.naturalHeight * k));
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL('image/jpeg', 0.85));
    };
    im.onerror = () => { URL.revokeObjectURL(url); ko(new Error('imagen')); };
    im.src = url;
  });
}
FOTOS.forEach((f) => {
  $(`#${f.id}-input`).addEventListener('change', async (e) => {
    const input = e.target, archivo = input.files?.[0];
    if (!archivo) return;
    const n = ninoActual();
    try {
      n[f.foto] = await redimensionaFoto(archivo);
      n[f.rec] = { ...RECORTE0 };
      if (f.foto === 'foto') n.fotoOk = false;
      try { guarda(); } catch { /* localStorage lleno: la foto queda solo en memoria */ }
      limpiaError(); pintaFoto(); pintaLibro();
      abreEditor(f);
    } catch {
      muestraError('No hemos podido leer esa foto. Prueba con otra imagen.');
    }
    input.value = '';
  });
  $(`#${f.id}-ajustar`).addEventListener('click', () => abreEditor(f));
  $(`#${f.id}-quitar`).addEventListener('click', () => {
    const n = ninoActual();
    delete n[f.foto]; delete n[f.rec];
    if (f.foto === 'foto') { delete n.foto2; delete n.foto2Recorte; delete n.fotoOk; }
    try { guarda(); } catch { /* nada */ }
    limpiaError(); pintaFoto(); pintaLibro();
  });
});
$('#foto-consentimiento').addEventListener('change', (e) => {
  ninoActual().fotoOk = e.target.checked;
  e.target.setAttribute('aria-invalid', 'false');
  try { guarda(); } catch { /* nada */ }
  limpiaError();
});
formDatos.addEventListener('input', (e) => {
  const n = ninoActual(), t = e.target;
  if (t.id === 'foto-input' || t.id === 'foto2-input' || t.id === 'foto-consentimiento') return;
  if (t.name === 'nombre') { n.nombre = t.value.replace(/\s+/g, ' ').replace(/^\s/, ''); avisoNombre(); pintaLibro(); }
  else if (t.name === 'apellidos') n.apellidos = t.value;
  else if (t.name === 'genero') n.genero = t.value;
  t.setAttribute?.('aria-invalid', 'false');
  guarda(); limpiaError();
});
formDatos.addEventListener('submit', (e) => { e.preventDefault(); $('#siguiente').click(); });
formDatos.nombre.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); formDatos.apellidos.focus(); } });

function avisoNombre() {
  const n = ninoActual();
  const ayuda = $('#ayuda-nombre');
  const nombre = n.nombre.trim().toUpperCase();
  let msg = 'En la corona sale en mayúsculas.', aviso = false;
  if (fuentes.nombre && nombre) {
    const raros = [...new Set([...nombre].filter((c) => !caracterDisponible(fuentes.nombre, c)))];
    if (raros.length) { msg = `La letra de la corona no tiene: ${raros.join(' ')}. Lo revisaremos a mano.`; aviso = true; }
  }
  if (!aviso && nombre.replace(/\s/g, '').length > MAX_LETRAS_NOMBRE) { msg = `Nombre largo: la letra de la corona saldrá más pequeña.`; aviso = true; }
  ayuda.textContent = msg;
  ayuda.classList.toggle('aviso', aviso);
}

// ---------- Logro ----------
function pintaLogros() {
  const n = ninoActual();
  $('#logros').innerHTML = LOGROS.map((l) => `
    <button type="button" class="opcion logro" data-logro="${l.id}" aria-pressed="${n.logro === l.id}">
      <span class="luz" style="background:${l.hex};color:${l.hex}"></span>
      <span><span class="titulo">Luz ${esc(l.luz.toLowerCase())}</span><span class="sub">${esc(l.resumen)}</span></span>
    </button>`).join('') + `
    <button type="button" class="opcion logro" data-logro="propio" aria-pressed="${n.logro === 'propio'}">
      <span class="luz" style="background:conic-gradient(#F2B632,#C8323C,#7A4FA3,#2F5DA8,#3E9B5A,#F2B632);color:#c69a3c"></span>
      <span><span class="titulo">Otro logro</span><span class="sub">Escríbelo tú</span></span>
    </button>`;
  $('#logro-propio').hidden = n.logro !== 'propio';
  $('#logro-texto').value = n.logroTexto;
  pintaColores();
}
$('#logros').addEventListener('click', (e) => {
  const b = e.target.closest('[data-logro]');
  if (!b) return;
  const n = ninoActual();
  n.logro = b.dataset.logro;
  if (n.logro !== 'propio') n.color = LOGROS.find((l) => l.id === n.logro).color;
  guarda(); pintaLogros(); pintaIlusLogro(); recolorea(); limpiaError(); muestraChip();
  if (n.logro === 'propio') $('#logro-texto').focus();
});
$('#logro-texto').addEventListener('input', (e) => { ninoActual().logroTexto = e.target.value; e.target.setAttribute('aria-invalid', 'false'); guarda(); limpiaError(); });

function pintaColores() {
  const n = ninoActual();
  $('#colores').innerHTML = COLORES.map((c) => `<button type="button" class="color" data-color="${esc(c.color)}" style="background:${c.hex}" aria-label="${esc(c.color)}" aria-pressed="${n.color === c.color}"></button>`).join('');
}
$('#colores').addEventListener('click', (e) => {
  const b = e.target.closest('[data-color]');
  if (!b) return;
  ninoActual().color = b.dataset.color;
  guarda(); pintaColores(); pintaIlusLogro(); recolorea(); muestraChip();
});
function muestraChip() {
  const n = ninoActual(), chip = $('#chip-nino'), l = logroDe(n);
  if (!chip.hidden) chip.querySelector('i').style.background = l ? l.hex : 'var(--linea)';
}

function pintaIlusLogro() {
  const cont = $('#ilus-logro');
  cont.innerHTML = ilustracionCorona(ninoActual()) || '<p class="esc-nota">Preparando la corona…</p>';
}

// ---------- Corona ----------
function pintaDisenos() {
  const n = ninoActual();
  $('#disenos').innerHTML = DISENOS_CORONA.map((d) => `
    <button type="button" class="opcion" data-diseno="${d.id}" aria-pressed="${n.diseno === d.id}">
      <span class="titulo">${esc(d.nombre)}</span><span class="sub">${esc(d.descripcion)}</span>
    </button>`).join('');
}
$('#disenos').addEventListener('click', (e) => {
  const b = e.target.closest('[data-diseno]');
  if (!b) return;
  ninoActual().diseno = b.dataset.diseno;
  guarda(); pintaDisenos(); actualizaCorona();
});

// ---------- Vista final ----------
function pintaVistaTexto() {
  const p = pantallaActual(), n = ninoActual();
  const sig = estado.ninos[p.i + 1];
  $('#vista-texto').textContent = sig
    ? `Mira su corona, su cuento y su certificado. Después, los datos de ${sig.nombre.trim() || 'tu otro peque'}.`
    : 'Mira su corona, su cuento y su certificado. Si quieres cambiar algo, vuelve atrás.';
  void n;
}

// =====================================================================
//  Cuento
// =====================================================================
// El libro completo: portada + las páginas reales exportadas de InDesign (web/libros/<clave>.json)
function datosDelLibro(i) {
  const n = estado.ninos[i];
  const clave = historiasDelPack(estado.ninos.length)[i] || 'taller';
  const h = HISTORIAS[clave];
  const l = logroDe(n);
  const nombre = n.nombre.trim() || 'Tu peque';
  const vars = {
    nombre, LUZ: l ? l.luz : '…', textoLuz: l ? l.texto : '(Elige su logro para ver esta página)',
    al_nino: n.genero === 'nina' ? 'a la niña' : 'al niño',
  };
  return { clave, h, n, nombre, vars, paginas: recursos.libros[clave]?.paginas || [] };
}
// Rellena la plantilla; el nombre y la luz se resaltan para que se vea lo personalizado
const rellena = (s, vars) => esc(s).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? (k === 'nombre' || k === 'LUZ' ? `<b>${esc(vars[k])}</b>` : esc(vars[k])) : m));

const cachePerfiles = new Map();
function ilustracionCorona(n, { anio = CONFIG.anio, sinAdornos = false, giro = null, margen = null } = {}) {
  if (!fuentes.nombre || !recursos.svg || !n) return '';
  const nombre = n.nombre.trim() || 'NOMBRE';
  const clave = `${nombre}|${n.diseno}|${anio}`;
  try {
    if (!cachePerfiles.has(clave)) {
      cachePerfiles.set(clave, perfilesCorona({
        svgCoronas: recursos.svg, fuenteNombre: fuentes.nombre, fuenteAnio: fuentes.anio,
        diseno: n.diseno, nombre, anio, logo: false, DOMParser: window.DOMParser,
      }).P);
      if (cachePerfiles.size > 30) cachePerfiles.delete(cachePerfiles.keys().next().value);
    }
    const l = logroDe(n);
    return svgCoronaIlustrada(cachePerfiles.get(clave), { hex: l ? l.hex : '#F2B632', diseno: n.diseno, semilla: nombre, nombre, sinAdornos, giro, margen });
  } catch (e) { console.error(e); return ''; }
}

function pintaLibro() {
  const i = indiceNino();
  if (!estado.ninos[i]) return;
  const { h, n, nombre, vars, paginas } = datosDelLibro(i);
  const total = paginas.length + 1; // + portada
  estado.pagina = Math.max(0, Math.min(estado.pagina, total - 1));
  const p = estado.pagina;
  const libro = $('#libro');
  if (p === 0) {
    const c = h.cartel;
    libro.innerHTML = `<div class="libro-portada" role="img" aria-label="Portada: ${esc(h.titulo({ nombre }))}">
      <img src="img/portada-${h.portada}.jpg" alt="">
      <div class="libro-cartel" style="left:${c.left}%;top:${c.top}%;width:${c.width}%;height:${c.height}%">
        <img src="img/subtitulo-${h.portada}.webp" alt="" style="height:47.9%">
        ${svgNombre(nombre)}
      </div></div>`;
  } else {
    const pg = paginas[p - 1];
    const coronaConFoto = !!n.foto && pg.huecos.some((hu) => hu.tipo === 'corona');
    const tituloConFoto =!!n.foto && pg.huecos.some((hu) => hu.tipo === 'titulo');
    const huecos = pg.huecos.map((hu) => {
      const caja = `left:${hu.x}%;top:${hu.y}%;width:${hu.w}%;height:${hu.h}%`;
      if (hu.tipo === 'corona') return `<div class="hueco hueco-corona" style="${n.foto ? 'left:47%;top:9%;width:50%;height:60%' : caja}">${ilustracionCorona(n, n.foto ? { margen: 0.1 } : {})}</div>`;
      if (hu.tipo === 'escena') {
        // corona colgada en la ilustración: la de este niño o la de su hermano/a
        let quien = hu.nino === 'otro' ? (estado.ninos.find((_, k) => k !== i) || n) : n;
        if (hu.diseno === 'contrario') quien = { ...quien, diseno: quien.diseno === 'imperial' ? 'clasica' : 'imperial' };
        if (hu.color === 'otro') {
          const actual = logroDe(quien);
          const otro = COLORES.find((c) => c.color === (actual?.color === 'Amarillo' ? 'Azul' : 'Amarillo'));
          quien = { ...quien, logro: 'propio', color: otro.color };
        }
        return `<div class="hueco" style="${caja};transform:rotate(${hu.giro || 0}deg)">${ilustracionCorona(quien, { anio: CONFIG.anio + (hu.anio || 0), sinAdornos: true, giro: 0 })}</div>`;
      }
      const cajaTitulo = tituloConFoto ? `left:22%;top:65%;width:56%;height:${hu.h * 0.6}%` : caja;
      return `<div class="libro-cartel" style="${cajaTitulo}"><img src="${esc(pg.subtitulo)}" alt="" style="height:${pg.subAlto}%">${svgNombre(nombre)}</div>`;
    }).join('');
    const textos = pg.textos.map((t) => `<div class="texto-libro${t.serif ? ' serif' : ''}${t.fino ? ' fino' : ''}" style="left:${t.x}%;top:${coronaConFoto ? t.y + 6 : t.y}%;width:${t.w}%;min-height:${t.h}%;font-size:${t.tam}cqw">${rellena(t.texto, vars)}</div>`).join('');
    let fotos = '';
    if (tituloConFoto) fotos += htmlFoto(n.foto, n.fotoRecorte, 'foto-libro', 'left:21%;top:4%;width:58%');
    if (n.foto && pg.huecos.some((hu) => hu.tipo === 'corona')) {
      const url = n.foto2 || n.foto, rec = n.foto2 ? n.foto2Recorte : n.fotoRecorte;
      fotos += htmlFoto(url, rec, 'foto-libro', 'left:5%;top:12%;width:38%');
    }
    libro.innerHTML = `<div class="libro-real"><img src="${esc(pg.img)}" alt="">${huecos}${fotos}${textos}
      ${pg.ejemplo ? '<span class="sello-ejemplo">Ilustración de ejemplo</span>' : ''}</div>`;
    // precarga la siguiente página para que pase sin esperas
    const sig = paginas[p];
    if (sig) { const im = new Image(); im.src = sig.img; }
  }
  $('#pag-num').textContent = p === 0 ? 'Portada' : `Página ${p} de ${total - 1}`;
  $('#pag-ant').disabled = p === 0;
  $('#pag-sig').disabled = p === total - 1;
}
$('#pag-ant').addEventListener('click', () => { estado.pagina--; pintaLibro(); });
$('#pag-sig').addEventListener('click', () => { estado.pagina++; pintaLibro(); });
// Pasar página deslizando el dedo
(() => {
  let x0 = null;
  const libro = $('#libro');
  libro.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  libro.addEventListener('touchend', (e) => {
    if (x0 == null || pantallaActual().id === 'datos') return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) < 40) return;
    if (dx < 0 && !$('#pag-sig').disabled) $('#pag-sig').click();
    if (dx > 0 && !$('#pag-ant').disabled) $('#pag-ant').click();
  });
})();

// =====================================================================
//  Certificado
// =====================================================================
let caraCert = 'frente';
function textoCertificado(n) {
  const l = logroDe(n);
  const lo = n.genero === 'nina' ? 'la' : 'lo';
  if (l?.certificado) return { antes: l.certificado.antes, despues: l.certificado.despues.replaceAll('{lo}', lo) };
  const t = l ? l.texto.replace(/^.*?Significa que /, '').replace(/\.$/, '') : 'ha tenido un año muy especial';
  const color = l ? l.luz.toLowerCase() : 'real';
  return {
    antes: 'Hacemos entrega de este distintivo especial a',
    despues: `, porque ${t}.\n\nLa corona ${color} es el símbolo de todo lo que ha logrado este año y del brillo especial que los Reyes han visto en su corazón.\n\nQue esta luz te acompañe siempre.`,
  };
}
function pintaCertificado() {
  const cont = $('#cert');
  const n = ninoActual();
  if (!n) return;
  $$('.cert-caras [data-cara]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cara === caraCert)));
  const nombreCompleto = `${n.nombre.trim() || 'Nombre'} ${n.apellidos.trim() || 'Apellidos'}`;
  if (caraCert === 'frente') {
    const t = textoCertificado(n);
    const coma = t.despues.startsWith(',');
    cont.innerHTML = `<img src="img/certificado-frente.webp" alt="">
      <div class="cert-texto" id="cert-texto" role="img" aria-label="Certificado de ${esc(nombreCompleto)}">
        <div class="cert-otorgado">Otorgado por Sus Majestades de Oriente</div>
        <div>${esc(t.antes)}</div>
        <div class="cert-nombre">${esc(nombreCompleto)}</div>
        <div>${coma ? ', ' : ''}${esc(coma ? t.despues.slice(1).trim() : t.despues)}</div>
      </div>`;
    ajustaTexto($('#cert-texto'));
  } else {
    cont.innerHTML = `<img src="img/certificado-dorso.webp" alt="">
      <div class="cert-dorso">
        <div class="ilus">${ilustracionCorona(n)}</div>
        <div>${esc(CERTIFICADO_DORSO)}</div>
        <div class="anio">${CONFIG.anio}</div>
        <img src="assets/logo.svg" alt="Fufú Studio">
      </div>`;
  }
}
function ajustaTexto(el) {
  if (!el) return;
  el.style.fontSize = '';
  requestAnimationFrame(() => {
    let tam = parseFloat(getComputedStyle(el).fontSize), vueltas = 0;
    while (el.scrollHeight > el.clientHeight + 1 && tam > 4 && vueltas++ < 40) { tam *= 0.94; el.style.fontSize = tam + 'px'; }
  });
}
$$('.cert-caras [data-cara]').forEach((b) => b.addEventListener('click', () => { caraCert = b.dataset.cara; pintaCertificado(); }));
new ResizeObserver(() => { if (caraCert === 'frente') ajustaTexto($('#cert-texto')); }).observe($('#cert'));
document.fonts?.load("16px 'KGManhattan'").then(() => ajustaTexto($('#cert-texto'))).catch(() => {});

// =====================================================================
//  Corona 3D
// =====================================================================
const fuentes = { nombre: null, anio: null };
const recursos = { svg: null, logo: null, libros: {} };
let three = null;
let generando = 0;

async function cargaRecursos() {
  const [svg, logo, fN, fA] = await Promise.all([
    fetch('assets/coronas.svg').then((r) => r.text()),
    fetch('assets/logo.svg').then((r) => r.text()),
    fetch('assets/ADELIA.otf').then((r) => r.arrayBuffer()),
    fetch('assets/Arimo-Bold.ttf').then((r) => r.arrayBuffer()),
  ]);
  recursos.svg = svg; recursos.logo = logo;
  fuentes.nombre = opentype.parse(fN); fuentes.anio = opentype.parse(fA);
  const claves = ['torre', 'tallerHermanos', 'taller'];
  const libros = await Promise.all(claves.map((c) => fetch(`libros/${c}.json`).then((r) => r.json())));
  claves.forEach((c, k) => { recursos.libros[c] = libros[k]; });
}

function iniciaVisor() {
  const cont = $('#visor');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  cont.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 4 / 3, 1, 1000);
  camera.position.set(0, 0, 120);
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x223355, 1.6));
  const sol = new THREE.DirectionalLight(0xffffff, 2.2); sol.position.set(40, 60, 90); scene.add(sol);
  const contra = new THREE.DirectionalLight(0xc69a3c, 1.2); contra.position.set(-60, -20, -50); scene.add(contra);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 60; controls.maxDistance = 200;
  controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches; controls.autoRotateSpeed = 1.6;
  const grupo = new THREE.Group(); scene.add(grupo);
  const matCuerpo = new THREE.MeshStandardMaterial({ color: 0xf2b632, roughness: .55, metalness: .05 });
  const matLetras = new THREE.MeshStandardMaterial({ color: 0xfdfbf5, roughness: .5 });
  const ajusta = () => {
    const w = cont.clientWidth, h = cont.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    // aleja la cámara en pantallas estrechas para que la corona quepa entera
    camera.position.setLength(w / h < 1 ? 120 / (w / h) * 0.85 : 120);
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(ajusta).observe(cont); ajusta();
  renderer.domElement.addEventListener('pointerdown', () => { controls.autoRotate = false; });
  renderer.setAnimationLoop(() => {
    if (!cont.offsetParent) return; // no dibuja si no se ve (ahorra batería)
    controls.update(); renderer.render(scene, camera);
  });
  three = { grupo, matCuerpo, matLetras, ultimo: null, clave: '' };
}

function recolorea() {
  if (!three) return;
  const l = logroDe(ninoActual());
  three.matCuerpo.color.set(l ? l.hex : '#F2B632');
}

let temporizador;
function actualizaCorona() {
  clearTimeout(temporizador);
  temporizador = setTimeout(generaAhora, 200);
  recolorea();
}
function generaAhora() {
  if (!three || !fuentes.nombre) return;
  const n = ninoActual();
  if (!n) return;
  const nombre = n.nombre.trim() || 'NOMBRE';
  const clave = `${nombre}|${n.diseno}`;
  if (clave === three.clave) return;
  const id = ++generando;
  $('#visor-cargando').hidden = false;
  setTimeout(() => {
    if (id !== generando) return;
    try {
      const r = generaCorona({
        svgCoronas: recursos.svg, svgLogo: recursos.logo, fuenteNombre: fuentes.nombre, fuenteAnio: fuentes.anio,
        diseno: n.diseno, nombre, anio: CONFIG.anio, logo: true, DOMParser: window.DOMParser,
      });
      const g = three.grupo;
      g.children.forEach((m) => m.geometry.dispose());
      g.clear();
      g.add(new THREE.Mesh(r.partes.cuerpo, three.matCuerpo));
      if (r.partes.letras) g.add(new THREE.Mesh(r.partes.letras, three.matLetras));
      g.children.forEach((m) => { m.geometry.computeVertexNormals(); m.position.set(-r.info.ancho / 2, -r.info.alto / 2, -2); });
      three.ultimo = r; three.clave = clave;
      $('#medidas').textContent = `${Math.round(r.info.ancho)} × ${Math.round(r.info.alto)} mm`;
    } catch (err) {
      console.error(err);
      $('#medidas').textContent = '(no se pudo generar la vista previa)';
    }
    if (id === generando) $('#visor-cargando').hidden = true;
  }, 20);
}
$('#descargar-stl').addEventListener('click', () => {
  if (!three?.ultimo) return;
  const n = ninoActual();
  const dv = aSTL(three.ultimo.geometry);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([dv.buffer], { type: 'model/stl' }));
  a.download = `${three.ultimo.info.nombre}_${CONFIG.anio}_${n.diseno}.stl`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});

// =====================================================================
//  Envío
// =====================================================================
const envioForm = $('#envio-form');
const CAMPOS_DIRECCION = ['direccion', 'cp', 'ciudad'];
function aplicaModalidad() {
  const val = estado.envio.modalidad === 'valladolid';
  $('#envio-direccion').hidden = val;
  for (const n of CAMPOS_DIRECCION) envioForm.elements[n].required = !val;
  if (val && !(estado.envio.ciudad || '').trim()) { estado.envio.ciudad = 'Valladolid'; envioForm.elements.ciudad.value = 'Valladolid'; }
  estado.envio.urgente = estado.envio.modalidad === 'urgente';
}
function pintaModalidades() {
  $('#envio-opciones').innerHTML = ENVIOS.map((e) => {
    const cerrado = envioCerrado(e.id);
    return `<button type="button" class="opcion modalidad" data-modalidad="${e.id}" aria-pressed="${estado.envio.modalidad === e.id}" ${cerrado ? 'disabled' : ''}>
      <span class="titulo">${esc(e.nombre)}</span>
      <span class="precio">${e.precio ? (e.desde ? 'desde ' : '') + dinero(e.precio) : 'Gratis'}</span>
      <span class="sub">${cerrado ? 'Plazo terminado' : esc(detalleEnvio(e))}</span>
    </button>`;
  }).join('');
}
function pintaEnvio() {
  if (estado.envio.modalidad && (envioCerrado(estado.envio.modalidad) || !envioDe(estado.envio.modalidad))) estado.envio.modalidad = '';
  if (!estado.envio.modalidad) {
    const libre = ENVIOS.find((e) => !envioCerrado(e.id));
    estado.envio.modalidad = libre ? libre.id : 'valladolid';
  }
  for (const el of envioForm.elements) {
    if (!el.name) continue;
    el.value = estado.envio[el.name] || '';
  }
  pintaModalidades();
  aplicaModalidad();
  guarda();
}
$('#envio-opciones').addEventListener('click', (e) => {
  const b = e.target.closest('[data-modalidad]');
  if (!b || b.disabled) return;
  estado.envio.modalidad = b.dataset.modalidad;
  pintaModalidades(); aplicaModalidad(); guarda(); limpiaError();
});
envioForm.addEventListener('input', (e) => {
  const t = e.target;
  if (!t.name) return;
  estado.envio[t.name] = t.value;
  t.setAttribute('aria-invalid', 'false');
  guarda(); limpiaError();
});
envioForm.addEventListener('submit', (e) => { e.preventDefault(); $('#siguiente').click(); });

// =====================================================================
//  Resumen y envío del pedido
// =====================================================================
function pedido() {
  const claves = historiasDelPack(estado.ninos.length);
  return {
    anio: CONFIG.anio,
    pack: packActual()?.titulo,
    ninos: estado.ninos.map((n, i) => {
      const l = logroDe(n);
      return {
        nombre: n.nombre.trim(), apellidos: n.apellidos.trim(), genero: n.genero === 'nina' ? 'niña' : 'niño',
        logro: n.logro === 'propio' ? `Personalizado: ${n.logroTexto.trim()}` : `Luz ${l.luz.toLowerCase()} — ${l.resumen}`,
        colorCorona: l.color, disenoCorona: DISENOS_CORONA.find((d) => d.id === n.diseno)?.nombre,
        historia: HISTORIAS[claves[i]].titulo({ nombre: n.nombre.trim() }),
        foto: n.foto ? (n.foto2 ? 'sí (2 fotos)' : 'sí') : 'no',
      };
    }),
    envio: (() => {
      const m = modalidadActual(), ent = m?.id === 'valladolid';
      return { ...estado.envio, modalidad: m?.nombre || '', urgente: m?.id === 'urgente', enMano: ent, ciudad: ent && !(estado.envio.ciudad || '').trim() ? 'Valladolid' : estado.envio.ciudad };
    })(),
    precioPack: importes().pack,
    precioEnvio: importes().envio,
    total: importes().total,
    codigoDescuento: importes().descuento ? estado.descuento.codigo : '',
    descuento: importes().descuento,
  };
}
function fotosDelPedido() {
  const lista = [];
  estado.ninos.forEach((n, i) => {
    if (!n.foto || !n.fotoOk) return;
    const nombre = n.nombre.trim();
    lista.push({ nino: i, nombre: `${nombre} (título)`, tipo: 'titulo', dataUrl: n.foto, recorte: recorteDe(n.fotoRecorte) });
    if (n.foto2) lista.push({ nino: i, nombre: `${nombre} (corona)`, tipo: 'corona', dataUrl: n.foto2, recorte: recorteDe(n.foto2Recorte) });
  });
  return lista;
}
function textoPedido(p, codigo) {
  const l = [`Pedido Pack de Reyes ${p.anio}${codigo ? ' · ' + codigo : ''}`, p.pack, ''];
  p.ninos.forEach((n, i) => {
    l.push(`👑 ${i + 1}. ${n.nombre} ${n.apellidos} (${n.genero})`);
    l.push(`   Logro: ${n.logro}`);
    l.push(`   Corona: ${n.disenoCorona}, color ${n.colorCorona}`);
    l.push(`   Libro: ${n.historia}`);
    l.push(`   Foto: ${n.foto}`);
  });
  const e = p.envio;
  l.push('', `Para: ${e.nombre}`, e.enMano ? `Entrega en mano en ${e.ciudad || 'Valladolid'}` : `${e.direccion}, ${e.cp} ${e.ciudad}${e.provincia ? ' (' + e.provincia + ')' : ''}`, `Tel: ${e.telefono} · ${e.email}`);
  l.push(`Envío: ${e.modalidad} (${envioDesde() ? 'desde ' : ''}${dinero(p.precioEnvio)})`, `Pack: ${dinero(p.precioPack)}`);
  if (p.descuento) l.push(`Descuento (${p.codigoDescuento}): -${dinero(p.descuento)}`);
  l.push(`TOTAL: ${envioDesde() ? 'desde ' : ''}${dinero(p.total)}`);
  if (e.notas) l.push(`Notas: ${e.notas}`);
  return l.join('\n');
}
// Bloque «¿Tienes un código de descuento?» (solo con la Hoja de pedidos conectada)
function bloqueCodigo(mensaje = '') {
  if (!CONFIG.urlPedidos) return '';
  if (estado.descuento) {
    return `<div class="codigo-desc" id="codigo-desc"><p class="codigo-ok">✓ Código aplicado <button type="button" class="enlace" data-quitar-codigo>Quitar</button></p></div>`;
  }
  return `<div class="codigo-desc" id="codigo-desc">
    <label for="codigo-input">¿Tienes un código de descuento?</label>
    <div class="codigo-fila">
      <input id="codigo-input" type="text" placeholder="YOPAL-XXXXXX" autocapitalize="characters" autocomplete="off" spellcheck="false">
      <button type="button" class="btn btn-linea" data-aplicar-codigo>Aplicar</button>
    </div>
    <p class="codigo-msg" role="status">${esc(mensaje)}</p>
  </div>`;
}
const MOTIVOS_CODIGO = { usado: 'Este código ya se ha usado.', caducado: 'Este código ha caducado.', 'no existe': 'Este código no es válido.' };
async function aplicaCodigo(btn) {
  const input = $('#codigo-input');
  const code = (input?.value || '').trim().toUpperCase();
  const msg = $('#codigo-desc .codigo-msg');
  if (!code) { if (msg) msg.textContent = 'Escribe tu código.'; return; }
  const textoBoton = btn.textContent;
  btn.disabled = true; btn.textContent = 'Comprobando…';
  try {
    const r = await fetch(`${CONFIG.urlPedidos}?accion=codigo&codigo=${encodeURIComponent(code)}`);
    const j = await r.json();
    if (j && j.ok && j.valido) {
      estado.descuento = { codigo: code, importe: Number(j.descuento) || 0 };
      guarda(); pintaResumen();
      return;
    }
    if (msg) msg.textContent = MOTIVOS_CODIGO[j?.motivo] || 'Este código no es válido.';
  } catch {
    if (msg) msg.textContent = 'No se ha podido comprobar el código. Inténtalo de nuevo.';
  }
  btn.disabled = false; btn.textContent = textoBoton;
}
function pintaResumen() {
  const p = pedido();
  const lista = pantallas();
  $('#resumen').innerHTML = p.ninos.map((n, i) => `
    <div class="tarjeta">
      <div class="tarjeta-cab"><h3>👑 ${esc(n.nombre)}</h3><button type="button" class="enlace" data-editar="${lista.findIndex((x) => x.id === 'datos' && x.i === i)}">Cambiar</button></div>
      <dl>
        <dt>Certificado</dt><dd>${esc(n.nombre)} ${esc(n.apellidos)}</dd>
        <dt>Logro</dt><dd>${esc(n.logro)}</dd>
        <dt>Corona</dt><dd>${esc(n.disenoCorona)} · ${esc(n.colorCorona)}</dd>
        <dt>Libro</dt><dd>${esc(n.historia)}</dd>
        <dt>Foto</dt><dd>${estado.ninos[i].foto ? `${n.foto.startsWith('sí (2') ? 'Sí (2 fotos)' : 'Sí'} ${htmlFoto(estado.ninos[i].foto, estado.ninos[i].fotoRecorte, 'resumen-foto', '')}${estado.ninos[i].foto2 ? htmlFoto(estado.ninos[i].foto2, estado.ninos[i].foto2Recorte, 'resumen-foto', '') : ''}` : 'No'}</dd>
      </dl></div>`).join('') + `
    <div class="tarjeta">
      <div class="tarjeta-cab"><h3>Envío</h3><button type="button" class="enlace" data-editar="${lista.findIndex((x) => x.id === 'envio')}">Cambiar</button></div>
      <dl>
        <dt>Para</dt><dd>${esc(p.envio.nombre)}</dd>
        <dt>Dirección</dt><dd>${p.envio.enMano ? `Entrega en mano en ${esc(p.envio.ciudad || 'Valladolid')}` : `${esc(p.envio.direccion)}, ${esc(p.envio.cp)} ${esc(p.envio.ciudad)}`}</dd>
        <dt>Contacto</dt><dd>${esc(p.envio.telefono)} · ${esc(p.envio.email)}</dd>
        <dt>Modalidad</dt><dd>${esc(p.envio.modalidad)}</dd>
        ${p.envio.notas ? `<dt>Notas</dt><dd>${esc(p.envio.notas)}</dd>` : ''}
      </dl></div>
    <div class="importe" aria-label="Importe">
      <div class="linea"><span>${esc(packActual()?.titulo || 'Pack')}</span><span>${dinero(p.precioPack)}</span></div>
      <div class="linea"><span>${esc(p.envio.modalidad)}</span><span>${p.precioEnvio ? (envioDesde() ? 'desde ' : '') + dinero(p.precioEnvio) : 'Gratis'}</span></div>
      ${p.descuento ? `<div class="linea descuento"><span>Código ${esc(p.codigoDescuento)}</span><span>−${dinero(p.descuento)}</span></div>` : ''}
      <div class="linea total"><span>Total</span><span>${envioDesde() ? 'desde ' : ''}${dinero(p.total)}</span></div>
      ${envioDesde() ? '<p class="nota-envio">El precio final del envío te lo confirmamos al escribirte.</p>' : ''}
    </div>${bloqueCodigo()}`;
  pintaEnviar();
}
$('#resumen').addEventListener('click', (e) => {
  const b = e.target.closest('[data-editar]');
  if (b) muestra(+b.dataset.editar);
  const ap = e.target.closest('[data-aplicar-codigo]');
  if (ap) aplicaCodigo(ap);
  if (e.target.closest('[data-quitar-codigo]')) { estado.descuento = null; guarda(); pintaResumen(); }
});
function pintaEnviar() {
  const z = $('#enviar');
  if (estado.enviado) {
    const { codigo, via } = estado.enviado;
    const imp = { total: estado.enviado.total ?? importes().total }, enMano = estado.envio.modalidad === 'valladolid';
    const extra = via === 'instagram'
      ? `<p>Hemos copiado tu pedido. <b>Pégalo en el chat de Instagram</b> de @${esc(CONFIG.instagram)} y envíalo.</p>
         <p><a class="btn btn-linea" href="https://ig.me/m/${encodeURIComponent(CONFIG.instagram)}" target="_blank" rel="noopener">Abrir Instagram otra vez</a></p>`
      : via === 'email'
        ? `<p>Se ha abierto tu correo con el pedido. <b>No olvides pulsar enviar.</b> Si no se abrió, escríbenos a <a href="mailto:${esc(CONFIG.email)}">${esc(CONFIG.email)}</a> con tu código.</p>`
        : '';
    const pideFoto = !CONFIG.urlPedidos && estado.ninos.some((n) => n.foto)
      ? '<p>Como último paso, envíanos la foto de tu peque respondiendo al email con el que confirmaremos tu pedido.</p>' : '';
    const pago = `<p><b>Total a pagar: ${envioDesde() ? 'desde ' : ''}${dinero(imp.total)}.</b>${estado.enviado.rechazado ? ` El código no se ha podido aplicar (ya usado o caducado), así que el total es ${dinero(imp.total)}.` : ''}${envioDesde() ? ' El precio final del envío te lo confirmamos al escribirte.' : ''} Puedes pagar por ${PAGO.efectivoSoloValladolid && enMano ? 'Bizum, transferencia o en efectivo al recogerlo' : esc(PAGO.metodos)}. Te escribiremos en breve con los datos para el pago; tu pedido quedará confirmado cuando lo recibamos.</p>`;
    z.innerHTML = `<div class="exito"><p>¡Ya casi está! Tu código de pedido es <span class="codigo">${esc(codigo)}</span>.</p>${pago}${extra}${pideFoto}<p>¡Que brille la magia de los Reyes! ✨</p></div>`;
    return;
  }
  const b = [];
  // Con la Hoja de pedidos conectada solo hay un botón, para no confundir al cliente.
  if (CONFIG.urlPedidos) { z.innerHTML = '<button type="button" class="btn btn-oro" data-enviar="web">Enviar pedido</button>'; return; }
  if (CONFIG.whatsapp) b.push('<button type="button" class="btn btn-oro" data-enviar="whatsapp">Enviar por WhatsApp</button>');
  const principal = CONFIG.urlPedidos || CONFIG.whatsapp ? 'btn-linea' : 'btn-oro';
  if (CONFIG.email) b.push(`<button type="button" class="btn ${principal}" data-enviar="email">Enviar por email</button>`);
  if (CONFIG.instagram) b.push(`<button type="button" class="btn ${CONFIG.email ? 'btn-linea' : principal}" data-enviar="instagram">Enviar por Instagram</button>`);
  b.push('<button type="button" class="btn btn-linea" data-enviar="copiar">Copiar resumen</button>');
  z.innerHTML = b.join('');
}
const nuevoCodigo = () => `FUFU-${String(CONFIG.anio).slice(2)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
$('#enviar').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-enviar]');
  if (!b) return;
  const p = pedido(), codigo = nuevoCodigo(), texto = textoPedido(p, codigo), via = b.dataset.enviar;
  if (via === 'copiar') {
    try { await navigator.clipboard.writeText(texto); b.textContent = '¡Copiado!'; } catch { b.textContent = 'No se pudo copiar'; }
    return;
  }
  let rechazado = false;
  if (CONFIG.urlPedidos) {
    const textoBoton = b.textContent;
    if (via === 'web') { b.disabled = true; b.textContent = 'Enviando…'; }
    try {
      // Con CORS para poder leer la respuesta (Apps Script la permite con text/plain).
      const resp = await fetch(CONFIG.urlPedidos, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ codigo, ...p, fotos: fotosDelPedido() }) });
      try { const j = await resp.json(); if (j && j.codigoRechazado) rechazado = true; } catch { /* respuesta ilegible: el pedido ya se ha enviado */ }
    } catch {
      if (via === 'web') {
        b.disabled = false; b.textContent = textoBoton;
        return muestraError('No se pudo enviar. Revisa tu conexión e inténtalo otra vez.');
      }
    }
  }
  if (via === 'whatsapp') {
    window.open(`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
  } else if (via === 'email') {
    location.href = `mailto:${CONFIG.email}?subject=${encodeURIComponent('Pedido Pack de Reyes ' + codigo)}&body=${encodeURIComponent(texto)}`;
  } else if (via === 'instagram') {
    try { await navigator.clipboard.writeText(texto); } catch { /* nada */ }
    window.open(`https://ig.me/m/${encodeURIComponent(CONFIG.instagram)}`, '_blank', 'noopener');
  }
  // Si el servidor rechazó el código, el total es el de antes del descuento.
  const totalPagar = rechazado ? Math.round((p.precioPack + p.precioEnvio) * 100) / 100 : p.total;
  estado.enviado = { codigo, via, total: totalPagar, rechazado };
  estado.descuento = null;
  guarda(); pintaEnviar();
});

// =====================================================================
//  Validación y botones Atrás / Siguiente
// =====================================================================
function muestraError(m) { $('#error').textContent = m; }
function limpiaError() { $('#error').textContent = ''; }
const marca = (el) => { el.setAttribute('aria-invalid', 'true'); el.focus(); };

function valida() {
  const p = pantallaActual(), n = ninoActual();
  if (p.id === 'pack' && !estado.pack) return 'Elige un pack para continuar.';
  if (p.id === 'datos') {
    if (!n.nombre.trim()) { marca(formDatos.nombre); return 'Escribe su nombre.'; }
    if (!n.apellidos.trim()) { marca(formDatos.apellidos); return 'Faltan los apellidos (salen en el certificado).'; }
    if (!n.genero) return 'Indica si es niño o niña.';
    if (n.foto && !n.fotoOk) { marca($('#foto-consentimiento')); return 'Para usar la foto, marca la casilla de autorización.'; }
  }
  if (p.id === 'logro') {
    if (!n.logro) return 'Elige su logro.';
    if (n.logro === 'propio' && n.logroTexto.trim().length < 5) { marca($('#logro-texto')); return 'Escribe su logro.'; }
  }
  if (p.id === 'envio') {
    for (const el of envioForm.elements) {
      if (!el.required) continue;
      const v = el.value.trim();
      if (!v || (el.type === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v))) { marca(el); return 'Revisa el dato marcado en rojo.'; }
    }
  }
  return null;
}
$('#siguiente').addEventListener('click', () => {
  const err = valida();
  if (err) return muestraError(err);
  document.activeElement?.blur?.(); // cierra el teclado del móvil
  muestra(estado.idx + 1);
});
$('#atras').addEventListener('click', () => {
  if (estado.idx > 0) muestra(estado.idx - 1);
});

// =====================================================================
//  Arranque
// =====================================================================
pintaPlazo();
preparaCarrusel();
pintaBotonVoz();
textoBotonAbrir();
if (MODO_TALLER) $('#descargar-stl').hidden = false;
iniciaVisor();
cargaRecursos()
  .then(() => {
    if (!$('#app').hidden) { pintaEscenario(); if (pantallaActual().id === 'datos') avisoNombre(); }
  })
  .catch((err) => { console.error(err); $('#visor-cargando').textContent = 'No se pudo cargar la vista previa'; });
