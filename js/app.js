// js/app.js
// Entry point: router + estado global + helpers de UI (toast, modal, drawer).

import { niveles, estudiantes, pagos, notas, constancias, leerConfig, guardarConfig } from './services/db.js';
import { MODO_MOCK, PROJECT_REF, MONTO_CONSTANCIA } from './config.js';
import { renderDashboard }     from './views/dashboard.js';
import { renderEstudiantes }   from './views/estudiantes.js';
import { renderPagos }         from './views/pagos.js';
import { renderEstadisticas }  from './views/estadisticas.js';
import { renderNiveles }       from './views/niveles.js';
import { renderConfiguracion } from './views/configuracion.js';

// ============ ESTADO GLOBAL ============ //

export const state = {
  niveles: [],
  estudiantes: [],
  pagos: [],
  constancias: [],
  notas: [],
  config: {},
  ready: false,
  conectado: false,
  errorConexion: null,
  errorConexionCodigo: '',
};

// Suscripciones en tiempo real
niveles.subscribe(
  (data) => { state.niveles = data; onChange(); },
  (e) => registrarErrorConexion(e)
);
estudiantes.subscribe(
  (data) => { state.estudiantes = data; onChange(); },
  (e) => registrarErrorConexion(e)
);
pagos.subscribe(
  (data) => { state.pagos = data; onChange(); },
  (e) => registrarErrorConexion(e)
);
// Aviso único (no cada 5 s) si falta la tabla de constancias.
let _avisoConstancias = false;

constancias.subscribe(
  (data) => { state.constancias = data; onChange(); },
  (e) => {
    // La tabla de constancias es opcional: si todavía no se aplicó la
    // migración, la app sigue funcionando (sólo sin constancias).
    if (e?.code === 'PGRST205') {
      if (!_avisoConstancias) {
        _avisoConstancias = true;
        console.warn('[constancias] Falta la tabla cobranza_constancias. Aplica supabase/migrations/2026-01-constancias.sql para usar el módulo de constancias.');
      }
      state.constancias = [];
      return;
    }
    registrarErrorConexion(e);
  }
);
notas.subscribe(
  (data) => { state.notas = data; onChange(); },
  (e) => registrarErrorConexion(e)
);

// Carga la config global (datos bancarios, umbrales de mora)
leerConfig()
  .then((cfg) => { state.config = cfg || {}; onChange(); })
  .catch(() => { state.config = {}; });

let renderToken = 0;
function onChange() {
  state.ready = true;
  state.conectado = true;
  state.errorConexion = null;
  state.errorConexionCodigo = '';
  clearTimeout(renderToken);
  renderToken = setTimeout(renderRoute, 16);
}

function registrarErrorConexion(e) {
  console.error('[conexión]', e);
  state.errorConexion = e?.message || 'Error de conexión';
  state.errorConexionCodigo = e?.code || '';
  state.ready = true;
  clearTimeout(renderToken);
  renderToken = setTimeout(renderRoute, 16);
}

// ============ ROUTER ============ //

const ROUTES = {
  '':            renderDashboard,
  dashboard:     renderDashboard,
  estudiantes:   renderEstudiantes,
  pagos:         renderPagos,
  estadisticas:  renderEstadisticas,
  niveles:       renderNiveles,
  configuracion: renderConfiguracion,
};

function getRoute() {
  const hash = window.location.hash.replace(/^#\/?/, '');
  const key = hash.split('/')[0] || 'dashboard';
  return ROUTES[key] ? key : 'dashboard';
}

function renderRoute() {
  const main = document.getElementById('main');
  if (!main) return;

  const route = getRoute();
  const view = ROUTES[route] || renderDashboard;
  main.innerHTML = '';

  if (!state.ready) {
    main.innerHTML = `
      <div class="flex items-center justify-center min-h-[60vh]">
        <div class="text-center">
          <div class="inline-block h-12 w-12 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600"></div>
          <p class="mt-4 text-ink-500">Cargando datos…</p>
        </div>
      </div>`;
    return;
  }

  if (state.errorConexion) {
    main.innerHTML = pantallaErrorConexion(state.errorConexion, state.errorConexionCodigo);
    // Botón de reintento: vuelve a pedir los datos sin recargar la página.
    main.querySelector('#btn-reintentar')?.addEventListener('click', async () => {
      state.errorConexion = null;
      state.errorConexionCodigo = '';
      state.ready = false;
      renderRoute();
      await recargarDatos();
    });
    return;
  }

  view(main);
  marcarNav(route);
  cerrarMenuMovil();
}

function marcarNav(route) {
  document.querySelectorAll('[data-route]').forEach((el) => {
    el.classList.toggle('is-active', el.dataset.route === route);
  });
}

window.addEventListener('hashchange', renderRoute);

// ============ INIT ============ //

document.addEventListener('DOMContentLoaded', () => {
  const elYear = document.getElementById('year');
  if (elYear) elYear.textContent = new Date().getFullYear();

  if (!window.location.hash) window.location.hash = '#/dashboard';

  // Hamburguesa
  const btn = document.getElementById('hamburger');
  const menu = document.getElementById('nav-mobile');
  if (btn && menu) {
    btn.addEventListener('click', () => {
      if (menu.hidden) abrirMenuMovil();
      else cerrarMenuMovil({ devolverFoco: true });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !menu.hidden) cerrarMenuMovil({ devolverFoco: true });
    });

    menu.addEventListener('click', (e) => {
      if (e.target.closest('a')) cerrarMenuMovil();
    });
  }

  const backdrop = document.getElementById('nav-mobile-backdrop');
  backdrop?.addEventListener('click', () => cerrarMenuMovil({ devolverFoco: true }));

  renderRoute();
});

