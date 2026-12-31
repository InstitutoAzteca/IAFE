// tools/seed-mock.js
// Siembra el backend local (mock) con datos de ejemplo.
// Es el equivalente a `tools/seed.js` pero ejecutado desde Node.
//
// Uso: node tools/seed-mock.js [url-base]

const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind3cHpteWtnd2F0aGp3a2NucmlvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc5NTg2MDAsImV4cCI6MjEwMzUzNDYwMH0.FLEgfUFYpzmMLU6EzAZ2EDGx15Ay4lwkieCz5GyUNkM';
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
const BASE = process.argv[2] || 'http://localhost:8081';
const REST = `${BASE}/rest/v1`;

const NIVELES = [
  { nombre: 'Secundaria',   monto: 750,  dia_pago: 15, color: '#C9A961', activo: true },
  { nombre: 'Bachillerato', monto: 950,  dia_pago: 15, color: '#7C3AED', activo: true },
  { nombre: 'Licenciatura',  monto: 1200, dia_pago: 15, color: '#003366', activo: true },
];
const NOMBRES = [
  'Luis Ángel Hernández', 'Sofía Ramírez Cortés', 'Diego Emiliano Aranda',
  'Ximena Isabel Flores', 'Mateo Sánchez Ruiz', 'Renata Camila Vázquez',
  'Sebastián Alonso Ríos', 'Valeria Guadalupe Ortiz', 'Emiliano Cruz Bautista',
  'Regina Sánchez Miranda', 'Rodrigo Alonso Martínez', 'Camila Aurora Fuentes',
  'Ian Eduardo Cordero', 'Fernanda López Guzmán', 'Andrés Emilio Cárdenas',
  'Paola Ximena Rojas', 'Brandon Uziel Mendoza', 'Citlalli Yael Sandoval',
  'Kevin Jesús Palacios', 'Itzel Guadalupe Nava', 'Óscar Alonso Peña',
  'Mariana Fernanda Luna', 'Leonardo Daniel Herrera', 'Naomi Abigail Serrano',
];

async function get(tabla, query = '') {
  const r = await fetch(`${REST}/${tabla}${query}`, { headers: H });
  return r.json();
}

async function post(tabla, body) {
  const r = await fetch(`${REST}/${tabla}`, { method: 'POST', headers: H, body: JSON.stringify(body) });
  return r.json();
}

async function main() {
  // Limpieza
  for (const t of ['cobranza_pagos', 'cobranza_notas', 'cobranza_estudiantes', 'cobranza_niveles', 'cobranza_config']) {
    await fetch(`${REST}/${t}?id=neq.00000000-0000-0000-0000-000000000000`, {
      method: 'DELETE', headers: H, body: '{}',
    });
  }

  // Niveles
  for (const n of NIVELES) await post('cobranza_niveles', n);
  const niveles = await get('cobranza_niveles', '?select=*');

  // Estudiantes
  const creados = [];
  for (let i = 0; i < NOMBRES.length; i++) {
    const nivel = niveles[i % niveles.length];
    const override = i % 9 === 0 ? Math.round(nivel.monto * 0.75) : null;
    const est = {
      nombre: NOMBRES[i],
      telefono: `55 1234 ${String(5670 + i).padStart(4, '0')}`,
      email: `estudiante${i}@iafe.mx`,
      nivel_id: nivel.id,
      monto_override: override,
      dia_pago: i % 4 === 0 ? 1 : nivel.dia_pago,
      exento: i % 13 === 0,
      matricula: `IAFE-2024-${1000 + i}`,
    };
    const r = await post('cobranza_estudiantes', est);
    if (Array.isArray(r) && r[0]) {
      creados.push({ ...r[0], monto: override ?? nivel.monto });
    }
  }

  // Pagos: 8 meses
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = hoy.getMonth() + 1;

  let pagos = 0;
  for (const e of creados) {
    if (e.exento) continue;
    for (let i = 7; i >= 0; i--) {
      const total = anio * 12 + (mes - 1) - i;
      const a = Math.floor(total / 12);
      const m = (total % 12) + 1;
      const esActual = a === anio && m === mes;
      const pagado = esActual ? (pagos % 3 !== 0) : (pagos % 17 !== 0);
      const dia = Math.min(e.dia_pago || 15, new Date(a, m, 0).getDate());
      await post('cobranza_pagos', {
        estudiante_id: e.id,
        anio: a,
        mes: m,
        monto: e.monto,
        estado: pagado ? 'pagado' : 'pendiente',
        fecha_pago: pagado ? `${a}-${String(m).padStart(2, '0')}-${String(dia).padStart(2, '0')}` : null,
        metodo: pagado ? 'transferencia' : null,
        referencia: pagado && pagos % 4 === 0 ? `REF${100000 + pagos}` : null,
      });
      pagos++;
    }
  }

  // Constancias de estudios de ejemplo ($250 MXN)
  let constancias = 0;
  for (let i = 0; i < creados.length; i += 5) {
    const pagado = i % 2 === 0;
    await post('cobranza_constancias', {
      estudiante_id: creados[i].id,
      monto: 250,
      estado: pagado ? 'pagado' : 'pendiente',
      fecha_pago: pagado ? `${anio}-${String(mes).padStart(2, '0')}-05` : null,
      metodo: pagado ? 'transferencia' : null,
      referencia: pagado ? `CONST${1000 + i}` : null,
    });
    constancias++;
  }

  // Notas de ejemplo
  let notas = 0;
  for (let i = 0; i < creados.length; i += 7) {
    await post('cobranza_notas', { estudiante_id: creados[i].id, texto: 'Familia contactada; pagan en los primeros días del mes.' });
    notas++;
  }

  // Config de banco
  await post('cobranza_config', {
    clave: 'banco',
    valor: {
      banco: 'NU',
      titular: 'Areli Peña',
      clabe: '6381 8001 0151 6939 10',
      concepto: 'Nombre del Alumno',
    },
  });

  console.log(`[seed-mock] niveles=${niveles.length} estudiantes=${creados.length} pagos=${pagos} constancias=${constancias} notas=${notas}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
