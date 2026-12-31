// js/services/estado.js
// Clasificador del estado de pago de un estudiante.
//
// Niveles (umbrales configurables desde Configuración):
//   'al_dia'      → sin atraso, o antes de su día de pago
//   'atraso1'     → 1-2 días de atraso
//   'atraso3'     → 3-4 días de atraso
//   'no_asistir'  → 5+ días de atraso

import { diasAtraso, periodoAtraso } from '../utils/fechas.js';
import { DEFAULT_MORA } from '../config.js';

/** Umbrales de mora por defecto (se sobreescriben con la config guardada). */
export const UMBRALES_POR_DEFECTO = { nivel1: 1, nivel2: 3, nivel3: 5 };

/**
 * Umbrales de mora efectivos, combinando los valores por defecto con la
 * configuración guardada en `cobranza.config` (clave "mora").
 *
 * @param {Object} config  la config global de la app
 * @returns {{nivel1:number, nivel2:number, nivel3:number, diasAnticipacion:number}}
 */
export function umbralesMora(config = {}) {
  const base = DEFAULT_MORA.atrazos;
  const guardado = config?.mora?.atrazos || {};
  return {
    nivel1: Number(guardado.nivel1 ?? base.nivel1),
    nivel2: Number(guardado.nivel2 ?? base.nivel2),
    nivel3: Number(guardado.nivel3 ?? base.nivel3),
    diasAnticipacion: Number(config?.mora?.diasAnticipacion ?? DEFAULT_MORA.diasAnticipacion),
  };
}

/** Nivel de atraso de un estudiante. */
export function clasificarAtraso(estudiante, hoy = new Date(), umbrales = UMBRALES_POR_DEFECTO) {
  if (!estudiante) return 'al_dia';
  if (estudiante.exento) return 'exento';
  const dias = diasAtraso(estudiante, hoy);
  if (dias <= 0) return 'al_dia';
  if (dias < umbrales.nivel2) return 'atraso1';
  if (dias < umbrales.nivel3) return 'atraso3';
  return 'no_asistir';
}

/**
 * Estado completo: nivel de atraso + días + período al que corresponde.
 * @returns {{nivel:string, dias:number, anio:number, mes:number}}
 */
export function estadoEstudiante(estudiante, hoy = new Date(), umbrales = UMBRALES_POR_DEFECTO) {
  const nivel = clasificarAtraso(estudiante, hoy, umbrales);
  const dias  = diasAtraso(estudiante, hoy);
  const per   = periodoAtraso(estudiante, hoy);
  return { nivel, dias, anio: per.anio, mes: per.mes };
}

/**
 * Estado de un estudiante teniendo en cuenta si **ya pagó** el período.
 *
 * Ésta es la fuente de verdad para la UI: un estudiante que ya pagó del mes
 * está "al día" aunque su día de pago ya haya pasado.
 *
 * Se apoya en los pendientes virtuales (getAllPendientes), que ya
 * consideran los pagos reales: un mes con registro de pago no genera
 * pendiente.
 *
 * @param {Object} estudiante
 * @param {Array}  pagos        pagos reales del estudiante
 * @param {Date}   [hoy]
 * @param {Object} [opciones]   { umbrales, pagosPendientes }
 * @returns {{nivel:string, dias:number, pagado:boolean, diasHastaPago:number}}
 */
export function estadoRealEstudiante(estudiante, pagos, hoy = new Date(), opciones = {}) {
  const u = opciones.umbrales || UMBRALES_POR_DEFECTO;
  const pendientes = opciones.pagosPendientes || [];

  if (!estudiante) return { nivel: 'al_dia', dias: 0, pagado: false, diasHastaPago: 0 };

  if (estudiante.exento) {
    return { nivel: 'exento', dias: 0, pagado: true, diasHastaPago: 0 };
  }

  // ¿Tiene un pendiente virtual? Ése es el que manda: ya sabe qué período
  // debe y si está vencido o aún por llegar.
  const pendiente = pendientes.find((p) => p.estudiante_id === estudiante.id);

  if (pendiente) {
    if (pendiente.vencido) {
      // El día del vencimiento ya es adeudo (0 días de atraso).
      const dias = Math.max(0, Math.abs(pendiente.diasHastaPago));
      const nivel = dias < u.nivel2 ? 'atraso1' : dias < u.nivel3 ? 'atraso3' : 'no_asistir';
      return { nivel, dias, pagado: false, diasHastaPago: pendiente.diasHastaPago };
    }
    return { nivel: 'al_dia', dias: 0, pagado: false, diasHastaPago: pendiente.diasHastaPago };
  }

  // Sin pendiente: pagó su mensualidad (o aún no le toca).
  return { nivel: 'al_dia', dias: 0, pagado: true, diasHastaPago: 0 };
}

