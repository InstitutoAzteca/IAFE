// js/views/niveles.js
// Administración de niveles (programas) con su mensualidad y día de pago.

import {
  state, toast, openModal, confirmModal, escapeHTML, ICON, colorNivel,
} from '../app.js';
import { formatoMXN } from '../utils/fechas.js';
import { niveles as dbNiveles, mensajeUsuario } from '../services/db.js';

export function renderNiveles(root) {
  const filas = state.niveles.map((n) => ({
    ...n,
    estudiantes: state.estudiantes.filter((e) => e.nivel_id === n.id).length,
  }));

  root.innerHTML = `
    <section class="flex flex-col gap-6">

      <header class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="section-eyebrow">Configuración</p>
          <h1 class="section-title">Niveles</h1>
          <p class="text-sm text-ink-500 mt-1">Gestiona los niveles del instituto y sus mensualidades.</p>
        </div>
        <button type="button" class="btn btn-primary" id="btn-nuevo-nivel">
          ${ICON.plus}<span>Nuevo nivel</span>
        </button>
      </header>

      <div class="card card-pad">
        ${filas.length === 0
          ? `<div class="empty-state">
               <span class="empty-state-icon">${ICON.users}</span>
               <span class="empty-state-title">Aún no hay niveles</span>
               <span class="empty-state-text">Crea el primer nivel (por ejemplo, Bachillerato) para poder asignar estudiantes.</span>
               <button type="button" class="btn btn-primary btn-sm mt-2" id="btn-nuevo-vacio">${ICON.plus} Nuevo nivel</button>
             </div>`
          : `<div class="table-wrap border-0 shadow-none">
               <table class="table">
                 <thead>
                   <tr>
                     <th>Nombre</th>
                     <th>Mensualidad</th>
                     <th class="hidden sm:table-cell">Día de pago</th>
                     <th class="hidden md:table-cell">Estudiantes</th>
                     <th class="text-right">Acciones</th>
                   </tr>
                 </thead>
                 <tbody>
                   ${filas.map((n) => `
                     <tr>
                       <td>
                         <div class="flex items-center gap-2.5">
                           <span class="w-3 h-3 rounded-sm shrink-0" style="background:${escapeHTML(n.color || colorNivel(n))}"></span>
                           <span class="font-semibold text-sm">${escapeHTML(n.nombre)}</span>
                           ${n.activo === false ? '<span class="text-[10px] uppercase tracking-wider text-ink-300 font-semibold">Inactivo</span>' : ''}
                         </div>
                       </td>
                       <td class="tabular font-semibold">${escapeHTML(formatoMXN(n.monto))}</td>
                       <td class="hidden sm:table-cell text-xs text-ink-500">Día ${n.dia_pago}</td>
                       <td class="hidden md:table-cell text-xs text-ink-500">${n.estudiantes}</td>
                       <td>
                         <div class="flex items-center justify-end gap-0.5">
                           <button type="button" class="icon-btn" data-editar-nivel="${escapeHTML(n.id)}" title="Editar" aria-label="Editar">
                             ${ICON.edit}
                           </button>
                           <button type="button" class="icon-btn icon-btn-danger" data-borrar-nivel="${escapeHTML(n.id)}" title="Eliminar" aria-label="Eliminar">
                             ${ICON.trash}
                           </button>
                         </div>
                       </td>
                     </tr>`).join('')}
                 </tbody>
               </table>
             </div>`}
      </div>

    </section>`;

  const ref = root;

  ref.querySelector('#btn-nuevo-nivel')?.addEventListener('click', () => abrirFormularioNivel());
  ref.querySelector('#btn-nuevo-vacio')?.addEventListener('click', () => abrirFormularioNivel());

  ref.querySelectorAll('[data-editar-nivel]').forEach((btn) => {
    btn.addEventListener('click', () => abrirFormularioNivel(btn.dataset.editarNivel));
  });

  ref.querySelectorAll('[data-borrar-nivel]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const n = state.niveles.find((x) => x.id === btn.dataset.borrarNivel);
      if (!n) return;
      const cuantos = state.estudiantes.filter((e) => e.nivel_id === n.id).length;
      const ok = await confirmModal({
        title: '¿Eliminar nivel?',
        message: cuantos > 0
          ? `"${n.nombre}" tiene ${cuantos} estudiante(s) asignados. Al eliminarlo, quedarán sin nivel (y su mensualidad se calculará en $0).`
          : `Se eliminará el nivel "${n.nombre}".`,
        confirmText: 'Eliminar',
        danger: true,
      });
      if (!ok) return;
      try {
        await dbNiveles.remove(n.id);
        toast('Nivel eliminado', 'info');
      } catch (e) {
        toast(mensajeUsuario(e, 'No se pudo eliminar el nivel'), 'error');
      }
    });
  });
}

