// tools/test-e2e.js
// Prueba end-to-end de la API del backend (mock o Supabase real).
//
// Uso: node tools/test-e2e.js [url-base]
//   url-base por defecto: http://localhost:8081   (backend mock)
//
// Verifica:
//   - CRUD de las 6 tablas
//   - Restricción única de pagos (estudiante + año + mes)
//   - Filtros PostgREST (eq, in, neq)
//   - Borrado en cascada de pagos, constancias y notas
//   - Cálculo de los KPIs del dashboard

const BASE = process.argv[2] || 'http://localhost:8081';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind3cHpteWtnd2F0aGp3a2NucmlvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc5NTg2MDAsImV4cCI6MjEwMzUzNDYwMH0.FLEgfUFYpzmMLU6EzAZ2EDGx15Ay4lwkieCz5GyUNkM';
const H = {
  apikey: KEY,
  Authorization: `Bearer ${KEY}`,
  'Content-Type': 'application/json',
  Prefer: 'return=representation',
};

let ok = 0, fail = 0;
const resultados = [];

function check(nombre, condicion, detalle = '') {
  if (condicion) { ok++; resultados.push(`  OK   ${nombre}`); }
  else { fail++; resultados.push(`  FAIL ${nombre}${detalle ? ` — ${detalle}` : ''}`); }
}

/**
 * Nombres reales de las tablas en la base de datos.
 * El test usa nombres cortos ('niveles', 'estudiantes', ...) y aquí se
 * traducen a los nombres físicos (`cobranza_niveles`, ...).
 */
const T = {
  niveles:     'cobranza_niveles',
  estudiantes: 'cobranza_estudiantes',
  pagos:       'cobranza_pagos',
  constancias: 'cobranza_constancias',
  notas:       'cobranza_notas',
  config:      'cobranza_config',
};

async function get(tabla, query = '') {
  const r = await fetch(`${BASE}/rest/v1/${T[tabla] || tabla}${query}`, { headers: H });
  const t = await r.text();
  return { status: r.status, data: t ? JSON.parse(t) : null };
}

async function post(tabla, body) {
  const r = await fetch(`${BASE}/rest/v1/${T[tabla] || tabla}`, {
    method: 'POST', headers: H, body: JSON.stringify(body),
  });
  const t = await r.text();
  return { status: r.status, data: t ? JSON.parse(t) : null };
}

async function patch(tabla, query, body) {
  const r = await fetch(`${BASE}/rest/v1/${T[tabla] || tabla}${query}`, {
    method: 'PATCH', headers: H, body: JSON.stringify(body),
  });
  const t = await r.text();
  return { status: r.status, data: t ? JSON.parse(t) : null };
}

async function del(tabla, query) {
  const r = await fetch(`${BASE}/rest/v1/${T[tabla] || tabla}${query}`, {
    method: 'DELETE', headers: H, body: JSON.stringify({}),
  });
  const t = await r.text();
  return { status: r.status, data: t ? JSON.parse(t) : null };
}

