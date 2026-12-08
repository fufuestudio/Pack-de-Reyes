// Dibuja las hojas A3 de un pedido (medidas en mm). Usa los mismos textos, coronas y títulos que la web.
import opentype from 'opentype.js';
import { CONFIG, LOGROS, COLORES } from '/web/catalogo.js';
import { HISTORIAS, historiasDelPack } from '/web/historias.js';
import { svgNombre } from '/web/lib/titulo.js';
import { svgCoronaIlustrada } from '/web/lib/ilustracion.js';
import { perfilesCorona } from '/web/lib/crown.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lee = async (u, tipo) => { const r = await fetch(u); if (!r.ok) throw new Error(`No encuentro ${u}`); return r[tipo](); };
const svgCoronas = await lee('/web/assets/coronas.svg', 'text');
const fuenteNombre = opentype.parse(await lee('/web/assets/ADELIA.otf', 'arrayBuffer'));
const fuenteAnio = opentype.parse(await lee('/web/assets/Arimo-Bold.ttf', 'arrayBuffer'));
const libros = {};
for (const k of ['taller', 'torre', 'tallerHermanos']) libros[k] = (await lee(`/web/libros/${k}.json`, 'json')).paginas;

// Mismas reglas que web/app.js
function logroDe(n) {
  if (n.logro !== 'propio') return LOGROS.find((l) => l.id === n.logro);
  const c = COLORES.find((x) => x.color === n.color) || COLORES[0];
  let t = (n.logroTexto || '').trim().replace(/\.$/, '');
  if (t) t = t.charAt(0).toLowerCase() + t.slice(1);
  return { luz: c.luz, color: c.color, hex: c.hex, texto: t ? `Significa que ${t}.` : 'Significa que ha tenido un año muy especial.' };
}
function textoCertificado(n) {
  const l = logroDe(n);
  if (l.certificado) return { antes: l.certificado.antes, despues: l.certificado.despues.replaceAll('{lo}', n.genero === 'nina' ? 'la' : 'lo') };
  const t = l.texto.replace(/^.*?Significa que /, '').replace(/\.$/, '');
  return {
    antes: 'Hacemos entrega de este distintivo especial a',
    despues: `, porque ${t}.\n\nLa corona ${l.luz.toLowerCase()} es el símbolo de todo lo que ha logrado este año y del brillo especial que los Reyes han visto en su corazón.\n\nQue esta luz te acompañe siempre.`,
  };
}
function corona(n, { anio = CONFIG.anio, ...op } = {}) {
  const { P } = perfilesCorona({ svgCoronas, fuenteNombre, fuenteAnio, diseno: n.diseno, nombre: n.nombre, anio, logo: false, DOMParser });
  return svgCoronaIlustrada(P, { hex: logroDe(n).hex, diseno: n.diseno, semilla: n.nombre, nombre: n.nombre, ...op });
}
const foto = (url, r, estilo) => {
  const { x, y, zoom } = { x: 50, y: 50, zoom: 1, ...r };
  return `<div class="foto" style="${estilo}"><img src="${esc(url)}" style="width:100%;height:100%;display:block;object-fit:cover;object-position:${x}% ${y}%;transform:scale(${zoom});transform-origin:${x}% ${y}%"></div>`;
};

function pagina(pg, n, ninos, lado) {
  const l = logroDe(n);
  const vars = { nombre: n.nombre, LUZ: l.luz, textoLuz: l.texto, al_nino: n.genero === 'nina' ? 'a la niña' : 'al niño' };
  const conCorona = n.foto && pg.huecos.some((h) => h.tipo === 'corona');
  const conTitulo = n.foto && pg.huecos.some((h) => h.tipo === 'titulo');
  const huecos = pg.huecos.map((h) => {
    const caja = `left:${h.x}%;top:${h.y}%;width:${h.w}%;height:${h.h}%`;
    if (h.tipo === 'corona') return `<div class="hueco" style="${conCorona ? 'left:47%;top:9%;width:50%;height:60%' : caja}">${corona(n, conCorona ? { margen: 0.1 } : {})}</div>`;
    if (h.tipo === 'escena') {
      let q = h.nino === 'otro' ? ninos.find((x) => x !== n) || n : n;
      if (h.diseno === 'contrario') q = { ...q, diseno: q.diseno === 'imperial' ? 'clasica' : 'imperial' };
      if (h.color === 'otro') q = { ...q, logro: 'propio', color: logroDe(q).color === 'Amarillo' ? 'Azul' : 'Amarillo' };
      return `<div class="hueco" style="${caja};transform:rotate(${h.giro || 0}deg)">${corona(q, { anio: CONFIG.anio + (h.anio || 0), sinAdornos: true, giro: 0 })}</div>`;
    }
    return `<div class="cartel" style="${conTitulo ? `left:22%;top:65%;width:56%;height:${h.h * 0.6}%` : caja}"><img src="/web/${pg.subtitulo}" style="height:${pg.subAlto}%">${svgNombre(n.nombre)}</div>`;
  }).join('');
  const textos = pg.textos.map((t) => {
    const s = esc(t.texto).replace(/\S*—\S*/g, '<span style="white-space:nowrap">$&</span>').replace(/\{(\w+)\}/g, (m, k) => (k === 'nombre' && !t.serif ? `<b>${esc(vars.nombre)}</b>` : esc(vars[k] ?? m)));
    return `<div class="texto${t.serif ? ' serif' : ''}${t.fino ? ' fino' : ''}" style="left:${t.x - 1.5}%;top:${conCorona ? t.y + 6 : t.y}%;width:${t.w + 3}%;font-size:${t.tam}cqw">${s}</div>`;
  }).join('');
  let fotos = '';
  if (conTitulo) fotos += foto(n.foto, n.fotoRecorte, 'left:21%;top:4%;width:58%');
  if (conCorona) fotos += foto(n.foto2 || n.foto, n.foto2 ? n.foto2Recorte : n.fotoRecorte, 'left:5%;top:12%;width:38%');
  return `<div class="pag" style="left:${lado * 140}mm">${huecos}${fotos}${textos}</div>`;
}

