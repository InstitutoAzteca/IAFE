// tools/check-imports.js
// Verifica que todos los imports named de cada módulo existan en el destino.
// Usa el navegador para resolver los grafos de módulos reales.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { chromium } from 'playwright';

const RAIZ = resolve(process.argv[2] || '.');
const APP = process.env.APP_URL || 'http://localhost:8080';

function listarJs(dir, acc = []) {
  for (const e of readdirSync(dir)) {
    if (e === 'node_modules' || e === '.git') continue;
    const p = join(dir, e);
    if (statSync(p).isDirectory()) listarJs(p, acc);
    else if (e.endsWith('.js')) acc.push(p);
  }
  return acc;
}

const b = await chromium.launch();
const p = await (await b.newContext()).newPage();
// Modo mock: evita depender de la BD real para resolver los módulos.
await p.goto(`${APP}/?mock=1`, { waitUntil: 'domcontentloaded' });

const modulos = listarJs(join(RAIZ, 'js'));
modulos.push(join(RAIZ, 'tools', 'seed.js'));

let problemas = 0;

for (const m of modulos) {
  const src = readFileSync(m, 'utf8');
  const rel = relative(RAIZ, m).replace(/\\/g, '/');

  // Extrae los imports named
  const re = /import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g;
  let match;
  const problemasMod = [];

  while ((match = re.exec(src)) !== null) {
    const nombres = match[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0].trim()).filter(Boolean);
    const destino = match[2];

    if (!destino.startsWith('.')) continue;

    // Resuelve la ruta del módulo destino
    const ruta = resolve(dirname(m), destino).replace(/\\/g, '/');
    const rutaHttp = '/' + relative(RAIZ, resolve(dirname(m), destino)).replace(/\\/g, '/');

    const r = await p.evaluate(async (u) => {
      try {
        const mod = await import(u);
        return { ok: true, exports: Object.keys(mod) };
      } catch (e) {
        return { ok: false, error: e.message };
      }
    }, rutaHttp);

    if (!r.ok) {
      problemasMod.push(`  ${destino}: ${r.error}`);
      problemas++;
      continue;
    }

    for (const n of nombres) {
      if (!r.exports.includes(n)) {
        problemasMod.push(`  ${destino}: falta el export "${n}"`);
        problemas++;
      }
    }
  }

  if (problemasMod.length) {
    console.log(`\n${rel}`);
    for (const x of problemasMod) console.log(x);
  }
}

console.log(problemas === 0 ? '\nOK: todos los imports resuelven.\n' : `\n${problemas} problema(s) de import.\n`);
await b.close();
process.exit(problemas > 0 ? 1 : 0);
