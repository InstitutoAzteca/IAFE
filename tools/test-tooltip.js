// tools/test-tooltip.js
// Verifica que los tooltips de las gráficas se activan al pasar el mouse.
import { chromium } from 'playwright';

const APP = `${process.env.APP_URL || 'http://localhost:8080'}/?mock=1`;
let ok = 0, fail = 0;
const lineas = [];
const check = (n, c, d = '') => {
  if (c) { ok++; lineas.push(`  OK   ${n}`); }
  else { fail++; lineas.push(`  FAIL ${n}${d ? ` — ${d}` : ''}`); }
};

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 950 } });
const p = await ctx.newPage();

await p.goto(APP, { waitUntil: 'networkidle' });
await p.waitForSelector('#app:not([hidden])', { timeout: 15000 });
await p.waitForTimeout(2500);

// ---- Dashboard: gráfico por nivel ----
const wrapSel = '.chart-wrap[data-chart="niveles"]';
const info = await p.evaluate((sel) => {
  const wrap = document.querySelector(sel);
  const hit = document.querySelector('.cat-bar-hit');
  const r = hit ? hit.getBoundingClientRect() : null;
  return {
    hayWrap: !!wrap,
    hayTooltip: !!wrap?.querySelector('.chart-tooltip'),
    hayHit: !!hit,
    rect: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
  };
}, wrapSel);

check('El gráfico de niveles tiene .chart-wrap', info.hayWrap);
check('El gráfico de niveles tiene .chart-tooltip', info.hayTooltip);
check('El gráfico de niveles tiene capa .cat-bar-hit', info.hayHit);

if (info.rect) {
  // El gráfico puede estar fuera del viewport: hay que traerlo a la vista
  // para que el mouse pueda "hoverear" sobre él.
  await p.locator('.cat-bar-hit').first().scrollIntoViewIfNeeded();
  await p.waitForTimeout(400);

  const box = await p.locator('.cat-bar-hit').first().boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.waitForTimeout(700);

  const tt = await p.evaluate((sel) => {
    const tip = document.querySelector(`${sel} .chart-tooltip`);
    return { visible: tip.classList.contains('is-visible'), texto: tip.innerText.replace(/\n/g, ' | ') };
  }, wrapSel);

  check('El tooltip se hace visible al hacer hover', tt.visible, `texto="${tt.texto}"`);
  check('El tooltip muestra el nombre del nivel', /Licenciatura|Bachillerato|Secundaria/.test(tt.texto), tt.texto);
  check('El tooltip muestra el monto cobrado', tt.texto.includes('$'), tt.texto);
}

// ---- Estadísticas: barras y línea ----
await p.evaluate(() => { window.location.hash = '#/estadisticas'; });
await p.waitForTimeout(2200);

for (const [nombre, sel] of [['barras', '.chart-wrap[data-chart="barras"]'], ['lineas', '.chart-wrap[data-chart="lineas"]']]) {
  const r2 = await p.evaluate((s) => {
    const w = document.querySelector(s);
    const hit = w?.querySelector('.stat-bar-hit');
    return { hay: !!w };
  }, sel);

  check(`El gráfico de ${nombre} existe`, r2.hay);

  const hitLoc = p.locator(`${sel} .stat-bar-hit`).nth(5);
  if (await hitLoc.count()) {
    await hitLoc.scrollIntoViewIfNeeded();
    await p.waitForTimeout(400);
    const box = await hitLoc.boundingBox();
    // Se apunta al centro del hit-area (la barra está en la parte baja).
    await p.mouse.move(box.x + box.width / 2, box.y + box.height - 30);
    await p.waitForTimeout(600);
    const t = await p.evaluate((s) => {
      const tip = document.querySelector(`${s} .chart-tooltip`);
      return { visible: tip.classList.contains('is-visible'), texto: tip.innerText.replace(/\n/g, ' | ') };
    }, sel);
    check(`El tooltip de ${nombre} se activa`, t.visible, `texto="${t.texto}"`);
  }
}

// ---- Donut ----
// El arco es una circunferencia: hay que apuntar al borde, no al centro.
const segLoc = p.locator('.donut-seg').first();
if (await segLoc.count()) {
  await segLoc.scrollIntoViewIfNeeded();
  await p.waitForTimeout(400);
  const box = await segLoc.boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const r = box.width / 2;
  // Punto sobre el borde superior del arco.
  await p.mouse.move(cx, cy - r + 11);
  await p.waitForTimeout(600);
  const t = await p.evaluate(() => {
    const tip = document.querySelector('.chart-wrap[data-chart="donut"] .chart-tooltip');
    return { visible: tip.classList.contains('is-visible'), texto: tip.innerText.replace(/\n/g, ' | ') };
  });
  check('El tooltip del donut se activa', t.visible, `texto="${t.texto}"`);
}

console.log('\n=== Tooltips de gráficas ===\n');
console.log(lineas.join('\n'));
console.log(`\n=== ${ok} correctas, ${fail} fallidas ===\n`);
await b.close();
process.exit(fail > 0 ? 1 : 0);
