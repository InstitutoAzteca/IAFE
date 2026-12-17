// js/utils/fechas.js
// Helpers de fecha y formato para la cobranza mensual.

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

/** Nombre del mes en español. `mes` es 1-indexado (1-12). */
export function nombreMes(mes) {
  return MESES[Number(mes) - 1] ?? '';
}

/** Nombre corto del mes (3 letras). */
export function mesCorto(mes) {
  const n = nombreMes(mes);
  return n ? n.slice(0, 3) : '';
}

/** "Diciembre 2026" */
export function etiquetaMesAnio(anio, mes) {
  const n = nombreMes(mes);
  return n ? `${n} ${anio}` : String(anio);
}

/** Etiqueta corta "Dic '26" */
export function etiquetaCorta(anio, mes) {
  return `${mesCorto(mes)} '${String(anio).slice(2)}`;
}

/** Objeto del período actual: { anio, mes } con mes 1-indexado. */
export function periodoActual(fecha = new Date()) {
  return { anio: fecha.getFullYear(), mes: fecha.getMonth() + 1 };
}

/** Número de días del mes (respeta años bisiestos). */
export function diasEnMes(anio, mes) {
  return new Date(Number(anio), Number(mes), 0).getDate();
}

/**
 * Día de pago efectivo de un estudiante para un período dado,
 * acotado al último día del mes (p. ej. dia 31 en febrero → 28/29).
 */
export function diaPagoEnMes(diaPago, anio, mes) {
  const d = Number(diaPago);
  if (!Number.isFinite(d) || d < 1) return 1;
  return Math.min(d, diasEnMes(anio, mes));
}

/** Construye una fecha local a partir de anio/mes/día. */
export function fechaDe(anio, mes, dia) {
  return new Date(Number(anio), Number(mes) - 1, Number(dia));
}

/**
 * Calcula los días de atraso de un estudiante respecto a un período.
 *
 * Regla (sin días de gracia):
 *  - Si hoy >= día de pago del mes actual → atraso = hoy - día de pago.
 *  - Si hoy <  día de payment del mes actual → atraso = (días del mes
 *    anterior - día de pago) + hoy  → es decir, el adeudo del mes anterior
 *    que sigue sin pagarse.
 *
 * @param {{dia_pago?:number, exento?:boolean}} estudiante
 * @param {Date} [hoy]
 * @returns {number} días de atraso (>= 0)
 */
/**
 * Calcula los días de atraso de un estudiante respecto a un período.
 *
 * Regla (sin días de gracia):
 *  - Si hoy >= día de pago del mes actual → atraso = hoy - día de pago.
 *  - Si hoy <  día de pago del mes actual → el adeudo, si lo hay, es del
 *    mes anterior: atraso = (hoy - día de pago del mes anterior).
 *
 * Sin días de gracia.
 *
 * @param {{paymentDay:number, exempt?:boolean}} player
 * @param {Date} today
 * @returns {number} días de atraso (>= 0)
 */
/**
 * Calcula los días de atraso de un estudiante.
 *
 * Regla (sin días de gracia):
 *  - Si hoy >= día de pago del mes actual → atraso = hoy - día de pago.
 *  - Si hoy <  día de pago del mes actual → no hay atraso todavía: su día de
 *    pago del mes actual aún no llega. (El adeudo del mes anterior, si lo
 *    hay, lo determina `getPeriodoPendiente`, que sí conoce el historial
 *    de pagos.)
 *
 * Sin días de gracia.
 *
 * @param {{dia_pago:number, exento?:boolean}} estudiante
 * @param {Date} today
 * @returns {number} días de atraso (>= 0)
 */
export function diasAtraso(estudiante, hoy = new Date()) {
  if (!estudiante || estudiante.exento) return 0;
  const pd = Number(estudiante.dia_pago);
  if (!Number.isFinite(pd) || pd < 1 || pd > 31) return 0;

  const diaHoy   = hoy.getDate();
  const mesHoy   = hoy.getMonth();        // 0-11
  const anioHoy  = hoy.getFullYear();

  // Antes de su día de pago no hay atraso: aún tiene plazo.
  if (diaHoy < pd) return 0;

  const fechaPago = new Date(anioHoy, mesHoy, pd);

  // Días entre días (sin componente de hora) para evitar el off-by-one.
  return Math.max(0, diasEntreDias(hoy, fechaPago));
}

/**
 * Período (anio, mes) al que corresponde el adeudo actual de un estudiante.
 * Si ya pasó el día de pago en el mes actual → es el mes actual.
 * Si aún no llega → es el mes anterior (adeudo del mes anterior).
 */
export function periodoAtraso(estudiante, hoy = new Date()) {
  const pd = Number(estudiante?.dia_pago);
  const anio = hoy.getFullYear();
  const mes  = hoy.getMonth() + 1;
  if (!Number.isFinite(pd) || pd < 1 || pd > 31) return { anio, mes };
  if (hoy.getDate() >= pd) return { anio, mes };
  const m = mes === 1 ? 12 : mes - 1;
  const a = mes === 1 ? anio - 1 : anio;
  return { anio: a, mes: m };
}

/** Días hasta una fecha futura (negativo si ya pasó). */
export function diasHasta(fecha, hoy = new Date()) {
  return diasEntreDias(fecha, hoy);
}

/**
 * Días entre dos fechas, normalizando ambas a medianoche.
 *
 * Normalizar es importante: sin ello, la hora del día introduce un
 * off-by-one (a las 18:00 del día del vencimiento faltan 6 horas, que
 * redondean a -1 día).
 *
 * @param {Date} fecha
 * @param {Date} hoy
 * @returns {number} positivo si `fecha` es futura, negativo si ya pasó
 */
export function diasEntreDias(fecha, hoy = new Date()) {
  const f = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  const h = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((f.getTime() - h.getTime()) / 86_400_000);
}

/** Formato moneda MXN: $1,200 */
export function formatoMXN(n) {
  const v = Number(n ?? 0);
  return v.toLocaleString('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  });
}

/** Formato moneda compacto para ejes de gráficas: $1.2k */
export function dineroCompacto(n) {
  const v = Number(n ?? 0);
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000)     return `$${(v / 1_000).toFixed(1)}k`;
  return `$${Math.round(v)}`;
}

/** YYYY-MM-DD */
export function aISO(fecha) {
  const d = fecha instanceof Date ? fecha : new Date(fecha);
  if (Number.isNaN(d.getTime())) return null;
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** dd/mm/aaaa */
export function formatoFecha(s) {
  if (!s) return '—';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return String(s);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** "Hoy", "Ayer", "Hace 3 días" */
export function fechaRelativa(s) {
  if (!s) return '—';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return String(s);
  const dias = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (dias === 0) return 'Hoy';
  if (dias === 1) return 'Ayer';
  if (dias > 1 && dias < 30) return `Hace ${dias} días`;
  return formatoFecha(s);
}

/** Suma `n` meses a un período {anio, mes}. */
export function sumarMeses(anio, mes, n) {
  const total = (Number(anio) * 12 + (Number(mes) - 1)) + n;
  return { anio: Math.floor(total / 12), mes: (total % 12) + 1 };
}

/** Lista de los últimos `n` períodos, del más reciente al más antiguo. */
export function ultimosPeriodos(n, hoy = new Date()) {
  const { anio, mes } = periodoActual(hoy);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const p = sumarMeses(anio, mes, -i);
    out.push({ ...p, key: `${p.anio}-${p.mes}` });
  }
  return out;
}
