// Mira cada 5 minutos si hay pedidos nuevos y prepara su carpeta de impresión.
// Lo instala "Instalar impresion de pedidos.cmd". Con --una-vez comprueba y termina.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { CONFIG, LOGROS, COLORES, DISENOS_CORONA } from '../web/catalogo.js';
import { generaPedido, limpio } from './generar-pdf.mjs';

const DATOS = process.env.FUFU_DATOS || path.join(process.env.LOCALAPPDATA, 'FufuPackReyes'); // clave y registro, fuera del repositorio
const CARPETA = process.env.FUFU_CARPETA || path.join(os.homedir(), 'Pedidos Pack Reyes');
const URL_PEDIDOS = process.env.FUFU_URL || CONFIG.urlPedidos;
const MARCA = '.pedido.json'; // huella de los datos con los que se hizo el PDF
const DIAS = 45;              // como las fotos en Drive: pasado este plazo se borra la carpeta (lleva fotos de niños)
const CERRADOS = ['Enviado', 'Entregado', 'Cancelado'];
const CADA = 5 * 60 * 1000;

fs.mkdirSync(DATOS, { recursive: true });
fs.mkdirSync(CARPETA, { recursive: true });
const anota = (t) => { const l = `${new Date().toLocaleString('es-ES')}  ${t}`; console.log(l); fs.appendFileSync(path.join(DATOS, 'registro.txt'), `${l}\n`); };

async function pide(params) {
  const clave = fs.readFileSync(path.join(DATOS, 'clave.txt'), 'utf8').replace(/^\uFEFF/, '').trim();
  const r = await fetch(`${URL_PEDIDOS}?${new URLSearchParams({ ...params, clave })}`, { signal: AbortSignal.timeout(90000) });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error === 'clave' ? 'La clave del panel no es correcta. Vuelve a ejecutar el instalador.' : `Respuesta: ${j.error}`);
  return j;
}

function ninoDeFila(f) {
  const logro = String(f.Logro);
  const propio = logro.match(/^Personalizado:\s*([\s\S]*)$/);
  const l = propio ? null : LOGROS.find((x) => logro.toLowerCase().startsWith(`luz ${x.luz.toLowerCase()}`));
  const diseno = DISENOS_CORONA.find((d) => d.nombre === f['Diseño corona']);
  if (!propio && !l) throw new Error(`no reconozco el logro «${logro}»`);
  if (!diseno) throw new Error(`no reconozco la corona «${f['Diseño corona']}»`);
  if (!COLORES.some((c) => c.color === f['Color corona'])) throw new Error(`no reconozco el color «${f['Color corona']}»`);
  return { nombre: String(f['Niño']).trim(), apellidos: String(f.Apellidos).trim(), genero: f['Niño/niña'] === 'niña' ? 'nina' : 'nino', logro: propio ? 'propio' : l.id, logroTexto: propio?.[1] || '', color: f['Color corona'], diseno: diseno.id };
}

async function ponFotos(nino, texto) {
  if (/Error al guardar foto/.test(texto)) throw new Error(`la foto de ${nino.nombre} no se guardó; pídesela al cliente`);
  for (const [, tipo, id] of String(texto || '').matchAll(/(Título|Corona): \S*?\/d\/([\w-]+)/g)) {
    const r = await pide({ accion: 'foto', id });
    const k = tipo === 'Título' ? 'foto' : 'foto2';
    nino[k] = r.dataUrl; nino[`${k}Recorte`] = r.recorte || undefined;
  }
}

function carpetaDe(codigo) {
  return fs.readdirSync(CARPETA).find((c) => c.startsWith(codigo) && fs.existsSync(path.join(CARPETA, c, MARCA)));
}

function borraAntiguas() {
  for (const c of fs.readdirSync(CARPETA)) {
    const marca = path.join(CARPETA, c, MARCA);
    if (!fs.existsSync(marca)) continue; // solo carpetas creadas por este programa
    if (Date.now() - new Date(JSON.parse(fs.readFileSync(marca, 'utf8')).fecha) > DIAS * 864e5) {
      fs.rmSync(path.join(CARPETA, c), { recursive: true });
      anota(`${c}: borrada (más de ${DIAS} días)`);
    }
  }
}

const avisados = new Map(); // para no repetir el mismo error cada 5 minutos
async function comprueba() {
  borraAntiguas();
  const grupos = new Map();
  for (const f of (await pide({ accion: 'pedidos' })).pedidos) if (f['Código']) grupos.set(f['Código'], [...(grupos.get(f['Código']) || []), f]);
  for (const [codigo, filas] of grupos) {
    try {
      if (!/^[\w-]+$/.test(codigo)) continue;
      const f0 = filas[0];
      if (CERRADOS.includes(f0.Estado) || Date.now() - new Date(f0.Fecha) > DIAS * 864e5) continue;
      if (filas.length < (/\(2\)/.test(f0.Pack) ? 2 : 1)) continue; // el pedido aún se está guardando
      const huella = crypto.createHash('sha1').update(JSON.stringify(filas.map((f) => ['Niño', 'Apellidos', 'Niño/niña', 'Logro', 'Color corona', 'Diseño corona', 'Foto'].map((c) => f[c])))).digest('hex');
      const existe = carpetaDe(codigo);
      if (existe && JSON.parse(fs.readFileSync(path.join(CARPETA, existe, MARCA), 'utf8')).huella === huella) continue;
      const ninos = filas.map(ninoDeFila);
      for (let i = 0; i < ninos.length; i++) await ponFotos(ninos[i], filas[i].Foto);
      const destino = path.join(CARPETA, existe || `${codigo} - ${limpio(ninos.map((n) => n.nombre).join(' y '))}`);
      // Se prepara aparte y se mueve al final: en la carpeta nunca hay un PDF a medias
      const tmp = path.join(DATOS, 'preparando');
      fs.rmSync(tmp, { recursive: true, force: true });
      await generaPedido({ codigo, ninos }, tmp);
      fs.writeFileSync(path.join(tmp, MARCA), JSON.stringify({ huella, fecha: f0.Fecha }));
      fs.rmSync(path.join(destino, '3 - Coronas 3D'), { recursive: true, force: true });
      fs.cpSync(tmp, destino, { recursive: true });
      fs.rmSync(tmp, { recursive: true, force: true });
      avisados.delete(codigo);
      anota(`${codigo}: ${existe ? 'actualizado' : 'listo para imprimir'} en ${destino}`);
    } catch (e) {
      if (avisados.get(codigo) !== e.message) anota(`${codigo}: ERROR, ${e.message}`);
      avisados.set(codigo, e.message);
    }
  }
}

const unaVez = process.argv.includes('--una-vez');
if (!unaVez) {
  // Un solo vigilante a la vez
  const net = await import('node:net');
  await new Promise((ok) => { net.createServer().once('error', () => process.exit(0)).listen(51826, '127.0.0.1', ok); });
  anota('Vigilante en marcha');
}
for (;;) {
  try { await comprueba(); avisados.delete('general'); } catch (e) {
    if (avisados.get('general') !== e.message) anota(`ERROR, ${e.message}`);
    avisados.set('general', e.message);
    if (unaVez) process.exit(1);
  }
  if (unaVez) process.exit(0);
  await new Promise((ok) => { setTimeout(ok, CADA); });
}
