// tools/seed.js
// Pobla la base de datos con niveles, estudiantes y pagos de ejemplo.
//
// USO:
//   1) Sirve la app localmente (python -m http.server 8080).
//   2) Abre la consola del navegador en la página principal.
//   3) Ejecuta:
//
//        await import('./tools/seed.js').then(m => m.seedDemo());
//
// IMPORTANTE: Solo crea datos si las colecciones están vacías (idempotente).

import { tabla, supabase } from '../js/services/db.js';
import { DEFAULT_NIVELES } from '../js/config.js';
const NOMBRES = [
  'Luis Ángel Hernández', 'Sofía Ramírez Cortés', 'Diego Emiliano Aranda',
  'Ximena Isabel Flores', 'Mateo Sánchez Ruiz', 'Renata Camila Vázquez',
  'Sebastián Alejandro Ríos', 'Valeria Guadalupe Ortiz', 'Emiliano Cruz Bautista',
  'Regina Sánchez Miranda', 'Rodrigo Alonso Martínez', 'Camila Aurora Fuentes',
  'Ian Eduardo Cordero', 'Fernanda López Guzmán', 'Andrés Emilio Cárdenas',
  'Paola Ximena Rojas', 'Brandon Uziel Mendoza', 'Citlalli Yael Sandoval',
  'Kevin Jesús Palacios', 'Itzel Guadalupe Nava', 'Óscar Alonso Peña',
  'Mariana Fernanda Luna', 'Leonardo Daniel Herrera', 'Naomi Abigail Serrano',
];

const APODOS = [
  'González', 'Rodríguez', 'Hernández', 'Martínez', 'López', 'Ramírez',
  'Torres', 'Flores', 'Gómez', 'Sánchez', 'Díaz', 'Ramírez',
];

const TELEFONOS = [
  '5512345678', '5523456789', '5534567890', '5545678901', '5556789012',
  '5567890123', '5578901234', '5589012345', '5590123456', '5511122233',
  '5522233445', '5533344556',
];

/** Niveles por defecto. */
const NIVELES = DEFAULT_NIVELES;

/** Genera estudiantes de ejemplo. */
function generarEstudiantes(cantidad = 24) {
  const out = [];
  for (let i = 0; i < cantidad; i++) {
    const nombre = NOMBRES[i % NOMBRES.length];
    const apellido = APODOS[(i * 3) % APODOS.length];
    const nivel = NIVELES[i % NIVELES.length];
    out.push({
      nombre: i < NOMBRES.length ? nombre : `${nombre} ${apellido}`,
      telefono: TELEFONOS[i % TELEFONOS.length],
      email: `${nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '')}.${i}@iafe.mx`,
      nivel_nombre: nivel.nombre,
      dia_pago: i % 4 === 0 ? 1 : nivel.dia_pago,
      exento: i % 13 === 0,
      monto_override: i % 9 === 0 ? Math.round(nivel.monto * 0.75) : null,
      matricula: `IAFE-${String(2024 + (i % 3))}-${String(1000 + i)}`,
    });
  }
  return out;
}

/** Cuenta los documentos de una tabla del schema cobranza. */
async function contar(tablaNombre) {
  const { data, error } = await tabla(tablaNombre).select('id');
  if (error) throw error;
  return data ? data.length : 0;
}

/** Crea los niveles si no existen. */
async function sembrarNiveles() {
  if ((await contar('niveles')) > 0) {
    console.log('[seed] Los niveles ya tienen datos. Skip.');
    return;
  }
  for (const n of NIVELES) {
    await tabla('niveles').insert({
      nombre: n.nombre,
      monto: n.monto,
      dia_pago: n.dia_pago,
      color: n.color,
      activo: true,
    });
  }
  console.log(`[seed] ${NIVELES.length} niveles creados.`);
}
/** Crea estudiantes si no existen. */
async function sembrarEstudiantes() {
  if ((await contar('estudiantes')) > 0) {
    console.log('[seed] Los estudiantes ya tienen datos. Skip.');
    return [];
  }

  const { data: niveles, error } = await tabla('niveles').select('id, nombre, monto, dia_pago');
  if (error) throw error;

  const porNombre = new Map((niveles || []).map((n) => [n.nombre, n]));
  const creados = [];

  for (const e of generarEstudiantes()) {
    const nivel = porNombre.get(e.nivel_nombre);
    const { data, error: err } = await tabla('estudiantes').insert({
      nombre: e.nombre,
      telefono: e.telefono,
      email: e.email,
      nivel_id: nivel?.id || null,
      monto_override: e.monto_override,
      dia_pago: e.dia_pago,
      exento: e.exento,
      matricula: e.matricula,
    }).select().single();
    if (err) throw err;
    creados.push({ ...data, monto: nivel?.monto ?? 0 });
  }

  console.log(`[seed] ${creados.length} estudiantes creados.`);
  return creados;
}