/** Etiqueta legible del nivel (detalle fino, para tooltips). */
export function etiquetaNivel(nivel) {
  switch (nivel) {
    case 'al_dia':     return 'Al día';
    case 'atraso1':    return 'Atraso 1 día';
    case 'atraso3':    return 'Atraso 3 días';
    case 'no_asistir': return 'No podrá asistir';
    case 'exento':     return 'Becado';
    default:           return '—';
  }
}

/**
 * Estado de cobro en la interfaz.
 *
 * En pantalla el admin sólo necesita saber dos cosas: si el estudiante debe
 * o no debe. La severidad (1 día, 3 días, no podrá asistir) se conserva en el
 * detalle, en el color del lomo y en el tono del mensaje, no en la etiqueta.
 *
 * @param {string} nivel  'al_dia' | 'atraso1' | 'atraso3' | 'no_asistir' | 'exento'
 * @returns {'Adeudo'|'Sin Adeudos'}
 */
export function etiquetaEstadoCobro(nivel) {
  switch (nivel) {
    case 'atraso1':
    case 'atraso3':
    case 'no_asistir':
      return 'Adeudo';
    default:
      return 'Sin Adeudos';
  }
}

/**
 * Condición de beca.
 *
 * @param {Object} estudiante
 * @returns {'Becado'|'No becado'}
 */
export function etiquetaCondicion(estudiante) {
  return estudiante?.exento ? 'Becado' : 'No becado';
}

/** Clase CSS del punto de estado. */
export function clasePunto(nivel) {
  switch (nivel) {
    case 'al_dia':     return 'dot-success';
    case 'atraso1':    return 'dot-warning';
    case 'atraso3':    return 'dot-warning';
    case 'no_asistir': return 'dot-danger';
    case 'exento':     return 'dot-neutral';
    default:           return 'dot-neutral';
  }
}

/** Severidad numérica para ordenar (mayor = más urgente). */
export function severidad(nivel) {
  switch (nivel) {
    case 'no_asistir': return 3;
    case 'atraso3':    return 2;
    case 'atraso1':    return 1;
    default:           return 0;
  }
}

/** Niveles de mensaje disponibles según el estado real del estudiante. */
export const NIVELES_MENSAJE = Object.freeze([
  { key: 'recordatorio',     label: 'Recordatorio',      sub: 'Sin atraso · día límite', tone: 'sky' },
  { key: 'recordatorio_proximo', label: 'Recordatorio previo', sub: 'Pago próximo',      tone: 'sky' },
  { key: 'atraso1',          label: 'Atraso 1 día',      sub: 'Atraso de 1-2 días',     tone: 'amber' },
  { key: 'atraso3',          label: 'Atraso 3 días',     sub: 'Atraso de 3-4 días',     tone: 'orange' },
  { key: 'no_asistir',       label: 'No podrá asistir',  sub: 'Atraso de 5+ días',     tone: 'red' },
]);

/**
 * Subconjunto de niveles de mensaje aplicables al estado real.
 *
 * Un estudiante al día sólo recibe "Recordatorio" (y "Recordatorio previo"
 * si su pago vence pronto). Si tiene atraso, se le ofrecen los recordatorios
 * más los mensajes de atraso correspondientes a su severidad.
 */
export function nivelesDisponibles(estadoActual) {
  const orden = { recordatorio: 0, recordatorio_proximo: 0, atraso1: 1, atraso3: 2, no_asistir: 3 };
  const max = orden[estadoActual] ?? 0;

  // Con atraso, el "recordatorio previo" no aplica: confunde al estudiante
  // (ya está atrasado, no le falta avisarle).
  if (max > 0) {
    return NIVELES_MENSAJE.filter((n) => (orden[n.key] ?? 0) <= max && n.key !== 'recordatorio_proximo');
  }
  return NIVELES_MENSAJE.filter((n) => (orden[n.key] ?? 0) <= max);
}