function abrirMenuMovil() {
  const menu = document.getElementById('nav-mobile');
  const btn = document.getElementById('hamburger');
  const backdrop = document.getElementById('nav-mobile-backdrop');
  if (!menu) return;
  menu.hidden = false;
  btn?.setAttribute('aria-expanded', 'true');
  backdrop?.classList.add('is-visible');
  requestAnimationFrame(() => menu.querySelector('a')?.focus());
}

function cerrarMenuMovil({ devolverFoco = false } = {}) {
  const menu = document.getElementById('nav-mobile');
  const btn = document.getElementById('hamburger');
  const backdrop = document.getElementById('nav-mobile-backdrop');
  if (menu && !menu.hidden) menu.hidden = true;
  btn?.setAttribute('aria-expanded', 'false');
  backdrop?.classList.remove('is-visible');
  if (devolverFoco && btn) btn.focus();
}

// ============ PANTALLA DE ERROR DE CONEXIÓN ============ //

/**
 * Detecta qué falta exactamente y muestra los pasos en el orden correcto.
 *
 * Los dos problemas posibles, en orden:
 *  1. Las tablas no existen (no se aplicó la migración).
 *  2. Las tablas existen pero el schema no está expuesto en la API.
 *
 * El código de Postgres es la fuente fiable (el mensaje cambia entre
 * versiones), así que se consulta primero y el texto sólo se usa como
 * respaldo.
 *
 * @param {string} error   mensaje del error
 * @param {string} codigo  código del error (PGRST205, PGRST106, 42501…)
 */
function diagnosticoConexion(error = '', codigo = '') {
  const msg = String(error);
  if (codigo === 'PGRST205' || /PGRST205|Could not find the table/i.test(msg)) {
    return { paso: 'tablas', titulo: 'Faltan las tablas de cobranza' };
  }
  if (codigo === '42501' || /42501|permission denied|Unauthorized/i.test(msg)) {
    return { paso: 'permisos', titulo: 'Faltan los permisos de la API' };
  }
  if (codigo === 'PGRST106' || codigo === 'PGRST125' || /PGRST106|Invalid schema|PGRST125|Invalid path|is not exposed/i.test(msg)) {
    return { paso: 'schema', titulo: 'El schema no está expuesto en la API' };
  }
  if (codigo === '08006' || codigo === '08003' || /fetch|Failed to fetch|NetworkError/i.test(msg)) {
    return { paso: 'red', titulo: 'No se pudo conectar con el servidor' };
  }
  return { paso: 'desconocido', titulo: 'No se pudo leer la base de datos' };
}