/** Crea 8 meses de pagos históricos con una mezcla de pagados y pendientes. */
async function sembrarPagos(estudiantes) {
  if ((await contar('pagos')) > 0) {
    console.log('[seed] Los pagos ya tienen datos. Skip.');
    return;
  }
  if (!estudiantes.length) return;

  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mesActual = hoy.getMonth() + 1;

  // Períodos: 7 meses hacia atrás + el actual
  const periodos = [];
  for (let i = 7; i >= 0; i--) {
    const total = anio * 12 + (mesActual - 1) - i;
    periodos.push({ anio: Math.floor(total / 12), mes: (total % 12) + 1 });
  }

  let creados = 0;

  for (const e of estudiantes) {
    if (e.exento) continue;

    const monto = e.monto_override ?? e.monto ?? 0;
    if (!monto) continue;

    for (let i = 0; i < periodos.length; i++) {
      const p = periodos[i];
      const esActual = p.anio === anio && p.mes === mesActual;

      // Distribución realista: meses pasados casi todos pagados,
      // el actual es una mezcla.
      let pagado;
      if (esActual) {
        pagado = (creados % 3 !== 0);
      } else {
        pagado = (creados % 17 !== 0);   // ~6% pendientes históricos
      }

      const diaPago = Math.min(e.dia_pago || 15, new Date(p.anio, p.mes, 0).getDate());
      const fechaPago = pagado
        ? `${p.anio}-${String(p.mes).padStart(2, '0')}-${String(diaPago).padStart(2, '0')}`
        : null;

      await tabla('pagos').insert({
        estudiante_id: e.id,
        anio: p.anio,
        mes: p.mes,
        monto,
        estado: pagado ? 'pagado' : 'pendiente',
        fecha_pago: fechaPago,
        metodo: pagado ? 'transferencia' : null,
        referencia: pagado && creados % 4 === 0 ? `REF${100000 + creados}` : null,
      });
      creados++;
    }
  }

  console.log(`[seed] ${creados} pagos creados (${periodos.length} meses).`);
}

/** Crea constancias de estudios de ejemplo ($250 MXN). */
async function sembrarConstancias(estudiantes) {
  if ((await contar('constancias')) > 0) {
    console.log('[seed] Las constancias ya tienen datos. Skip.');
    return;
  }
  if (!estudiantes.length) return;

  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');

  let creados = 0;
  for (let i = 0; i < estudiantes.length; i += 5) {
    const pagado = i % 2 === 0;
    const { error } = await tabla('constancias').insert({
      estudiante_id: estudiantes[i].id,
      monto: 250,
      estado: pagado ? 'pagado' : 'pendiente',
      fecha_pago: pagado ? `${anio}-${mes}-05` : null,
      metodo: pagado ? 'transferencia' : null,
      referencia: pagado ? `CONST${1000 + i}` : null,
    });
    if (error) throw error;
    creados++;
  }

  console.log(`[seed] ${creados} constancias creadas.`);
}

/** Siembra todo. */
export async function seedDemo() {
  console.log('[seed] Iniciando…');
  try {
    await sembrarNiveles();
    const est = await sembrarEstudiantes();
    await sembrarPagos(est);
    await sembrarConstancias(est);
    console.log('[seed] ✅ Listo. Recarga la página para ver los datos.');
  } catch (e) {
    console.error('[seed] Error:', e);
    throw e;
  }
}

/** ⚠️ BORRA todas las tablas de cobranza. */
export async function resetAll() {
  for (const t of ['constancias', 'pagos', 'notas', 'estudiantes', 'niveles']) {
    const { error } = await tabla(t).delete().neq('id', '00000000-0000-0000-0000-000000000000');
    if (error) console.warn(`[seed] No se pudo limpiar ${t}:`, error);
  }
  console.log('[seed] 🗑️ Tablas de cobranza vaciadas.');
}

window.seedDemo = seedDemo;
window.resetAll = resetAll;
