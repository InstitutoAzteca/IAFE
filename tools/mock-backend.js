// tools/mock-backend.js
// Backend de desarrollo que implementa la misma interfaz que el cliente
// Supabase para el schema `cobranza`.
//
// ¿Para qué sirve?
//   - Permite desarrollar y probar la app sin tocar la base de datos real.
//   - Sirve como plan B si la migración SQL todavía no se ha aplicado.
//
// Uso:
//   node tools/mock-backend.js [puerto]      (por defecto 8081)
//   o inclúyelo en server.js con --mock
//
// Los datos se guardan en tools/.mock-data.json para que persistan entre
// reinicios. NO usar en producción.

import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(__dirname, '..');
const PUERTO = Number(process.argv[2] || process.env.MOCK_PORT || 8081);
const ARCHIVO = join(__dirname, '.mock-data.json');

// ============================================================================
//  ALMACÉN EN MEMORIA
// ============================================================================

let DB = {
  cobranza_niveles: [],
  cobranza_estudiantes: [],
  cobranza_pagos: [],
  cobranza_constancias: [],
  cobranza_notas: [],
  cobranza_config: [],
};

async function cargar() {
  if (!existsSync(ARCHIVO)) return;
  try {
    DB = JSON.parse(await readFile(ARCHIVO, 'utf-8'));
    console.log('[mock] Datos cargados desde disco.');
  } catch (e) {
    console.warn('[mock] No se pudo leer el archivo de datos:', e.message);
  }
}

let guardando = false;
async function guardar() {
  if (guardando) return;
  guardando = true;
  try {
    await mkdir(dirname(ARCHIVO), { recursive: true });
    await writeFile(ARCHIVO, JSON.stringify(DB, null, 2), 'utf-8');
  } catch (e) {
    console.warn('[mock] No se pudo guardar:', e.message);
  } finally {
    guardando = false;
  }
}

const TABLAS = new Set([
  'cobranza_niveles',
  'cobranza_estudiantes',
  'cobranza_pagos',
  'cobranza_constancias',
  'cobranza_notas',
  'cobranza_config',
]);

// ============================================================================
//  HELPERS
// ============================================================================

function aplicaFiltros(filas, params) {
  let out = filas;
  for (const [col, valor] of params.entries()) {
    if (col === 'select' || col === 'order' || col === 'limit' || col === 'offset' || col === 'on_conflict') continue;
    // Formato PostgREST: col=eq.valor, col=neq.valor, col=in.(a,b), col=gt.5...
    const [op, ...resto] = String(valor).split('.');
    const v = resto.join('.');
    out = out.filter((f) => {
      const real = f[col];
      switch (op) {
        case 'eq':  return real === v || String(real) === v;
        case 'neq': return !(real === v || String(real) === v);
        case 'is':  return v === 'null' ? real === null : real !== null;
        case 'in':  return v.replace(/[()]/g, '').split(',').map((s) => s.trim()).includes(String(real));
        case 'gt':  return Number(real) > Number(v);
        case 'gte': return Number(real) >= Number(v);
        case 'lt':  return Number(real) < Number(v);
        case 'lte': return Number(real) <= Number(v);
        case 'like': return String(real).toLowerCase().includes(v.toLowerCase());
        default:    return real === v || String(real) === v;
      }
    });
  }
  return out;
}

function aplicaOrden(filas, orden) {
  // orden = "col.asc,col2.desc"
  const specs = orden.split(',').map((s) => {
    const [col, dir] = s.trim().split('.');
    return { col, desc: dir === 'desc' };
  }).filter((s) => s.col);

  if (!specs.length) return filas;
  return [...filas].sort((a, b) => {
    for (const { col, desc } of specs) {
      const av = a[col], bv = b[col];
      if (av === bv) continue;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      const cmp = typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv), 'es');
      return desc ? -cmp : cmp;
    }
    return 0;
  });
}

function aplicaColumnas(filas, select) {
  if (!select || select === '*') return filas;
  const cols = select.split(',').map((c) => c.trim());
  return filas.map((f) => {
    const o = {};
    for (const c of cols) o[c] = f[c] ?? null;
    return o;
  });
}