/** Pantalla de error con los pasos exactos a seguir. */
function pantallaErrorConexion(error = '', codigo = '') {
  const d = diagnosticoConexion(error, codigo);

  const bloque = (titulo, cuerpo, esCodigo = false) => `
    <div class="mt-4">
      <p class="font-semibold text-ink-700 text-sm">${escapeHTML(titulo)}</p>
      <div class="mt-2 p-3 rounded-lg bg-gray-50 border border-zinc-200 ${esCodigo ? 'text-[11px] font-mono overflow-x-auto' : 'text-xs text-ink-600'}">
        ${cuerpo}
      </div>
    </div>`;

  const proyecto = `<p class="mt-2 text-ink-500">Proyecto: <code class="font-mono">${escapeHTML(PROJECT_REF)}</code></p>`;

  let pasos = '';

  if (MODO_MOCK) {
    pasos = bloque(
      '¿El backend local está corriendo?',
      '<code class="whitespace-pre">node tools/mock-backend.js</code>'
    );
  } else if (d.paso === 'tablas') {
    pasos = `
      ${bloque(
        'Paso 1 — Crear las tablas',
        `<p>Pega el contenido del archivo <code class="font-mono">supabase/cobranza-schema.sql</code>
         en el SQL Editor de Supabase y ejecútalo. Crea 6 tablas, índices, RLS y las policies.</p>
         <p class="mt-2">Si ya tenías las tablas instaladas y lo que falta es el módulo de
         constancias, aplica <code class="font-mono">supabase/migrations/2026-01-constancias.sql</code>.</p>
         ${proyecto}`
      )}
      ${bloque(
        'Paso 2 — Dar permisos a la API',
        '<code class="whitespace-pre">GRANT SELECT, INSERT, UPDATE, DELETE\n  ON ALL TABLES IN SCHEMA public TO anon;</code>',
        true
      )}`;
  } else if (d.paso === 'permisos') {
    pasos = bloque(
      'Paso 1 — Dar permisos a la API',
      '<code class="whitespace-pre">GRANT SELECT, INSERT, UPDATE, DELETE\n  ON ALL TABLES IN SCHEMA public TO anon;\n\nGRANT USAGE ON SCHEMA public TO anon;</code>',
      true
    );
  } else if (d.paso === 'schema') {
    pasos = bloque(
      'Revisa la configuración de la API',
      `<p>Las tablas existen pero PostgREST no las ve. Comprueba que
       <code class="font-mono">pgrst.db_schemas</code> incluya
       <code class="font-mono">public</code>.</p>
       ${proyecto}`
    );
  } else if (d.paso === 'red') {
    pasos = bloque(
      'Revisa tu conexión',
      '<p>No se pudo alcanzar el servidor de Supabase. Revisa tu conexión a internet y recarga.</p>'
    );
  } else {
    pasos = bloque(
      'Revisa la consola del navegador',
      '<p>Abre la consola (F12) para ver el detalle técnico del error.</p>'
    );
  }

  return `
    <div class="max-w-2xl mx-auto pt-8">
      <div class="card card-pad border-l-4 border-l-red-500">
        <h2 class="section-title mb-2">Sin conexión con la base de datos</h2>
        <p class="text-sm text-ink-600 mb-1">${escapeHTML(d.titulo)}</p>
        <details class="detalle-tecnico">
          <summary>Ver detalle técnico</summary>
          <p class="text-xs font-mono text-ink-400 bg-gray-50 px-2 py-1 rounded inline-block break-words">${escapeHTML(String(error).slice(0, 300))}</p>
        </details>

        ${pasos}

        <div class="flex items-center gap-2 mt-5 pt-4 border-t border-zinc-200">
          <button type="button" class="btn btn-primary" id="btn-reintentar">Reintentar</button>
          <a class="btn btn-secondary" href="https://github.com/InstitutoAzteca/IAFE/blob/main/INICIO-RAPIDO.md" target="_blank" rel="noopener">Ver guía completa</a>
        </div>
      </div>
    </div>`;
}

/** Vuelve a pedir los datos al backend (para el botón "Reintentar"). */
async function recargarDatos() {
  try {
    const [cfg, nivs, ests, pgs, nts] = await Promise.all([
      leerConfig(), niveles.all(), estudiantes.all(), pagos.all(), notas.all(),
    ]);
    state.config = cfg || {};
    state.niveles = nivs;
    state.estudiantes = ests;
    state.pagos = pgs;
    state.notas = nts;

    // Las constancias son opcionales: si la tabla todavía no existe (migración
    // pendiente), la app sigue funcionando sin ellas.
    try {
      state.constancias = await constancias.all();
    } catch (e) {
      console.warn('[constancias] No se pudieron leer las constancias:', e?.message);
      state.constancias = [];
    }
    state.errorConexion = null;
    state.errorConexionCodigo = '';
    state.ready = true;
    renderRoute();
  } catch (e) {
    state.errorConexion = e.message;
    state.errorConexionCodigo = e.code || '';
    state.ready = true;
    renderRoute();
  }
}

// ============ TOAST ============ //

const TOAST_ROOT = () => document.getElementById('toast-root');
const ICONOS_TOAST = {
  success: '<svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/></svg>',
  error:   '<svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 00-1.414-1.414L8.586 10 7.293 8.707a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>',
  info:    '<svg class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 112 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd"/></svg>',
};

export function toast(mensaje, tipo = 'info', duracion = 3500) {
  const root = TOAST_ROOT();
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast is-${tipo}`;
  el.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
  el.innerHTML = `${ICONOS_TOAST[tipo] || ICONOS_TOAST.info}<span>${escapeHTML(mensaje)}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity .15s';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 150);
  }, duracion);
}

// ============ MODAL ============ //

