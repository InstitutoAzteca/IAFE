// tools/parse-check.js
// Parsea cada archivo JS con el MISMO motor del navegador (via new Function
// sobre el cuerpo sin imports/exports) para encontrar errores de sintaxis reales.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const archivos = process.argv.slice(2);
const APP = process.env.APP_URL || 'http://localhost:8080';
const b = await chromium.launch();
const p = await (await b.newContext()).newPage();
await p.goto(APP, { waitUntil: 'domcontentloaded' });

for (const archivo of archivos) {
  const src = readFileSync(archivo, 'utf8');

  // Elimina imports estáticos y convierte "export " en "" para poder usar new Function.
  const limpio = src
    .replace(/^\s*import[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*import\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^(\s*)export\s+(default\s+)?/gm, '$1')
    .replace(/^(\s*)export\s*\{[^}]*\}\s*(from\s+['"][^'"]+['"])?;?\s*$/gm, '');

  const r = await p.evaluate((code) => {
    try {
      new Function(code);
      return { ok: true };
    } catch (e) {
      return { ok: false, msg: e.message };
    }
  }, limpio);

  console.log((r.ok ? 'OK   ' : 'FAIL ') + archivo + (r.ok ? '' : '  -> ' + r.msg));
}

await b.close();
