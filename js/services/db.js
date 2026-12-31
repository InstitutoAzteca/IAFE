// js/services/db.js
// Cliente Supabase + acceso a las tablas de cobranza.
//
// Todas las consultas pasan por aquí para centralizar:
//   - los nombres de las tablas (ver TABLAS en config.js)
//   - la carga de la config global (datos bancarios, umbrales de mora)
//   - el manejo de errores

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY, TABLAS, MODO_MOCK, MOCK_URL } from '../config.js';

/**
 * Cliente Supabase.
 *
 * La app es de UN SOLO USUARIO y no tiene login, así que el cliente se crea
 * con la anon key y sin persistencia de sesión. Las policies RLS están
 * aplicadas al rol `anon` (ver `supabase/cobranza-schema.sql`).
 *
 * En modo mock (`?mock=1`) apunta al backend local de `tools/mock-backend.js`,
 * que expone la misma API REST. Esto permite desarrollar y probar la app
 * sin tocar la base de datos real.
 */
export const supabase = createClient(
  MODO_MOCK ? MOCK_URL : SUPABASE_URL,
  SUPABASE_ANON_KEY,
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
);

/**
 * Referencia a una tabla de cobranza.
 *
 * Las tablas viven en el schema `public` (el que PostgREST expone por
 * defecto) con prefijo `cobranza_`.
 *
 * @param {string} nombre  clave de TABLAS ('niveles', 'estudiantes', ...)
 */
export function tabla(nombre) {
  const real = TABLAS[nombre];
  if (!real) {
    const e = new Error(`Tabla desconocida: "${nombre}"`);
    e.esDeApp = true;
    throw e;
  }
  return supabase.from(real);
}

// ============ ERRORES ============ //

/**
 * Traduce un error de Supabase/Postgres a un mensaje en español.
 *
 * Regla de la app: a la interfaz NUNCA llega el texto crudo de la base de
 * datos (viene en inglés, con nombres de tabla, de constraint y de SQL).
 * Aquí sólo hay mensajes en español que dicen qué hacer; el detalle técnico
 * se queda en la consola del navegador.
 *
 * @param {Object} err  error de Supabase (o de la propia app)
 * @returns {string|null}  mensaje en español, o `null` si no hay traducción
 */
export function mensajeError(err) {
  if (!err) return null;
  if (err.esDeApp) return err.message;

  switch (err.code) {
    case 'PGRST205':
      return 'Las tablas de cobranza no están expuestas en la API de Supabase. ' +
             'Aplica la migración en el SQL Editor y revisa los permisos.';
    case 'PGRST106':
    case 'PGRST125':
      return 'El schema de cobranza no está expuesto en la API de Supabase.';
    case 'PGRST116':
      return 'No se encontró el registro que se intentaba modificar.';
    case '42501':
      return 'No tienes permisos para hacer este cambio.';
    case '23505':
      return 'Ya existe un registro con esos mismos datos.';
    case '23503':
      return 'No se puede guardar: hay registros relacionados que lo impiden.';
    case '23502':
      return 'Falta un dato obligatorio.';
    case '23514':
      return 'Alguno de los valores enviados no es válido.';
    case '22P02':
      return 'Alguno de los valores enviados tiene un formato incorrecto.';
    case '08006':
    case '08003':
    case '08001':
      return 'No se pudo conectar con la base de datos.';
    case '57014':
      return 'La consulta tardó demasiado. Intenta de nuevo.';
    default:
      // Sin traducción: la interfaz usa su propio texto de respaldo.
      return null;
  }
}

/**
 * Mensaje seguro para mostrar en la interfaz.
 *
 * Es la única función que las vistas deben usar para mostrar errores: nunca
 * deja pasar el texto crudo de la base de datos.
 *
 * @param {Object} err
 * @param {string} [fallback]  texto a usar si el error no tiene traducción
 * @returns {string}
 */
export function mensajeUsuario(err, fallback = 'No se pudo completar la operación.') {
  if (!err) return fallback;
  return mensajeError(err) || fallback;
}

/** Lanza una excepción con mensaje amigable si hay error. */
function fallar(err, contexto) {
  const msg = mensajeError(err) || 'No se pudo completar la operación.';
  console.error(`[db:${contexto}]`, err);
  const e = new Error(msg);
  // `esDeApp` marca el error como ya traducido: la interfaz lo muestra tal
  // cual, sin volver a procesarlo.
  e.esDeApp = true;
  e.detalle = err?.message || String(err);
  throw e;
}

