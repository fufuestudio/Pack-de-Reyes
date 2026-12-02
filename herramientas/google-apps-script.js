// =====================================================================
//  Recibir pedidos en una Hoja de Google (gratis)
//  1. Crea una Hoja de cálculo nueva en Google Drive ("Pedidos Pack Reyes").
//  2. Menú Extensiones → Apps Script. Borra lo que haya y pega este archivo.
//  3. (Opcional) Cambia AVISAR_A por tu correo para recibir un email por pedido.
//  4. Ejecuta UNA vez la función `instalarBorradoDiario` desde el editor:
//       elige la función en el desplegable de arriba y pulsa Ejecutar.
//       Google te pedirá permisos (Drive y Hoja de cálculo): acéptalos.
//       Así se crea el disparador diario que borra las fotos antiguas.
//  5. Implementar → Nueva implementación → Tipo "Aplicación web"
//       Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario
//  6. Copia la URL que termina en /exec y pégala en web/catalogo.js → CONFIG.urlPedidos
//
//  Si más adelante cambias este código y vuelves a implementar:
//    Implementar → Administrar implementaciones → editar (lápiz) → Versión:
//    "Nueva versión". Si creas una implementación nueva, la URL /exec cambia
//    y debes pegarla de nuevo en web/catalogo.js → CONFIG.urlPedidos.
// =====================================================================

const AVISAR_A = ''; // ej. 'pedidos@tudominio.com' (vacío = no enviar email)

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

function doPost(e) {
  const p = JSON.parse(e.postData.contents);
  const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  if (hoja.getLastRow() === 0) {
    hoja.appendRow(['Fecha', 'Código', 'Pack', 'Niño', 'Apellidos', 'Niño/niña', 'Logro', 'Color corona', 'Diseño corona', 'Libro',
      'Cliente', 'Email', 'Teléfono', 'Dirección', 'CP', 'Ciudad', 'Provincia', 'Urgente', 'Notas', 'Foto', 'Estado']);
    hoja.setFrozenRows(1);
  }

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
    hoja.appendRow([new Date(), p.codigo, p.pack, n.nombre, n.apellidos, n.genero, n.logro, n.colorCorona, n.disenoCorona, n.historia,
      e2.nombre, e2.email, e2.telefono, e2.direccion, e2.cp, e2.ciudad, e2.provincia, e2.urgente ? 'Sí' : 'No', e2.notas || '',
      enlacesFoto[i] || '', 'Pendiente de pago']);
  });
  if (AVISAR_A) {
    const lineas = (p.ninos || []).map((n) => `• ${n.nombre} ${n.apellidos} — ${n.logro} — ${n.disenoCorona} ${n.colorCorona}`);
    MailApp.sendEmail(AVISAR_A, `Nuevo pedido ${p.codigo}`, `${p.pack}\n${lineas.join('\n')}\n\nCliente: ${e2.nombre} (${e2.email}, ${e2.telefono})`);
  }
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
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
