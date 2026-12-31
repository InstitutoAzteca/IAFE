// js/views/configuracion.js
// Configuración: datos bancarios, reglas de mora, importador desde IAFE y datos de la app.

import {
  state, toast, escapeHTML, ICON, guardarEnConfig, montoConstancia,
} from '../app.js';
import { datosBancarios, umbralesMora, CLABE_IMAGE_URL } from '../services/mensajes.js';
import { leerEstudiantesIAFE, leerConfig, estudiantes as dbEstudiantes, mensajeUsuario } from '../services/db.js';

export function renderConfiguracion(root) {
  const banco = datosBancarios(state.config);
  const u = umbralesMora(state.config);

  root.innerHTML = `
    <section class="flex flex-col gap-6">

      <header>
        <p class="section-eyebrow">Ajustes</p>
        <h1 class="section-title">Configuración</h1>
        <p class="text-sm text-ink-500 mt-1">Datos bancarios, reglas de mora e integración con IAFE.</p>
      </header>

      <!-- Datos bancarios -->
      <div class="card">
        <div class="card-pad pb-0">
          <p class="section-eyebrow">Cobro</p>
          <h2 class="text-lg font-bold tracking-tight">Datos bancarios</h2>
          <p class="text-xs text-ink-400 mt-1">Se incluyen en los mensajes de cobro que copias para WhatsApp.</p>
        </div>
        <div class="card-pad">
          <form class="form-stack" id="form-banco">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="label" for="b-banco">Banco</label>
                <input class="input" type="text" id="b-banco" value="${escapeHTML(banco.banco)}" maxlength="60" />
              </div>
              <div>
                <label class="label" for="b-titular">Titular</label>
                <input class="input" type="text" id="b-titular" value="${escapeHTML(banco.titular)}" maxlength="80" />
              </div>
              <div class="form-grid-full">
                <label class="label" for="b-clabe">CLABE interbancaria</label>
                <input class="input font-mono" type="text" id="b-clabe" value="${escapeHTML(banco.clabe)}" maxlength="40" />
              </div>
              <div class="form-grid-full">
                <label class="label" for="b-concepto">Concepto</label>
                <input class="input" type="text" id="b-concepto" value="${escapeHTML(banco.concepto)}" maxlength="80" />
              </div>
            </div>
            <div class="flex justify-end">
              <button type="submit" class="btn btn-primary">${ICON.checkCircle} Guardar datos bancarios</button>
            </div>
          </form>

          <div class="mt-5 pt-5 border-t border-zinc-200 flex flex-col sm:flex-row items-start gap-4">
            <div class="shrink-0 w-full sm:w-56 rounded-lg overflow-hidden border border-zinc-200 bg-white">
              <img src="${CLABE_IMAGE_URL}" alt="Datos de transferencia" class="w-full block" />
            </div>
            <div class="text-xs text-ink-500 space-y-1">
              <p class="font-semibold text-ink-700 text-sm">Imagen de datos de pago</p>
              <p>Se adjunta automáticamente cuando copias un mensaje con la opción <em>"Copiar con imagen"</em>.</p>
              <p class="text-ink-400">Archivo: <code class="font-mono">assets/DatosDePago_IAFE.jpeg</code></p>
            </div>
          </div>
        </div>
      </div>

      <!-- Reglas de mora -->
      <div class="card">
        <div class="card-pad pb-0">
          <p class="section-eyebrow">Cobranza</p>
          <h2 class="text-lg font-bold tracking-tight">Reglas de mora</h2>
          <p class="text-xs text-ink-400 mt-1">Define en qué momento cambia el mensaje de recordatorio a los de atraso.</p>
        </div>
        <div class="card-pad">
          <form class="form-stack" id="form-mora">
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="label" for="m-nivel1">Atraso 1 día desde</label>
                <input class="input" type="number" id="m-nivel1" min="1" max="31" value="${u.nivel1}" />
                <p class="form-hint">Mensaje de atraso leve.</p>
              </div>
              <div>
                <label class="label" for="m-nivel2">Atraso 3 días desde</label>
                <input class="input" type="number" id="m-nivel2" min="1" max="31" value="${u.nivel2}" />
                <p class="form-hint">Mensaje de atraso medio.</p>
              </div>
              <div>
                <label class="label" for="m-nivel3">No podrá asistir desde</label>
                <input class="input" type="number" id="m-nivel3" min="1" max="31" value="${u.nivel3}" />
                <p class="form-hint">Aviso de suspensión de actividades.</p>
              </div>
              <div>
                <label class="label" for="m-anticipacion">Recordatorio anticipado</label>
                <input class="input" type="number" id="m-anticipacion" min="0" max="15" value="${u.diasAnticipacion}" />
                <p class="form-hint">Días antes del día de pago.</p>
              </div>
            </div>
            <div class="flex justify-end">
              <button type="submit" class="btn btn-primary">${ICON.checkCircle} Guardar reglas</button>
            </div>
          </form>

          <div class="mt-4 p-4 rounded-lg bg-gray-50 border border-zinc-200">
            <p class="section-eyebrow mb-2">Vista previa de estados</p>
            <div class="flex flex-wrap gap-2 text-xs">
              <span class="status"><span class="status-dot dot-success"></span> Al día</span>
              <span class="status"><span class="status-dot dot-warning"></span> ${u.nivel1}–${u.nivel2 - 1} días de atraso</span>
              <span class="status"><span class="status-dot dot-warning"></span> ${u.nivel2}–${u.nivel3 - 1} días de atraso</span>
              <span class="status"><span class="status-dot dot-danger"></span> ${u.nivel3}+ días de atraso</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Constancia de estudios -->
      <div class="card">
        <div class="card-pad pb-0">
          <p class="section-eyebrow">Trámite</p>
          <h2 class="text-lg font-bold tracking-tight">Constancia de estudios</h2>
          <p class="text-xs text-ink-400 mt-1">Cargo aparte de la mensualidad. Se cobra desde la ficha de cada estudiante.</p>
        </div>
        <div class="card-pad">
          <form class="form-stack" id="form-constancia">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="label" for="k-monto-constancia">Costo de la constancia</label>
                <div class="amount-field">
                  <span class="amount-prefix">$</span>
                  <input class="amount-input" type="number" id="k-monto-constancia" min="0" step="1" value="${montoConstancia()}" />
                </div>
                <p class="form-hint">Es lo que aparece en el mensaje de pago.</p>
              </div>
            </div>
            <div class="flex justify-end">
              <button type="submit" class="btn btn-accent">${ICON.checkCircle} Guardar monto</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Importar desde IAFE -->
      <div class="card">
        <div class="card-pad pb-0">
          <p class="section-eyebrow">Integración</p>
          <h2 class="text-lg font-bold tracking-tight">Importar estudiantes desde IAFE</h2>
          <p class="text-xs text-ink-400 mt-1">Lee los estudiantes registrados en <code class="font-mono">iafe.usuarios</code> y agrégalos a la cobranza.</p>
        </div>
        <div class="card-pad">
          <div class="flex flex-wrap items-center gap-3">
            <button type="button" class="btn btn-primary" id="btn-importar">${ICON.import} Importar desde IAFE</button>
            <button type="button" class="btn btn-secondary" id="btn-recargar-config">Recargar configuración</button>
          </div>
          <div id="import-result" class="mt-4"></div>
        </div>
      </div>

      <!-- Estado de la base de datos -->
      <div class="card">
        <div class="card-pad pb-0">
          <p class="section-eyebrow">Sistema</p>
          <h2 class="text-lg font-bold tracking-tight">Estado de los datos</h2>
        </div>
        <div class="card-pad">
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-4 text-center">
            <div>
              <div class="section-eyebrow">Niveles</div>
              <div class="text-xl font-bold tabular">${state.niveles.length}</div>
            </div>
            <div>
              <div class="section-eyebrow">Estudiantes</div>
              <div class="text-xl font-bold tabular">${state.estudiantes.length}</div>
            </div>
            <div>
              <div class="section-eyebrow">Pagos</div>
              <div class="text-xl font-bold tabular">${state.pagos.length}</div>
            </div>
            <div>
              <div class="section-eyebrow">Constancias</div>
              <div class="text-xl font-bold tabular">${state.constancias.length}</div>
            </div>
            <div>
              <div class="section-eyebrow">Notas</div>
              <div class="text-xl font-bold tabular">${state.notas.length}</div>
            </div>
          </div>
        </div>
      </div>

    </section>`;

  const ref = root;

  // ---- Datos bancarios ----
  ref.querySelector('#form-banco')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await guardarEnConfig('banco', {
        banco: ref.querySelector('#b-banco').value.trim(),
        titular: ref.querySelector('#b-titular').value.trim(),
        clabe: ref.querySelector('#b-clabe').value.trim(),
        concepto: ref.querySelector('#b-concepto').value.trim(),
      });
      toast('Datos bancarios guardados', 'success');
    } catch (ex) {
      toast(mensajeUsuario(ex, 'No se pudieron guardar los datos bancarios'), 'error');
    }
  });

  // ---- Reglas de mora ----
  ref.querySelector('#form-mora')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await guardarEnConfig('mora', {
        atrazos: {
          nivel1: Number(ref.querySelector('#m-nivel1').value),
          nivel2: Number(ref.querySelector('#m-nivel2').value),
          nivel3: Number(ref.querySelector('#m-nivel3').value),
        },
        diasAnticipacion: Number(ref.querySelector('#m-anticipacion').value),
      });
      toast('Reglas de mora guardadas', 'success');
    } catch (ex) {
      toast(mensajeUsuario(ex, 'No se pudieron guardar las reglas de mora'), 'error');
    }
  });

  // ---- Costo de la constancia ----
  ref.querySelector('#form-constancia')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const monto = Number(ref.querySelector('#k-monto-constancia').value);
    if (!Number.isFinite(monto) || monto < 0) {
      toast('El monto debe ser un número válido', 'error');
      return;
    }
    try {
      await guardarEnConfig('constancia', { monto });
      toast('Costo de la constancia guardado', 'success');
    } catch (ex) {
      toast(mensajeUsuario(ex, 'No se pudo guardar el costo de la constancia'), 'error');
    }
  });

  // ---- Importador ----
  ref.querySelector('#btn-importar')?.addEventListener('click', () => abrirImportador(ref));

  ref.querySelector('#btn-recargar-config')?.addEventListener('click', async () => {
    try {
      const cfg = await leerConfig();
      state.config = cfg || {};
      toast('Configuración recargada', 'success');
      renderConfiguracion(ref);
    } catch (ex) {
      toast(mensajeUsuario(ex, 'No se pudo recargar la configuración'), 'error');
    }
  });
}