// ============ CONFIG GLOBAL ============ //

/** Lee toda la tabla `config` como objeto { clave: valor }. */
export async function leerConfig() {
  const { data, error } = await tabla('config').select('clave, valor');
  if (error) fallar(error, 'config.select');
  const out = {};
  for (const row of data || []) {
    // PostgREST devuelve `jsonb` ya parseado, pero el backend local lo
    // guarda como texto. Normalizamos aquí.
    let valor = row.valor;
    if (typeof valor === 'string') {
      try { valor = JSON.parse(valor); } catch { /* se deja como texto */ }
    }
    out[row.clave] = valor;
  }
  return out;
}

/** Guarda (upsert) una clave de configuración. */
export async function guardarConfig(clave, valor) {
  const { error } = await tabla('config').upsert(
    { clave, valor, updated_at: new Date().toISOString() },
    { onConflict: 'clave' }
  );
  if (error) fallar(error, 'config.upsert');
}

// ============ REFRESCO INMEDIATO ============ //

/**
 * Suscriptores activos, para poder refrescar al instante tras una escritura.
 * @type {Map<string, Set<Function>>}
 */
const _suscriptores = new Map();

/** Registra un suscriptor y devuelve la función para cancelarlo. */
function registrarSuscriptor(tablaNombre, cb) {
  if (!_suscriptores.has(tablaNombre)) _suscriptores.set(tablaNombre, new Set());
  const set = _suscriptores.get(tablaNombre);
  set.add(cb);
  return () => set.delete(cb);
}

/** Fuerza una recarga inmediata de los suscriptores de una tabla. */
export async function refrescar(tablaNombre) {
  const set = _suscriptores.get(tablaNombre);
  if (!set || set.size === 0) return;
  try {
    const { data, error } = await tabla(tablaNombre).select('*');
    if (error) throw error;
    for (const cb of set) cb(data || []);
  } catch (e) {
    console.error(`[db:refrescar:${tablaNombre}]`, e);
  }
}

/** Refresca varias tablas a la vez. */
export async function refrescarVarias(...nombres) {
  await Promise.all(nombres.map((n) => refrescar(n)));
}

// ============ SUSCRIPCIONES ============ //

/**
 * Suscripción a los cambios de una tabla.
 *
 * Supabase JS v2 ya no expone `.subscribe()` en el builder de PostgREST: el
 * realtime oficial requiere canales (`postgres_changes`) y que las tablas
 * estén añadidas a la publicación `supabase_realtime`, lo cual implica
 * permisos que este proyecto personal no necesita.
 *
 * Por eso usamos **polling**, combinado con un refresco inmediato tras cada
 * escritura (`refrescar`). Así la UI responde al instante cuando el admin
 * guarda algo, y se mantiene sincronizada si cambia desde otra pestaña.
 *
 * @param {string} nombre  tabla a observar
 * @param {Function} cb     se llama con el arreglo completo de filas
 * @param {Function} [onError]
 * @param {number} [intervaloMs]
 * @param {boolean} [opcional]  tabla opcional: su error no se registra en
 *                              consola (el que la usa decide qué hacer)
 */
function suscribir(nombre, cb, onError, intervaloMs = 5000, opcional = false) {
  let vivo = true;

  const tick = async () => {
    if (!vivo) return;
    try {
      const { data, error } = await tabla(nombre).select('*');
      if (error) throw error;
      if (vivo) cb(data || []);
    } catch (e) {
      if (!opcional) console.error(`[db:${nombre}]`, e);
      onError?.(e);
    }
    if (vivo) setTimeout(tick, intervaloMs);
  };

  const cancelarRegistro = registrarSuscriptor(nombre, cb);
  tick();

  return () => {
    vivo = false;
    cancelarRegistro();
  };
}

// ============ NIVELES ============ //

