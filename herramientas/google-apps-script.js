// =====================================================================
//  Recibir pedidos en una Hoja de Google (gratis) + panel privado de pedidos
//  1. Crea una Hoja de cálculo nueva en Google Drive ("Pedidos Pack Reyes").
//  2. Menú Extensiones → Apps Script. Borra lo que haya y pega este archivo.
//  3. (Opcional) Cambia AVISAR_A por tu correo para recibir un email por pedido.
//  4. Ejecuta UNA vez la función `instalarBorradoDiario` desde el editor:
//       elige la función en el desplegable de arriba y pulsa Ejecutar.
//       Google te pedirá permisos (Drive y Hoja de cálculo): acéptalos.
//       Así se crea el disparador diario que borra las fotos antiguas.
//  5. Clave del panel: escribe una contraseña en CLAVE_INICIAL (más abajo) y
//       ejecuta UNA vez `configurarClavePanel`. Después puedes borrarla del código.
//       (Alternativa: Configuración del proyecto → Propiedades del script →
//       añadir la propiedad CLAVE_PANEL con tu contraseña.)
//  6. Ejecuta UNA vez `prepararHoja` para crear las columnas Estado, Notas
//       internas, Envío y Total y el desplegable de estados (también se hace solo con cada pedido).
//  7. Implementar → Nueva implementación → Tipo "Aplicación web"
//       Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario
//  8. Copia la URL que termina en /exec y pégala en web/catalogo.js → CONFIG.urlPedidos
//  9. Abre la página pedidos.html de tu web e introduce la clave del paso 5.
//
//  Si más adelante cambias este código y vuelves a implementar:
//    Implementar → Gestionar implementaciones → editar (lápiz) → Versión:
//    "Nueva versión" → Implementar. Si creas una implementación nueva, la URL
//    /exec cambia y debes pegarla de nuevo en web/catalogo.js → CONFIG.urlPedidos.
// =====================================================================

const AVISAR_A = 'fufuestudio@gmail.com'; // ej. 'pedidos@tudominio.com' (vacío = no enviar email)

// Contraseña del panel de pedidos. Pónla aquí y ejecuta configurarClavePanel una vez.
const CLAVE_INICIAL = '';

const ESTADOS = ['Pendiente de pago', 'Pagado', 'En preparación', 'Enviado', 'Entregado', 'Cancelado'];
const COL_ID = 'Código';            // identificador del pedido (FUFU-26-XXXX); un pedido ocupa una fila por niño
const COL_ESTADO = 'Estado';
const COL_NOTAS = 'Notas internas'; // tus notas; la columna "Notas" son las del cliente
const COL_ENVIO = 'Envío';          // modalidad de envío elegida
const COL_TOTAL = 'Total';          // pack + envío (número); se repite en cada fila de un pedido de hermanos

// Plazo de borrado de las fotos, en días desde su subida.
// A los clientes se les promete borrarlas "30 días después de la entrega";
// 45 días desde la subida es el margen para cubrir preparación y envío.
// Puedes cambiar este valor aquí.
const DIAS_BORRADO = 45;

const NOMBRE_CARPETA_FOTOS = 'Pack de Reyes · Fotos de pedidos';

// Devuelve la carpeta de fotos; la crea si no existe.
// Los archivos de Drive son privados por defecto (solo los ve el propietario):
// no se cambia el acceso compartido a propósito.
function obtenerCarpetaFotos() {
  const carpetas = DriveApp.getFoldersByName(NOMBRE_CARPETA_FOTOS);
  return carpetas.hasNext() ? carpetas.next() : DriveApp.createFolder(NOMBRE_CARPETA_FOTOS);
}

function salidaJson(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function obtenerHoja() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
}

// Ejecutar UNA vez a mano: guarda CLAVE_INICIAL como clave del panel.
function configurarClavePanel() {
  if (!CLAVE_INICIAL) throw new Error('Escribe una contraseña en CLAVE_INICIAL (arriba del código) y vuelve a ejecutar.');
  PropertiesService.getScriptProperties().setProperty('CLAVE_PANEL', CLAVE_INICIAL);
}

// Devuelve null si la clave es correcta, o el código de error.
function comprobarClave(clave) {
  const real = PropertiesService.getScriptProperties().getProperty('CLAVE_PANEL');
  if (!real) return 'sin_clave_configurada';
  return String(clave || '') === real ? null : 'clave';
}

