// tools/test-ui.js
// Prueba de interfaz con Playwright: recorre la app real en el navegador.
//
// Requisitos:
//   - Servidor estático en :8080  (node server.js)
//   - Backend en :8081            (node tools/mock-backend.js)
//   - La app se abre con ?mock=1
//
// Uso: node tools/test-ui.js
// Requiere: npx playwright install chromium

import { chromium } from 'playwright';

const APP = `${process.env.APP_URL || 'http://localhost:8080'}/?mock=1`;

let ok = 0, fail = 0;
const lineas = [];
const erroresConsola = [];

function check(nombre, condicion, detalle = '') {
  if (condicion) { ok++; lineas.push(`  OK   ${nombre}`); }
  else { fail++; lineas.push(`  FAIL ${nombre}${detalle ? ` — ${detalle}` : ''}`); }
}

const navegador = await chromium.launch();
const ctx = await navegador.newContext({ viewport: { width: 1400, height: 950 } });
const page = await ctx.newPage();

page.on('console', (m) => {
  if (m.type() === 'error') erroresConsola.push(m.text());
});
page.on('pageerror', (e) => erroresConsola.push(`PAGEERROR: ${e.message}`));

try {
  // ---------- La app abre directo (sin login) ----------
  await page.goto(APP, { waitUntil: 'networkidle' });
  await page.waitForSelector('#app:not([hidden])', { timeout: 15000 });
  check('La app abre sin login', true);

  const hayLogin = await page.locator('#login-screen').count();
  check('No existe pantalla de login', hayLogin === 0, `encontrados=${hayLogin}`);

  // ---------- Dashboard ----------
  await page.waitForSelector('#main .section-title', { timeout: 15000 });
  const tituloDash = await page.textContent('#main .section-title');
  check('Dashboard renderiza', tituloDash?.includes('Dashboard'), `título="${tituloDash}"`);

  const kpis = await page.locator('#main .kpi-block').count();
  check('Dashboard muestra 4 KPIs', kpis === 4, `encontrados=${kpis}`);

  const tieneBarra = await page.locator('#main .progress .bar-paid').count();
  check('Dashboard muestra la barra de cobranza', tieneBarra >= 1);

  const tieneGrafico = await page.locator('#main svg').count();
  check('Dashboard muestra gráficas SVG', tieneGrafico >= 1, `svg=${tieneGrafico}`);

  // ---------- Estudiantes ----------
  await page.click('a[data-route="estudiantes"]');
  await page.waitForTimeout(900);
  const tituloEst = await page.textContent('#main .section-title');
  check('Vista de estudiantes renderiza', tituloEst?.includes('Estudiantes'), `título="${tituloEst}"`);

  const buscador = await page.locator('#f-busqueda').count();
  check('Filtros de estudiantes presentes', buscador === 1);

  // ---------- Pagos ----------
  await page.click('a[data-route="pagos"]');
  await page.waitForTimeout(900);
  const tituloPagos = await page.textContent('#main .section-title');
  check('Vista de pagos renderiza', tituloPagos?.includes('Pagos'), `título="${tituloPagos}"`);

  const tabla = await page.locator('#main table.table').count();
  check('Tabla de pagos presente', tabla === 1);

  // ---------- Estadísticas ----------
  await page.click('a[data-route="estadisticas"]');
  await page.waitForTimeout(900);
  const tituloStats = await page.textContent('#main .section-title');
  check('Vista de estadísticas renderiza', tituloStats?.includes('Estadísticas'), `título="${tituloStats}"`);

  const graficosStats = await page.locator('#main .chart-svg').count();
  check('Estadísticas muestran gráficas', graficosStats >= 2, `svg=${graficosStats}`);

  // ---------- Niveles ----------
  await page.click('a[data-route="niveles"]');
  await page.waitForTimeout(900);
  const tituloNiv = await page.textContent('#main .section-title');
  check('Vista de niveles renderiza', tituloNiv?.includes('Niveles'), `título="${tituloNiv}"`);

  // ---------- Configuración ----------
  await page.click('a[data-route="configuracion"]');
  await page.waitForTimeout(900);
  const tituloCfg = await page.textContent('#main .section-title');
  check('Vista de configuración renderiza', tituloCfg?.includes('Configuración'), `título="${tituloCfg}"`);

  const banco = await page.locator('#b-clabe').count();
  check('Formulario de datos bancarios presente', banco === 1);

  const imgClabe = await page.locator('img[src*="DatosDePago_IAFE"]').count();
  check('Imagen CLABE visible en configuración', imgClabe >= 1);

  // ---------- Modal de estudiante ----------
  await page.click('a[data-route="estudiantes"]');
  await page.waitForTimeout(700);
  await page.click('#btn-nuevo-estudiante');
  await page.waitForSelector('#modal-root .modal-panel', { timeout: 8000 });
  check('Modal de estudiante abre', true);

  // El modal debe ocupar un alto razonable: si se comprime, el contenido
  // queda cortado y no se puede leer.
  const altoModal = await page.evaluate(() =>
    document.querySelector('#modal-root .modal-panel').getBoundingClientRect().height
  );
  check('Modal tiene altura suficiente', altoModal > 300, `alto=${Math.round(altoModal)}px`);

  const altoBody = await page.evaluate(() =>
    document.querySelector('#modal-root .modal-body').getBoundingClientRect().height
  );
  check('El cuerpo del modal no está colapsado', altoBody > 200, `alto=${Math.round(altoBody)}px`);

  const campos = await page.locator('#e-nombre, #e-monto, #e-dia-pago, #e-exento').count();
  check('Modal tiene los campos esperados', campos === 4, `campos=${campos}`);
  check('El formulario no pide el correo', await page.locator('#e-email').count() === 0);

  // Preview en vivo
  await page.fill('#e-nombre', 'Prueba Automática');
  await page.waitForTimeout(350);
  const preview = await page.textContent('#e-preview').catch(() => '');
  check('Vista previa se actualiza en vivo', preview?.includes('Prueba Automática'), `preview="${preview?.slice(0,60)}"`);

  // Validación: sin nivel debe fallar
  await page.click('#btn-guardar-estudiante');
  await page.waitForTimeout(500);
  const errorVisible = await page.locator('#e-error:not([hidden])').count();
  check('Valida que se seleccione nivel', errorVisible === 1);

  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const modalCerrado = await page.locator('#modal-root .modal-panel').count();
  check('Modal cierra con Escape', modalCerrado === 0);

  // ---------- Drawer con contenido real ----------
  await page.waitForTimeout(700);
  const primeraTarjeta = page.locator('[data-estudiante]').first();
  if (await primeraTarjeta.count()) {
    await primeraTarjeta.click();
    await page.waitForSelector('.drawer-panel', { timeout: 8000 });
    await page.waitForTimeout(900);
    const altoDrawer = await page.evaluate(() =>
      document.querySelector('.drawer-body').getBoundingClientRect().height
    );
    check('Drawer con contenido visible', altoDrawer > 200, `alto=${Math.round(altoDrawer)}px`);

    // ---------- Constancia de estudios ----------
    check('El perfil ofrece la constancia de estudios',
      await page.locator('#constancia-bloque').count() === 1);
    const textoConstancia = await page.textContent('#constancia-bloque').catch(() => '');
    check('El perfil muestra el monto de la constancia',
      textoConstancia?.includes('$250'), `texto="${textoConstancia?.slice(0, 60)}"`);
    check('Ya no existe la opción "Estudiante activo"',
      await page.locator('#e-activo').count() === 0);

    // ---------- Estado y condición ----------
    const perfilTexto = await page.textContent('.drawer-body').catch(() => '');
    check('El perfil no muestra el correo', !/@/.test(perfilTexto), `texto="${perfilTexto?.slice(0, 80)}"`);
    check('El perfil dice sólo Adeudo o Sin Adeudos',
      /Sin Adeudos|Adeudo/.test(perfilTexto) && !/Atraso \d|No podrá asistir/.test(perfilTexto));
    check('El perfil muestra la condición de beca',
      /Becado|No becado/.test(perfilTexto));

    const estados = await page.evaluate(() =>
      [...document.querySelectorAll('#estudiantes-grid .ficha-campo-valor[data-nivel]')]
        .map((el) => el.textContent.trim())
        .filter((t) => t === 'Adeudo' || t === 'Sin Adeudos' || /Atraso|podrá/.test(t))
    );
    check('Las fichas sólo muestran Adeudo o Sin Adeudos',
      estados.length > 0 && estados.every((t) => t === 'Adeudo' || t === 'Sin Adeudos'),
      `estados=${JSON.stringify(estados.slice(0, 5))}`);

    const condiciones = await page.evaluate(() =>
      [...document.querySelectorAll('#estudiantes-grid .condicion')].map((el) => el.textContent.trim())
    );
    check('Cada ficha muestra Becado o No becado',
      condiciones.length > 0 && condiciones.every((t) => t === 'Becado' || t === 'No becado'),
      `condiciones=${JSON.stringify(condiciones.slice(0, 5))}`);

    // El mensaje de la constancia lleva el monto y los datos de pago.
    const mensajeConstancia = await page.evaluate(async () => {
      const m = await import('/js/services/mensajes.js');
      return m.renderMensajeConstancia({ nombre: 'Ana María Torres' }, { monto: 250 }, {}).text;
    });
    check('El mensaje de constancia incluye el monto', mensajeConstancia.includes('$250'));
    check('El mensaje de constancia menciona la constancia de estudios',
      mensajeConstancia.includes('Constancia de estudios'));
    check('El mensaje de constancia incluye la CLABE', /CLABE/.test(mensajeConstancia));

    // Cobrar la constancia
    await page.click('#drawer-cobrar-constancia');
    await page.waitForSelector('#form-constancia', { timeout: 8000 });
    check('El modal de constancia abre', true);
    const montoConstancia = await page.inputValue('#c-monto');
    check('El modal de constancia trae el monto $250', montoConstancia === '250', `monto=${montoConstancia}`);
    await page.fill('#c-fecha', '2026-12-15');
    await page.click('#btn-guardar-constancia');
    await page.waitForTimeout(1600);
    check('El modal de constancia se cierra tras guardar',
      await page.locator('#form-constancia').count() === 0);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
  }

  // ---------- Modal de pago (formulario complejo) ----------
  await page.click('a[data-route="pagos"]');
  await page.waitForTimeout(1300);
  await page.click('#btn-nuevo-pago');
  await page.waitForSelector('#modal-root .modal-panel', { timeout: 8000 });
  await page.waitForTimeout(900);
  const altoModalPago = await page.evaluate(() =>
    document.querySelector('#modal-root .modal-body').getBoundingClientRect().height
  );
  check('Modal de pago con altura correcta', altoModalPago > 200, `alto=${Math.round(altoModalPago)}px`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);

  // ---------- Errores de la base de datos: a la interfaz nunca llega el texto crudo ----------
  const erroresDb = await page.evaluate(async () => {
    const db = await import('/js/services/db.js');
    return {
      tabla: db.mensajeError({ code: 'PGRST205', message: "Could not find the table 'public.cobranza_pagos' in the schema cache" }),
      duplicado: db.mensajeError({ code: '23505', message: 'duplicate key value violates unique constraint "uq_cobranza_pago_estudiante_mes"' }),
      permiso: db.mensajeError({ code: '42501', message: 'permission denied for table cobranza_pagos' }),
      desconocido: db.mensajeError({ code: 'XX000', message: 'something weird happened inside postgres' }),
      respaldo: db.mensajeUsuario({ code: 'XX000', message: 'something weird happened inside postgres' }, 'No se pudo guardar.'),
    };
  });
  check('El error de tabla ausente se explica en español', /migración/i.test(erroresDb.tabla));
  check('El error de duplicado se explica en español', /ya existe|duplicad/i.test(erroresDb.duplicado));
  check('El error de permisos se explica en español', /permiso/i.test(erroresDb.permiso));
  check('Un error desconocido no muestra el texto de la BD',
    !/postgres|something weird/i.test(erroresDb.desconocido), `texto="${erroresDb.desconocido}"`);
  check('mensajeUsuario usa el texto de respaldo', erroresDb.respaldo === 'No se pudo guardar.');

  // ---------- Responsive (móvil) ----------
  const movil = await ctx.newPage();
  await movil.setViewportSize({ width: 390, height: 844 });
  await movil.goto(APP, { waitUntil: 'networkidle' });
  await movil.waitForTimeout(1200);
  const hamburger = await movil.locator('#hamburger').isVisible();
  check('Menú hamburguesa visible en móvil', hamburger);
  await movil.click('#hamburger');
  await movil.waitForTimeout(400);
  const menuVisible = await movil.locator('#nav-mobile:not([hidden])').count();
  check('Menú móvil se abre', menuVisible === 1);

  const overflow = await movil.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  check('Sin desbordamiento horizontal en móvil', overflow <= 2, `overflow=${overflow}px`);

  await movil.close();

  // ---------- Errores de consola ----------
  const relevantes = erroresConsola.filter((e) =>
    !/favicon|Failed to load resource.*404|net::ERR_/i.test(e)
  );
  check('Sin errores de JavaScript en consola', relevantes.length === 0,
    relevantes.slice(0, 3).join(' | '));

} catch (e) {
  fail++;
  lineas.push(`  FAIL Excepción — ${e.message}`);
} finally {
  console.log('\n=== Prueba de interfaz (Playwright) ===\n');
  console.log(lineas.join('\n'));
  console.log(`\n=== ${ok} correctas, ${fail} fallidas ===\n`);
  if (erroresConsola.length) {
    console.log('Errores de consola registrados:');
    for (const e of erroresConsola.slice(0, 10)) console.log('  · ' + e.slice(0, 200));
    console.log('');
  }
  await navegador.close();
  process.exit(fail > 0 ? 1 : 0);
}