export const niveles = {
  async all() {
    const { data, error } = await tabla('niveles').select('*').order('nombre');
    if (error) fallar(error, 'niveles.all');
    return data || [];
  },
  async add(datos) {
    const { data, error } = await tabla('niveles').insert(datos).select().single();
    if (error) fallar(error, 'niveles.add');
    refrescar('niveles');
    return data;
  },
  async update(id, datos) {
    const { data, error } = await tabla('niveles').update(datos).eq('id', id).select().single();
    if (error) fallar(error, 'niveles.update');
    refrescar('niveles');
    return data;
  },
  async remove(id) {
    const { error } = await tabla('niveles').delete().eq('id', id);
    if (error) fallar(error, 'niveles.remove');
    refrescarVarias('niveles', 'estudiantes');
  },
  subscribe(cb, onError) {
    return suscribir('niveles', cb, onError);
  },
};

// ============ ESTUDIANTES ============ //

export const estudiantes = {
  async all() {
    const { data, error } = await tabla('estudiantes').select('*').order('nombre');
    if (error) fallar(error, 'estudiantes.all');
    return data || [];
  },
  async add(datos) {
    const { data, error } = await tabla('estudiantes').insert(datos).select().single();
    if (error) fallar(error, 'estudiantes.add');
    refrescar('estudiantes');
    return data;
  },
  async update(id, datos) {
    const { data, error } = await tabla('estudiantes').update(datos).eq('id', id).select().single();
    if (error) fallar(error, 'estudiantes.update');
    refrescar('estudiantes');
    return data;
  },
  async remove(id) {
    const { error } = await tabla('estudiantes').delete().eq('id', id);
    if (error) fallar(error, 'estudiantes.remove');
    refrescarVarias('estudiantes', 'pagos', 'constancias', 'notas');
  },
  subscribe(cb, onError) {
    return suscribir('estudiantes', cb, onError);
  },
};

// ============ CONSTANCIAS DE ESTUDIOS ============ //

/**
 * Cargos de constancia de estudios.
 *
 * Van aparte de `pagos` a propósito: la mensualidad tiene clave única por
 * (estudiante, anio, mes) y sus registros son la fuente de verdad del
 * adeudo. Una constancia se puede cobrar varias veces al año y nunca debe
 * apagar el pendiente virtual de un mes.
 */
export const constancias = {
  async all() {
    const { data, error } = await tabla('constancias').select('*').order('created_at', { ascending: false });
    if (error) {
      // Tabla opcional: si todavía no se aplicó la migración, la app sigue
      // funcionando (sólo sin constancias).
      if (error.code === 'PGRST205') {
        console.warn('[db:constancias] Falta la tabla cobranza_constancias. Aplica supabase/migrations/2026-01-constancias.sql.');
        return [];
      }
      fallar(error, 'constancias.all');
    }
    return data || [];
  },
  async add(datos) {
    const { data, error } = await tabla('constancias').insert(datos).select().single();
    if (error) fallar(error, 'constancias.add');
    refrescar('constancias');
    return data;
  },
  async update(id, datos) {
    const { data, error } = await tabla('constancias').update(datos).eq('id', id).select().single();
    if (error) fallar(error, 'constancias.update');
    refrescar('constancias');
    return data;
  },
  async remove(id) {
    const { error } = await tabla('constancias').delete().eq('id', id);
    if (error) fallar(error, 'constancias.remove');
    refrescar('constancias');
  },
  subscribe(cb, onError) {
    return suscribir('constancias', cb, onError, 5000, true);
  },
};

// ============ PAGOS ============ //

export const pagos = {
  async all() {
    const { data, error } = await tabla('pagos').select('*').order('anio', { ascending: false }).order('mes', { ascending: false });
    if (error) fallar(error, 'pagos.all');
    return data || [];
  },
  async add(datos) {
    const { data, error } = await tabla('pagos').insert(datos).select().single();
    if (error) fallar(error, 'pagos.add');
    refrescar('pagos');
    return data;
  },
  async update(id, datos) {
    const { data, error } = await tabla('pagos').update(datos).eq('id', id).select().single();
    if (error) fallar(error, 'pagos.update');
    refrescar('pagos');
    return data;
  },
  async remove(id) {
    const { error } = await tabla('pagos').delete().eq('id', id);
    if (error) fallar(error, 'pagos.remove');
    refrescar('pagos');
  },
  subscribe(cb, onError) {
    return suscribir('pagos', cb, onError);
  },
};

// ============ NOTAS ============ //

