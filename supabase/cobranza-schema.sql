-- ============================================================================
--  IAFE COBRANZA — Plataforma de cobranza de mensualidades
--  Instituto Azteca de Formación Empresarial
--
--  Aplicar en el SQL Editor de Supabase:
--    https://supabase.com/dashboard → proyecto wwpzmykgwathjwkcnrio → SQL Editor
--
--  Es IDEMPOTENTE: se puede aplicar varias veces sin romper nada.
-- ============================================================================

create schema if not exists cobranza;

-- ────────────────────────────────────────────────────────────────────────────
--  FUNCIÓN: updated_at automático
-- ────────────────────────────────────────────────────────────────────────────
create or replace function cobranza.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ────────────────────────────────────────────────────────────────────────────
--  TABLA: niveles  (programa / nivel académico con precio mensual)
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists cobranza.niveles (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null unique,
  monto       numeric(10,2) not null default 0 check (monto >= 0),
  dia_pago    integer not null default 15 check (dia_pago between 1 and 31),
  activo      boolean not null default true,
  color       text,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

drop trigger if exists trg_niveles_updated_at on cobranza.niveles;
create trigger trg_niveles_updated_at
  before update on cobranza.niveles
  for each row execute function cobranza.set_updated_at();

-- ────────────────────────────────────────────────────────────────────────────
--  TABLA: estudiantes
--  Tabla independiente de iafe.usuarios, con link opcional (iafe_usuario_id).
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists cobranza.estudiantes (
  id               uuid primary key default gen_random_uuid(),
  nombre           text not null,
  telefono         text,
  email            text,
  nivel_id         uuid references cobranza.niveles(id) on delete set null,
  monto_override   numeric(10,2) check (monto_override is null or monto_override >= 0),
  dia_pago         integer check (dia_pago is null or dia_pago between 1 and 31),
  exento           boolean not null default false,
  iafe_usuario_id  uuid,
  matricula        text,
  activo           boolean not null default true,
  created_at       timestamptz default now(),
  updated_at       timestamptz default now()
);

drop trigger if exists trg_estudiantes_updated_at on cobranza.estudiantes;
create trigger trg_estudiantes_updated_at
  before update on cobranza.estudiantes
  for each row execute function cobranza.set_updated_at();

-- ────────────────────────────────────────────────────────────────────────────
--  TABLA: pagos  (uno por estudiante y mes)
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists cobranza.pagos (
  id             uuid primary key default gen_random_uuid(),
  estudiante_id  uuid not null references cobranza.estudiantes(id) on delete cascade,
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
  constraint uq_pago_estudiante_mes unique (estudiante_id, anio, mes)
);

drop trigger if exists trg_pagos_updated_at on cobranza.pagos;
create trigger trg_pagos_updated_at
  before update on cobranza.pagos
  for each row execute function cobranza.set_updated_at();

-- ────────────────────────────────────────────────────────────────────────────
--  TABLA: notas  (una o varias por estudiante)
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists cobranza.notas (
  id             uuid primary key default gen_random_uuid(),
  estudiante_id  uuid not null references cobranza.estudiantes(id) on delete cascade,
  texto          text not null,
  created_at     timestamptz default now()
);

-- ────────────────────────────────────────────────────────────────────────────
--  TABLA: config  (datos bancarios, reglas de mora, textos)
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists cobranza.config (
  clave        text primary key,
  valor        jsonb not null,
  updated_at   timestamptz default now()
);

drop trigger if exists trg_config_updated_at on cobranza.config;
create trigger trg_config_updated_at
  before update on cobranza.config
  for each row execute function cobranza.set_updated_at();

-- ────────────────────────────────────────────────────────────────────────────
--  ÍNDICES
-- ────────────────────────────────────────────────────────────────────────────
create index if not exists idx_estudiantes_nivel   on cobranza.estudiantes(nivel_id);
create index if not exists idx_estudiantes_activo  on cobranza.estudiantes(activo);
create index if not exists idx_estudiantes_iafe    on cobranza.estudiantes(iafe_usuario_id);
create index if not exists idx_pagos_estudiante    on cobranza.pagos(estudiante_id);
create index if not exists idx_pagos_periodo       on cobranza.pagos(anio desc, mes desc);
create index if not exists idx_pagos_estado        on cobranza.pagos(estado);
create index if not exists idx_notas_estudiante    on cobranza.notas(estudiante_id);
create index if not exists idx_notas_created       on cobranza.notas(created_at desc);

-- ────────────────────────────────────────────────────────────────────────────
--  FIN DE LA MIGRACIÓN
--
--  Nota: el estado de mora (al día / atraso 1 / atraso 3 / no podrá asistir)
--  se calcula en la app (`js/services/estado.js`), no en SQL, porque depende
--  de umbrales configurables por el administrador y de los pagos pendientes
--  virtuales, que no existen como registros en la base.
-- ────────────────────────────────────────────────────────────────────────────
-- ────────────────────────────────────────────────────────────────────────────
--  RLS
--
--  La app es de UN SOLO USUARIO y NO tiene login: entra directo al
--  dashboard. Por eso las policies se aplican al rol `anon` (que es el rol
--  que usa la anon key del navegador) y no a `authenticated`.
--
--  ⚠️ Consecuencia de seguridad: cualquiera que conozca la URL del
--  proyecto y la anon key puede leer y escribir estos datos. Como la
--  anon key va incrustada en el JavaScript del navegador, no es un secreto.
--
--  Para una app con login real, cambia `to anon` por `to authenticated` en
--  las 5 policies y activa Supabase Auth en index.html.
-- ────────────────────────────────────────────────────────────────────────────
alter table cobranza.niveles     enable row level security;
alter table cobranza.estudiantes enable row level security;
alter table cobranza.pagos       enable row level security;
alter table cobranza.notas       enable row level security;
alter table cobranza.config      enable row level security;

drop policy if exists "niveles_admin_all" on cobranza.niveles;
create policy "niveles_admin_all" on cobranza.niveles
  for all to anon
  using (true) with check (true);

drop policy if exists "estudiantes_admin_all" on cobranza.estudiantes;
create policy "estudiantes_admin_all" on cobranza.estudiantes
  for all to anon
  using (true) with check (true);

drop policy if exists "pagos_admin_all" on cobranza.pagos;
create policy "pagos_admin_all" on cobranza.pagos
  for all to anon
  using (true) with check (true);

drop policy if exists "notas_admin_all" on cobranza.notas;
create policy "notas_admin_all" on cobranza.notas
  for all to anon
  using (true) with check (true);

drop policy if exists "config_admin_all" on cobranza.config;
create policy "config_admin_all" on cobranza.config
  for all to anon
  using (true) with check (true);

-- Nota: no se abre lectura a `anon`. La app exige sesión (Supabase Auth)
-- antes de cargar cualquier dato, así que no hace falta exponer los niveles
-- a clientes no autenticados.

-- ────────────────────────────────────────────────────────────────────────────
--  EXPOSICIÓN EN POSTGREST
--
--  Si el schema `cobranza` no responde (error PGRST205 "Could not find the
--  table 'public.cobranza.niveles'"), ejecuta esta línea UNA sola vez:
--
--    alter role authenticator set pgrst.db_schemas = 'public,cobranza';
--
--  Es reversible con:
--
--    alter role authenticator reset pgrst.db_schemas;
--
--  No afecta al sitio web (alebrijesteotihuacan.com), que solo usa `public`.
-- ────────────────────────────────────────────────────────────────────────────