// Crea las cabeceras que falten (Estado, Notas internas, Envío, Total) y el desplegable de Estado.
// Devuelve un objeto {nombreColumna: número de columna (desde 1)}.
function prepararHoja() {
  const hoja = obtenerHoja();
  if (hoja.getLastRow() === 0) {
    hoja.appendRow(['Fecha', 'Código', 'Pack', 'Niño', 'Apellidos', 'Niño/niña', 'Logro', 'Color corona', 'Diseño corona', 'Libro',
      'Cliente', 'Email', 'Teléfono', 'Dirección', 'CP', 'Ciudad', 'Provincia', 'Urgente', 'Notas', 'Foto']);
    hoja.setFrozenRows(1);
  }
  const cab = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0].map(String);
  [COL_ESTADO, COL_NOTAS, COL_ENVIO, COL_TOTAL].forEach((nombre) => {
    if (cab.indexOf(nombre) === -1) {
      hoja.getRange(1, cab.length + 1).setValue(nombre);
      cab.push(nombre);
    }
  });
  const colEstado = cab.indexOf(COL_ESTADO) + 1;
  const filas = Math.max(hoja.getMaxRows() - 1, 1);
  const regla = SpreadsheetApp.newDataValidation().requireValueInList(ESTADOS, true).setAllowInvalid(false).build();
  hoja.getRange(2, colEstado, filas, 1).setDataValidation(regla);
  // Filas antiguas sin estado: se consideran pendientes de pago.
  const ult = hoja.getLastRow();
  if (ult > 1) {
    const rango = hoja.getRange(2, colEstado, ult - 1, 1);
    const vals = rango.getValues();
    let cambio = false;
    vals.forEach((v) => { if (!v[0]) { v[0] = ESTADOS[0]; cambio = true; } });
    if (cambio) rango.setValues(vals);
  }
  const mapa = {};
  cab.forEach((c, i) => { mapa[c] = i + 1; });
  return mapa;
}

// Panel: GET ?accion=pedidos&clave=... → todas las filas como objetos (una por niño).
function doGet(e) {
  const prm = (e && e.parameter) || {};
  if (prm.accion !== 'pedidos') return salidaJson({ ok: false, error: 'accion' });
  const err = comprobarClave(prm.clave);
  if (err) return salidaJson({ ok: false, error: err });
  const mapa = prepararHoja();
  const hoja = obtenerHoja();
  const ult = hoja.getLastRow();
  const cab = Object.keys(mapa).sort((a, b) => mapa[a] - mapa[b]);
  const pedidos = [];
  if (ult > 1) {
    const datos = hoja.getRange(2, 1, ult - 1, cab.length).getValues();
    datos.forEach((fila, i) => {
      const o = { fila: i + 2 };
      cab.forEach((c, j) => {
        const v = fila[j];
        o[c] = v instanceof Date ? v.toISOString() : v;
      });
      pedidos.push(o);
    });
  }
  return salidaJson({ ok: true, estados: ESTADOS, pedidos: pedidos });
}

