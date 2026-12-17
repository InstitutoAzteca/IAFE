// tools/test-real.js
// Verifica la app contra la base de datos REAL de Supabase (sin ?mock=1).
// Comprueba que carga datos, que las 6 vistas funcionan y que se puede
// escribir (crear y borrar un estudiante de prueba).
import { chromium } from 'playwright';

const APP = process.argv[2] || 'http://localhost:8080/';

let ok = 0, fail = 0;
const lineas = [];
const check = (n, c, d = '') => {
  if (c) { ok++; lineas.push(`  OK   ${n}`); }
  else { fail++; lineas.push(`  FAIL ${n}${d ? ` — ${d}` : ''}`); }
};

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 950 } });
const p = await ctx.newPage();
const errores = [];
p.on('pageerror', (e) => errores.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });

try {
  await p.goto(APP, { waitUntil: 'networkidle', timeout: 45000 });
  await p.waitForSelector('#main .section-title', { timeout: 25000 });

  const titulo = await p.textContent('#main .section-title');
  check('La app carga con datos reales', titulo?.includes('Dashboard'), `título="${titulo}"`);

  // El KPI esperado debe ser > 0 si hay estudiantes
  const esperado = await p.locator('#main .kpi-block').nth(3).locator('.stat-value').textContent();
  const numEsperado = Number(String(esperado).replace(/[^0-9]/g, ''));
  check('El KPI esperado trae datos de la BD', numEsperado > 0, `esperado="${esperado}"`);

  const recaudado = await p.locator('#main .kpi-block').nth(0).locator('.stat-value').textContent();
  check('El KPI recaudado trae datos de la BD', /\$/.test(recaudado || ''), `recaudado="${recaudado}"`);

  // Gráficas con datos
  const barras = await p.locator('#main .chart-wrap svg rect').count();
  check('El gráfico de niveles se dibuja con datos', barras > 0, `rects=${barras}`);

  // Las 6 vistas
  for (const [ruta, esperadoTitulo] of [
    ['#/estudiantes', 'Estudiantes'],
    ['#/pagos', 'Pagos'],
    ['#/estadisticas', 'Estadísticas'],
    ['#/niveles', 'Niveles'],
    ['#/configuracion', 'Configuración'],
  ]) {
    await p.evaluate((h) => { window.location.hash = h; }, ruta);
    await p.waitForTimeout(1600);
    const t = await p.textContent('#main .section-title').catch(() => '');
    check(`La vista ${ruta} renderiza con datos`, t?.includes(esperadoTitulo), `título="${t}"`);
  }

  // El listado de estudiantes trae filas
  await p.evaluate(() => { window.location.hash = '#/estudiantes'; });
  await p.waitForTimeout(1800);
  const tarjetas = await p.locator('[data-estudiante]').count();
  check('El grid de estudiantes tiene filas', tarjetas > 0, `tarjetas=${tarjetas}`);

  // Escritura real: crear y borrar un estudiante de prueba
  const NOMBRE = 'PRUEBA TEMPORAL XYZ';
  await p.click('#btn-nuevo-estudiante');
  await p.waitForSelector('#e-nombre');
  await p.fill('#e-nombre', NOMBRE);
  const nivelBtn = p.locator('#e-nivel-cards [data-nivel]').first();
  if (await nivelBtn.count()) await nivelBtn.click();
  await p.click('#btn-guardar-estudiante');
  await p.waitForTimeout(3000);

  const modalAbierto = await p.locator('#modal-root .modal-panel').count();
  check('Se puede escribir en la BD real (crear estudiante)', modalAbierto === 0);

  await p.fill('#f-busqueda', 'PRUEBA TEMPORAL');
  await p.waitForTimeout(1200);
  const encontrados = await p.locator(`[data-estudiante]:has-text("${NOMBRE}")`).count();
  check('El estudiante creado aparece en el grid', encontrados === 1, `encontrados=${encontrados}`);

  // Borrarlo
  if (encontrados) {
    await p.locator(`[data-estudiante]:has-text("${NOMBRE}")`).click();
    await p.waitForSelector('#drawer-eliminar');
    await p.click('#drawer-eliminar');
    await p.waitForSelector('[data-ok]', { timeout: 8000 });
    await p.click('[data-ok]');
    await p.waitForTimeout(2500);
    await p.fill('#f-busqueda', 'PRUEBA TEMPORAL');
    await p.waitForTimeout(1200);
    const restantes = await p.locator(`[data-estudiante]:has-text("${NOMBRE}")`).count();
    check('El estudiante de prueba se elimina', restantes === 0, `restantes=${restantes}`);
  }

  const relevantes = errores.filter((e) =>
    !/favicon|Failed to load resource.*404|net::ERR_/i.test(e)
  );
  check('Sin errores de JavaScript', relevantes.length === 0, relevantes.slice(0, 3).join(' | '));

} catch (e) {
  fail++;
  lineas.push(`  FAIL Excepción — ${e.message}`);
} finally {
  console.log(`\n=== Base de datos real: ${APP} ===\n`);
  console.log(lineas.join('\n'));
  console.log(`\n=== ${ok} correctas, ${fail} fallidas ===\n`);
  await b.close();
  process.exit(fail > 0 ? 1 : 0);
}
