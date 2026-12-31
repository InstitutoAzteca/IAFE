// tools/test-logica.js
// Pruebas de la lógica de negocio: fechas, mora, pendientes y KPIs.
// Son los casos que un usuario real puedessiignes y que un error afecta
// decisiones de cobro (quién está al día, a quién se le cobra).
import { chromium } from 'playwright';

const b = await chromium.launch();
const p = await (await b.newContext()).newPage();
await p.goto(`${process.env.APP_URL || 'http://localhost:8080'}/?mock=1`, { waitUntil: 'networkidle' });

let ok = 0, fail = 0;
const lineas = [];
function check(n, c, d = '') {
  if (c) { ok++; lineas.push(`  OK   ${n}`); }
  else { fail++; lineas.push(`  FAIL ${n}${d ? ` — ${d}` : ''}`); }
}

const r = await p.evaluate(async () => {
  // Se añade un parámetro para evitar la caché del navegador.
  const v = `?t=${Date.now()}`;
  const { getPeriodoPendiente, clasificarPorEstado, construirPagoVirtual } = await import('/js/services/pendientes.js' + v);
  const { diasAtraso, diasEntreDias } = await import('/js/utils/fechas.js' + v);
  const { clasificarAtraso, umbralesMora, estadoRealEstudiante } = await import('/js/services/estado.js' + v);

  const est = { id: 'x1', dia_pago: 15, exento: false };
  const pagos = (mes, anio = 2026, estado = 'pagado', estudianteId = 'x1') => ([
    { estudiante_id: estudianteId, anio, mes, monto: 1000, estado, fecha_pago: estado === 'pagado' ? `${anio}-${String(mes).padStart(2,'0')}-15` : null },
  ]);

  const out = {};

  // --- CASO CRÍTICO: estudiante nuevo, antes de su día de pago ---
  out.antesDeDia = getPeriodoPendiente(est, [], new Date(2026, 11, 10, 10, 0), { diasAnticipacion: 3 });
  out.enAlerta   = getPeriodoPendiente(est, [], new Date(2026, 11, 12, 10, 0), { diasAnticipacion: 3 });
  out.diaPago    = getPeriodoPendiente(est, [], new Date(2026, 11, 15, 10, 0), { diasAnticipacion: 3 });
  out.vencido1d  = getPeriodoPendiente(est, [], new Date(2026, 11, 16, 10, 0), { diasAnticipacion: 3 });
  out.pagoDic    = getPeriodoPendiente(est, pagos(12), new Date(2027, 0, 1, 10, 0), { diasAnticipacion: 3 });
  out.pagoNov    = getPeriodoPendiente(est, pagos(11), new Date(2026, 11, 20, 10, 0), { diasAnticipacion: 3 });

  // --- Días entre días (sin off-by-one por hora) ---
  out.dias = {
    mismoDiaTarde:  diasEntreDias(new Date(2026,11,15,0,0), new Date(2026,11,15,23,59)),
    manana:          diasEntreDias(new Date(2026,11,16,0,0), new Date(2026,11,15,23,59)),
    ayerTarde:      diasEntreDias(new Date(2026,11,14,0,0), new Date(2026,11,15,0,1)),
    mananaDeMañana: diasEntreDias(new Date(2026,11,16,0,0), new Date(2026,11,14,23,0)),
  };

  // --- Atraso ---
  out.atraso = {
    hoy:      diasAtraso({ dia_pago: 15 }, new Date(2026,11,15,12,0)),
    unDia:    diasAtraso({ dia_pago: 15 }, new Date(2026,11,16,12,0)),
    tresDias: diasAtraso({ dia_pago: 15 }, new Date(2026,11,18,12,0)),
    antes:    diasAtraso({ dia_pago: 15 }, new Date(2026,11,14,12,0)),
    exento:   diasAtraso({ dia_pago: 15, exento: true }, new Date(2026,11,20,12,0)),
  };

  // --- Clasificación por umbral ---
  const u = umbralesMora({});
  out.niveles = {
    d0: clasificarAtraso({ dia_pago: 15 }, new Date(2026,11,15,12,0), u),
    d1: clasificarAtraso({ dia_pago: 15 }, new Date(2026,11,16,12,0), u),
    d2: clasificarAtraso({ dia_pago: 15 }, new Date(2026,11,17,12,0), u),
    d3: clasificarAtraso({ dia_pago: 15 }, new Date(2026,11,18,12,0), u),
    d4: clasificarAtraso({ dia_pago: 15 }, new Date(2026,11,19,12,0), u),
    d5: clasificarAtraso({ dia_pago: 15 }, new Date(2026,11,20,12,0), u),
    d9: clasificarAtraso({ dia_pago: 15 }, new Date(2026,11,24,12,0), u),
  };

  // --- Estado real con pendientes ---
  // `construirPagoVirtual` es el que genera el objeto con `estudiante_id`
  // (el que consume `estadoRealEstudiante`).
  const pend = construirPagoVirtual(est, [], new Date(2026,11,16,10,0), 1000, { diasAnticipacion: 3 });
  out.estadoReal = estadoRealEstudiante(est, [], new Date(2026,11,16,10,0), {
    umbrales: u, pagosPendientes: pend ? [pend] : [],
  });
  out.estadoPagado = estadoRealEstudiante(est, pagos(12), new Date(2026,11,16,10,0), {
    umbrales: u, pagosPendientes: [],
  });

  // --- Clasificar por estado ---
  out.clasificar = clasificarPorEstado(
    [
      { id: 'a', dia_pago: 15, exento: false },   // sin pagos, vence el 15
      { id: 'b', dia_pago: 15, exento: false },   // pagó sólo diciembre
      { id: 'c', dia_pago: 15, exento: true },    // becado
    ],
    pagos(12, 2026, 'pagado', 'b'),
    new Date(2026,11,16,10,0),
    { diasAnticipacion: 3 }
  );

  // --- El que venía pagando y se saltó un mes ---
  out.clasificarConHueco = clasificarPorEstado(
    [{ id: 'd', dia_pago: 15, exento: false }],
    [
      { estudiante_id: 'd', anio: 2026, mes: 12, monto: 1000, estado: 'pagado', fecha_pago: '2026-12-15' },
      { estudiante_id: 'd', anio: 2026, mes: 10, monto: 1000, estado: 'pagado', fecha_pago: '2026-10-15' },
    ],
    new Date(2026,11,16,10,0),
    { diasAnticipacion: 3 }
  );

  return out;
});

