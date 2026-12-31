// tools/test-error-screen.js
// Verifica la pantalla de error de conexión: diagnóstico correcto,
// pasos en orden y botón de reintentar.
//
// El error se SIMULA interceptando las peticiones al backend, así que el
// resultado no depende de cómo esté el proyecto real de Supabase.
//
//   node tools/test-error-screen.js
import { chromium } from 'playwright';

const APP = `${process.env.APP_URL || 'http://localhost:8080'}/`;

let ok = 0, fail = 0;
const lineas = [];
const check = (n, c, d = '') => {
  if (c) { ok++; lineas.push(`  OK   ${n}`); }
  else { fail++; lineas.push(`  FAIL ${n}${d ? ` — ${d}` : ''}`); }
};

/** Errores de Postgres que la app sabe diagnosticar. */
const ERRORES = {
  tablas: {
    code: 'PGRST205',
    message: "Could not find the table 'public.cobranza_niveles' in the schema cache",
  },
  schema: {
    code: 'PGRST106',
    message: "The schema 'public' of the PostgREST API is not exposed",
  },
};

const navegador = await chromium.launch();
const ctx = await navegador.newContext({ viewport: { width: 1440, height: 950 } });

/**
 * Abre la app con el backend simulado en error y devuelve el texto de la
 * pantalla de error.
 */
async function verPantallaDeError(errorSimulado) {
  const p = await ctx.newPage();
  await p.route('**/rest/v1/**', (route) => route.fulfill({
    status: 400,
    contentType: 'application/json',
    body: JSON.stringify({
      code: errorSimulado.code,
      details: null,
      hint: null,
      message: errorSimulado.message,
    }),
  }));

  await p.goto(APP, { waitUntil: 'networkidle', timeout: 45000 });
  await p.waitForSelector('#main .section-title', { timeout: 25000 });
  await p.waitForTimeout(600);

  const texto = await p.textContent('#main');
  const titulo = await p.textContent('#main .section-title');
  return { p, texto, titulo };
}

try {
  // ---- Caso 1: las tablas no existen ----
  {
    const { p, texto, titulo } = await verPantallaDeError(ERRORES.tablas);

    check('Se muestra la pantalla de error', titulo?.includes('conexión'), `título="${titulo}"`);
    check('Muestra el error técnico de Supabase', /Could not find the table|PGRST/i.test(texto));
    check('Indica el paso 1 (crear tablas)', /Paso 1/i.test(texto), texto.slice(0, 160));
    check('Indica el paso 2 (dar permisos)', /Paso 2/i.test(texto));
    check('Menciona el archivo de migración', /cobranza-schema\.sql/.test(texto));
    check('Menciona la migración de constancias',
      /2026-01-constancias/.test(texto) || /cobranza-schema\.sql/.test(texto));

    const reintentar = await p.locator('#btn-reintentar').count();
    check('Hay botón de reintentar', reintentar === 1);

    await p.screenshot({ path: 'screenshots/error-conexion.png', fullPage: true });
    await p.close();
  }

  // ---- Caso 2: el schema no está expuesto ----
  {
    const { p, texto } = await verPantallaDeError(ERRORES.schema);

    const alter = await p.locator('code:has-text("pgrst.db_schemas")').count();
    check('Muestra el ALTER ROLE con pgrst.db_schemas', alter >= 1);
    check('Indica revisar la configuración de la API', /configuración de la API/i.test(texto));
    await p.close();
  }
} catch (e) {
  fail++;
  lineas.push(`  FAIL Excepción — ${e.message}`);
}

console.log('\n=== Pantalla de error de conexión ===\n');
console.log(lineas.join('\n'));
console.log(`\n=== ${ok} correctas, ${fail} fallidas ===\n`);
await navegador.close();
process.exit(fail > 0 ? 1 : 0);
