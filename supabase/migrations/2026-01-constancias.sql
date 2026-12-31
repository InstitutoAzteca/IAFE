-- ============================================================================
--  IAFE COBRANZA — Migración 2026-01
--  Constancia de estudios + retiro de la columna `activo`
--
--  Para qué sirve este archivo:
--    El proyecto de Supabase YA tiene aplicado `cobranza-schema.sql` (la
--    versión anterior). Este delta es lo que tienes que pegar en el
--    SQL Editor para que la app funcione con las constancias:
--
--      https://supabase.com/dashboard → proyecto → SQL Editor → New query
--
--  Qué cambia:
--    1. Nueva tabla `cobranza_constancias` (el cargo de $250 MXN).
--    2. Se borra la columna `cobranza_estudiantes.activo` (ya no existe la
--       opción "Estudiante Activo" en la app). Los estudiantes que estaban
--       marcados como inactivos vuelven a aparecer en la plantilla.
--
--  Es IDEMPOTENTE: se puede aplicar varias veces sin romper nada.
-- ============================================================================

-- ────────────────────────────────────────────────────────────────────────────
--  1. FUNCIÓN: updated_at automático (ya existe; se re-crea por si acaso)
-- ────────────────────────────────────────────────────────────────────────────
create or replace function public.cobranza_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ────────────────────────────────────────────────────────────────────────────
--  2. TABLA: constancias de estudios
--
--  Va aparte de `cobranza_pagos` a propósito:
--    - la mensualidad tiene clave única por (estudiante, anio, mes); una
--      constancia no compite con ella y se puede cobrar varias veces al año.
--    - `cobranza_pagos` es la fuente de verdad del adeudo: si una constancia
--      viviera ahí, apagaría el pendiente virtual del mes.
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists public.cobranza_constancias (
  id             uuid primary key default gen_random_uuid(),
  estudiante_id  uuid not null references public.cobranza_estudiantes(id) on delete cascade,
  monto          numeric(10,2) not null default 250 check (monto >= 0),
  estado         text not null default 'pendiente' check (estado in ('pendiente','pagado')),
  fecha_pago     date,
  metodo         text check (metodo is null or metodo in ('transferencia','efectivo','otro')),
  referencia     text,
  notas          text,
  created_at     timestamptz default now(),
  updated_at     timestamptz default now()
);

drop trigger if exists trg_cobranza_constancias_updated_at on public.cobranza_constancias;
create trigger trg_cobranza_constancias_updated_at
  before update on public.cobranza_constancias
  for each row execute function public.cobranza_set_updated_at();

create index if not exists idx_cobranza_constancias_estudiante
  on public.cobranza_constancias(estudiante_id);

-- Permisos (la app entra sin login: usa el rol `anon`).
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.cobranza_constancias to anon, authenticated;

-- RLS: misma política abierta que las demás tablas de cobranza.
alter table public.cobranza_constancias enable row level security;

drop policy if exists "cobranza_constancias_all" on public.cobranza_constancias;
create policy "cobranza_constancias_all" on public.cobranza_constancias
  for all to anon
  using (true) with check (true);

-- ────────────────────────────────────────────────────────────────────────────
--  3. RETIRO DE LA COLUMNA `activo`
--
--  La app ya no ofrece la opción "Estudiante Activo": no hay forma de
--  reactivarlos, así que dejarlos ocultos sería un callejón sin salida.
--  Al borrar la columna, todos vuelven a la plantilla.
-- ────────────────────────────────────────────────────────────────────────────
drop index if exists idx_cobranza_estudiantes_activo;
alter table public.cobranza_estudiantes drop column if exists activo;

-- ────────────────────────────────────────────────────────────────────────────
--  FIN DE LA MIGRACIÓN
-- ────────────────────────────────────────────────────────────────────────────