export const notas = {
  async all() {
    const { data, error } = await tabla('notas').select('*').order('created_at', { ascending: false });
    if (error) fallar(error, 'notas.all');
    return data || [];
  },
  async allFor(estudianteId) {
    const { data, error } = await tabla('notas')
      .select('*')
      .eq('estudiante_id', estudianteId)
      .order('created_at', { ascending: false });
    if (error) fallar(error, 'notas.allFor');
    return data || [];
  },
  async add(estudianteId, texto) {
    const { data, error } = await tabla('notas')
      .insert({ estudiante_id: estudianteId, texto })
      .select()
      .single();
    if (error) fallar(error, 'notas.add');
    refrescar('notas');
    return data;
  },
  async remove(id) {
    const { error } = await tabla('notas').delete().eq('id', id);
    if (error) fallar(error, 'notas.remove');
    refrescar('notas');
  },
  subscribe(cb, onError) {
    return suscribir('notas', cb, onError);
  },
};

// ============ IMPORTADOR DESDE IAFE ============ //

/**
 * Lee los estudiantes de `iafe.usuarios`.
 *
 * El schema `iafe` puede no estar expuesto en PostgREST; en ese caso se
 * devuelve un error explicativo con el SQL que lo corrige.
 *
 * @returns {Promise<Array<{id,nombre,email,telefono,nivel,nivel_raw}>>}
 */
/**
 * Tabla de origen para el importador de estudiantes de IAFE.
 *
 * En el proyecto anterior estaba en el schema `iafe` (`iafe.usuarios`).
 * En este proyecto la tabla no existe todavía, así que el importador
 * primero la busca en el schema `public` y, si no está, avisa con el SQL
 * exacto para crearla.
 */
export const TABLA_IAFE = 'iafe_usuarios';

/**
 * Lee los estudiantes de IAFE para importarlos a la cobranza.
 *
 * Busca la tabla de estudiantes en el schema `public` (`iafe_usuarios`).
 * Si no existe, devuelve un error explicativo con el SQL para crearla.
 *
 * @returns {Promise<Array<{id,nombre,email,telefono,nivel,nivel_raw}>>}
 */
export async function leerEstudiantesIAFE() {
  // El importador sólo funciona contra el proyecto real de Supabase.
  if (MODO_MOCK) {
    const e = new Error(
      'El importador desde IAFE sólo funciona contra el proyecto real de Supabase. ' +
      'Quita el modo mock (borra la "?mock=1" de la URL) para usarlo.'
    );
    e.esDeApp = true;
    throw e;
  }

  const { data, error } = await supabase
    .from(TABLA_IAFE)
    .select('id, nombre, apellidos, email, telefono, nivel_academico, nivelAcademico, activo, tipo')
    .eq('tipo', 'estudiante');

  if (error) {
    console.error(`[db:${TABLA_IAFE}]`, error);
    if (error.code === 'PGRST205' || error.code === '42P01') {
      const sql =
        `create table if not exists public.${TABLA_IAFE} (\n` +
        `  id uuid primary key default gen_random_uuid(),\n` +
        `  nombre text not null,\n` +
        `  apellidos text,\n` +
        `  email text,\n` +
        `  telefono text,\n` +
        `  nivel_academico text,\n` +
        `  tipo text not null default 'estudiante',\n` +
        `  activo boolean not null default true\n` +
        `);\n` +
        `grant select on public.${TABLA_IAFE} to anon;`;
      const e = new Error(`La tabla "${TABLA_IAFE}" no existe en este proyecto. Créala en el SQL Editor con:`);
      e.esDeApp = true;
      e.sql = sql;
      throw e;
    }
    throw new Error(mensajeError(error) || 'No se pudo leer la base de datos.');
  }

  return (data || []).map((u) => ({
    id: u.id,
    nombre: [u.nombre, u.apellidos].filter(Boolean).join(' ').trim() || '(sin nombre)',
    email: u.email || '',
    telefono: u.telefono || '',
    nivel_raw: u.nivel_academico || u.nivelAcademico || '',
    nivel: normalizarNivel(u.nivel_academico || u.nivelAcademico || ''),
  }));
}

/** Normaliza el nivel académico de IAFE al nombre del nivel de cobranza. */
export function normalizarNivel(v) {
  const v2 = String(v || '').trim().toLowerCase();
  if (!v2) return '';
  if (v2.includes('secundaria')) return 'Secundaria';
  if (v2.includes('bachillerato') || v2.includes('prepa')) return 'Bachillerato';
  if (v2.includes('licenciatura') || v2.includes('universidad') || v2.includes('ingenier')) return 'Licenciatura';
  return '';
}