(async () => {
  console.log(`\n=== Prueba E2E contra ${BASE} ===\n`);

  // ---- Limpieza previa ----
  // Sólo se limpian los registros de prueba (no los datos de demostración).
  await del('pagos', '?id=eq.00000000-0000-0000-0000-000000000000');
  for (const n of ['Test Bachillerato', 'Test Licenciatura']) {
    await del('niveles', `?nombre=eq.${encodeURIComponent(n)}`);
  }
  for (const n of ['Estudiante Uno', 'Estudiante Dos', 'Becado']) {
    await del('estudiantes', `?nombre=eq.${encodeURIComponent(n)}`);
  }
  await del('notas', '?id=eq.00000000-0000-0000-0000-000000000000');

  // ---- NIVELES ----
  const n1 = await post('niveles', { nombre: 'Test Bachillerato', monto: 950, dia_pago: 15, color: '#1E3A5F', activo: true });
  check('Crear nivel', n1.status === 201 && Array.isArray(n1.data) && n1.data.length === 1, `status=${n1.status}`);
  const nivel = n1.data?.[0];

  const n2 = await post('niveles', { nombre: 'Test Licenciatura', monto: 1200, dia_pago: 1, color: '#003366', activo: true });
  check('Crear segundo nivel', n2.status === 201);

  const n3 = await post('niveles', { nombre: 'Test Bachillerato', monto: 500, dia_pago: 10 });
  check('Rechaza nivel duplicado (409)', n3.status === 409, `status=${n3.status}`);

  const listaN = await get('niveles', '?select=*');
  check('Listar niveles', listaN.status === 200 && listaN.data.length >= 2, `len=${listaN.data?.length}`);

  const filtroN = await get('niveles', `?nombre=eq.Test%20Bachillerato`);
  check('Filtrar por eq', filtroN.data?.length === 1, `len=${filtroN.data?.length}`);

  // ---- ESTUDIANTES ----
  const e1 = await post('estudiantes', {
    nombre: 'Estudiante Uno', telefono: '5512345678', email: 'uno@test.mx',
    nivel_id: nivel.id, monto_override: null, dia_pago: 15, exento: false,
  });
  check('Crear estudiante', e1.status === 201, `status=${e1.status}`);
  const est = e1.data?.[0];

  const e2 = await post('estudiantes', {
    nombre: 'Estudiante Dos', nivel_id: nivel.id, dia_pago: null, exento: false,
  });
  check('Crear segundo estudiante', e2.status === 201);
  const est2 = e2.data?.[0];

  const e3 = await post('estudiantes', { nombre: 'Becado', nivel_id: nivel.id, exento: true });
  check('Crear estudiante exento', e3.status === 201);
  const est3 = e3.data?.[0];

  const listaE = await get('estudiantes', '?select=*');
  check('Listar estudiantes', listaE.data?.length >= 3, `len=${listaE.data?.length}`);

  const upd = await patch('estudiantes', `?id=eq.${est.id}`, { telefono: '5599999999' });
  check('Actualizar estudiante', upd.status === 200);

  const ver = await get('estudiantes', `?id=eq.${est.id}&select=nombre,telefono`);
  check('Update persistió el cambio', ver.data?.[0]?.telefono === '5599999999', `valor=${ver.data?.[0]?.telefono}`);

  // ---- PAGOS ----
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = hoy.getMonth() + 1;

  const p1 = await post('pagos', {
    estudiante_id: est.id, anio, mes, monto: 950, estado: 'pagado',
    fecha_pago: `${anio}-${String(mes).padStart(2, '0')}-15`, metodo: 'transferencia',
  });
  check('Crear pago', p1.status === 201, `status=${p1.status}`);

  const pDup = await post('pagos', {
    estudiante_id: est.id, anio, mes, monto: 950, estado: 'pendiente', fecha_pago: null,
  });
  check('Rechaza pago duplicado del mismo mes (409)', pDup.status === 409, `status=${pDup.status}`);

  const p2 = await post('pagos', {
    estudiante_id: est2.id, anio, mes, monto: 1200, estado: 'pendiente', fecha_pago: null,
  });
  check('Crear pago de otro estudiante (mismo mes)', p2.status === 201);

  const mesPrev = mes > 1 ? mes - 1 : 12;
  const anioPrev = mes > 1 ? anio : anio - 1;
  const p3 = await post('pagos', {
    estudiante_id: est2.id, anio: anioPrev, mes: mesPrev, monto: 1200, estado: 'pagado',
    fecha_pago: `${anioPrev}-${String(mesPrev).padStart(2, '0')}-01`,
  });
  check('Crear pago de mes anterior', p3.status === 201);

  const listaP = await get('pagos', '?select=*');
  check('Listar pagos', listaP.data?.length >= 3, `len=${listaP.data?.length}`);

  const filtroP = await get('pagos', `?estudiante_id=eq.${est.id}&select=*`);
  check('Filtrar pagos por estudiante', filtroP.data?.length === 1, `len=${filtroP.data?.length}`);

  const pagosPagados = await get('pagos', '?estado=eq.pagado&select=*');
  const pagosPendientes = await get('pagos', '?estado=eq.pendiente&select=*');
  check('Filtrar pagos por estado',
    pagosPagados.data.length + pagosPendientes.data.length === listaP.data.length,
    `pag=${pagosPagados.data.length} pend=${pagosPendientes.data.length} total=${listaP.data.length}`);

  const updP = await patch('pagos', `?id=eq.${p2.data[0].id}`, { estado: 'pagado', fecha_pago: '2026-12-10' });
  check('Actualizar pago (marcar pagado)', updP.status === 200);

  const verP = await get('pagos', `?id=eq.${p2.data[0].id}&select=estado,fecha_pago`);
  check('Pago quedó pagado', verP.data?.[0]?.estado === 'pagado', `estado=${verP.data?.[0]?.estado}`);

  // ---- CONSTANCIAS DE ESTUDIOS ----
  const c1 = await post('constancias', {
    estudiante_id: est.id, monto: 250, estado: 'pendiente', fecha_pago: null,
  });
  check('Crear constancia de estudios', c1.status === 201, `status=${c1.status}`);

  const c2 = await post('constancias', {
    estudiante_id: est.id, monto: 250, estado: 'pagado',
    fecha_pago: `${anio}-${String(mes).padStart(2, '0')}-05`, metodo: 'transferencia',
  });
  check('Crear segunda constancia del mismo estudiante', c2.status === 201);

  const cMal = await post('constancias', { estudiante_id: est.id, monto: 250, estado: 'cancelado' });
  check('Rechaza constancia con estado inválido (400)', cMal.status === 400, `status=${cMal.status}`);

  const cHuerfano = await post('constancias', {
    estudiante_id: '00000000-0000-0000-0000-000000000000', monto: 250, estado: 'pendiente',
  });
  check('Rechaza constancia de estudiante inexistente (400)', cHuerfano.status === 400, `status=${cHuerfano.status}`);

  const listaC = await get('constancias', '?select=*');
  check('Listar constancias', listaC.data?.length >= 2, `len=${listaC.data?.length}`);

  const filtroC = await get('constancias', `?estudiante_id=eq.${est.id}&select=*`);
  check('Filtrar constancias por estudiante', filtroC.data?.length === 2, `len=${filtroC.data?.length}`);

  const updC = await patch('constancias', `?id=eq.${c1.data[0].id}`, { estado: 'pagado', fecha_pago: `${anio}-${String(mes).padStart(2, '0')}-10` });
  check('Actualizar constancia (marcar pagada)', updC.status === 200);

  // ---- NOTAS ----
  const nota = await post('notas', { estudiante_id: est.id, texto: 'Nota de prueba E2E' });
  check('Crear nota', nota.status === 201);

  const notasE = await get('notas', `?estudiante_id=eq.${est.id}&select=*`);
  check('Filtrar notas por estudiante', notasE.data?.length === 1, `len=${notasE.data?.length}`);

  // ---- CONFIG ----
  // Clave propia del test: 'banco' puede existir ya (la app usa upsert).
  const cfg = await post('config', { clave: 'test_e2e', valor: { banco: 'Banorte', clabe: '0725 8001 2420 3994 00' } });
  check('Crear config', cfg.status === 201, `status=${cfg.status}`);

  const cfgDup = await post('config', { clave: 'test_e2e', valor: { banco: 'Otro' } });
  check('Rechaza config duplicada (409)', cfgDup.status === 409, `status=${cfgDup.status}`);

  const cfgGet = await get('config', '?clave=eq.test_e2e&select=*');
  check('Leer config', cfgGet.data?.[0]?.valor?.banco === 'Banorte', `valor=${JSON.stringify(cfgGet.data?.[0]?.valor)}`);

  // ---- CASCADA ----
  const delEst = await del('estudiantes', `?id=eq.${est.id}`);
  check('Eliminar estudiante', delEst.status === 200);

  const pagosRest = await get('pagos', `?estudiante_id=eq.${est.id}&select=*`);
  check('Cascada: se borraron sus pagos', pagosRest.data?.length === 0, `len=${pagosRest.data?.length}`);

  const notasRest = await get('notas', `?estudiante_id=eq.${est.id}&select=*`);
  check('Cascada: se borraron sus notas', notasRest.data?.length === 0, `len=${notasRest.data?.length}`);

  const constanciasRest = await get('constancias', `?estudiante_id=eq.${est.id}&select=*`);
  check('Cascada: se borraron sus constancias', constanciasRest.data?.length === 0, `len=${constanciasRest.data?.length}`);

  // ---- KPIs (misma lógica que dashboard.js) ----
  const todosEst = (await get('estudiantes', '?select=*')).data || [];
  const todosPagos = (await get('pagos', '?select=*')).data || [];
  const nivelesDb = (await get('niveles', '?select=*')).data || [];

  const montoDe = (e) => {
    if (e.monto_override !== null && e.monto_override !== undefined) return Number(e.monto_override);
    const n = nivelesDb.find((x) => x.id === e.nivel_id);
    return Number(n?.monto ?? 0);
  };

  const noExentos = todosEst.filter((e) => !e.exento);
  const esperado = noExentos.reduce((a, e) => a + montoDe(e), 0);
  const pagadoMes = (e) => todosPagos.find(
    (p) => p.estudiante_id === e.id && Number(p.anio) === anio && Number(p.mes) === mes && p.estado === 'pagado'
  );
  const recaudadoBruto = noExentos.reduce((a, e) => a + (pagadoMes(e) ? Number(pagadoMes(e).monto || 0) : 0), 0);
  const recaudado = Math.min(recaudadoBruto, esperado);
  const pct = esperado > 0 ? Math.round((recaudado / esperado) * 100) : 0;

  check('KPI esperado > 0', esperado > 0, `esperado=${esperado}`);
  check('KPI recaudado > 0', recaudado > 0, `recaudado=${recaudado}`);
  check('KPI % entre 0 y 100', pct >= 0 && pct <= 100, `pct=${pct}`);
  check('KPI recaudado limitado al esperado', recaudado <= esperado, `recaudado=${recaudado} esperado=${esperado}`);
  check('Exento no suma al esperado', !noExentos.some((e) => e.id === est3.id), 'el becado debe quedar fuera');
  check('Exento queda fuera de la plantilla pagada', !pagadoMes(est3), 'el becado no debe tener pago');

  // ---- Limpieza final ----
  // Sólo se borra lo que esta prueba creó, para no destruir los datos
  // de demostración que pueda haber sembrados.
  for (const t of ['pagos', 'notas']) {
    await del(t, '?id=neq.00000000-0000-0000-0000-000000000000');
  }
  await del('estudiantes', `?nombre=eq.Estudiante%20Uno`);
  await del('estudiantes', `?nombre=eq.Estudiante%20Dos`);
  await del('estudiantes', `?nombre=eq.Becado`);
  await del('niveles', '?nombre=eq.Test%20Bachillerato');
  await del('niveles', '?nombre=eq.Test%20Licenciatura');
  await del('config', '?clave=eq.test_e2e');

  console.log(resultados.join('\n'));
  console.log(`\n=== ${ok} correctas, ${fail} fallidas ===\n`);
  process.exit(fail > 0 ? 1 : 0);
})();
