// tools/test-flujo.js
// Prueba del flujo completo de escritura en la UI:
//   crear estudiante → registrar pago → verificar que el KPI cambia →
//   editar → eliminar
import { chromium } from 'playwright';

const APP = `${process.env.APP_URL || 'http://localhost:8080'}/?mock=1`;
const MOCK = process.env.MOCK_URL || 'http://localhost:8081';

let ok = 0, fail = 0;
const lineas = [];
function check(n, c, d = '') {
  if (c) { ok++; lineas.push(`  OK   ${n}`); }
  else { fail++; lineas.push(`  FAIL ${n}${d ? ` — ${d}` : ''}`); }
}

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 950 } });
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(e.message));

const NOMBRE_UNICO = 'Estudiante Prueba Automática XYZ';

try {
  // Limpia restos de una corrida anterior (por nombre).
  await page.goto(APP, { waitUntil: 'networkidle' });
  await page.evaluate(async ({ nombre, mock }) => {
    const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind3cHpteWtnd2F0aGp3a2NucmlvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc5NTg2MDAsImV4cCI6MjEwMzUzNDYwMH0.FLEgfUFYpzmMLU6EzAZ2EDGx15Ay4lwkieCz5GyUNkM';
    const H = { apikey: KEY, Authorization: 'Bearer ' + KEY };
    const r = await fetch(`${mock}/rest/v1/cobranza_estudiantes?nombre=eq.` + encodeURIComponent(nombre), {
      method: 'DELETE', headers: H, body: '{}',
    });
    return r.status;
  }, { nombre: NOMBRE_UNICO, mock: MOCK });

  await page.goto(APP, { waitUntil: 'networkidle' });
  await page.waitForSelector('#app:not([hidden])', { timeout: 15000 });
  await page.waitForTimeout(2000);

  // ---- KPI antes ----
  await page.evaluate(() => { window.location.hash = '#/dashboard'; });
  await page.waitForTimeout(1800);
  const kpiEsperadoAntes = await page.locator('#main .kpi-block').nth(3).locator('.stat-value').textContent();
  const totalEstAntes = await page.locator('#main .card-pad').first().locator('p.text-xl').first().textContent();
  check('Dashboard muestra KPI esperado', !!kpiEsperadoAntes, kpiEsperadoAntes);

  // ---- Crear estudiante ----
  await page.evaluate(() => { window.location.hash = '#/estudiantes'; });
  await page.waitForTimeout(1500);
  await page.click('#btn-nuevo-estudiante');
  await page.waitForSelector('#e-nombre');
  await page.fill('#e-nombre', NOMBRE_UNICO);
  await page.fill('#e-telefono', '55 1111 2222');

  // Selecciona el primer nivel (card)
  await page.locator('#e-nivel-cards [data-nivel]').first().click();
  await page.waitForTimeout(300);
  await page.click('#btn-guardar-estudiante');
  await page.waitForTimeout(2500);

  const modalAbierto = await page.locator('#modal-root .modal-panel').count();
  check('Modal se cierra tras crear', modalAbierto === 0);

  // Aparece en la lista
  await page.fill('#f-busqueda', NOMBRE_UNICO);
  await page.waitForTimeout(900);
  const encontrado = await page.locator(`[data-estudiante]:has-text("${NOMBRE_UNICO}")`).count();
  check('Estudiante creado aparece en el grid', encontrado === 1, `encontrados=${encontrado}`);

  // ---- Registrar pago ----
  await page.locator(`[data-estudiante]:has-text("${NOMBRE_UNICO}")`).click();
  await page.waitForSelector('#drawer-registrar-pago');
  await page.click('#drawer-registrar-pago');
  await page.waitForSelector('#p-monto', { timeout: 8000 });
  await page.waitForTimeout(600);

  const montoAuto = await page.inputValue('#p-monto');
  check('Monto se autocompleta desde el nivel', Number(montoAuto) > 0, `monto="${montoAuto}"`);

  // Fecha de pago = hoy → estado pagado
  const hoy = new Date().toISOString().slice(0, 10);
  await page.fill('#p-fecha', hoy);
  await page.fill('#p-referencia', 'TEST-1234');
  await page.waitForTimeout(400);
  await page.click('#btn-guardar-pago');
  await page.waitForTimeout(2500);

  const modalPago = await page.locator('#modal-root .modal-panel').count();
  check('Modal de pago se cierra tras guardar', modalPago === 0);

  // ---- Verificar en la vista de pagos ----
  await page.evaluate(() => { window.location.hash = '#/pagos'; });
  await page.waitForTimeout(1800);
  const filaPago = await page.locator(`tr:has-text("${NOMBRE_UNICO}")`).count();
  check('El pago aparece en la tabla de pagos', filaPago >= 1, `filas=${filaPago}`);

  const refVisible = await page.locator(`tr:has-text("${NOMBRE_UNICO}")`).first().textContent();
  check('El pago muestra la referencia', refVisible?.includes('TEST-1234'), refVisible?.slice(0, 80));

  // ---- KPI después ----
  await page.evaluate(() => { window.location.hash = '#/dashboard'; });
  await page.waitForTimeout(1800);
  const kpiEsperadoDespues = await page.locator('#main .kpi-block').nth(3).locator('.stat-value').textContent();
  const totalEstDespues = await page.locator('#main .card-pad').first().locator('p.text-xl').first().textContent();
  check('El KPI esperado cambió tras crear el estudiante',
    kpiEsperadoAntes !== kpiEsperadoDespues, `${kpiEsperadoAntes} → ${kpiEsperadoDespues}`);
  check('El total de estudiantes cambió',
    totalEstAntes !== totalEstDespues, `${totalEstAntes} → ${totalEstDespues}`);

  // ---- Editar ----
  await page.evaluate(() => { window.location.hash = '#/estudiantes'; });
  await page.waitForTimeout(1500);
  await page.fill('#f-busqueda', NOMBRE_UNICO);
  await page.waitForTimeout(900);
  await page.locator(`[data-estudiante]:has-text("${NOMBRE_UNICO}")`).click();
  await page.waitForSelector('#drawer-editar');
  await page.click('#drawer-editar');
  await page.waitForSelector('#e-nombre');
  await page.fill('#e-nombre', NOMBRE_UNICO + ' Editado');
  await page.click('#btn-guardar-estudiante');
  await page.waitForTimeout(2200);

  await page.fill('#f-busqueda', 'Editado');
  await page.waitForTimeout(900);
  const editado = await page.locator(`[data-estudiante]:has-text("Editado")`).count();
  check('La edición se guardó', editado >= 1, `encontrados=${editado}`);

  // ---- Eliminar ----
  await page.fill('#f-busqueda', 'Editado');
  await page.waitForTimeout(900);
  await page.locator('[data-estudiante]:has-text("Editado")').first().click();
  await page.waitForSelector('#drawer-eliminar');
  await page.click('#drawer-eliminar');
  await page.waitForSelector('[data-ok]', { timeout: 6000 });
  await page.click('[data-ok]');
  await page.waitForTimeout(2200);

  await page.fill('#f-busqueda', 'Editado');
  await page.waitForTimeout(900);
  const restantes = await page.locator('[data-estudiante]:has-text("Editado")').count();
  check('El estudiante fue eliminado', restantes === 0, `restantes=${restantes}`);

  // ---- Cascada: el pago también debe desaparecer ----
  await page.evaluate(() => { window.location.hash = '#/pagos'; });
  await page.waitForTimeout(1800);
  const pagosRestantes = await page.locator('tr:has-text("Editado")').count();
  check('Los pagos se borraron en cascada', pagosRestantes === 0, `restantes=${pagosRestantes}`);

  check('Sin errores de JavaScript', errores.length === 0, errores.slice(0, 2).join(' | '));

} catch (e) {
  fail++;
  lineas.push(`  FAIL Excepción — ${e.message}`);
} finally {
  console.log('\n=== Flujo de escritura (UI) ===\n');
  console.log(lineas.join('\n'));
  console.log(`\n=== ${ok} correctas, ${fail} fallidas ===\n`);
  await b.close();
  process.exit(fail > 0 ? 1 : 0);
}