function abrirFormularioNivel(nivelId = null) {
  const editando = Boolean(nivelId);
  const n = editando ? state.niveles.find((x) => x.id === nivelId) : null;

  const datos = {
    nombre: n?.nombre || '',
    monto: n?.monto ?? '',
    dia_pago: n?.dia_pago ?? 15,
    color: n?.color || colorNivel(n),
    activo: n?.activo ?? true,
  };

  const modal = openModal({
    title: editando ? 'Editar nivel' : 'Nuevo nivel',
    subtitle: editando ? n.nombre : 'Define un nivel académico y su mensualidad.',
    size: 'sm',
    body: `
      <form class="form-stack" id="form-nivel" novalidate>
        <div>
          <label class="label" for="n-nombre">Nombre *</label>
          <input class="input" type="text" id="n-nombre" value="${escapeHTML(datos.nombre)}"
                 placeholder="Bachillerato" maxlength="60" required />
        </div>
        <div class="form-grid">
          <div>
            <label class="label" for="n-monto">Mensualidad *</label>
            <div class="amount-field">
              <span class="amount-prefix">$</span>
              <input class="amount-input" type="number" id="n-monto" min="0" step="1" value="${datos.monto}" required />
            </div>
          </div>
          <div>
            <label class="label" for="n-dia">Día de pago</label>
            <input class="input" type="number" id="n-dia" min="1" max="31" value="${datos.dia_pago}" />
          </div>
        </div>
        <div>
          <label class="label" for="n-color">Color</label>
          <input class="input h-11 p-1" type="color" id="n-color" value="${escapeHTML(datos.color)}" />
        </div>
        <label class="switch-row">
          <span class="switch">
            <input type="checkbox" id="n-activo" ${datos.activo ? 'checked' : ''} />
            <span class="switch-track"><span class="switch-knob"></span></span>
          </span>
          <span>
            <span class="switch-title">Nivel activo</span>
            <span class="switch-sub">Los niveles inactivos no se ofrecen al registrar estudiantes.</span>
          </span>
        </label>
        <p id="n-error" class="form-error" hidden></p>
      </form>`,
    footer: `
      <button type="button" class="btn btn-secondary" data-close>Cancelar</button>
      <button type="button" class="btn btn-primary" id="btn-guardar-nivel">${editando ? 'Guardar cambios' : 'Crear nivel'}</button>`,
  });

  const panel = modal.panel;
  if (!panel) return;
  const err = panel.querySelector('#n-error');

  panel.querySelector('#btn-guardar-nivel')?.addEventListener('click', async () => {
    err.hidden = true;

    const nombre = panel.querySelector('#n-nombre').value.trim();
    const monto = Number(panel.querySelector('#n-monto').value);
    const dia = Number(panel.querySelector('#n-dia').value);

    if (!nombre) {
      err.textContent = 'El nombre es obligatorio.';
      err.hidden = false;
      return;
    }
    if (!Number.isFinite(monto) || monto < 0) {
      err.textContent = 'La mensualidad debe ser un número válido.';
      err.hidden = false;
      return;
    }
    if (!Number.isFinite(dia) || dia < 1 || dia > 31) {
      err.textContent = 'El día de pago debe estar entre 1 y 31.';
      err.hidden = false;
      return;
    }

    const duplicado = state.niveles.find(
      (x) => x.nombre.trim().toLowerCase() === nombre.toLowerCase() && x.id !== (n?.id || '')
    );
    if (duplicado) {
      err.textContent = 'Ya existe un nivel con ese nombre.';
      err.hidden = false;
      return;
    }

    const payload = {
      nombre,
      monto,
      dia_pago: dia,
      color: panel.querySelector('#n-color').value,
      activo: panel.querySelector('#n-activo').checked,
    };

    const btn = panel.querySelector('#btn-guardar-nivel');
    btn.disabled = true;
    btn.innerHTML = '<span class="btn-spinner"></span> Guardando…';

    try {
      if (editando) {
        await dbNiveles.update(n.id, payload);
        toast('Nivel actualizado', 'success');
      } else {
        await dbNiveles.add(payload);
        toast('Nivel creado', 'success');
      }
      modal.close();
    } catch (e) {
      err.textContent = mensajeUsuario(e, 'No se pudo guardar el nivel.');
      err.hidden = false;
      btn.disabled = false;
      btn.textContent = editando ? 'Guardar cambios' : 'Crear nivel';
    }
  });
}
