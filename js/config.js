// js/config.js
// Configuración de la aplicación.
//
// La URL y la anon key son públicas por diseño: van incrustadas en el
// JavaScript del navegador, así que no son un secreto. La seguridad la
// aportan las policies RLS del schema `cobranza`.
//
// Para cambiar de proyecto Supabase, edita SOLO este bloque.

/** Datos del proyecto de Supabase. */
export const PROYECTO = Object.freeze({
  url: 'https://vqnmpuwfkegwpferheid.supabase.co',
  anonKey:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZxbm1wdXdma2Vnd3BmZXJoZWlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc0NzkxNDgsImV4cCI6MjExMzA1NTE0OH0.Eg-Y7FtI3LZUMhJqFOlvHbHAOJfRV4e1_IvmNbJilbU',
});

export const SUPABASE_URL = PROYECTO.url;
export const SUPABASE_ANON_KEY = PROYECTO.anonKey;

/** project_ref del proyecto (lo que se ve en la URL y en el panel). */
export const PROJECT_REF = PROYECTO.url.replace(/^https:\/\//, '').replace(/\.supabase\.co$/, '');

/**
 * Backend alternativo para desarrollo.
 *
 * Ponlo en `true` (o define la variable `?mock=1` en la URL) para apuntar al
 * backend local de `tools/mock-backend.js`, que implementa la misma API sin
 * tocar la base de datos real.
 *
 * En producción déjalo en `false`.
 */
export const MODO_MOCK =
  new URLSearchParams(window.location.search).get('mock') === '1' ||
  localStorage.getItem('iafe_mock') === '1';

export const MOCK_URL = 'http://localhost:8081';

/**
 * Nombres de las tablas en la base de datos.
 *
 * Viven en el schema `public` (que es el que PostgREST expone por defecto)
 * con prefijo `cobranza_` para que sean autoexplicativos en el panel de
 * Supabase y no choquen con otras tablas.
 */
export const TABLAS = Object.freeze({
  niveles:     'cobranza_niveles',
  estudiantes: 'cobranza_estudiantes',
  pagos:       'cobranza_pagos',
  constancias: 'cobranza_constancias',
  notas:       'cobranza_notas',
  config:      'cobranza_config',
});

/** Datos bancarios por defecto (editables desde Configuración). */
export const DEFAULT_BANK_INFO = Object.freeze({
  banco: 'NU',
  titular: 'Areli Peña',
  clabe: '6381 8001 0151 6939 10',
  concepto: 'Nombre del Alumno',
});

/**
 * Costo de la constancia de estudios.
 *
 * Es un cargo aparte de la mensualidad: no compite con ella en la tabla de
 * pagos ni afecta el adeudo del mes. Se puede ajustar desde Configuración
 * (clave `constancia` → `{ "monto": 250 }`).
 */
export const MONTO_CONSTANCIA = 250;

/** Umbrales de mora por defecto (editables desde Configuración). */
export const DEFAULT_MORA = Object.freeze({
  // Días de atraso a partir de los cuales cambia el nivel de la mensagem.
  atrazos: { nivel1: 1, nivel2: 3, nivel3: 5 },
  // Días de anticipación para el recordatorio previo al día de pago.
  diasAnticipacion: 3,
});

/** Niveles de IAFE sugeridos al crear el seed. */
export const DEFAULT_NIVELES = Object.freeze([
  { nombre: 'Secundaria',   monto: 750,  dia_pago: 15, color: '#C9A961' },
  { nombre: 'Bachillerato', monto: 950,  dia_pago: 15, color: '#7C3AED' },
  { nombre: 'Licenciatura',  monto: 1200, dia_pago: 15, color: '#003366' },
]);
