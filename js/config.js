// js/config.js
// Configuración de la aplicación. La URL y la anon key son públicas por diseño
// (la seguridad la aporta Supabase Auth + las policies RLS del schema `cobranza`).

export const SUPABASE_URL = 'https://wwpzmykgwathjwkcnrio.supabase.co';

export const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind3cHpteWtnd2F0aGp3a2NucmlvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc5NTg2MDAsImV4cCI6MjEwMzUzNDYwMH0.FLEgfUFYpzmMLU6EzAZ2EDGx15Ay4lwkieCz5GyUNkM';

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

/** Nombre del schema de PostgREST donde viven las tablas de cobranza. */
export const SCHEMA = 'cobranza';

/** Datos bancarios por defecto (editables desde Configuración). */
export const DEFAULT_BANK_INFO = Object.freeze({
  banco: 'Banorte',
  titular: 'Haziel Macias',
  clabe: '0725 8001 2420 3994 00',
  concepto: 'Mensualidad',
});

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
  { nombre: 'Bachillerato', monto: 950,  dia_pago: 15, color: '#1E3A5F' },
  { nombre: 'Licenciatura',  monto: 1200, dia_pago: 15, color: '#003366' },
]);