const PIE = (que) => `© ${CONFIG.anio} Fufú Studio. Todos los derechos reservados.\nEste ${que} es único, como tú. No se permite la copia ni reproducción\ndigital o impresa sin permiso de su autor.`;

// Un libro = 9 tiras (portada + 8 dobles páginas) = 3 hojas A3 por una cara
function hojasLibro(n, clave, ninos) {
  const h = HISTORIAS[clave], c = h.cartel;
  // La portada es la mitad derecha (140 mm) de una pieza de 290 mm con 10 mm de lomo
  const portada = `<div class="tira" style="left:3.5mm;width:290mm"><img class="fondo" src="fondos/portada-${h.portada}.jpg">
    <div class="pag" style="left:150mm"><div class="cartel" style="left:${c.left}%;top:${c.top}%;width:${c.width}%;height:${c.height}%"><img src="/web/img/subtitulo-${h.portada}.webp" style="height:47.9%">${svgNombre(n.nombre)}</div></div>
    <div class="pie" style="left:23.4mm;width:100mm;top:125.2mm;color:#f6dcbc">${PIE('libro')}</div></div>`;
  const tiras = [portada];
  for (let d = 1; d <= 8; d++) {
    const lado = (num, k) => { const pg = libros[clave].find((p) => p.n === num); return pg ? pagina(pg, n, ninos, k) : ''; };
    tiras.push(`<div class="tira" style="left:8.5mm;width:280mm"><img class="fondo" src="fondos/${clave}-${d}.jpg">${lado(d * 2, 0)}${lado(d * 2 + 1, 1)}</div>`);
  }
  return [0, 1, 2].map((k) => {
    const marcas = [0, 1, 2, 3].map((i) => [0, 293.5].map((x) => `<i class="corte" style="left:${x}mm;width:3.5mm;top:${4.5 + i * 137}mm;height:.1mm"></i>`).join('')).join('');
    const vert = (xs, y) => xs.map((x) => `<i class="corte" style="left:${x}mm;width:.1mm;top:${y}mm;height:4mm"></i>`).join('');
    return `<section class="hoja">${tiras.slice(k * 3, k * 3 + 3).map((t, i) => t.replace('class="tira" style="', `class="tira" style="top:${4.5 + i * 137}mm;`)).join('')}${marcas}
      ${vert(k ? [8.5, 148.5, 288.5] : [3.5, 143.5, 153.5, 293.5], 0.3)}${vert([8.5, 148.5, 288.5], 415.7)}
      ${k ? `<span class="rotulo" style="left:4mm;top:70mm;transform:rotate(90deg)">` : `<span class="rotulo" style="left:4mm;top:210mm;transform:rotate(90deg)">`}${esc(n.nombre)} · libro · hoja ${k + 1} de 3</span></section>`;
  });
}

// Carta + certificado: dos A4 girados en cada A3; el dorso va girado al revés para voltear por el lado largo
function hojasCarta(ninos) {
  const frente = (n) => {
    const t = textoCertificado(n), coma = t.despues.startsWith(',');
    return `<img class="fondo" src="fondos/carta-frente.jpg"><div class="abs" style="left:53.25mm;top:145.25mm;width:104.1mm;height:155.2mm;transform:rotate(90deg)">
      <div class="cert-texto" data-ajusta style="left:18.5mm;width:67mm;top:41mm;height:69mm;font-size:10pt"><div>Otorgado por Sus Majestades de Oriente</div><div>${esc(t.antes)}</div>
      <div class="cert-nombre" data-ancho>${esc(`${n.nombre} ${n.apellidos}`.trim())}</div><div>${coma ? ', ' : ''}${esc(coma ? t.despues.slice(1).trim() : t.despues)}</div></div></div>`;
  };
  const dorso = (n) => `<img class="fondo" src="fondos/carta-dorso.jpg">
    <div class="hueco" style="left:22.5mm;top:192.4mm;width:72mm;height:72mm;transform:rotate(-90deg)">${corona(n)}</div>
    <div class="abs" style="left:129.5mm;top:222.5mm;width:20mm;height:10mm;transform:rotate(-90deg);text-align:center;font:700 12pt/10mm Pally;color:#1d1a16">${CONFIG.anio}</div>`;
  // translate y no top: si la caja pasa del borde de la hoja, Chrome la parte en dos páginas
  const hoja = (f, g) => `<section class="hoja">${ninos.map((n, i) => `<div class="a4" style="left:0;top:0;transform:translate(43.5mm,${-43.5 + i * 210}mm) rotate(${g}deg)">${f(n)}</div>`).join('')}</section>`;
  return [hoja(frente, 90), hoja(dorso, -90)];
}

function hojasSobre(ninos) {
  const dos = ninos.length > 1;
  const cx = dos ? 149.5 : 146.7;
  const pie = dos ? { x: 148.9, y: 37.5 } : { x: 147.2, y: 43.8 };
  const linea = dos ? '' : `<div class="abs" style="left:107.1mm;width:100mm;top:92.65mm;height:5mm;transform:rotate(180deg);font:700 12pt/5mm Pally;color:#5b3a22;white-space:pre">· Un certificado real de autenticidad</div>`;
  return [`<section class="hoja"><img class="fondo" src="fondos/sobre-${dos ? 'dos' : 'uno'}.jpg">
    <img class="abs" data-rollo style="top:202.4mm"><div class="nombre-sobre" data-sobre="${cx}" style="font-size:47pt">${esc(ninos.map((n) => n.nombre).join(dos && /^h?i(?!e)/i.test(ninos[1].nombre) ? ' e ' : ' y '))}</div>
    ${linea}<div class="pie" style="left:${pie.x - 50}mm;width:100mm;top:${pie.y - 8}mm;transform:rotate(180deg);color:#5b3a22">${PIE('pack')}</div></section>`,
  '<section class="hoja"><img class="fondo" src="fondos/sobre-interior.jpg"></section>'];
}

const MM = 96 / 25.4;
async function ajusta() {
  for (const f of ["16px 'KGManhattan'", "16px 'Gloock'", "16px 'NombreSerif'", "400 16px 'Source Sans 3'", "600 16px 'Source Sans 3'"]) await document.fonts.load(f);
  // Certificado: se encoge hasta caber en el marco
  for (const el of document.querySelectorAll('[data-ajusta]')) {
    const nom = el.querySelector('[data-ancho]');
    let t = 10;
    while ((el.scrollHeight > el.clientHeight + 1 || [...el.children].reduce((s, c) => s + c.offsetHeight, 0) > el.clientHeight) && t > 6) { t -= 0.1; el.style.fontSize = `${t}pt`; }
    nom.style.whiteSpace = 'nowrap';
    let k = 1.6;
    while (nom.scrollWidth > nom.clientWidth + 1 && k > 0.9) { k -= 0.03; nom.style.fontSize = `${k}em`; }
    if (nom.scrollWidth > nom.clientWidth + 1) nom.style.whiteSpace = '';
  }
  // Nombres del libro en letra grande: que no se salgan de la página
  for (const el of document.querySelectorAll('.texto.serif')) {
    const r = document.createRange(); r.selectNodeContents(el);
    const w = r.getBoundingClientRect().width, max = 88 * MM;
    if (w > max) el.style.fontSize = `${parseFloat(getComputedStyle(el).fontSize) * max / w}px`;
  }
  // Sobre: pergamino estrecho si el nombre cabe; si no, el ancho (y letra más pequeña si hace falta)
  for (const el of document.querySelectorAll('[data-sobre]')) {
    const cx = +el.dataset.sobre, w = el.offsetWidth / MM, ancho = w > 38;
    const k = Math.min(1, (ancho ? 71 : 38) / w);
    el.style.fontSize = `${47 * k}pt`;
    el.style.left = `${cx - el.offsetWidth / MM / 2}mm`;
    el.style.top = `${215.6 - el.offsetHeight / MM / 2}mm`;
    const r = el.parentNode.querySelector('[data-rollo]');
    r.src = `fondos/rollo-${ancho ? 'ancho' : 'estrecho'}.png`;
    r.style.width = `${ancho ? 89 : 53.6}mm`; r.style.left = `${cx - (ancho ? 44.5 : 26.8)}mm`;
  }
  await Promise.all([...document.images].map((i) => i.decode().catch(() => { throw new Error(`No se puede cargar ${i.src.slice(0, 90)}`); })));
}

window.monta = async (pedido, parte) => {
  const claves = historiasDelPack(pedido.ninos.length);
  document.body.innerHTML = (parte === 'libros'
    ? pedido.ninos.flatMap((n, i) => hojasLibro(n, claves[i], pedido.ninos))
    : [...hojasCarta(pedido.ninos), ...hojasSobre(pedido.ninos)]).join('');
  await ajusta();
};
window.listo = true;
