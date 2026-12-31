// js/services/mensajes.js
// Plantillas de mensajes de cobro + copia al portapapeles (texto y/o imagen CLABE).

import { DEFAULT_BANK_INFO } from '../config.js';
import { formatoMXN, diasAtraso, periodoAtraso, diaPagoEnMes, fechaDe } from '../utils/fechas.js';
import { clasificarAtraso, umbralesMora } from './estado.js';

/** Datos bancarios (se sobreescriben con la config guardada). */
export function datosBancarios(config = {}) {
  return { ...DEFAULT_BANK_INFO, ...(config.banco || {}) };
}

export { umbralesMora };

/** Primer nombre del estudiante. */
function primerNombre(nombre = '') {
  const t = String(nombre).trim();
  return t ? t.split(/\s+/)[0] : '';
}

/** Reemplaza {placeholders} en una plantilla. */
function fill(plantilla, vars) {
  return plantilla.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

// ============ PLANTILLAS ============ //

const TPL_RECORDATORIO_PROXIMO = `Hola {nombre}, espero que te encuentres muy bien. Te saluda el Profesor Haziel Macias.

Te escribo por este medio para recordarte amablemente que tu fecha de pago de la mensualidad es {diasTexto}:

Monto: {monto}

Fecha de pago: {fechaPago}

Para que puedas realizar tu transferencia con tiempo, te comparto los datos oficiales de la cuenta:

Banco: {banco}
Titular: {titular}
CLABE Interbancaria: {clabe}
Concepto de Pago: {concepto}

Nota: Una vez realizada tu transferencia, te pido de favor que me compartas tu comprobante por este chat privado para poder registrarlo adecuadamente.

Muchas gracias por tu atención y tu puntualidad de siempre. ¡Que sigas teniendo una excelente tarde y mucho éxito!`;

const TPL_RECORDATORIO = `Hola {nombre}, espero que te encuentres muy bien. Te saluda el Profesor Haziel Macias.

Te escribo por este medio para recordarte amablemente sobre el pago de tu mensualidad:

Monto: {monto}

Fecha limite de pago: Hoy es tu fecha límite.

Para realizar tu transferencia, te comparto los datos oficiales de la cuenta:

Banco: {banco}
Titular: {titular}
CLABE Interbancaria: {clabe}
Concepto de Pago: {concepto}

Nota: Una vez realizada tu transferencia, te pido de favor que me compartas tu comprobante por este chat privado para poder registrarlo adecuadamente.

Muchas gracias por tu atención y tu puntualidad de siempre. ¡Que sigas teniendo una excelente tarde y mucho éxito!`;

const TPL_ATRASO1 = `Hola {nombre}, espero que te encuentres muy bien. Te saluda el Profesor Haziel Macias.

Te escribo por este medio para comunicarme contigo respecto al pago de tu mensualidad:

Monto: {monto}

Fecha limite de pago: Se encuentra registrado con 1 día de atraso.

Para regularizar tu situación, te comparto los datos oficiales de la cuenta:

Banco: {banco}
Titular: {titular}
CLABE Interbancaria: {clabe}
Concepto de Pago: {concepto}

Nota: Una vez que realices tu depósito, te pido de favor que me compartas tu comprobante por este chat privado para poder actualizar tu registro de manera inmediata.

Muchas gracias por tu atención y comprensión. ¡Que sigas teniendo una excelente tarde!`;

const TPL_ATRASO3 = `Hola {nombre}, espero que te encuentres muy bien. Te saluda el Profesor Haziel Macias.

Te escribo por este medio para comunicarme contigo respecto al pago de tu mensualidad:

Monto: {monto}

Fecha limite de pago: Se encuentra registrado con 3 días de atraso.

Te pido de tu apoyo para regularizar tu situación a la brevedad posible y así poder continuar con tus actividades sin contratiempos.

Para realizar tu transferencia, te dejo aquí los datos oficiales de la cuenta:

Banco: {banco}
Titular: {titular}
CLABE Interbancaria: {clabe}
Concepto de Pago: {concepto}

Nota: Una vez que realices tu depósito, te pido de favor que me compartas tu comprobante por este chat privado para poder actualizar tu registro de manera inmediata.

Muchas gracias por tu atención y comprensión. ¡Que sigas teniendo una excelente tarde!`;

const TPL_NO_ASISTIR = `Hola {nombre}, espero que te encuentres muy bien. Te saluda el Profesor Haziel Macias.

Te escribo por este medio para comunicarme contigo respecto al pago de tu mensualidad:

Monto: {monto}

Fecha limite de pago: Se encuentra registrado con {diasAtraso} días de atraso.

De igual manera, te comento que por indicaciones administrativas del instituto, es necesario estar al corriente con tu pago para poder continuar participando en las actividades, por lo que por el momento no podrás incorporarte hasta regularizar tu situación.

Para realizar tu transferencia y ponerte al corriente a la brevedad, te dejo aquí los datos oficiales de la cuenta:

Banco: {banco}
Titular: {titular}
CLABE Interbancaria: {clabe}
Concepto de Pago: {concepto}

Nota: Una vez que realices tu depósito, te pido de favor que me compartas tu comprobante por este chat privado para poder actualizar tu registro de manera inmediata y que puedas reincorporarte sin inconveniente.

Muchas gracias por tu atención y comprensión. ¡Que sigas teniendo una excelente tarde!`;

const TPL_CONSTANCIA = `Hola {nombre}, espero que te encuentres muy bien. Te saluda el Profesor Haziel Macias.

Te escribo por este medio para informarte sobre el costo de la constancia de estudios:

Monto: {monto}

Concepto: Constancia de estudios

Para realizar tu transferencia, te comparto los datos oficiales de la cuenta:

Banco: {banco}
Titular: {titular}
CLABE Interbancaria: {clabe}
Concepto de Pago: {concepto}

Nota: Una vez realizada tu transferencia, te pido de favor que me compartas tu comprobante por este chat privado para poder registrarlo adecuadamente.

Muchas gracias por tu atención. ¡Que sigas teniendo una excelente tarde!`;

/** Mapea nivel de atraso → clave de plantilla. */
function clavePlantilla(nivel) {
  switch (nivel) {
    case 'atraso1':    return 'atraso1';
    case 'atraso3':    return 'atraso3';
    case 'no_asistir': return 'no_asistir';
    default:           return 'recordatorio';
  }
}

/** Texto relativo: "hoy", "mañana", "en 3 días". */
function relativoDia(dias) {
  if (dias === 0) return 'hoy';
  if (dias === 1) return 'mañana';
  if (dias < 0) return 'hoy';
  return `en ${dias} días`;
}

/**
 * Determina el nivel de mensaje para un estudiante en una fecha dada.
 *
 * Si se pasan los pendientes virtuales (`opciones.pendientes`), el nivel se
 * deriva del período real que debe: así un estudiante que ya pagó no recibe
 * un mensaje de atraso, y uno que debe el mes siguiente recibe el recordatorio
 * previo (no uno de atraso).
 *
 * @param {Object} estudiante
 * @param {Date}  [hoy]
 * @param {Object} [config]
 * @param {Array} [opciones.pendientes]  pendientes virtuales del estudiante
 * @returns {'recordatorio'|'recordatorio_proximo'|'atraso1'|'atraso3'|'no_asistir'}
 */
export function nivelMensaje(estudiante, hoy = new Date(), config = {}, opciones = {}) {
  const u = umbralesMora(config);

  // Con pendientes virtuales: el estado real manda.
  const pendientes = opciones.pendientes;
  if (Array.isArray(pendientes)) {
    const p = pendientes.find((x) => x.estudiante_id === estudiante?.id);
    if (!p) return 'recordatorio';          // pagó o no debe nada
    if (!p.vencido) return 'recordatorio_proximo';
    const dias = Math.abs(p.diasHastaPago);
    if (dias < u.nivel2) return 'atraso1';
    if (dias < u.nivel3) return 'atraso3';
    return 'no_asistir';
  }

  // Sin pendientes: se cae al cálculo por días de atraso.
  const nivel = clasificarAtraso(estudiante, hoy, u);
  if (nivel !== 'al_dia') return clavePlantilla(nivel);

  const pd = Number(estudiante?.dia_pago);
  if (!Number.isFinite(pd) || pd < 1 || pd > 31) return 'recordatorio';

  const per = periodoAtraso(estudiante, hoy);
  const dia = diaPagoEnMes(pd, per.anio, per.mes);
  const fechaPago = fechaDe(per.anio, per.mes, dia);
  const dias = Math.round((fechaPago.getTime() - hoy.getTime()) / 86_400_000);

  if (dias > 0 && dias <= u.diasAnticipacion) return 'recordatorio_proximo';
  return 'recordatorio';
}

/**
 * Renderiza el mensaje de cobro para un estudiante.
 *
 * @param {Object} estudiante
 * @param {{monto?:number, anio?:number, mes?:number}} [pago]
 * @param {Date}  [hoy]
 * @param {Object} [config]
 * @returns {{nivel:string, text:string}}
 */
export function renderMensaje(estudiante, pago = {}, hoy = new Date(), config = {}, opciones = {}) {
  const banco = datosBancarios(config);
  const u = umbralesMora(config);
  const pendientes = opciones.pendientes;
  const nivel = pago.nivelForzado || nivelMensaje(estudiante, hoy, config, { pendientes });

  // Período del adeudo: si hay pendiente virtual, ése es el correcto.
  // Si no, se calcula con el día de pago.
  const pendiente = Array.isArray(pendientes)
    ? pendientes.find((x) => x.estudiante_id === estudiante?.id)
    : null;

  let anio, mes, fechaPago, dias;
  if (pendiente) {
    anio = pendiente.anio;
    mes = pendiente.mes;
    fechaPago = pendiente.fechaPago;
    dias = pendiente.diasHastaPago;
  } else {
    const per = periodoAtraso(estudiante, hoy);
    anio = per.anio;
    mes = per.mes;
    const dia = diaPagoEnMes(Number(estudiante?.dia_pago) || 1, per.anio, per.mes);
    fechaPago = fechaDe(per.anio, per.mes, dia);
    dias = Math.round((fechaPago.getTime() - hoy.getTime()) / 86_400_000);
  }

  // Días de atraso que se mencionan en el mensaje:
  //  - Si el nivel está forzado (el admin eligió un tono), se usan los días
  //    que corresponden a ese tono, no los días reales.
  //  - Si no, se usan los días reales de atraso.
  let diasMencionados = pendiente
    ? Math.abs(pendiente.diasHastaPago)
    : diasAtraso(estudiante, hoy);

  if (pago.nivelForzado) {
    if (nivel === 'atraso1')      diasMencionados = u.nivel1;
    else if (nivel === 'atraso3') diasMencionados = u.nivel2;
    else if (nivel === 'no_asistir') diasMencionados = u.nivel3;
    else                          diasMencionados = 0;
  }

  const vars = {
    nombre:      primerNombre(estudiante?.nombre),
    monto:       formatoMXN(pago.monto ?? 0),
    diasTexto:   relativoDia(dias),
    fechaPago:   fechaPago.toLocaleDateString('es-MX', { day: 'numeric', month: 'long' }),
    diasAtraso:  diasMencionados,
    banco:       banco.banco,
    titular:     banco.titular,
    clabe:       banco.clabe,
    concepto:    banco.concepto,
  };

  let plantilla;
  switch (nivel) {
    case 'recordatorio_proximo': plantilla = TPL_RECORDATORIO_PROXIMO; break;
    case 'atraso1':              plantilla = TPL_ATRASO1; break;
    case 'atraso3':              plantilla = TPL_ATRASO3; break;
    case 'no_asistir':           plantilla = TPL_NO_ASISTIR; break;
    default:                    plantilla = TPL_RECORDATORIO;
  }

  return { nivel, text: fill(plantilla, vars) };
}

// ============ CONSTANCIA DE ESTUDIOS ============ //

/**
 * Renderiza el mensaje de cobro de una constancia de estudios.
 *
 * Es un cargo aparte de la mensualidad: por eso tiene su propio texto, con
 * su concepto de pago y su monto.
 *
 * @param {Object} estudiante
 * @param {{monto?:number}} [opciones]
 * @param {Object} [config]
 * @returns {{nivel:'constancia', text:string}}
 */
export function renderMensajeConstancia(estudiante, opciones = {}, config = {}) {
  const banco = datosBancarios(config);
  const monto = Number(opciones.monto ?? 0);

  const vars = {
    nombre:   primerNombre(estudiante?.nombre),
    monto:    formatoMXN(monto),
    banco:    banco.banco,
    titular:  banco.titular,
    clabe:    banco.clabe,
    concepto: `${banco.concepto} · Constancia de estudios`,
  };

  return { nivel: 'constancia', text: fill(TPL_CONSTANCIA, vars) };
}

// ============ PORTAPAPELES ============ //

/** Copia texto plano al portapapeles (con fallback). */
export async function copiarTexto(texto) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(texto);
  }
  const ta = document.createElement('textarea');
  ta.value = texto;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}

