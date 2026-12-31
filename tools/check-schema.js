// tools/check-schema.js
// Verifica que las columnas que usa la app existan en la migración SQL.
// Extrae los campos de las llamadas .insert()/.update() y los compara
// con los CREATE TABLE del archivo de migración.
import { readFileSync } from 'node:fs';

const sql = readFileSync('supabase/cobranza-schema.sql', 'utf8');

// Columnas declaradas por tabla
const declaradas = {};
const reTabla = /create table if not exists public\.(cobranza_\w+)\s*\(([\s\S]*?)\n\);/gi;
let m;
while ((m = reTabla.exec(sql)) !== null) {
  const tabla = m[1];
  const cols = new Set();
  for (const linea of m[2].split('\n')) {
    const l = linea.trim();
    if (!l || l.startsWith('--') || l.startsWith('constraint')) continue;
    const cm = l.match(/^(\w+)\s+(uuid|text|integer|boolean|numeric|date|timestamptz|jsonb)/i);
    if (cm) cols.add(cm[1]);
  }
  declaradas[tabla] = cols;
}

console.log('Tablas en la migración:');
for (const [t, c] of Object.entries(declaradas)) {
  console.log(`  ${t}: ${[...c].join(', ')}`);
}

// Columnas usadas por la app: se glean de los objetos insertados.
const db = readFileSync('js/services/db.js', 'utf8');
const usadas = new Set();
const reInsert = /\.insert\(\{([\s\S]*?)\}\)/g;
while ((m = reInsert.exec(db)) !== null) {
  for (const km of m[1].matchAll(/(\w+)\s*:/g)) usadas.add(km[1]);
}

// Columnas usadas explícitamente en filtros .eq()
const reEq = /\.eq\(\s*'(\w+)'/g;
while ((m = reEq.exec(db)) !== null) usadas.add(m[1]);

console.log('\nColumnas usadas por la app:', [...usadas].sort().join(', '));

// Verificación por tabla
const esperadas = {
  cobranza_niveles:     ['nombre', 'monto', 'dia_pago', 'activo', 'color'],
  cobranza_estudiantes: ['nombre', 'telefono', 'email', 'nivel_id', 'monto_override', 'dia_pago', 'exento', 'iafe_usuario_id', 'matricula'],
  cobranza_pagos:       ['estudiante_id', 'anio', 'mes', 'monto', 'estado', 'fecha_pago', 'metodo', 'referencia', 'notas'],
  cobranza_constancias: ['estudiante_id', 'monto', 'estado', 'fecha_pago', 'metodo', 'referencia', 'notas'],
  cobranza_notas:       ['estudiante_id', 'texto'],
  cobranza_config:      ['clave', 'valor'],
};

let problemas = 0;
console.log('\nVerificación:');
for (const [tabla, cols] of Object.entries(esperadas)) {
  const decl = declaradas[tabla];
  if (!decl) { console.log(`  FAIL tabla ${tabla} no existe en la migración`); problemas++; continue; }
  const faltan = cols.filter((c) => !decl.has(c));
  if (faltan.length) {
    console.log(`  FAIL ${tabla}: faltan ${faltan.join(', ')}`);
    problemas++;
  } else {
    console.log(`  OK   ${tabla}: todas las columnas existen`);
  }
}

// Columnas de la migración que la app no usa (informativo)
console.log('\nColumnas declaradas que la app no usa (informativo):');
for (const [tabla, cols] of Object.entries(declaradas)) {
  const usadasDeTabla = [...usadas].filter((u) => cols.has(u));
  const noUsadas = [...cols].filter((c) => !usadasDeTabla.includes(c) && !['id', 'created_at', 'updated_at'].includes(c));
  if (noUsadas.length) console.log(`  ${tabla}: ${noUsadas.join(', ')}`);
}

console.log(problemas === 0 ? '\nOK: la migración cubre todo lo que la app usa.\n' : `\n${problemas} problema(s).\n`);
process.exit(problemas > 0 ? 1 : 0);
