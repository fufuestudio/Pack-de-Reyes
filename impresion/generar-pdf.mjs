// Crea la carpeta de un pedido: 2 PDF en A3 listos para imprimir + las coronas en STL.
// Prueba: node impresion/generar-pdf.mjs <pedido.json> <carpeta>
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOMParser } from '@xmldom/xmldom';
import opentype from 'opentype.js';
import puppeteer from 'puppeteer-core';
import { CONFIG } from '../web/catalogo.js';
import { generaCorona, aSTL } from '../web/lib/crown.mjs';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
const MINION = 'C:/Program Files/Adobe/Acrobat DC/Resource/Font/MinionPro-Regular.otf';
const NAVEGADORES = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'];
export const limpio = (s) => String(s).replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/[. ]+$/, '').trim().slice(0, 60);

function sirve() {
  const s = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const f = p === '/minion.otf' ? MINION : path.join(raiz, p);
    if (f !== MINION && !/^[\\/](web|impresion|node_modules)[\\/]/.test(f.slice(raiz.length))) { res.writeHead(403).end(); return; }
    fs.readFile(f, (e, d) => { if (e) res.writeHead(404).end(); else res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' }).end(d); });
  });
  return new Promise((ok) => { s.listen(0, '127.0.0.1', () => ok(s)); });
}

const fuente = (f) => { const b = fs.readFileSync(path.join(raiz, 'web/assets', f)); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
function coronas(ninos, carpeta) {
  fs.mkdirSync(carpeta, { recursive: true });
  const base = { svgCoronas: fs.readFileSync(path.join(raiz, 'web/assets/coronas.svg'), 'utf8'), svgLogo: fs.readFileSync(path.join(raiz, 'web/assets/logo.svg'), 'utf8'), fuenteNombre: fuente('ADELIA.otf'), fuenteAnio: fuente('Arimo-Bold.ttf'), anio: CONFIG.anio, logo: true, DOMParser };
  for (const n of ninos) {
    const r = generaCorona({ ...base, diseno: n.diseno, nombre: n.nombre });
    const escribe = (sufijo, g) => { if (g) fs.writeFileSync(path.join(carpeta, `${limpio(n.nombre)} ${n.color} ${n.diseno}${sufijo}.stl`), Buffer.from(aSTL(g).buffer)); };
    escribe('', r.geometry); escribe(' - cuerpo', r.partes.cuerpo); escribe(' - letras', r.partes.letras);
  }
}

export async function generaPedido(pedido, carpeta) {
  fs.mkdirSync(carpeta, { recursive: true });
  const servidor = await sirve();
  let nav;
  try {
    nav = await puppeteer.launch({ executablePath: NAVEGADORES.find((f) => fs.existsSync(f)), headless: true });
    const pag = await nav.newPage();
    await pag.setViewport({ width: 1200, height: 1600 });
    pag.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) console.error('Consola:', m.text(), m.location().url); });
    pag.on('pageerror', (e) => console.error('Página:', e.message));
    await pag.goto(`http://127.0.0.1:${servidor.address().port}/impresion/pagina.html`);
    await pag.waitForFunction('window.listo', { timeout: 60000 });
    for (const [parte, nombre] of [['libros', '1 - Libro (A3, UNA cara)'], ['resto', '2 - Carta, certificado y sobre (A3, DOBLE cara)']]) {
      await pag.evaluate((p, q) => window.monta(p, q), pedido, parte);
      await pag.pdf({ path: path.join(carpeta, `${nombre}.pdf`), preferCSSPageSize: true, printBackground: true, timeout: 300000 });
    }
  } finally {
    await nav?.close();
    servidor.close();
  }
  coronas(pedido.ninos, path.join(carpeta, '3 - Coronas 3D'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await generaPedido(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), process.argv[3]);
  console.log('Hecho:', process.argv[3]);
}
