// Saca de los PDF originales los fondos de impresión a 300 ppp, sin los textos e imágenes personalizados.
// Solo hay que repetirlo si cambian los diseños. Uso: node herramientas/preparar-fondos.mjs <carpeta "Pack reyes">
// Los fondos quedan en impresion/fondos/ (no se suben al repositorio, que es público).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const origen = process.argv[2];
if (!origen) throw new Error('Falta la carpeta de los originales.');
const finales = path.join(origen, 'Archivos finales');
const salida = path.join(raiz, 'impresion', 'fondos');
const ESC = 300 / 72, MM = 300 / 25.4;
const { OPS } = pdfjs;
const pdfjsDir = pathToFileURL(path.join(raiz, 'node_modules', 'pdfjs-dist')).href.replace(/^file:\/\/\//, '');

const tareas = []; // pdf.js cancela el dibujo si la tarea de carga se libera de memoria
const abre = (f) => { const t = pdfjs.getDocument({
  data: new Uint8Array(fs.readFileSync(f)), verbosity: 0,
  standardFontDataUrl: `${decodeURI(pdfjsDir)}/standard_fonts/`, wasmUrl: `${decodeURI(pdfjsDir)}/wasm/`,
}); tareas.push(t); return t.promise; };

const esImagen = (fn) => fn === OPS.paintImageXObject;
const textoDe = (args) => (Array.isArray(args?.[0]) ? args[0].map((g) => g?.unicode || '').join('') : '');

// quita(tipo, dato): tipo 'imagen' (dato 'anchoxalto') o 'texto' (dato = texto). true = no se dibuja.
async function pinta(doc, n, quita, soloImagenes = false) {
  const pag = await doc.getPage(n);
  const v = pag.getViewport({ scale: ESC });
  let quitadas = 0;
  // Se consulta la lista que pdf.js está dibujando (la de getOperatorList puede llevar otros índices).
  const filtro = (i) => {
    const { fnArray, argsArray } = [...pag._intentStates.values()][0].operatorList;
    const fn = fnArray[i], a = argsArray[i];
    const fuera = esImagen(fn) ? quita('imagen', `${a[1]}x${a[2]}`) : fn === OPS.showText && quita('texto', textoDe(a));
    if (fuera) quitadas++;
    if (soloImagenes && fn === OPS.constructPath && [OPS.fill, OPS.eoFill].includes(a[0])) return false;
    return !fuera;
  };
  const c = createCanvas(Math.round(v.width), Math.round(v.height));
  const x = c.getContext('2d');
  await pag.render({ canvasContext: x, viewport: v, intent: 'print', background: 'rgba(0,0,0,0)', operationsFilter: filtro }).promise;
  pag.cleanup();
  return { c, quitadas };
}
function guarda(nombre, c, blanco = true) {
  let s = c;
  if (blanco) { s = createCanvas(c.width, c.height); const x = s.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, s.width, s.height); x.drawImage(c, 0, 0); }
  fs.writeFileSync(path.join(salida, nombre), blanco ? s.toBuffer('image/jpeg', 93) : s.toBuffer('image/png'));
  console.log(nombre, c.width, c.height);
}

fs.mkdirSync(salida, { recursive: true });

// ---------- Libros: 8 dobles páginas (páginas 2 a 9 del PDF) ----------
// Encaje de la escena en la página derecha, en mm (mismo que en InDesign)
const ESCENA = { x: -8.1, y: 0, h: 137 };
const escena = await loadImage(path.join(finales, 'Recursos', 'IMG_1875.PNG'));
const LIBROS = { taller: 'Libro Generico.pdf', torre: 'Libro hermanos 1.pdf', tallerHermanos: 'Libro hermanos 2.pdf' };
const PERSONAL = { 2: ['634x310', '1171x569', '1201x569'], 5: ['452x384', '606x509'] }; // título y corona de ejemplo
for (const [clave, f] of Object.entries(LIBROS)) {
  const doc = await abre(path.join(finales, f));
  for (let n = 2; n <= 9; n++) {
    let { c, quitadas } = await pinta(doc, n, (t, d) => t === 'texto' || (PERSONAL[n] || []).includes(d));
    if (PERSONAL[n] && !quitadas) throw new Error(`${f} pág. ${n}: no encuentro la imagen personalizada`);
    if (n === 8) {
      // Árbol con las coronas pintadas → escena limpia, con el marco de la página encima
      const marco = await pinta(doc, n, (t, d) => t === 'texto' || d !== '1654x1619', true);
      const x = c.getContext('2d');
      const alto = ESCENA.h * MM, ancho = alto * escena.width / escena.height;
      x.save(); x.beginPath(); x.rect(140 * MM, 0, 140 * MM, 137 * MM); x.clip();
      x.drawImage(escena, (140 + ESCENA.x) * MM, ESCENA.y * MM, ancho, alto);
      x.drawImage(marco.c, 0, 0); x.restore();
    }
    guarda(`${clave}-${n - 1}.jpg`, c);
  }
}

// ---------- Portadas (sin el título; el cartel se queda) ----------
{
  const doc = await abre(path.join(origen, 'Portadas.ai'));
  const pie = (t) => /2025|librito? es único|Este libro es|digital o impresa/.test(t);
  for (const [n, k] of [[1, 'torre'], [2, 'taller']]) guarda(`portada-${k}.jpg`, (await pinta(doc, n, (t, d) => (t === 'texto' ? pie(d) : d === '1536x672'))).c);
}

// ---------- Carta + certificado (A4): color y negro en la misma pasada ----------
{
  const doc = await abre(path.join(finales, 'Carta de Reyes.pdf'));
  const junta = async (a, b, quitaA, quitaB, nombre) => {
    const p = (await pinta(doc, a, quitaA)).c;
    p.getContext('2d').drawImage((await pinta(doc, b, quitaB)).c, 0, 0);
    guarda(nombre, p);
  };
  await junta(1, 3, (t) => t === 'texto', () => false, 'carta-frente.jpg');
  await junta(2, 4, (t, d) => d === '832x509', (t, d) => d === '2025', 'carta-dorso.jpg');
}

// ---------- Sobre (A3): sin pergamino del nombre ni textos que cambian ----------
{
  const doc = await abre(path.join(finales, 'Sobre.pdf'));
  const pie = (d) => /2025|^Este $|^pack $|^es único|digital o impresa|reale /.test(d);
  for (const [n, k, nombre, rollo] of [[1, 'dos', 'Olivia y Jorge', '6017x1792'], [3, 'uno', 'Jorge', '3505x1792']]) {
    guarda(`sobre-${k}.jpg`, (await pinta(doc, n, (t, d) => (t === 'texto' ? d.trim() === nombre || pie(d) : d === rollo))).c);
  }
  // Los dos pergaminos (ancho y estrecho) donde va el nombre, con fondo transparente
  for (const [n, k, rollo, [rx, ry, rw, rh]] of [[1, 'ancho', '6017x1792', [105, 202.4, 89, 26.5]], [3, 'estrecho', '3505x1792', [119.9, 202.3, 53.6, 27.4]]]) {
    const { c } = await pinta(doc, n, (t, d) => t === 'texto' || d !== rollo, true);
    const r = createCanvas(Math.round(rw * MM), Math.round(rh * MM));
    r.getContext('2d').drawImage(c, -rx * MM, -ry * MM);
    guarda(`rollo-${k}.png`, r, false);
  }
  guarda('sobre-interior.jpg', (await pinta(doc, 2, () => false)).c);
}
