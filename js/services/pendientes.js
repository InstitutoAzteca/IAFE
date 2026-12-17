// js/services/pendientes.js
// Genera pagos pendientes VIRTUALES a partir del día de pago del estudiante.
//
// Regla:
//  - `diasAnticipacion` días antes del día de pago aparece un pendiente
//    virtual para ese mes.
//  - Si el estudiante paga (registro real con estado 'pagado'), el pendiente
//    virtual desaparece.
//  - Si el mes venció sin pago, el pendiente persiste y pasa a ser adeudo.
//
// Los pendientes NUNCA se escriben en la base de datos: se calculan en cada
// render a partir del estado actual. Al registrar el pago se crea el registro
// real 'pagado', que apaga el pendiente virtual.

import {
  periodoActual, diaPagoEnMes, fechaDe, diasHasta, sumarMeses,
} from '../utils/fechas.js';

/**
 * Detecta el período pendiente de un estudiante.
 *
 * Reglas:
 *  - `diasAnticipacion` días antes del día de pago aparece un pendiente
 *    virtual para ese mes (aviso previo, todavía no es adeudo).
 *  - Un mes **sólo es adeudo** cuando su fecha de pago ya pasó sin
 *    pagarse. Si todavía no llega el día de pago del mes actual, no hay
 *    adeudo de ese mes (aunque el mes anterior tampoco esté pagado: el
 *    estudiante simplemente aún no debe el mes actual).
 *  - Si el mes actual ya venció sin pago, ése es el adeudo.
 *
 * @param {{id:string, dia_pago?:number, exento?:boolean}} estudiante
 * @param {Array} pagos          lista completa de pagos reales
 * @param {Date}  [hoy]
 * @param {{diasAnticipacion?:number}} [opciones]
 * @returns {null | {
 *   anio:number, mes:number, fechaPago:Date,
 *   diasHastaPago:number, vencido:boolean, motivo:'este_mes'|'mes_anterior'|'proximo'
 * }}
 */
export function getPeriodoPendiente(estudiante, pagos, hoy = new Date(), opciones = {}) {
  const anticipacion = Number(opciones.diasAnticipacion ?? 3);
  if (!estudiante || estudiante.exento) return null;

  const pd = Number(estudiante.dia_pago);
  if (!Number.isFinite(pd) || pd < 1 || pd > 31) return null;

  const { anio, mes } = periodoActual(hoy);

  /**
   * Un pago real (pagado o pendiente) cubre el período: no se genera
   * un pendiente virtual para un mes que ya tiene un registro.
   */
  const cubierto = (a, m) => (pagos || []).some(
    (p) => p.estudiante_id === estudiante.id &&
           Number(p.anio) === a &&
           Number(p.mes) === m
  );

  const construir = (a, m) => {
    const dia = diaPagoEnMes(pd, a, m);
    const fechaPago = fechaDe(a, m, dia);
    const alerta = new Date(fechaPago);
    alerta.setDate(alerta.getDate() - anticipacion);
    return { a, m, dia, fechaPago, alerta };
  };

  const finalizar = (info, motivo) => {
    const dias = diasHasta(info.fechaPago, hoy);
    return {
      anio: info.a,
      mes: info.m,
      fechaPago: info.fechaPago,
      diasHastaPago: dias,
      // Vencido = su fecha de pago ya llegó (o pasó) y no pagó.
      // El día del vencimiento ya cuenta como adeudo.
      vencido: dias <= 0 && hoy >= info.fechaPago,
      motivo,
    };
  };

  const actual = construir(anio, mes);

  // 1. El día de pago ya llegó (o pasó) y no hay pago → ése es el adeudo.
  //    Nota: `hoy >= fechaPago` incluye el propio día del vencimiento,
  //    que ya cuenta como adeudo.
  if (hoy >= actual.fechaPago && !cubierto(anio, mes)) {
    return finalizar(actual, 'este_mes');
  }

  // 2. El mes actual está en su ventana de anticipación (la alerta ya pasó
  //    pero el día de pago aún no llega) → aviso previo, todavía no es adeudo.
  if (hoy >= actual.alerta && !cubierto(anio, mes)) {
    return finalizar(actual, 'este_mes');
  }

  // 3. ¿El mes anterior quedó impago?
  //
  //    Sólo se reporta si hay evidencia de que ese mes le correspondía:
  //    que tenga algún pago en meses ANTERIORES (venía pagando y este mes
  //    se saltó).
  //
  //    Sin esa evidencia, el estudiante se integró este mes y no debe el
  //    anterior. Ejemplo: estudiante nuevo que pagó sólo diciembre: no
  //    debe noviembre. Sin este chequeo se reportaría un adeudo de 25 días
  //    a un alumno que no debe ese mes.
  const prev = sumarMeses(anio, mes, -1);
  const prevInfo = construir(prev.anio, prev.mes);
  const tieneHistorial = (pagos || []).some(
    (p) => p.estudiante_id === estudiante.id &&
           (Number(p.anio) < prev.anio || (Number(p.anio) === prev.anio && Number(p.mes) < prev.mes))
  );
  if (
    tieneHistorial &&
    !cubierto(prev.anio, prev.mes) &&
    hoy > prevInfo.fechaPago
  ) {
    return finalizar(prevInfo, 'mes_anterior');
  }

  // 4. Pendiente del mes siguiente: aviso previo (aún no es adeudo).
  const next = sumarMeses(anio, mes, 1);
  const sig = construir(next.anio, next.mes);
  if (hoy >= sig.alerta && !cubierto(next.anio, next.mes)) {
    return finalizar(sig, 'proximo');
  }

  return null;
}

