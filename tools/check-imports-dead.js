// tools/check-imports-dead.js
// Detecta imports que nunca se usan en el cuerpo del módulo.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

function listar(dir, acc = []) {
  for (const e of readdirSync(dir)) {
    if (e === 'node_modules' || e === '.git') continue;
    const p = join(dir, e);
    if (statSync(p).isDirectory()) listar(p, acc);
    else if (e.endsWith('.js')) acc.push(p);
  }
  return acc;
}

let total = 0;
for (const f of listar('js')) {
  const src = readFileSync(f, 'utf8');
  const cuerpo = src.replace(/import[\s\S]*?from\s*['"][^'"]+['"];?/g, '');

  const re = /import\s*\{([^}]*)\}\s*from/g;
  let m;
  const muertos = [];
  while ((m = re.exec(src)) !== null) {
    for (const raw of m[1].split(',')) {
      const n = raw.trim().split(/\s+as\s+/).pop().trim();
      if (!n) continue;
      const patron = new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g');
      const usos = (cuerpo.match(patron) || []).length;
      if (usos === 0) muertos.push(n);
    }
  }

  if (muertos.length) {
    console.log(`${f}: ${muertos.join(', ')}`);
    total += muertos.length;
  }
}

console.log(total === 0 ? '\nOK: no hay imports muertos.\n' : `\n${total} import(s) muerto(s).\n`);
