# 🚀 Puesta en marcha — IAFE Cobranza

## Estado actual

| Componente | Estado |
|---|---|
| Aplicación (6 vistas, CRUD, mensajes, constancias, export) | ✅ Completo y probado |
| Suite de pruebas (143 pruebas locales) | ✅ En verde |
| Proyecto Supabase `vqnmpuwfkegwpferheid` | ✅ Migración aplicada |
| Tablas `public.cobranza_*` (5) | ✅ Con índices, RLS, policies y permisos |
| Tabla `public.cobranza_constancias` | ⏳ **Pendiente** (ver abajo) |
| Datos de ejemplo (3 niveles, 24 estudiantes, 176 pagos) | ✅ Cargados |
| GitHub Pages | ✅ Publicado |
| Tabla `iafe_usuarios` (origen del importador) | ⚠️ No existe en este proyecto |

---

## ⚠️ Paso pendiente: activar el módulo de constancias

La app ya tiene el módulo de constancias de estudios (cobra $250 MXN desde la
ficha de cada estudiante, con su mensaje de pago). Para que funcione hace
falta una tabla nueva en la base de datos.

En el **SQL Editor** de Supabase, pega y ejecuta:

```
supabase/migrations/2026-01-constancias.sql
```

Eso crea `cobranza_constancias` y retira la columna `activo` de los
estudiantes (la opción "Estudiante Activo" ya no existe en la app).

> Mientras no lo apliques, **el resto de la app sigue funcionando con
> normalidad**: la tabla de constancias es opcional y la app avisa por
> consola si falta.

---

## Cómo usarlo

### La app

**https://institutoazteca.github.io/IAFE/**

Sin login: abre directo al dashboard.

### En local

```bash
npm install
npm start          # servidor en :8080
```

Abre `http://localhost:8080`.

Si quieres trabajar sin tocar la base real:

```bash
node tools/mock-backend.js   # terminal 1 — backend simulado en :8081
node tools/seed-mock.js      # terminal 2 — datos de ejemplo
npm start                    # terminal 3
```

Y abre `http://localhost:8080/?mock=1`.

---

## Para verificar los cambios

```bash
npm test                       # 139 pruebas (API, lógica, UI, flujo, tooltips)
node tools/test-real.js        # 14 pruebas contra la BD real de Supabase
node tools/test-produccion.js  # verifica el sitio desplegado
npm run screenshots            # capturas en screenshots/
```

> Si el puerto 8080 está ocupado, arranca el servidor en otro puerto y avisa
> a las pruebas: `node server.js 8090` y `APP_URL=http://localhost:8090 npm test`.

---

## Cambiar de proyecto Supabase

Todo está centralizado en **`js/config.js`**:

```js
export const PROYECTO = Object.freeze({
  url: 'https://vqnmpuwfkegwpferheid.supabase.co',
  anonKey: '...',
});

export const TABLAS = Object.freeze({
  niveles:     'cobranza_niveles',
  estudiantes: 'cobranza_estudiantes',
  pagos:       'cobranza_pagos',
  constancias: 'cobranza_constancias',
  notas:       'cobranza_notas',
  config:      'cobranza_config',
});
```

Después de cambiar el proyecto, aplica `supabase/cobranza-schema.sql` en su
SQL Editor.

---

## Sobre el importador de estudiantes de IAFE

El importador (Configuración → Importar desde IAFE) busca la tabla
`public.iafe_usuarios`, que **no existe en este proyecto**.

Si quieres usarlo:

1. Crea la tabla (SQL incluido como comentario en `supabase/cobranza-schema.sql`):

```sql
create table if not exists public.iafe_usuarios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  apellidos text,
  email text,
  telefono text,
  nivel_academico text,
  tipo text not null default 'estudiante',
  activo boolean not null default true
);
grant select on public.iafe_usuarios to anon;
```

2. Si tus estudiantes están en otra tabla, cambia la constante `TABLA_IAFE`
   en `js/services/db.js`.

Mientras tanto, la app funciona con los estudiantes que cargues
directamente en la vista de Estudiantes.

---

## Notas técnicas

### Las tablas están en `public`, no en un schema propio

En Supabase gestionado, `ALTER ROLE ... SET pgrst.db_schemas` no recarga el
cache de PostgREST sin reiniciar el servicio, y el `NOTIFY pgrst, 'reload
config'` no lo logra desde SQL. Como `public` ya está expuesto, las tablas
funcionan de inmediato.

El prefijo `cobranza_` las hace autoexplicativas en el panel.

### Sin login

La app es de un solo usuario. Las policies RLS aplican al rol `anon`, así que
cualquiera con la URL y la anon key puede leer y escribir los datos (la anon
key va incrustada en el JavaScript del navegador).

Para añadir login: cambia `to anon` por `to authenticated` en las 6 policies
y activa Supabase Auth en `index.html`.

### Publicación en GitHub Pages

Se publica desde la rama `gh-pages` (método legacy), porque la API de Pages
del repositorio está deshabilitada y `actions/configure-pages` no puede
habilitarla sin permisos de administrador.

```bash
git checkout gh-pages
git rm -r --cached .github
git add -A && git commit -m "build: actualizar publicación"
git push origin gh-pages
git checkout main
```

> El remoto debe usar el usuario con permiso de escritura:
> `https://InstitutoAzteca@github.com/InstitutoAzteca/IAFE.git`