/**
 * Construye el objeto de pago virtual a partir del período detectado.
 * El `id` es determinístico para poder identificar el mismo pendiente
 * entre renders.
 */
export function construirPagoVirtual(estudiante, pagos, hoy, monto, opciones = {}) {
  const periodo = getPeriodoPendiente(estudiante, pagos, hoy, opciones);
  if (!periodo) return null;
  return {
    id: `auto-${estudiante.id}-${periodo.anio}-${periodo.mes}`,
    estudiante_id: estudiante.id,
    virtual: true,
    anio: periodo.anio,
    mes: periodo.mes,
    monto: Number(monto) || 0,
    estado: 'pendiente',
    fecha_pago: null,
    fechaPago: periodo.fechaPago,
    diasHastaPago: periodo.diasHastaPago,
    vencido: periodo.vencido,
    motivo: periodo.motivo,
  };
}

/**
 * Genera los pendientes virtuales de todos los estudiantes.
 *
 * @param {Array} estudiantes
 * @param {Array} pagos
 * @param {Date}  [hoy]
 * @param {(e:Object)=>number} getMonto
 * @param {Object} [opciones]
 */
export function getAllPendientes(estudiantes, pagos, hoy = new Date(), getMonto, opciones = {}) {
  const out = [];
  for (const e of estudiantes || []) {
    const monto = typeof getMonto === 'function' ? getMonto(e) : 0;
    const p = construirPagoVirtual(e, pagos, hoy, monto, opciones);
    if (p) out.push(p);
  }
  return out;
}

/**
 * Cuenta estudiantes por estado para el mes en curso.
 *
 * Se apoya en `getPeriodoPendiente` (la misma fuente de verdad que usa el
 * resto de la app) para que el Dashboard y la vista de Estudiantes nunca
 * discrepen.
 *
 * @returns {{alDia:number, vencidos:number, proximos:number, exentos:number, sinPago:number, total:number}}
 */
export function clasificarPorEstado(estudiantes, pagos, hoy = new Date(), opciones = {}) {
  const r = { alDia: 0, vencidos: 0, proximos: 0, exentos: 0, sinPago: 0, total: (estudiantes || []).length };

  for (const e of estudiantes || []) {
    if (e.exento) { r.exentos++; continue; }

    const per = getPeriodoPendiente(e, pagos, hoy, opciones);
    if (!per) { r.alDia++; continue; }        // pagó o todavía no debe

    if (per.vencido)      r.vencidos++;
    else if (per.motivo === 'proximo') r.proximos++;
    else                  r.sinPago++;          // aviso previo, aún no vence
  }

  return r;
}