/**
 * Ícono de cerrar (X).
 *
 * Vive aquí porque lo comparten el modal y el drawer: antes cada uno traía
 * su propia copia y la del modal traía una ruta malformada que se veía como
 * un check en vez de una X.
 */
const ICON_CERRAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" class="h-5 w-5" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

export function openModal({ title, subtitle, body, footer, size = 'md' }) {
  const root = document.getElementById('modal-root');
  if (!root) return { close() {}, panel: null };
  root.innerHTML = '';
  const previouslyFocused = document.activeElement;

  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.setAttribute('aria-label', title);

  const sizeClass = size === 'lg' ? 'modal-lg' : size === 'xl' ? 'modal-xl' : size === 'sm' ? 'modal-sm' : '';
  wrap.innerHTML = `
    <div class="modal-panel ${sizeClass}">
      <div class="modal-header">
        <div class="modal-header-text">
          <h3 class="modal-title">${escapeHTML(title)}</h3>
          ${subtitle ? `<p class="modal-subtitle">${escapeHTML(subtitle)}</p>` : ''}
        </div>
        <button data-close type="button" class="icon-btn icon-btn-cerrar" aria-label="Cerrar">
          ${ICON_CERRAR}
        </button>
      </div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
    </div>`;
  root.appendChild(wrap);

  function close() {
    root.innerHTML = '';
    document.removeEventListener('keydown', onKey);
    if (previouslyFocused && typeof previouslyFocused.focus === 'function') previouslyFocused.focus();
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') {
      const focusables = wrap.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  wrap.querySelector('[data-close]')?.addEventListener('click', close);

  setTimeout(() => {
    wrap.querySelector('input:not([type=hidden]), select, textarea, button')?.focus();
  }, 50);

  return { close, panel: wrap.querySelector('.modal-panel') };
}

export function confirmModal({ title = '¿Confirmar?', message = '', confirmText = 'Confirmar', cancelText = 'Cancelar', danger = false }) {
  return new Promise((resolve) => {
    const m = openModal({
      title,
      body: `<p class="text-sm text-ink-700">${escapeHTML(message)}</p>`,
      footer: `
        <button data-cancel class="btn btn-secondary">${escapeHTML(cancelText)}</button>
        <button data-ok class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${escapeHTML(confirmText)}</button>
      `,
    });
    m.panel.querySelector('[data-cancel]').addEventListener('click', () => { m.close(); resolve(false); });
    m.panel.querySelector('[data-ok]').addEventListener('click', () => { m.close(); resolve(true); });
  });
}

// ============ DRAWER ============ //

export function openDrawer({ title, body, footer }) {
  const root = document.getElementById('modal-root');
  if (!root) return { close() {}, panel: null };
  root.innerHTML = '';
  const previouslyFocused = document.activeElement;

  const wrap = document.createElement('div');
  wrap.className = 'drawer-backdrop';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  if (title) wrap.setAttribute('aria-label', title);

  wrap.innerHTML = `
    <div class="drawer-panel">
      ${title ? `
        <div class="drawer-header">
          <h2 class="drawer-title">${escapeHTML(title)}</h2>
          <button data-close type="button" class="icon-btn icon-btn-cerrar" aria-label="Cerrar">
            ${ICON_CERRAR}
          </button>
        </div>` : ''}
      <div class="drawer-body">${body}</div>
      ${footer ? `<div class="drawer-footer">${footer}</div>` : ''}
    </div>`;
  root.appendChild(wrap);

  function close() {
    root.innerHTML = '';
    document.removeEventListener('keydown', onKey);
    if (previouslyFocused && typeof previouslyFocused.focus === 'function') previouslyFocused.focus();
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') {
      const focusables = wrap.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  wrap.querySelector('[data-close]')?.addEventListener('click', close);

  const panel = wrap.querySelector('.drawer-panel');
  requestAnimationFrame(() => {
    wrap.classList.add('is-open');
    panel.classList.add('is-open');
  });

  return { close, panel };
}

// ============ HELPERS ============ //

export function escapeHTML(s = '') {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function iniciales(nombre = '') {
  const partes = String(nombre).trim().split(/\s+/).slice(0, 2);
  const out = partes.map((p) => p[0]?.toUpperCase() || '').join('');
  return out || '?';
}

/** Nivel (categoría) de un estudiante. */
export function nivelDe(estudiante) {
  if (!estudiante) return null;
  return state.niveles.find((n) => n.id === estudiante.nivel_id) || null;
}

/**
 * Monto a cobrar de un estudiante.
 * Prioriza el override individual; si no, el monto de su nivel; si no, 0.
 */
export function montoDe(estudiante) {
  if (!estudiante) return 0;
  if (estudiante.monto_override !== null && estudiante.monto_override !== undefined && estudiante.monto_override !== '') {
    const n = Number(estudiante.monto_override);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  const nivel = nivelDe(estudiante);
  return Number(nivel?.monto ?? 0);
}

/** Día de pago efectivo de un estudiante (override > nivel > 1). */
export function diaPagoDe(estudiante) {
  if (!estudiante) return 1;
  if (estudiante.dia_pago) return Number(estudiante.dia_pago);
  const nivel = nivelDe(estudiante);
  return Number(nivel?.dia_pago ?? 1);
}

/** Copia un objeto estudiante con el nivel y monto ya resueltos. */
export function enriquecerEstudiante(estudiante) {
  const nivel = nivelDe(estudiante);
  return {
    ...estudiante,
    nivel,
    nivel_nombre: nivel?.nombre || 'Sin nivel',
    monto: montoDe(estudiante),
    dia_pago: diaPagoDe(estudiante),
  };
}

/** Normaliza un teléfono mexicano a formato wa.me. */
export function urlWhatsApp(telefono = '') {
  const digitos = String(telefono).replace(/\D/g, '');
  if (!digitos) return '';
  if (digitos.length === 10) return `https://wa.me/52${digitos}`;
  if (digitos.startsWith('52') && digitos.length >= 12) return `https://wa.me/${digitos}`;
  return `https://wa.me/${digitos}`;
}

/** Notas de un estudiante, de más reciente a más antigua. */
export function notasDe(estudianteId) {
  if (!estudianteId) return [];
  return state.notas
    .filter((n) => n.estudiante_id === estudianteId)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

/** Cuenta de notas de un estudiante. */
export function contarNotas(estudianteId) {
  if (!estudianteId) return 0;
  return state.notas.reduce((acc, n) => (n.estudiante_id === estudianteId ? acc + 1 : acc), 0);
}

/** Pagos de un estudiante, del más reciente al más antiguo. */
export function pagosDe(estudianteId) {
  if (!estudianteId) return [];
  return state.pagos
    .filter((p) => p.estudiante_id === estudianteId)
    .sort((a, b) => (b.anio - a.anio) || (b.mes - a.mes));
}

/** Constancias de estudios de un estudiante, de más reciente a más antigua. */
export function constanciasDe(estudianteId) {
  if (!estudianteId) return [];
  return (state.constancias || [])
    .filter((c) => c.estudiante_id === estudianteId)
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
}

/**
 * Costo de la constancia de estudios.
 *
 * Por defecto $250 MXN; se puede ajustar desde Configuración
 * (clave `constancia` → `{ "monto": 250 }`).
 */
export function montoConstancia() {
  const cfg = Number(state.config?.constancia?.monto);
  return Number.isFinite(cfg) && cfg > 0 ? cfg : MONTO_CONSTANCIA;
}

/** Guarda un valor en la config global y lo refleja en el estado. */
export async function guardarEnConfig(clave, valor) {
  await guardarConfig(clave, valor);
  state.config = { ...state.config, [clave]: valor };
}

// ============ PALETA POR NIVEL ============ //

const PALETA = [
  '#C9A961', '#003366', '#1E3A5F', '#7C3AED', '#10B981',
  '#0EA5E9', '#EAB308', '#EC4899', '#84CC16', '#F43F5E',
];

const _colorPorNivel = new Map();

/** Índice de color estable para un nivel (orden alfabético). */
function indiceColor(nivel) {
  const clave = nivel || '';
  if (_colorPorNivel.has(clave)) return _colorPorNivel.get(clave);

  const conocidos = new Set([
    ..._colorPorNivel.keys(),
    ...state.niveles.map((n) => n.nombre),
    clave,
  ]);
  const ordenados = [...conocidos].sort((a, b) => a.localeCompare(b, 'es-MX', { sensitivity: 'base' }));
  let idx = ordenados.indexOf(clave) % PALETA.length;

  const usados = new Set(_colorPorNivel.values());
  if (usados.has(idx)) {
    for (let i = 1; i < PALETA.length; i++) {
      const cand = (idx + i) % PALETA.length;
      if (!usados.has(cand)) { idx = cand; break; }
    }
  }

  _colorPorNivel.set(clave, idx);
  return idx;
}

/** Color asignado a un nivel (respeta el color guardado en la BD). */
export function colorNivel(nivel) {
  if (nivel?.color) return sanitizarColor(nivel.color);
  return PALETA[indiceColor(nivel?.nombre)];
}

/**
 * Sanitiza un color hexadecimal.
 *
 * El color viene de la base de datos como texto libre. Sin sanitizar, un
 * valor como `rojo; background:url(...)` se inyectaría en un atributo
 * `style`. Sólo aceptamos hex de 3 o 6 dígitos.
 */
export function sanitizarColor(color) {
  const s = String(color || '').trim();
  return /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s) ? s : PALETA[indiceColor(s)];
}

/** Variable CSS del avatar según el nivel. */
export function gradienteAvatar(estudiante) {
  const nivel = nivelDe(estudiante);
  return `--avatar-color:${colorNivel(nivel)};`;
}

// ============ ICONOS SVG ============ //

export const ICON = {
  plus: '<svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4" aria-hidden="true"><path fill-rule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clip-rule="evenodd"/></svg>',
  edit: '<svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4" aria-hidden="true"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>',
  trash: '<svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4" aria-hidden="true"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a2 2 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>',
  copy: '<svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4" aria-hidden="true"><path d="M8 2a1 1 0 000 2h2a1 1 0 100-2H8z"/><path d="M3 5a2 2 0 012-2 3 3 0 003 3h2a3 3 0 003-3 2 2 0 012 2v6h-4.586l1.293-1.293a1 1 0 00-1.414-1.414l-3 3a1 1 0 000 1.414l3 3a1 1 0 001.414-1.414L10.414 13H15v3a3 3 0 01-2 2H5a2 2 0 01-2-2V5z"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-5 w-5" aria-hidden="true"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="currentColor" class="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true"><circle cx="12" cy="12" r="6"/></svg>',
  checkCircle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4" aria-hidden="true"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  ban: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-5 w-5" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>',
  cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>',
  bank: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true"><path d="M3 21h18"/><path d="M3 10h18"/><path d="M5 6l7-3 7 3"/><path d="M4 10v11"/><path d="M20 10v11"/><path d="M8 14v4"/><path d="M12 14v4"/><path d="M16 14v4"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4" aria-hidden="true"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.37 1.9.72 2.81a1 1 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.91.35 1.85.59 2.81.72A2 2 0 0122 16.92z"/></svg>',
  whatsapp: '<svg viewBox="0 0 24 24" fill="currentColor" class="h-4 w-4" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4" aria-hidden="true"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  import: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4" aria-hidden="true"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  documento: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-5 w-5" aria-hidden="true"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/></svg>',
  sello: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4" aria-hidden="true"><circle cx="12" cy="9" r="6"/><path d="M8.2 13.8L7 22l5-3 5 3-1.2-8.2"/></svg>',
};

// ============ TOOLTIPS DE GRÁFICAS ============ //

/**
 * Activa los tooltips de un gráfico SVG.
 *
 * Espera que dentro del SVG haya elementos con `data-nombre` y, opcionalmente,
 * `data-valor` / `data-etiqueta` / `data-extra`. El tooltip se busca como
 * hermano `.chart-tooltip` dentro del mismo `.chart-wrap`.
 *
 * @param {HTMLElement} wrap  el contenedor `.chart-wrap`
 */
export function activarTooltip(wrap) {
  if (!wrap || wrap.dataset.tooltipOn === '1') return;
  wrap.dataset.tooltipOn = '1';

  const tip = wrap.querySelector('.chart-tooltip');
  if (!tip) return;

  const mostrar = (e, g) => {
    const d = g.dataset;
    const filas = [];

    if (d.valor !== undefined) {
      filas.push({ label: d.etiqueta || 'Valor', valor: d.valor, acento: true });
    }
    for (const clave of Object.keys(d)) {
      if (!clave.startsWith('data-extra-')) continue;
      const k = clave.slice('data-extra-'.length);
      filas.push({ label: k.charAt(0).toUpperCase() + k.slice(1), valor: d[clave] });
    }

    tip.innerHTML = `
      <div class="tt-title">${escapeHTML(d.nombre || '')}</div>
      ${filas.length ? `<div class="tt-rows">${filas.map((f) => `
        <div class="tt-row ${f.acento ? 'tt-row--accent' : ''}">
          <span class="tt-label">${escapeHTML(f.label)}</span>
          <span class="tt-val">${escapeHTML(String(f.valor))}</span>
        </div>`).join('')}</div>` : ''}`;

    posicionarTooltip(e, wrap, tip);
    tip.classList.add('is-visible');
  };

  const ocultar = () => tip.classList.remove('is-visible');

  wrap.addEventListener('mouseover', (e) => {
    const g = e.target.closest('[data-nombre]');
    if (g && wrap.contains(g)) mostrar(e, g);
  });
  wrap.addEventListener('mousemove', (e) => {
    if (tip.classList.contains('is-visible')) posicionarTooltip(e, wrap, tip);
  });
  wrap.addEventListener('mouseout', (e) => {
    const g = e.target.closest('[data-nombre]');
    if (g && !g.matches(':hover')) ocultar();
  });
  wrap.addEventListener('mouseleave', ocultar);
}

/** Posiciona el tooltip centrado sobre el puntero, sin salirse del contenedor. */
function posicionarTooltip(e, wrap, tip) {
  const rect = wrap.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const w = tip.offsetWidth || 160;
  const h = tip.offsetHeight || 60;

  let left = x;
  if (left - w / 2 < 4) left = w / 2 + 4;
  if (left + w / 2 > rect.width - 4) left = rect.width - w / 2 - 4;

  let top = y - h - 12;
  if (top < 4) top = y + 16;

  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

// ============ MENÚ DE MENSAJES ============ //

const TONO = {
  sky:    { bg: 'bg-[#D5E0EC]', text: 'text-[#142A47]' },
  amber:  { bg: 'bg-[#FFE2C7]', text: 'text-[#7A2D07]' },
  orange: { bg: 'bg-[#FFE2C7]', text: 'text-[#A73F0A]' },
  red:    { bg: 'bg-[#FEE2E2]', text: 'text-[#991B1B]' },
};

const ICONO_POR_NIVEL = {
  recordatorio: 'check',
  recordatorio_proximo: 'calendar',
  atraso1: 'clock',
  atraso3: 'alert',
  no_asistir: 'ban',
};

/**
 * Abre el menú flotante con los niveles de mensaje aplicables al estudiante.
 * Solo muestra los niveles que corresponden al estado real.
 *
 * @param {HTMLElement} anchor
 * @param {Object} estudiante
 * @param {{monto?:number}} [pago]
 */
export function abrirMenuMensajes(anchor, estudiante, pago = {}) {
  cerrarMenuMensajes();

  import('./services/mensajes.js').then(({ renderMensaje, copiarTexto, copiarMensajeConImagen }) => {
    import('./services/estado.js').then(({ nivelMensaje, nivelesDisponibles, umbralesMora }) => {
      import('./services/pendientes.js').then(({ getAllPendientes }) => {
        // Pendientes virtuales: son el estado real (sabemos qué mes debe
        // y si ya venció), en lugar de calcularlo sólo por días de atraso.
        const u = umbralesMora(state.config);
        const pendientes = getAllPendientes(
          state.estudiantes, state.pagos, new Date(), montoDe,
          { diasAnticipacion: u.diasAnticipacion }
        );
        const pendientesDe = pendientes.filter((p) => p.estudiante_id === estudiante?.id);

        const real = nivelMensaje(estudiante, new Date(), state.config, { pendientes: pendientesDe });
        const niveles = nivelesDisponibles(real);

        if (niveles.length === 0) {
          toast('Este estudiante está becado o no tiene adeudo', 'info');
          return;
        }

      const rect = anchor.getBoundingClientRect();
      const menu = document.createElement('div');
      menu.className = 'msg-menu';
      menu.id = 'msg-menu';

      menu.innerHTML = niveles.map((m) => {
        const tono = TONO[m.tone] || TONO.sky;
        const ic = ICON[ICONO_POR_NIVEL[m.key]] || ICON.chat;
        const esActual = m.key === real;
        return `
          <button type="button" class="msg-menu-item ${esActual ? 'is-current' : ''}" data-nivel="${m.key}">
            <span class="msg-icon ${tono.bg} ${tono.text}">${ic}</span>
            <span class="min-w-0 flex-1">
              <span class="msg-title">${m.label}</span>
              <span class="msg-sub block">${m.sub}</span>
            </span>
            ${esActual ? '<span class="msg-current-dot" aria-label="Nivel actual"></span>' : ''}
          </button>`;
      }).join('') + `
        <div class="msg-menu-footer">
          <label class="msg-toggle" title="Adjuntar la imagen con los datos bancarios">
            <input type="checkbox" id="msg-toggle-clabe" />
            <span class="msg-toggle-track"><span class="msg-toggle-knob"></span></span>
            <span class="msg-toggle-text">
              <span class="msg-toggle-title">Copiar con imagen</span>
              <span class="msg-toggle-sub">Adjunta la CLABE al mensaje</span>
            </span>
          </label>
        </div>`;

      document.body.appendChild(menu);

      posicionarMenu(menu, rect);

      const backdrop = document.createElement('div');
      backdrop.className = 'msg-backdrop';
      backdrop.id = 'msg-backdrop';
      document.body.appendChild(backdrop);

      backdrop.addEventListener('click', cerrarMenuMensajes);
      document.addEventListener('keydown', escCerrar);

      const toggle = menu.querySelector('#msg-toggle-clabe');
      menu.querySelector('.msg-toggle')?.addEventListener('click', (e) => e.stopPropagation());

      menu.querySelectorAll('[data-nivel]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const nivel = btn.dataset.nivel;
          const fakePago = {
            monto: pago.monto ?? montoDe(estudiante),
            nivelForzado: nivel,
          };
          const { text } = renderMensaje(estudiante, fakePago, new Date(), state.config, { pendientes: pendientesDe });
          const label = btn.querySelector('.msg-title').textContent;
          const conImagen = toggle.checked;

          try {
            if (conImagen) {
              const res = await copiarMensajeConImagen(text);
              const nota = res.method === 'image-download'
                ? ' (texto copiado · imagen descargada)'
                : res.method === 'image-only'
                  ? ' (imagen copiada, pega el texto aparte)'
                  : ' + imagen';
              toast(`Mensaje${nota} (${label})`, 'success', 3000);
            } else {
              await copiarTexto(text);
              toast(`Mensaje copiado (${label})`, 'success', 2500);
            }
          } catch (e) {
            console.error(e);
            toast('No se pudo copiar', 'error');
          }
          cerrarMenuMensajes();
        });
      });
      });
    });
  });
}

export function cerrarMenuMensajes() {
  document.getElementById('msg-menu')?.remove();
  document.getElementById('msg-backdrop')?.remove();
  document.removeEventListener('keydown', escCerrar);
}
function escCerrar(e) { if (e.key === 'Escape') cerrarMenuMensajes(); }

/**
 * Coloca el menú flotante junto al botón que lo abrió, sin salirse de la
 * pantalla.
 *
 * @param {HTMLElement} menu
 * @param {DOMRect} rect  rectángulo del botón ancla
 */
function posicionarMenu(menu, rect) {
  const mw = 320, mh = menu.offsetHeight || 200;
  let left = rect.right - mw;
  if (left < 8) left = 8;
  let top = rect.bottom + 8;
  if (top + mh > window.innerHeight - 8) top = Math.max(8, rect.top - mh - 8);
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
}

/**
 * Abre el menú para copiar el mensaje de cobro de una constancia de estudios.
 *
 * Es un cargo aparte de la mensualidad: tiene su propio texto, con su
 * concepto y su monto, y su propia imagen con los datos bancarios.
 *
 * @param {HTMLElement} anchor  botón que abre el menú
 * @param {Object} estudiante
 * @param {{monto?:number}} [opciones]
 */
export function abrirMenuMensajeConstancia(anchor, estudiante, opciones = {}) {
  cerrarMenuMensajes();

  import('./services/mensajes.js').then(({ renderMensajeConstancia, copiarTexto, copiarMensajeConImagen }) => {
    const { text } = renderMensajeConstancia(
      estudiante,
      { monto: opciones.monto ?? 0 },
      state.config
    );

    const rect = anchor.getBoundingClientRect();
    const menu = document.createElement('div');
    menu.className = 'msg-menu';
    menu.id = 'msg-menu';

    menu.innerHTML = `
      <button type="button" class="msg-menu-item" data-constancia="texto">
        <span class="msg-icon bg-[#D5E0EC] text-[#142A47]">${ICON.copy}</span>
        <span class="min-w-0 flex-1">
          <span class="msg-title">Copiar mensaje</span>
          <span class="msg-sub block">Texto con el monto y los datos de pago</span>
        </span>
      </button>
      <button type="button" class="msg-menu-item" data-constancia="imagen">
        <span class="msg-icon bg-[#FBF3E0] text-[#6B4E12]">${ICON.bank}</span>
        <span class="min-w-0 flex-1">
          <span class="msg-title">Copiar con imagen</span>
          <span class="msg-sub block">Adjunta la CLABE al mensaje</span>
        </span>
      </button>`;

    document.body.appendChild(menu);
    posicionarMenu(menu, rect);

    const backdrop = document.createElement('div');
    backdrop.className = 'msg-backdrop';
    backdrop.id = 'msg-backdrop';
    document.body.appendChild(backdrop);

    backdrop.addEventListener('click', cerrarMenuMensajes);
    document.addEventListener('keydown', escCerrar);

    menu.querySelectorAll('[data-constancia]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          if (btn.dataset.constancia === 'imagen') {
            const res = await copiarMensajeConImagen(text);
            const nota = res.method === 'image-download'
              ? ' (texto copiado · imagen descargada)'
              : res.method === 'image-only'
                ? ' (imagen copiada, pega el texto aparte)'
                : ' + imagen';
            toast(`Mensaje de constancia${nota}`, 'success', 3000);
          } else {
            await copiarTexto(text);
            toast('Mensaje de constancia copiado', 'success', 2500);
          }
        } catch (e) {
          console.error(e);
          toast('No se pudo copiar', 'error');
        }
        cerrarMenuMensajes();
      });
    });
  });
}