// ============================================================================
//  IMPORTADOR DESDE IAFE
// ============================================================================

async function abrirImportador(ref) {
  const cont = ref.querySelector('#import-result');
  cont.innerHTML = `
    <div class="flex items-center gap-3 p-4 rounded-lg bg-gray-50 border border-zinc-200">
      <span class="btn-spinner" style="border-color:var(--gray-300); border-top-color:var(--iafe-primary);"></span>
      <span class="text-xs text-ink-600">Buscando estudiantes en IAFE…</span>
    </div>`;

  let remotos;
  try {
    remotos = await leerEstudiantesIAFE();
  } catch (e) {
    // El error trae el SQL exacto que hay que aplicar (si falta la tabla)
    // o el ajuste de schemas (si no está expuesta).
    const sql = e.sql || `ALTER ROLE authenticator
  SET pgrst.db_schemas = 'public,iafe,cobranza';`;
    const titulo = e.sql
      ? 'Falta la tabla de estudiantes de IAFE'
      : 'No se pudo leer IAFE';
    cont.innerHTML = `
      <div class="p-4 rounded-lg border border-l-4" style="border-color:var(--danger); background:var(--danger-light);">
        <p class="text-sm font-semibold text-danger mb-2">${titulo}</p>
        <p class="text-xs text-ink-700 mb-3">${escapeHTML(e.message)}</p>
        <div class="p-3 rounded bg-white border border-zinc-200 overflow-x-auto">
          <p class="text-[11px] font-semibold text-ink-600 mb-1">Aplica esto en el SQL Editor de Supabase:</p>
          <code class="text-[11px] font-mono whitespace-pre">${escapeHTML(sql)}</code>
        </div>
        <p class="text-[11px] text-ink-500 mt-2">Después recarga la página y vuelve a intentar.</p>
      </div>`;
    return;
  }

  if (remotos.length === 0) {
    cont.innerHTML = `
      <div class="p-4 rounded-lg bg-gray-50 border border-zinc-200 text-center">
        <p class="text-sm font-semibold text-ink-700">No hay estudiantes en IAFE</p>
        <p class="text-xs text-ink-400 mt-1">La tabla <code class="font-mono">iafe.usuarios</code> no tiene registros con tipo = 'estudiante'.</p>
      </div>`;
    return;
  }

  // Cruza con los ya existentes por iafe_usuario_id
  const existentes = new Map();
  for (const e of state.estudiantes) {
    if (e.iafe_usuario_id) existentes.set(e.iafe_usuario_id, e);
  }

  const nuevos = remotos.filter((r) => !existentes.has(r.id));
  const repetidos = remotos.filter((r) => existentes.has(r.id));

  // Mapa de nombres de nivel existentes
  const nivelPorNombre = new Map(state.niveles.map((n) => [n.nombre.toLowerCase(), n]));

  cont.innerHTML = `
    <div class="rounded-lg border border-zinc-200 overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-gray-50 border-b border-zinc-200">
        <div class="text-xs">
          <span class="font-semibold text-ink-700">${nuevos.length}</span> nuevos ·
          <span class="font-semibold text-ink-500">${repetidos.length}</span> ya existentes ·
          <span class="text-ink-400">${remotos.length} en total</span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-confirmar-import" ${nuevos.length === 0 ? 'disabled' : ''}>
          ${ICON.import} Importar ${nuevos.length} estudiante${nuevos.length === 1 ? '' : 's'}
        </button>
      </div>
      <div class="max-h-72 overflow-y-auto divide-y divide-zinc-100">
        ${remotos.map((r) => {
          const yaExiste = existentes.has(r.id);
          const nivelObj = nivelPorNombre.get(r.nivel.toLowerCase());
          return `
            <div class="flex items-center gap-3 px-4 py-2.5">
              <span class="status-dot ${yaExiste ? 'dot-neutral' : 'dot-success'}"></span>
              <div class="min-w-0 flex-1">
                <div class="text-xs font-semibold truncate">${escapeHTML(r.nombre)}</div>
                <div class="text-[11px] text-ink-400 truncate">
                  ${escapeHTML(r.email || 'sin correo')}
                  ${r.telefono ? ` · ${escapeHTML(r.telefono)}` : ''}
                </div>
              </div>
              <div class="text-[11px] text-right shrink-0">
                ${yaExiste
                  ? '<span class="text-ink-400">Ya importado</span>'
                  : nivelObj
                    ? `<span class="text-ink-600 font-medium">${escapeHTML(nivelObj.nombre)}</span>`
                    : `<span class="text-warning font-medium">${escapeHTML(r.nivel || 'Nivel desconocido')}</span>`}
              </div>
            </div>`;
        }).join('')}
      </div>
      ${nuevos.some((r) => !nivelPorNombre.get(r.nivel.toLowerCase()))
        ? `<div class="px-4 py-2.5 bg-warning-light text-[11px] text-ink-700 border-t border-zinc-200">
             Los estudiantes sin nivel reconocido se importarán <strong>sin nivel</strong>. Crea sus niveles en la sección
             <a href="#/niveles" class="underline font-semibold">Niveles</a> y asígnalos después.
           </div>`
        : ''}
    </div>`;

  cont.querySelector('#btn-confirmar-import')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    btn.innerHTML = '<span class="btn-spinner"></span> Importando…';

    let ok = 0;
    const fallidos = [];

    for (const r of nuevos) {
      try {
        const nivel = nivelPorNombre.get(r.nivel.toLowerCase());
        await dbEstudiantes.add({
          nombre: r.nombre,
          telefono: r.telefono || null,
          email: r.email || null,
          nivel_id: nivel?.id || null,
          exento: false,
          iafe_usuario_id: r.id,
        });
        ok++;
      } catch (e) {
        fallidos.push(`${r.nombre}: ${mensajeUsuario(e, 'No se pudo importar')}`);
      }
    }

    toast(`${ok} estudiante(s) importados`, ok > 0 ? 'success' : 'error');
    if (fallidos.length > 0) {
      console.warn('[import] Fallos:', fallidos);
    }
    renderConfiguracion(ref);
  });
}