// ============================================================================
//  SERVIDOR
// ============================================================================

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = url.pathname;

  const json = (status, data, headers = {}) => {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
      ...headers,
    });
    res.end(JSON.stringify(data));
  };

  if (req.method === 'OPTIONS') return json(204, null);

  // ---- Auth (simulado: acepta cualquier token) ----
  if (path.startsWith('/auth/v1/')) {
    if (path.includes('/token')) {
      return json(200, {
        access_token: 'mock-token',
        token_type: 'bearer',
        expires_in: 3600,
        refresh_token: 'mock-refresh',
        user: { id: 'mock-admin', email: 'admin@iafe.mx' },
      });
    }
    if (path.includes('/user')) {
      return json(200, { id: 'mock-admin', email: 'admin@iafe.mx', role: 'authenticated' });
    }
    return json(200, {});
  }

  // ---- REST de tablas ----
  const m = path.match(/^\/rest\/v1\/([a-z_]+)$/);
  if (!m) return json(404, { message: 'Ruta no encontrada', path });

  const tabla = m[1];
  if (!TABLAS.has(tabla)) {
    return json(404, { code: 'PGRST205', message: `Could not find the table 'public.${tabla}' in the schema cache` });
  }

  const params = url.searchParams;
  const filas = DB[tabla];

  // ---- GET ----
  if (req.method === 'GET') {
    let out = aplicaFiltros(filas, params);
    out = aplicaOrden(out, params.get('order') || '');
    const limit = Number(params.get('limit') || 0);
    if (limit > 0) out = out.slice(0, limit);
    out = aplicaColumnas(out, params.get('select'));
    return json(200, out);
  }

  // ---- POST (insert / upsert) ----
  if (req.method === 'POST') {
    const cuerpo = await leerJSON(req);
    const insertar = Array.isArray(cuerpo) ? cuerpo : [cuerpo];
    const creados = [];
    for (const item of insertar) {
      const ahora = new Date().toISOString();
      const fila = { id: item.id || randomUUID(), ...item, created_at: item.created_at || ahora, updated_at: ahora };

      // Constraints únicos (espejo de la migración SQL):
      //  - pagos: (estudiante_id, anio, mes)
      //  - niveles: nombre
      //  - config: clave
      if (tabla === 'cobranza_pagos') {
        const dup = filas.find((p) =>
          p.estudiante_id === fila.estudiante_id &&
          Number(p.anio) === Number(fila.anio) &&
          Number(p.mes) === Number(fila.mes)
        );
        if (dup) {
          return json(409, {
            code: '23505',
            message: 'duplicate key value violates unique constraint "uq_cobranza_pago_estudiante_mes"',
            details: 'Key (estudiante_id, anio, mes) already exists.',
            hint: null,
          });
        }
      }
      if (tabla === 'cobranza_niveles') {
        const dup = filas.find((p) => p.nombre === fila.nombre);
        if (dup) {
          return json(409, { code: '23505', message: 'duplicate key value violates unique constraint "cobranza_niveles_nombre_key"' });
        }
      }
      if (tabla === 'cobranza_config') {
        const dup = filas.find((p) => p.clave === fila.clave);
        if (dup) {
          return json(409, { code: '23505', message: 'duplicate key value violates unique constraint "cobranza_config_pkey"' });
        }
      }

      // CHECK: estado del pago
      if (tabla === 'cobranza_pagos' && fila.estado && !['pendiente', 'pagado'].includes(fila.estado)) {
        return json(400, {
          code: '23514',
          message: 'new row for relation "cobranza_pagos" violates check constraint',
          details: `Failing row contains (estado) = "${fila.estado}"`,
        });
      }

      // CHECK: estado de la constancia
      if (tabla === 'cobranza_constancias' && fila.estado && !['pendiente', 'pagado'].includes(fila.estado)) {
        return json(400, {
          code: '23514',
          message: 'new row for relation "cobranza_constancias" violates check constraint',
          details: `Failing row contains (estado) = "${fila.estado}"`,
        });
      }

      // FK: estudiante_id debe existir
      if (tabla === 'cobranza_constancias' && fila.estudiante_id) {
        const existe = DB.cobranza_estudiantes.some((e) => e.id === fila.estudiante_id);
        if (!existe) {
          return json(400, {
            code: '23503',
            message: 'insert or update on table "cobranza_constancias" violates foreign key constraint',
            details: `Key (estudiante_id)=(${fila.estudiante_id}) is not present in table "cobranza_estudiantes".`,
          });
        }
      }

      // FK: nivel_id debe existir
      if (tabla === 'cobranza_estudiantes' && fila.nivel_id) {
        const existe = DB.cobranza_niveles.some((n) => n.id === fila.nivel_id);
        if (!existe) {
          return json(400, {
            code: '23503',
            message: 'insert or update on table "cobranza_estudiantes" violates foreign key constraint "estudiantes_nivel_id_fkey"',
            details: `Key (nivel_id)=(${fila.nivel_id}) is not present in table "cobranza_niveles".`,
          });
        }
      }

      filas.push(fila);
      creados.push(fila);
    }
    await guardar();
    return json(201, creados, { Prefer: 'return=representation' });
  }

  // ---- PATCH ----
  if (req.method === 'PATCH') {
    const cuerpo = await leerJSON(req);
    const ahora = new Date().toISOString();
    let out = aplicaFiltros(filas, params);
    for (const f of out) {
      Object.assign(f, cuerpo, { updated_at: ahora });
    }
    await guardar();
    return json(200, out);
  }

  // ---- DELETE ----
  if (req.method === 'DELETE') {
    const objetivo = aplicaFiltros(filas, params);
    const ids = new Set(objetivo.map((f) => f.id));
    DB[tabla] = filas.filter((f) => !ids.has(f.id));

    // Cascada: al borrar estudiantes, borrar sus pagos, constancias y notas
    if (tabla === 'cobranza_estudiantes') {
      DB.cobranza_pagos = DB.cobranza_pagos.filter((p) => !ids.has(p.estudiante_id));
      DB.cobranza_constancias = DB.cobranza_constancias.filter((c) => !ids.has(c.estudiante_id));
      DB.cobranza_notas = DB.cobranza_notas.filter((n) => !ids.has(n.estudiante_id));
    }
    await guardar();
    return json(200, objetivo);
  }

  return json(405, { message: 'Método no permitido' });
});

async function leerJSON(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const txt = Buffer.concat(chunks).toString('utf-8');
  if (!txt) return {};
  try { return JSON.parse(txt); } catch { return {}; }
}

// ============================================================================

await cargar();
server.listen(PUERTO, () => {
  console.log(`[mock] Backend de cobranza → http://localhost:${PUERTO}`);
  console.log(`[mock] Tablas: ${[...TABLAS].join(', ')}`);
});

export { DB };
