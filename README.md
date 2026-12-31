# IAFE Cobranza

> Plataforma de gestión de estudiantes y cobranza de mensualidades para el
> **Instituto Azteca de Formación Empresarial (IAFE)**.
>
> Construido en **Vanilla JS + Tailwind CSS + Supabase (PostgreSQL)**, sin build step.

🔗 **Demo en producción**: [institutoazteca.github.io/IAFE](https://institutoazteca.github.io/IAFE/)

---

## ⚠️ Estado de la base de datos

| Componente | Estado |
|---|---|
| Proyecto Supabase `vqnmpuwfkegwpferheid` | ✅ Migración aplicada |
| Tablas `public.cobranza_*` (5) | ✅ Creadas con índices, RLS y policies |
| Tabla `public.cobranza_constancias` | ⏳ **Pendiente**: aplica `supabase/migrations/2026-01-constancias.sql` |
| Permisos `GRANT` al rol `anon` | ✅ Aplicados |
| Datos de ejemplo (3 niveles, 24 estudiantes, 176 pagos) | ✅ Cargados |
| Tabla `iafe_usuarios` (origen del importador) | ⚠️ No existe en este proyecto |

> **Para usar el módulo de constancias** tienes que aplicar la migración
> `supabase/migrations/2026-01-constancias.sql` en el SQL Editor de Supabase
> (crea la tabla `cobranza_constancias` y retira la columna `activo` de los
> estudiantes). Mientras no lo hagas, el resto de la app sigue funcionando:
> la tabla de constancias es opcional.

Las tablas viven en el **schema `public`** (no en uno propio) porque en Supabase
gestionado `ALTER ROLE ... SET pgrst.db_schemas` no recarga el cache de
PostgREST sin reiniciar el servicio. Con `public` funciona al instante.

> El importador de estudiantes de IAFE busca `public.iafe_usuarios`. Si en este
> proyecto los estudiantes viven en otra tabla, ajusta la constante
> `TABLA_IAFE` en `js/services/db.js`.

---

## ✨ Características

- 📊 **Dashboard** con KPIs del período, distribución de estudiantes y cobranza por nivel.
- 👥 **Estudiantes**: alta, edición, baja, búsqueda y filtros por nivel / día de pago / estado.
- 💰 **Pagos mensuales**: registro con método, referencia y notas; tabla con filtros y exportación.
- 📜 **Constancia de estudios**: cargo aparte de la mensualidad ($250 MXN), con su propio
  mensaje de pago (texto o texto + imagen CLABE) y su historial por estudiante.
- 📈 **Estadísticas**: tendencia mensual, evolución del % cobrado, desglose por nivel e histórico.
- 📨 **Mensajes de cobro** con 5 niveles escalonados, copia de texto y de texto + imagen CLABE.
- 🗂️ **Niveles** (programas) configurables: nombre, mensualidad, día de pago y color.
- 🏦 **Datos bancarios** editables, que se incrustan en los mensajes.
- 🔗 **Importador desde IAFE** (`iafe.usuarios`) con deduplicación.
- 📤 **Exportación** a CSV y PDF (jsPDF + AutoTable).
- 📱 **Responsive** y accesible (navegación por teclado, foco atrapado en modales).
- 🇲🇽 Todo el texto en **español de México** (`lang="es-MX"`), sin mensajes crudos de la base de datos.

---

## 🧰 Stack

| Capa | Tecnología |
|---|---|
| UI | HTML + Tailwind CSS (CDN) + CSS propio (design system IAFE) |
| JS | Vanilla ES Modules (sin build step) |
| DB | Supabase · PostgreSQL · schema `cobranza` con RLS |
| Auth | Supabase Auth (email + contraseña) |
| PDF | jsPDF + jsPDF-AutoTable |
| Deploy | GitHub Pages (opcional) |

---

## 🚀 Setup local

Hay **dos modos** de ejecución.

### Modo normal (Supabase real)

```bash
node server.js          # servidor estático en :8080
```

Abre `http://localhost:8080`.

> ⚠️ La app usa módulos ES servidos por CDN, así que **debes abrirla desde un
> servidor** (no con doble clic en `index.html`).

### Modo demostración (sin base de datos)

Si todavía no has aplicado la migración SQL, puedes probar toda la app contra un
backend local que simula la API de Supabase:

```bash
node tools/mock-backend.js   # backend en :8081
node tools/seed-mock.js      # datos de ejemplo (3 niveles, 24 estudiantes, 8 meses)
node server.js               # servidor en :8080
```

Abre **`http://localhost:8080/?mock=1`**. La app entra directo, sin login.

Los datos del modo demo se guardan en `tools/.mock-data.json`.

### Comandos

| Comando | Qué hace |
|---|---|
| `npm start` | Servidor estático (:8080) |
| `npm run mock` | Backend local simulado (:8081) |
| `npm run seed:mock` | Siembra datos de ejemplo en el backend local |
| `npm run test:api` | 33 pruebas de la API (CRUD, constraints, KPIs) |
| `npm run test:ui` | 25 pruebas de interfaz con Playwright |
| `npm test` | Todas las pruebas |
| `npm run screenshots` | Capturas de pantalla en `screenshots/` |

---

## 🧪 Pruebas

El proyecto trae una suite completa que corre en el navegador real (Playwright)
y contra la API:

| Suite | Qué verifica | Total |
|---|---|---|
| `test:checks` | Sintaxis de los 14 módulos + imports + imports muertos + coherencia SQL↔app | 14 + checks |
| `test:api` | CRUD de las 6 tablas, constraints, cascadas, filtros, KPIs | 42 |
| `test:logica` | Fechas, días de mora, estados, pendientes virtuales, clasificación | 31 |
| `test:ui` | Las 6 vistas, modales, drawer, constancias, errores en español, responsive | 43 |
| `test:flujo` | Crear → pagar → editar → eliminar (con escritura real) | 13 |
| `test:tooltip` | Los 4 tipos de tooltip de gráficas | 10–11 |
| `test:real` | La app contra la BD real de Supabase (lectura y escritura) | 14 |
| `test:error` | La pantalla de error de conexión y su diagnóstico (simulado) | 9 |
| `test:produccion` | El sitio desplegado en GitHub Pages | 11 |

> Las pruebas de UI y de API usan el backend local (`:8081`). Si el puerto 8080
> está ocupado, arranca el servidor en otro: `node server.js 8090` y define
> `APP_URL=http://localhost:8090`.

```bash
npm run mock        # en una terminal
npm run seed:mock   # datos de ejemplo
npm test            # en otra terminal
```

> Las pruebas de UI asumen el backend local (`:8081`). Para correrlas contra
> Supabase real, cambia `APP` en `tools/test-ui.js` a la URL sin `?mock=1`.

### Capturas de pantalla

```bash
npm run screenshots   # → screenshots/
```

---

## 🔥 Configuración de Supabase

### 1. Aplicar la migración

En el **SQL Editor** del proyecto `vqnmpuwfkegwpferheid`, pega y ejecuta:

```
supabase/cobranza-schema.sql
```

Crea 6 tablas (`cobranza_niveles`, `cobranza_estudiantes`, `cobranza_pagos`,
`cobranza_constancias`, `cobranza_notas`, `cobranza_config`) en el schema
`public`, con índices, triggers de `updated_at`, RLS, las policies y los
`GRANT` al rol `anon`.

Si el proyecto **ya tenía** las 5 tablas instaladas, aplica además el delta:

```
supabase/migrations/2026-01-constancias.sql
```

Crea `cobranza_constancias` y retira la columna `activo` de los estudiantes
(la opción "Estudiante Activo" ya no existe en la app).

> **¿Por qué `public` y no un schema propio?** En Supabase gestionado,
> `ALTER ROLE ... SET pgrst.db_schemas` no recarga el cache de PostgREST sin
> reiniciar el servicio. Como `public` ya está expuesto, las tablas funcionan
> de inmediato.

> **¿Por qué el prefijo `cobranza_`?** Para que las tablas sean
> autoexplicativas en el panel y no choquen con otras tablas del proyecto.

### 2. Sin login

La app es de **un solo usuario** y no tiene autenticación: se abre directo al
dashboard. No hay nada que crear en Supabase Auth.

> ⚠️ **Consecuencia de seguridad**: las policies RLS están aplicadas al rol
> `anon`, así que cualquiera que conozca la URL del proyecto y la anon key
> puede leer y escribir estos datos (la anon key va incrustada en el
> JavaScript del navegador, no es un secreto).
>
> Si algún día quieres añadir login, cambia `to anon` por `to authenticated`
> en las 6 policies y activa Supabase Auth en `index.html`.

### 3. Cambiar de proyecto

Todo está centralizado en `js/config.js`:

```js
export const PROYECTO = Object.freeze({
  url: 'https://vqnmpuwfkegwpferheid.supabase.co',
  anonKey: '...',
});
```

Cambia esos dos valores y los nombres de tabla en `TABLAS` (si el nuevo
proyecto usa otro esquema).

---

## 🌱 Datos de ejemplo

Con la app abierta, en la **consola del navegador** (F12):

```js
await import('./tools/seed.js').then(m => m.seedDemo());
```

Crea 3 niveles, 24 estudiantes y 8 meses de pagos para que las gráficas tengan
datos desde el primer arranque.

Para limpiar todo (⚠️ irreversible):

```js
await import('./tools/seed.js').then(m => m.resetAll());
```

---

## 🔗 Importar estudiantes desde IAFE

**Configuración → Importar estudiantes desde IAFE.**

Lee `iafe.usuarios` (donde `tipo = 'estudiante'`), infiere el nivel académico y
crea los registros en `public.cobranza_estudiantes` con `iafe_usuario_id` para no
duplicar en futuras importaciones.

> Este importador requiere que el schema `iafe` también esté expuesto:
> ```sql
> ALTER ROLE authenticator SET pgrst.db_schemas = 'public,iafe,cobranza';
> ```
> Si no lo expones, la app te muestra el SQL exacto que debes ejecutar.

---

## 📁 Estructura

```
.
├── index.html                # Shell + router hash (sin login)
├── assets/
│   ├── logo-iafe.png
│   └── DatosDePago_IAFE.jpeg  # Imagen de datos de pago
├── css/
│   ├── tokens.css            # Design system (paleta IAFE)
│   └── components.css        # Componentes
├── js/
│   ├── app.js                # Entry: router, state, toast, modal, drawer
│   ├── config.js             # URL, anon key, valores por defecto
│   ├── services/
│   │   ├── db.js             # CRUD + importador IAFE
│   │   ├── estado.js         # Clasificador de mora
│   │   ├── pendientes.js     # Pagos pendientes virtuales
│   │   ├── mensajes.js       # Plantillas + portapapeles
│   │   └── export.js         # CSV + PDF
│   ├── utils/
│   │   └── fechas.js         # Mensualidad, días de mora, formatos
│   └── views/
│       ├── dashboard.js
│       ├── estudiantes.js
│       ├── pagos.js
│       ├── estadisticas.js
│       ├── niveles.js
│       └── configuracion.js
├── tools/
│   ├── seed.js              # Seed (desde la consola del navegador)
│   ├── seed-mock.js         # Seed del backend local (desde Node)
│   ├── mock-backend.js      # Backend local que simula la API de Supabase
│   ├── test-e2e.js          # Pruebas de la API
│   ├── test-ui.js           # Pruebas de interfaz (Playwright)
│   └── screenshots.js       # Capturas de pantalla
├── supabase/
│   ├── cobranza-schema.sql     # Migración (schema completo)
│   └── migrations/
│       └── 2026-01-constancias.sql  # Delta: constancias + retiro de `activo`
```

---

## 🗄️ Modelo de datos

### `public.cobranza_niveles`
```js
{ nombre, monto, dia_pago, activo, color }
```

### `public.cobranza_estudiantes`
```js
{
  nombre, telefono, matricula,
  nivel_id,           // → niveles.id
  monto_override,    // null = usa el monto del nivel
  dia_pago,          // null = usa el día del nivel
  exento,            // becado: no genera cobros
  iafe_usuario_id,   // link opcional a iafe.usuarios.id
}
```
> Ya no existe la columna `activo`: toda la plantilla se cobra.
>
> La columna `email` se sigue guardando (el importador de IAFE la trae), pero
> **no se muestra** ni se edita en la app: no aparece en el formulario ni en
> la ficha del estudiante.

### `public.cobranza_pagos`
```js
{
  estudiante_id, anio, mes, monto,
  estado,            // 'pagado' | 'pendiente'
  fecha_pago, metodo, referencia, notas
}
```
> Constraint `unique (estudiante_id, anio, mes)`: no se puede duplicar el pago
> de un estudiante en el mismo mes.

### `public.cobranza_constancias`
```js
{
  estudiante_id,     // → estudiantes.id (cascade)
  monto,             // 250 MXN por defecto (configurable)
  estado,            // 'pagado' | 'pendiente'
  fecha_pago, metodo, referencia, notas
}
```
> Va aparte de `cobranza_pagos` a propósito: la mensualidad tiene clave única
> por (estudiante, anio, mes) y sus registros son la fuente de verdad del
> adeudo. Una constancia se puede cobrar varias veces al año y nunca debe
> apagar el pendiente virtual de un mes.

### `public.cobranza_notas`
```js
{ estudiante_id, texto }
```

### `public.cobranza_config`
```js
{ clave, valor }   // claves: 'banco', 'mora', 'constancia'
```

---

## 📅 Reglas de negocio

### Mora (umbrales configurables)
| Días de atraso | Estado interno | Color del lomo | Aviso al estudiante |
|---|---|---|---|
| 0 | al día | verde | Recordatorio |
| 1–2 | atraso 1 | ámbar | Recordatorio / atraso 1 día |
| 3–4 | atraso 3 | ámbar | Atraso 3 días |
| 5+ | no podrá asistir | rojo | No podrá asistir |

> En la ficha y en el perfil el estado se resume a **Adeudo** o **Sin
> Adeudos**: la severidad se conserva en el color del lomo, en el tooltip y
> en el tono del mensaje de WhatsApp.

### Pendientes virtuales
Los pendientes **nunca se escriben en la base**: se calculan en cada render a
partir del día de pago del estudiante.

- `diasAnticipacion` (por defecto 3) días antes del día de pago aparece el recordatorio.
- Si el mes vence sin pago, el pendiente persiste como adeudo.
- Al registrar el pago real (`estado = 'pagado'`), el pendiente virtual desaparece.

### Exentos
Los estudiantes `exento` (becados) no generan cobros, no aparecen en los
adeudos y no se les puede registrar un pago.

### Constancia de estudios
Es un **cargo aparte de la mensualidad**:

- Costo por defecto: **$250 MXN** (Configuración → Constancia de estudios).
- Se cobra desde la ficha del estudiante: *Cobrar constancia* (registra el
  cargo) o *Copiar mensaje* (manda el WhatsApp con el monto y los datos
  bancarios).
- No cambia el adeudo del mes ni los KPIs de cobranza.

---

## 🔐 Seguridad

- Todas las tablas tienen **RLS activado**.
- **No hay login**: la app es de un solo usuario y entra directo.
  Las policies aplican al rol `anon`, que es el que usa la anon key del
  navegador.
- ⚠️ Esto significa que **cualquiera que conozca la URL del proyecto y la
  anon key puede leer y escribir los datos**. La anon key va incrustada en
  el JavaScript del navegador, así que no es un secreto.
- Para una app con login real: cambia `to anon` por `to authenticated` en
  las 6 policies de `supabase/cobranza-schema.sql` y activa Supabase Auth.
- El sitio web `alebrijesteotihuacan.com` no se ve afectado (usa `public`).

---

## ⚙️ Nota técnica: por qué polling y no realtime

Supabase JS v2 **eliminó `.subscribe()`** del builder de PostgREST. El realtime
oficial ahora requiere canales (`postgres_changes`) y que cada tabla esté
añadida a la publicación `supabase_realtime`, lo que implica permisos de
`supabase_admin` que un proyecto personal no suele tener.

Por eso `js/services/db.js` usa **polling cada 5 segundos** combinado con un
**refresco inmediato** tras cada escritura (`refrescar()`). Así:

- La UI responde al instante cuando guardas un pago o editas un estudiante.
- Se mantiene sincronizada si abres la app en dos pestañas.

Si más adelante quieres realtime real, el cambio está aislado en
`suscribir()`: basta con sustituir el polling por un canal de Postgres.

---

## 📤 Exportaciones

Desde **Pagos** puedes exportar a CSV y PDF (se exporta el conjunto filtrado).

| Formato | Archivo |
|---|---|
| CSV | `pagos-iafe-YYYY-MM-DD.csv` |
| PDF | `pagos-iafe-YYYY-MM-DD.pdf` |

---

## 🌍 Deploy en GitHub Pages

El repositorio **https://github.com/InstitutoAzteca/IAFE** publica desde la
rama `gh-pages` (método *legacy*, que no requiere la API de Pages):

```bash
# Actualizar la rama de publicación
git checkout gh-pages
git rm -r --cached .github      # el workflow no debe ir en la rama publicada
git add -A && git commit -m "build: actualizar publicación"
git push origin gh-pages
git checkout main
```

URL pública: **https://institutoazteca.github.io/IAFE/**

> Se usa la rama `gh-pages` porque la API de Pages del repositorio estaba
> deshabilitada y `actions/configure-pages` no puede habilitarla sin
> permisos de administrador.

### ⚠️ Sobre el remoto de git

El remoto debe apuntar con el usuario que tiene permiso de escritura:

```bash
git remote set-url origin "https://InstitutoAzteca@github.com/InstitutoAzteca/IAFE.git"
```

Si se deja como `https://github.com/InstitutoAzteca/IAFE.git`, git intenta
usar el token de otra cuenta y el push falla con *Permission denied* (o se
queda colgado pidiendo credenciales).

### Verificar el sitio desplegado

```bash
node tools/test-produccion.js
```

Comprueba que el sitio responde, que las 6 vistas renderizan, que los assets
se sirven y que no hay errores de JavaScript.

> ⚠️ Esta prueba **falla** hasta que se aplique la migración SQL, porque la
> app no puede leer las tablas del schema `cobranza`.

---

## 📜 Scripts

| Acción | Comando |
|---|---|
| Servidor local | `python -m http.server 8080` |
| Seed | `await import('./tools/seed.js').then(m => m.seedDemo())` |
| Reset | `await import('./tools/seed.js').then(m => m.resetAll())` |

---

## 📝 Licencia

Uso interno del Instituto Azteca de Formación Empresarial.
