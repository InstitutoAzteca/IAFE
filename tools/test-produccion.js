// tools/test-produccion.js
// Verifica el sitio desplegado en GitHub Pages.
// Uso: node tools/test-produccion.js [url]
import { chromium } from 'playwright';

const URL = process.argv[2] || 'https://institutoazteca.github.io/IAFE/';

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
  const resp = await p.goto(URL, { waitUntil: 'networkidle', timeout: 45000 });
  check('El sitio responde 200', resp?.status() === 200, `status=${resp?.status()}`);

  await p.waitForSelector('#app:not([hidden])', { timeout: 20000 });
  check('La app monta sin login', true);

  await p.waitForSelector('#main .section-title', { timeout: 20000 });
  const titulo = await p.textContent('#main .section-title');
  check('El Dashboard renderiza', titulo?.includes('Dashboard'), `título="${titulo}"`);

  // Las vistas responden
  for (const [ruta, esperado] of [
    ['#/estudiantes', 'Estudiantes'],
    ['#/pagos', 'Pagos'],
    ['#/estadisticas', 'Estadísticas'],
    ['#/niveles', 'Niveles'],
    ['#/configuracion', 'Configuración'],
  ]) {
    await p.evaluate((h) => { window.location.hash = h; }, ruta);
    await p.waitForTimeout(1500);
    const t = await p.textContent('#main .section-title').catch(() => '');
    check(`La vista ${ruta} renderiza`, t?.includes(esperado), `título="${t}"`);
  }

  // Los assets se sirven
  const assets = await p.evaluate(async () => {
    const r = await Promise.all([
      fetch('assets/logo-iafe.png'),
      fetch('assets/DatosDePago_IAFE.jpeg'),
      fetch('css/components.css'),
      fetch('css/tokens.css'),
    ]);
    return r.map((x) => x.status);
  });
  check('Todos los assets responden 200', assets.every((s) => s === 200), `status=${assets.join(',')}`);

  // Móvil
  const movil = await ctx.newPage();
  await movil.setViewportSize({ width: 390, height: 844 });
  await movil.goto(URL, { waitUntil: 'networkidle' });
  await movil.waitForTimeout(2000);
  const overflow = await movil.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  check('Sin desbordamiento horizontal en móvil', overflow <= 2, `overflow=${overflow}px`);
  await movil.close();

  const relevantes = errores.filter((e) =>
    !/favicon|Failed to load resource.*404|net::ERR_/i.test(e)
  );
  check('Sin errores de JavaScript', relevantes.length === 0, relevantes.slice(0, 3).join(' | '));

  await p.screenshot({ path: 'screenshots/produccion.png', fullPage: true });
} catch (e) {
  fail++;
  lineas.push(`  FAIL Excepción — ${e.message}`);
} finally {
  console.log(`\n=== Producción: ${URL} ===\n`);
  console.log(lineas.join('\n'));
  console.log(`\n=== ${ok} correctas, ${fail} fallidas ===\n`);
  await b.close();
  process.exit(fail > 0 ? 1 : 0);
}
