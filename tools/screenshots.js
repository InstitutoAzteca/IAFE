// tools/screenshots.js
// Captura pantallas de la app para revisión visual.
// Uso: node tools/screenshots.js [carpeta-destino]
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const DESTINO = process.argv[2] || 'screenshots';
const APP = 'http://localhost:8080/?mock=1';

await mkdir(DESTINO, { recursive: true });

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();

await p.goto(APP, { waitUntil: 'networkidle' });
await p.waitForSelector('#app:not([hidden])', { timeout: 15000 });
await p.waitForTimeout(2500);

const rutas = [
  ['dashboard',    '#/dashboard'],
  ['estudiantes',  '#/estudiantes'],
  ['pagos',        '#/pagos'],
  ['estadisticas', '#/estadisticas'],
  ['niveles',      '#/niveles'],
  ['configuracion','#/configuracion'],
];

for (const [nombre, hash] of rutas) {
  await p.evaluate((h) => { window.location.hash = h; }, hash);
  await p.waitForTimeout(1800);
  await p.screenshot({ path: `${DESTINO}/${nombre}.png`, fullPage: true });
  console.log(`capturado ${nombre}.png`);
}

// Drawer de estudiante
await p.evaluate(() => { window.location.hash = '#/estudiantes'; });
await p.waitForTimeout(1500);
const tarjeta = p.locator('[data-estudiante]').first();
if (await tarjeta.count()) {
  await tarjeta.click();
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${DESTINO}/drawer-estudiante.png` });
  console.log('capturado drawer-estudiante.png');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(600);
}

// Modal de nuevo estudiante
await p.click('#btn-nuevo-estudiante');
await p.waitForTimeout(1200);
await p.screenshot({ path: `${DESTINO}/modal-estudiante.png` });
console.log('capturado modal-estudiante.png');
await p.keyboard.press('Escape');
await p.waitForTimeout(600);

// Modal de nuevo pago
await p.evaluate(() => { window.location.hash = '#/pagos'; });
await p.waitForTimeout(1500);
await p.click('#btn-nuevo-pago');
await p.waitForTimeout(1200);
await p.screenshot({ path: `${DESTINO}/modal-pago.png` });
console.log('capturado modal-pago.png');
await p.keyboard.press('Escape');
await p.waitForTimeout(500);

// Móvil
const movil = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await movil.goto(APP, { waitUntil: 'networkidle' });
await movil.waitForSelector('#app:not([hidden])', { timeout: 15000 });
await movil.waitForTimeout(2500);
await movil.screenshot({ path: `${DESTINO}/movil-dashboard.png`, fullPage: true });
console.log('capturado movil-dashboard.png');

await movil.evaluate(() => { window.location.hash = '#/estudiantes'; });
await movil.waitForTimeout(1500);
await movil.screenshot({ path: `${DESTINO}/movil-estudiantes.png`, fullPage: true });
console.log('capturado movil-estudiantes.png');

await b.close();
console.log(`\nListo. Capturas en ${DESTINO}/\n`);
