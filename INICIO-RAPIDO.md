# 🚀 Puesta en marcha — IAFE Cobranza

## Estado actual

| Componente | Estado |
|---|---|
| Aplicación (6 vistas, CRUD, mensajes, export) | ✅ Completo y probado |
| Suite de pruebas (75 pruebas) | ✅ En verde |
| Backend local de demostración | ✅ Funcionando |
| Migración SQL en Supabase | ⏳ **Pendiente de aplicar** (ver abajo) |
| Usuario administrador en Supabase Auth | ⏳ **Pendiente de crear** |

---

## Paso 1 — Aplicar la migración SQL

La migración está en **`supabase/cobranza-schema.sql`**.

Cópiala y pégala en el **SQL Editor** de Supabase:

1. Abre https://supabase.com/dashboard
2. Selecciona el proyecto **`wwpzmykgwathjwkcnrio`** (el mismo del sitio `alebrijesteotihuacan.com`)
3. Menú lateral → **SQL Editor** → **New query**
4. Pega el contenido de `supabase/cobranza-schema.sql`
5. Clic en **Run**

> El script es **idempotente**: puedes ejecutarlo varias veces sin romper nada.

### Luego, expone el schema en la API

Ejecuta esta línea (también en el SQL Editor):

```sql
ALTER ROLE authenticator SET pgrst.db_schemas = 'public,cobranza';
```

Y para que el importador desde IAFE funcione, añade `iafe`:

```sql
ALTER ROLE authenticator SET pgrst.db_schemas = 'public,iafe,cobranza';
```

> ⚠️ **No afecta al sitio web** `alebrijesteotihuacan.com`: sólo usa el schema `public`.
>
> Es reversible con:
> ```sql
> ALTER ROLE authenticator RESET pgrst.db_schemas;
> ```

### Verifica que funcionó

```sql
select table_name from information_schema.tables
where table_schema = 'cobranza' order by table_name;
```

Debe listar: `config`, `estudiantes`, `niveles`, `notas`, `pagos`.

---

## Paso 2 — Listo

**No hay login**: la app abre directo al dashboard (un solo usuario).

No hay que crear nada en Supabase Auth.

> ⚠️ Las policies RLS están aplicadas al rol `anon`. Si en el futuro quieres
> añadir login, cambia `to anon` por `to authenticated` en las 5 policies
> de `supabase/cobranza-schema.sql`.

---

## Paso 3 — Probar la app

```bash
npm start
```

Abre `http://localhost:8080` (sin `?mock=1`, para usar Supabase real).

### Cargar datos de ejemplo (opcional)

Abre la consola del navegador (F12) en la app y ejecuta:

```js
await import('./tools/seed.js').then(m => m.seedDemo());
```

Crea 3 niveles, 24 estudiantes y 8 meses de pagos.

---

## Alternativa: modo demostración (sin tocar Supabase)

Si quieres ver la app funcionando **ahora mismo**, sin aplicar la migración:

```bash
node tools/mock-backend.js    # terminal 1
node tools/seed-mock.js       # terminal 2 (datos de ejemplo)
node server.js                # terminal 3
```

Abre `http://localhost:8080/?mock=1`. La app entra directo, sin login.

---

## ⚙️ Nota sobre el MCP de Supabase

El MCP de Supabase configurado en opencode apunta a un proyecto que **no existe**
(`wqbetqxdtbqjpzyheiru`) y su token OAuth expiró el **10/11/2026**. Por eso no
se pudo aplicar la migración automáticamente.

Si quieres arreglarlo:
1. Re-autentica el MCP (login OAuth en el navegador)
2. O cambia `project_ref` en `~/.config/opencode/opencode.json` a
   `wwpzmykgwathjwkcnrio`

Mientras tanto, el paso 1 manual toma **2 minutos**.
