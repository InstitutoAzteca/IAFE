-- ============================================================================
--  IAFE COBRANZA — Plataforma de cobranza de mensualidades
--  Instituto Azteca de Formación Empresarial
--
--  Proyecto: vqnmpuwfkegwpferheid
--  Aplicar en el SQL Editor de Supabase:
--    https://supabase.com/dashboard → proyecto → SQL Editor → New query
--
--  Es IDEMPOTENTE: se puede aplicar varias veces sin romper nada.
--
--  NOTA SOBRE EL SCHEMA
--  Las tablas viven en `public` (el schema que PostgREST expone por defecto)
--  con prefijo `cobranza_`. No se usa un schema aparte porque, en Supabase
--  gestionado, `ALTER ROLE ... SET pgrst.db_schemas` no recarga el cache de
--  PostgREST sin reiniciar el servicio.
-- ============================================================================

-- ────────────────────────────────────────────────────────────────────────────
--  FUNCIÓN: updated_at automático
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
--  TABLA: niveles  (programas con su mensualidad)
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists public.cobranza_niveles (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null unique,
  monto       numeric(10,2) not null default 0 check (monto >= 0),
  dia_pago    integer not null default 15 check (dia_pago between 1 and 31),
  activo      boolean not null default true,
  color       text,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

drop trigger if exists trg_cobranza_niveles_updated_at on public.cobranza_niveles;
create trigger trg_cobranza_niveles_updated_at
  before update on public.cobranza_niveles
  for each row execute function public.cobranza_set_updated_at();

-- ────────────────────────────────────────────────────────────────────────────
--  TABLA: estudiantes
--  Tabla independiente de cualquier portal de IAFE, con link opcional
--  (`iafe_usuario_id`) para poder importarlos desde ahí.
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists public.cobranza_estudiantes (
  id               uuid primary key default gen_random_uuid(),
  nombre           text not null,
  telefono         text,
  email            text,
  nivel_id         uuid references public.cobranza_niveles(id) on delete set null,
  monto_override   numeric(10,2) check (monto_override is null or monto_override >= 0),
  dia_pago         integer check (dia_pago is null or dia_pago between 1 and 31),
  exento           boolean not null default false,
  iafe_usuario_id  uuid,
  matricula        text,
  created_at       timestamptz default now(),
  updated_at       timestamptz default now()
);

-- La columna `activo` se retiró: la plantilla de estudiantes ya no distingue
-- entre activos e inactivos. Se borra para no dejar datos que la app ignora.
alter table public.cobranza_estudiantes drop column if exists activo;

drop trigger if exists trg_cobranza_estudiantes_updated_at on public.cobranza_estudiantes;
create trigger trg_cobranza_estudiantes_updated_at
  before update on public.cobranza_estudiantes
  for each row execute function public.cobranza_set_updated_at();

-- ────────────────────────────────────────────────────────────────────────────
--  TABLA: pagos  (uno por estudiante y mes)
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists public.cobranza_pagos (
  id             uuid primary key default gen_random_uuid(),
  estudiante_id  uuid not null references public.cobranza_estudiantes(id) on delete cascade,
  anio           integer not null,
  mes            integer not null check (mes between 1 and 12),
  monto          numeric(10,2) not null check (monto >= 0),
  estado         text not null default 'pendiente' check (estado in ('pendiente','pagado')),
  fecha_pago     date,
  metodo         text check (metodo is null or metodo in ('transferencia','efectivo','otro')),
  referencia     text,
  notas          text,
  created_at     timestamptz default now(),
  updated_at     timestamptz default now(),
  constraint uq_cobranza_pago_estudiante_mes unique (estudiante_id, anio, mes)
);

drop trigger if exists trg_cobranza_pagos_updated_at on public.cobranza_pagos;
create trigger trg_cobranza_pagos_updated_at
  before update on public.cobranza_pagos
  for each row execute function public.cobranza_set_updated_at();

-- ────────────────────────────────────────────────────────────────────────────
--  TABLA: constancias  (cargos de constancia de estudios)
--
--  Va aparte de `cobranza_pagos` a propósito:
--   - la mensualidad tiene una clave única por (estudiante, anio, mes); una
--     constancia no compite con ella y se puede cobrar varias veces al año.
--   - `cobranza_pagos` es la fuente de verdad del adeudo: si una constancia
--     viviera ahí, apagaría el pendiente virtual del mes.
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

-- ────────────────────────────────────────────────────────────────────────────
--  TABLA: notas  (una o varias por estudiante)
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists public.cobranza_notas (
  id             uuid primary key default gen_random_uuid(),
  estudiante_id  uuid not null references public.cobranza_estudiantes(id) on delete cascade,
  texto          text not null,
  created_at     timestamptz default now()
);

-- ────────────────────────────────────────────────────────────────────────────
--  TABLA: config  (datos bancarios, reglas de mora)
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists public.cobranza_config (
  clave        text primary key,
  valor        jsonb not null,
  updated_at   timestamptz default now()
);

drop trigger if exists trg_cobranza_config_updated_at on public.cobranza_config;
create trigger trg_cobranza_config_updated_at
  before update on public.cobranza_config
  for each row execute function public.cobranza_set_updated_at();

-- ────────────────────────────────────────────────────────────────────────────
--  ÍNDICES
-- ────────────────────────────────────────────────────────────────────────────
create index if not exists idx_cobranza_estudiantes_nivel   on public.cobranza_estudiantes(nivel_id);
drop index if exists idx_cobranza_estudiantes_activo;
create index if not exists idx_cobranza_estudiantes_iafe    on public.cobranza_estudiantes(iafe_usuario_id);
create index if not exists idx_cobranza_pagos_estudiante    on public.cobranza_pagos(estudiante_id);
create index if not exists idx_cobranza_pagos_periodo       on public.cobranza_pagos(anio desc, mes desc);
create index if not exists idx_cobranza_pagos_estado        on public.cobranza_pagos(estado);
create index if not exists idx_cobranza_constancias_estudiante on public.cobranza_constancias(estudiante_id);
create index if not exists idx_cobranza_notas_estudiante    on public.cobranza_notas(estudiante_id);
create index if not exists idx_cobranza_notas_created       on public.cobranza_notas(created_at desc);

-- ────────────────────────────────────────────────────────────────────────────
--  PERMISOS
--
--  La app es de UN SOLO USUARIO y NO tiene login: entra directo al
--  dashboard. Por eso las policies se aplican al rol `anon` (que es el rol
--  que usa la anon key del navegador) y no a `authenticated`.
--
--  ⚠️ Consecuencia de seguridad: cualquiera que conozca la URL del
--  proyecto y la anon key puede leer y escribir estos datos. Como la
--  anon key va incrustada en el JavaScript del navegador, no es un secreto.
--
--  Para una app con login real: cambia `to anon` por `to authenticated`
--  en las 6 policies y activa Supabase Auth en index.html.
-- ────────────────────────────────────────────────────────────────────────────
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
grant select, insert, update, delete on public.cobranza_constancias to anon, authenticated;

-- ────────────────────────────────────────────────────────────────────────────
--  RLS
-- ────────────────────────────────────────────────────────────────────────────
alter table public.cobranza_niveles     enable row level security;
alter table public.cobranza_estudiantes enable row level security;
alter table public.cobranza_pagos       enable row level security;
alter table public.cobranza_constancias enable row level security;
alter table public.cobranza_notas       enable row level security;
alter table public.cobranza_config      enable row level security;

drop policy if exists "cobranza_niveles_all" on public.cobranza_niveles;
create policy "cobranza_niveles_all" on public.cobranza_niveles
  for all to anon
  using (true) with check (true);

drop policy if exists "cobranza_estudiantes_all" on public.cobranza_estudiantes;
create policy "cobranza_estudiantes_all" on public.cobranza_estudiantes
  for all to anon
  using (true) with check (true);

drop policy if exists "cobranza_pagos_all" on public.cobranza_pagos;
create policy "cobranza_pagos_all" on public.cobranza_pagos
  for all to anon
  using (true) with check (true);

drop policy if exists "cobranza_constancias_all" on public.cobranza_constancias;
create policy "cobranza_constancias_all" on public.cobranza_constancias
  for all to anon
  using (true) with check (true);

drop policy if exists "cobranza_notas_all" on public.cobranza_notas;
create policy "cobranza_notas_all" on public.cobranza_notas
  for all to anon
  using (true) with check (true);

drop policy if exists "cobranza_config_all" on public.cobranza_config;
create policy "cobranza_config_all" on public.cobranza_config
  for all to anon
  using (true) with check (true);

-- ────────────────────────────────────────────────────────────────────────────
--  TABLA OPCIONAL: origen para el importador de estudiantes
--
--  El importador de la app busca `public.iafe_usuarios`. Si este proyecto
--  tiene los estudiantes en otra tabla, ajusta el nombre en
--  `js/services/db.js` (constante TABLA_IAFE).
--
--  create table if not exists public.iafe_usuarios (
--    id uuid primary key default gen_random_uuid(),
--    nombre text not null,
--    apellidos text,
--    email text,
--    telefono text,
--    nivel_academico text,
--    tipo text not null default 'estudiante',
--    activo boolean not null default true
--  );
--  grant select on public.iafe_usuarios to anon;
-- ────────────────────────────────────────────────────────────────────────────

-- ────────────────────────────────────────────────────────────────────────────
--  FIN DE LA MIGRACIÓN
--
--  Nota: el estado de mora (al día / atraso 1 / atraso 3 / no podrá asistir)
--  se calcula en la app (`js/services/estado.js`), no en SQL, porque depende
--  de umbrales configurables por el administrador y de los pagos pendientes
--  virtuales, que no existen como registros en la base.
-- ────────────────────────────────────────────────────────────────────────────