/** URL de la imagen CLABE pre-diseñada. */
export const CLABE_IMAGE_URL = 'assets/DatosDePago_IAFE.jpeg';

let _clabeBlobPromise = null;

/** Blob de la imagen CLABE (cacheado). */
export function fetchClabeBlob() {
  if (_clabeBlobPromise) return _clabeBlobPromise;
  _clabeBlobPromise = fetch(CLABE_IMAGE_URL)
    .then((r) => {
      if (!r.ok) throw new Error(`No se pudo cargar ${CLABE_IMAGE_URL} (${r.status})`);
      return r.blob();
    });
  return _clabeBlobPromise;
}

/** Copia la imagen CLABE al portapapeles; fallback: descarga el archivo. */
export async function copiarImagenCLABE() {
  const blob = await fetchClabeBlob();

  if (typeof ClipboardItem !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function') {
    try {
      await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]);
      return { ok: true, method: 'clipboard' };
    } catch (e) {
      console.warn('Clipboard image no soportado, se descargará', e);
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'datos-pago.jpg';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return { ok: true, method: 'download' };
}

/**
 * Copia texto + imagen CLABE usando ClipboardItem multi-tipo.
 * Si el navegador no soporta multi-tipo, copia el texto y descarga la imagen.
 *
 * @returns {Promise<{ok:true, method:'multi'|'image-only'|'text-only'|'image-download', imageOk:boolean}>}
 */
export async function copiarMensajeConImagen(texto) {
  const blob = await fetchClabeBlob();

  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      const item = new ClipboardItem({
        'text/plain': new Blob([texto], { type: 'text/plain' }),
        [blob.type || 'image/png']: blob,
      });
      await navigator.clipboard.write([item]);
      return { ok: true, method: 'multi', imageOk: true };
    } catch (e) {
      console.warn('ClipboardItem multi-tipo falló, intentando secuencial', e);
    }
  }

  let imageOk = false;
  try { await copiarTexto(texto); } catch { /* sigue */ }

  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]);
      return { ok: true, method: 'image-only', imageOk: true };
    } catch { /* cae al fallback */ }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'datos-pago.jpg';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return { ok: true, method: 'image-download', imageOk: false };
}