// Cambia estado y/o notas de todas las filas (niños) de un pedido.
function actualizarEstado(p) {
  const err = comprobarClave(p.clave);
  if (err) return salidaJson({ ok: false, error: err });
  if (!p.id) return salidaJson({ ok: false, error: 'id' });
  if (p.estado !== undefined && ESTADOS.indexOf(p.estado) === -1) return salidaJson({ ok: false, error: 'estado' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const mapa = prepararHoja();
    const hoja = obtenerHoja();
    const ult = hoja.getLastRow();
    if (ult < 2) return salidaJson({ ok: false, error: 'no_encontrado' });
    const ids = hoja.getRange(2, mapa[COL_ID], ult - 1, 1).getValues();
    let n = 0;
    ids.forEach((v, i) => {
      if (String(v[0]) !== String(p.id)) return;
      if (p.estado !== undefined) hoja.getRange(i + 2, mapa[COL_ESTADO]).setValue(p.estado);
      if (p.notas !== undefined) hoja.getRange(i + 2, mapa[COL_NOTAS]).setValue(String(p.notas));
      n++;
    });
    return salidaJson(n ? { ok: true, filas: n } : { ok: false, error: 'no_encontrado' });
  } finally {
    lock.releaseLock();
  }
}

// Borra todas las filas (niños) de un pedido por su Código y manda a la papelera sus fotos de Drive.
function borrarPedido(p) {
  const err = comprobarClave(p.clave);
  if (err) return salidaJson({ ok: false, error: err });
  if (!p.id) return salidaJson({ ok: false, error: 'id' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const mapa = prepararHoja();
    const hoja = obtenerHoja();
    const ult = hoja.getLastRow();
    if (ult < 2) return salidaJson({ ok: false, error: 'No encontrado' });
    const ids = hoja.getRange(2, mapa[COL_ID], ult - 1, 1).getValues();
    const colFoto = mapa['Foto'];
    let n = 0;
    // De abajo arriba para que borrar una fila no desplace las que faltan.
    for (let i = ids.length - 1; i >= 0; i--) {
      if (String(ids[i][0]) !== String(p.id)) continue;
      const fila = i + 2;
      if (colFoto) {
        const texto = String(hoja.getRange(fila, colFoto).getValue() || '');
        const re = /https?:\/\/\S+/g;
        let m;
        while ((m = re.exec(texto)) !== null) {
          try {
            const id = (m[0].match(/\/d\/([\w-]+)/) || m[0].match(/[?&]id=([\w-]+)/) || [])[1];
            if (id) DriveApp.getFileById(id).setTrashed(true);
          } catch (e2) { /* un fallo con la foto no impide borrar la fila */ }
        }
      }
      hoja.deleteRow(fila);
      n++;
    }
    return salidaJson(n ? { ok: true, borradas: n } : { ok: false, error: 'No encontrado' });
  } finally {
    lock.releaseLock();
  }
}

function doPost(e) {
  const p = JSON.parse(e.postData.contents);
  if (p.accion === 'estado') return actualizarEstado(p);
  if (p.accion === 'borrar') return borrarPedido(p);

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const mapa = prepararHoja();
    const hoja = obtenerHoja();

    // Guardar las fotos en Drive. Un fallo en una foto no impide guardar el pedido.
    const enlacesFoto = {}; // índice de niño → enlace o mensaje de error
    let carpeta = null;
    (p.fotos || []).forEach((f) => {
      try {
        if (!carpeta) carpeta = obtenerCarpetaFotos();
        const base64 = String(f.dataUrl).split(',')[1];
        const blob = Utilities.newBlob(Utilities.base64Decode(base64), 'image/jpeg', `${p.codigo} - ${f.nombre}.jpg`);
        const archivo = carpeta.createFile(blob);
        const r = f.recorte;
        const encuadre = r ? ` · encuadre x=${r.x}% y=${r.y}% zoom=${r.zoom}` : '';
        archivo.setDescription(`Pedido ${p.codigo} · borrar 30 días después de la entrega${encuadre}`);
        enlacesFoto[f.nino] = (enlacesFoto[f.nino] ? enlacesFoto[f.nino] + '\n' : '') + (f.tipo === 'corona' ? 'Corona: ' : 'Título: ') + archivo.getUrl();
      } catch (err) {
        enlacesFoto[f.nino] = (enlacesFoto[f.nino] ? enlacesFoto[f.nino] + '\n' : '') + (f.tipo === 'corona' ? 'Corona: ' : 'Título: ') + 'Error al guardar foto';
      }
    });

    const e2 = p.envio || {};
    (p.ninos || []).forEach((n, i) => {
      const valores = {
        'Fecha': new Date(), 'Código': p.codigo, 'Pack': p.pack, 'Niño': n.nombre, 'Apellidos': n.apellidos, 'Niño/niña': n.genero,
        'Logro': n.logro, 'Color corona': n.colorCorona, 'Diseño corona': n.disenoCorona, 'Libro': n.historia,
        'Cliente': e2.nombre, 'Email': e2.email, 'Teléfono': e2.telefono, 'Dirección': e2.direccion, 'CP': e2.cp,
        'Ciudad': e2.ciudad, 'Provincia': e2.provincia, 'Urgente': e2.urgente ? 'Sí' : 'No', 'Notas': e2.notas || '',
        'Envío': e2.modalidad || (e2.urgente ? 'Envío urgente por Correos' : ''), 'Total': Number(p.total) || 0,
        'Foto': enlacesFoto[i] || '', 'Estado': ESTADOS[0], 'Notas internas': '',
      };
      const fila = [];
      Object.keys(mapa).forEach((c) => { fila[mapa[c] - 1] = valores[c] !== undefined ? valores[c] : ''; });
      for (let k = 0; k < fila.length; k++) if (fila[k] === undefined) fila[k] = '';
      hoja.appendRow(fila);
      if (mapa[COL_TOTAL]) hoja.getRange(hoja.getLastRow(), mapa[COL_TOTAL]).setNumberFormat('0.00');
    });
    if (AVISAR_A) {
      const lineas = (p.ninos || []).map((n) => `• ${n.nombre} ${n.apellidos} — ${n.logro} — ${n.disenoCorona} ${n.colorCorona}`);
      MailApp.sendEmail(AVISAR_A, `Nuevo pedido ${p.codigo}`, `${p.pack}\n${lineas.join('\n')}\n\nCliente: ${e2.nombre} (${e2.email}, ${e2.telefono})\nEnvío: ${e2.modalidad || '—'}\nTotal: ${(Number(p.total) || 0).toFixed(2).replace('.', ',')} €`);
    }
  } finally {
    lock.releaseLock();
  }
  return salidaJson({ ok: true });
}

// Manda a la papelera las fotos con más de DIAS_BORRADO días desde su creación.
// El plazo prometido a los clientes es "30 días después de la entrega"; los 45
// días desde la subida cubren la preparación y el envío. Cambia DIAS_BORRADO
// (arriba del todo) si hace falta otro plazo.
function borrarFotosAntiguas() {
  const limite = new Date().getTime() - DIAS_BORRADO * 24 * 60 * 60 * 1000;
  const archivos = obtenerCarpetaFotos().getFiles();
  while (archivos.hasNext()) {
    const archivo = archivos.next();
    if (archivo.getDateCreated().getTime() < limite) archivo.setTrashed(true);
  }
}

// Ejecutar UNA vez a mano desde el editor: crea el disparador diario (a las 4:00)
// de borrarFotosAntiguas. Borra antes los existentes para no duplicarlos.
function instalarBorradoDiario() {
  ScriptApp.getProjectTriggers().forEach((t) => {
    if (t.getHandlerFunction() === 'borrarFotosAntiguas') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('borrarFotosAntiguas').timeBased().everyDays(1).atHour(4).create();
}
