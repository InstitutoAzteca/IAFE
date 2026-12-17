# IAFE Cobranza

> Plataforma de gestión de estudiantes y cobranza de mensualidades para el
> **Instituto Azteca de Formación Empresarial (IAFE)**.
>
> Construido en **Vanilla JS + Tailwind CSS + Supabase (PostgreSQL)**, sin build step.

🔗 **Demo en producción**: [institutoazteca.github.io/IAFE](https://institutoazteca.github.io/IAFE/)

---

## ⚠️ Antes de usar la demo

La app en producción **no muestra datos** hasta que se aplique la migración
SQL (ver [Configuración de Supabase](#-configuración-de-supabase)). Mientras
tanto muestra un mensaje con el SQL exacto que hay que ejecutar.

Lo que falta es **un solo paso manual de 2 minutos**:

```sql
-- 1) Pegar el contenido de supabase/cobranza-schema.sql en el SQL Editor
-- 2) Ejecutar:
ALTER ROLE authenticator SET pgrst.db_schemas = 'public,iafe,cobranza';
```

---

## ✨ Características

- 📊 **Dashboard** con KPIs del período, distribución de estudiantes y cobranza por nivel.
- 👥 **Estudiantes**: alta, edición, baja, búsqueda y filtros por nivel / día de pago / estado.
- 💰 **Pagos mensuales**: registro con método, referencia y notas;atable con filtros y exportación.
- 📈 **Estadísticas**: tendencia mensual, evolución del % cobrado, desglose por nivel y histórico.
- 📨 **Mensajes de cobro** con 5 niveles escalonados, copia de texto y de texto + imagen CLABE.
- 🗂️ **Niveles** (programas) configurables: nombre, mensualidad, día de pago y color.
- 🏦 **Datos bancarios** editables, que se incrustan en los mensajes.
- 🔗 **Importador desde IAFE** (`iafe.usuarios`) con deduplicación.
- 📤 **Exportación** a CSV y PDF (jsPDF + AutoTable).
- 📱 **Responsive** y accesible (navegación por teclado, foco atrapado en modales).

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
| `test:checks` | Sintaxis de los 15 módulos + resolución de imports + coherencia SQL↔app | 15 + imports + SQL |
| `test:api` | CRUD de las 5 tablas, constraint único, cascadas, filtros, KPIs | 33 |
| `test:logica` | Fechas, días de mora, estados, pendientes virtuales, clasificación | 31 |
| `test:ui` | Login, las 6 vistas, modales, drawer, responsive, sin errores JS | 29 |
| `test:flujo` | Crear → pagar → editar → eliminar (con escritura real) | 13 |
| `test:tooltip` | Los 4 tipos de tooltip de gráficas | 10 |

> **Total: 116 pruebas.**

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

En el **SQL Editor** de tu proyecto Supabase, pega y ejecuta el contenido de:

```
supabase/cobranza-schema.sql
```

Crea el schema `cobranza` con 5 tablas (`niveles`, `estudiantes`, `pagos`,
`notas`, `config`), índices, la vista `v_estado_mensual`, RLS y las policies.

### 2. Exponer el schema en la API

Por defecto PostgREST solo expone `public`. Para que la app vea `cobranza`,
ejecuta **una** vez:

```sql
ALTER ROLE authenticator SET pgrst.db_schemas = 'public,cobranza';
```

Es reversible con:

```sql
ALTER ROLE authenticator RESET pgrst.db_schemas;
```

> No afecta al sitio web `alebrijesteotihuacan.com`, que solo usa `public`.

### 3. Sin login

La app es de **un solo usuario** y no tiene autenticación: se abre directo al
dashboard. No hay nada que crear en Supabase Auth.

> ⚠️ **Consecuencia de seguridad**: las policies RLS están aplicadas al rol
> `anon`, así que cualquiera que conozca la URL del proyecto y la anon key
> puede leer y escribir estos datos (la anon key va incrustada en el
> JavaScript del navegador, no es un secreto).
>
> Si algún día quieres añadir login, cambia `to anon` por `to authenticated`
> en las 5 policies y activa Supabase Auth en `index.html`.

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
crea los registros en `cobranza.estudiantes` con `iafe_usuario_id` para no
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
│   └── clabe.png             # Imagen de datos de pago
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
└── supabase/
    └── cobranza-schema.sql  # Migración
```

---

## 🗄️ Modelo de datos

### `cobranza.niveles`
```js
{ nombre, monto, dia_pago, activo, color }
```

### `cobranza.estudiantes`
```js
{
  nombre, telefono, email, matricula,
  nivel_id,           // → niveles.id
  monto_override,    // null = usa el monto del nivel
  dia_pago,          // null = usa el día del nivel
  exento,            // becado: no genera cobros
  iafe_usuario_id,   // link opcional a iafe.usuarios.id
  activo
}
```

### `cobranza.pagos`
```js
{
  estudiante_id, anio, mes, monto,
  estado,            // 'pagado' | 'pendiente'
  fecha_pago, metodo, referencia, notas
}
```
> Constraint `unique (estudiante_id, anio, mes)`: no se puede duplicar el pago
> de un estudiante en el mismo mes.

### `cobranza.notas`
```js
{ estudiante_id, texto }
```

### `cobranza.config`
```js
{ clave, valor }   // claves: 'banco', 'mora'
```

---

## 📅 Reglas de negocio

### Mora (umbrales configurables)
| Días de atraso | Estado | Color |
|---|---|---|
| 0 | Al día | verde |
| 1–2 | Atraso 1 día | ámbar |
| 3–4 | Atraso 3 días | ámbar |
| 5+ | No podrá asistir | rojo |

### Pendientes virtuales
Los pendientes **nunca se escriben en la base**: se calculan en cada render a
partir del día de pago del estudiante.

- `diasAnticipacion` (por defecto 3) días antes del día de pago aparece el recordatorio.
- Si el mes vence sin pago, el pendiente persiste como adeudo.
- Al registrar el pago real (`estado = 'pagado'`), el pendiente virtual desaparece.

### Exentos
Los estudiantes `exento` (becados) no generan cobros, no aparecen en los
adeudos y no se les puede registrar un pago.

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
  las 5 policies de `supabase/cobranza-schema.sql` y activa Supabase Auth.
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