console.log('\n=== Lógica de negocio ===\n');

// --- CASO CRÍTICO ---
check('Antes del día de pago no hay adeudo del mes anterior',
  r.antesDeDia === null || r.antesDeDia.vencido === false,
  JSON.stringify(r.antesDeDia));

check('En la ventana de anticipación aparece pendiente del mes actual (no vencido)',
  r.enAlerta && r.enAlerta.mes === 12 && r.enAlerta.vencido === false,
  JSON.stringify(r.enAlerta));

check('El día de pago el pendiente ya está vencido',
  r.diaPago && r.diaPago.vencido === true && r.diaPago.mes === 12,
  JSON.stringify(r.diaPago));

check('Un día de atraso muestra 1 día',
  r.vencido1d && r.vencido1d.diasHastaPago === -1,
  JSON.stringify(r.vencido1d));

check('Quien pagó diciembre no tiene pendiente en enero',
  r.pagoDic === null || !r.pagoDic.vencido,
  JSON.stringify(r.pagoDic));

check('Quien pagó noviembre y vence el 15 de diciembre tiene pendiente de diciembre',
  r.pagoNov && r.pagoNov.mes === 12,
  JSON.stringify(r.pagoNov));

// --- Fechas ---
check('El mismo día da 0 (sin off-by-one por hora)', r.dias.mismoDiaTarde === 0, `=${r.dias.mismoDiaTarde}`);
check('Mañana da 1', r.dias.manana === 1, `=${r.dias.manana}`);
check('Ayer da -1', r.dias.ayerTarde === -1, `=${r.dias.ayerTarde}`);
check('Pasado mañana da 2', r.dias.mananaDeMañana === 2, `=${r.dias.mananaDeMañana}`);

// --- Atraso ---
check('Sin atraso el día del pago', r.atraso.hoy === 0, `=${r.atraso.hoy}`);
check('1 día de atraso', r.atraso.unDia === 1, `=${r.atraso.unDia}`);
check('3 días de atraso', r.atraso.tresDias === 3, `=${r.atraso.tresDias}`);
check('0 días antes del día de pago (aún no vence)', r.atraso.antes === 0, `=${r.atraso.antes}`);
check('El exento no genera atraso', r.atraso.exento === 0, `=${r.atraso.exento}`);

// --- Niveles ---
check('0 días → al_dia', r.niveles.d0 === 'al_dia', r.niveles.d0);
check('1 día → atraso1', r.niveles.d1 === 'atraso1', r.niveles.d1);
check('2 días → atraso1', r.niveles.d2 === 'atraso1', r.niveles.d2);
check('3 días → atraso3', r.niveles.d3 === 'atraso3', r.niveles.d3);
check('4 días → atraso3', r.niveles.d4 === 'atraso3', r.niveles.d4);
check('5 días → no_asistir', r.niveles.d5 === 'no_asistir', r.niveles.d5);
check('9 días → no_asistir', r.niveles.d9 === 'no_asistir', r.niveles.d9);

// --- Estado real ---
check('Con adeudo de 1 día → atraso1', r.estadoReal.nivel === 'atraso1', r.estadoReal.nivel);
check('Con adeudo de 1 día → 1 día', r.estadoReal.dias === 1, `=${r.estadoReal.dias}`);
check('Quien pagó → al_dia', r.estadoPagado.nivel === 'al_dia', r.estadoPagado.nivel);
check('Quien pagó → marcado como pagado', r.estadoPagado.pagado === true, String(r.estadoPagado.pagado));

// --- Clasificación ---
check('El que no pagó está vencido', r.clasificar.vencidos === 1, `vencidos=${r.clasificar.vencidos}`);
check('El que pagó el mes actual está al día', r.clasificar.alDia === 1, `alDia=${r.clasificar.alDia}`);
check('El becado se cuenta aparte', r.clasificar.exentos === 1, `exentos=${r.clasificar.exentos}`);
check('El total cuadra', r.clasificar.total === 3, `total=${r.clasificar.total}`);
check('El que se saltó un mes aparece vencido',
  r.clasificarConHueco.vencidos === 1, `vencidos=${r.clasificarConHueco.vencidos}`);

console.log(lineas.join('\n'));
console.log(`\n=== ${ok} correctas, ${fail} fallidas ===\n`);
await b.close();
process.exit(fail > 0 ? 1 : 0);
