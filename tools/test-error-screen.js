// tools/test-error-screen.js
// Verifica la pantalla de error de conexión: diagnóstico correcto,
// pasos en orden y botón de reintentar.
import { chromium } from 'playwright';

const APP = 'http://localhost:8080/';   // sin ?mock=1 → usa Supabase real (sin migración)

let ok = 0, fail = 0;
const lineas = [];
const check = (n, c, d = '') => {
  if (c) { ok++; lineas.push(`  OK   ${n}`); }
  else { fail++; lineas.push(`  FAIL ${n}${d ? ` — ${d}` : ''}`); }
};

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 950 } });
const p = await ctx.newPage();

try {
  await p.goto(APP, { waitUntil: 'networkidle', timeout: 45000 });
  await p.waitForSelector('#main .section-title', { timeout: 25000 });

  const titulo = await p.textContent('#main .section-title');
  check('Se muestra la pantalla de error', titulo?.includes('conexión'), `título="${titulo}"`);

  const texto = await p.textContent('#main');
  check('Muestra el error técnico de Supabase', /Invalid schema|Could not find the table|PGRST/i.test(texto));

  check('Indica el paso 1 (crear tablas)', /Paso 1/i.test(texto), texto.slice(0, 200));
  check('Indica el paso 2 (exponer schema)', /Paso 2/i.test(texto));

  const tieneAlter = await p.locator('code:has-text("pgrst.db_schemas")').count();
  check('Muestra el ALTER ROLE con pgrst.db_schemas', tieneAlter >= 1);

  const mencionaMigracion = await p.locator('text=cobranza-schema.sql').count();
  check('Menciona el archivo de migración', mencionaMigracion >= 1);

  const reintentar = await p.locator('#btn-reintentar').count();
  check('Hay botón de reintentar', reintentar === 1);

  // El botón no debe romper nada al pulsarlo
  await p.click('#btn-reintentar');
  await p.waitForTimeout(3500);
  const sigue = await p.textContent('#main');
  check('El reintento no rompe la app', !!sigue && sigue.length > 50);

  await p.screenshot({ path: 'screenshots/error-conexion.png', fullPage: true });
} catch (e) {
  fail++;
  lineas.push(`  FAIL Excepción — ${e.message}`);
}

console.log('\n=== Pantalla de error de conexión ===\n');
console.log(lineas.join('\n'));
console.log(`\n=== ${ok} correctas, ${fail} fallidas ===\n`);
await b.close();
process.exit(fail > 0 ? 1 : 0);
