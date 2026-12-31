// js/views/pagos.js
// Módulo de pagos: tabla con filtros, chips de período, alta/edición y export.

import {
  state, toast, openModal, confirmModal, escapeHTML, ICON,
  montoDe, gradienteAvatar, iniciales, nivelDe, abrirMenuMensajes,
} from '../app.js';
import {
  formatoMXN, formatoFecha, etiquetaMesAnio, etiquetaCorta, periodoActual,
  sumarMeses, nombreMes,
} from '../utils/fechas.js';
import { pagos as dbPagos, mensajeUsuario } from '../services/db.js';
import { estadoRealEstudiante, etiquetaEstadoCobro, umbralesMora } from '../services/estado.js';
import { getAllPendientes } from '../services/pendientes.js';
import { aCSV, aPDF } from '../services/export.js';

// Filtros persistentes del módulo
let _filtro = { estudiante: 'todos', anio: 'todos', mes: 'todos', estado: 'todos' };
let _pagina = 1;
const POR_PAGINA = 50;

export function renderPagos(root) {
  const { anio: anioActual, mes: mesActual } = periodoActual();
  const u = umbralesMora(state.config);

  const pendientes = getAllPendientes(
    state.estudiantes, state.pagos, new Date(), montoDe, { diasAnticipacion: u.diasAnticipacion }
  );

  const enriquecidos = state.pagos.map((p) => {
    const e = state.estudiantes.find((x) => x.id === p.estudiante_id);
    return {
      ...p,
      estudiante: e,
      nombreEstudiante: e?.nombre || '(eliminado)',
      nivelNombre: e ? (nivelDe(e)?.nombre || 'Sin nivel') : '—',
      estadoEstudiante: e
        ? estadoRealEstudiante(e, state.pagos, new Date(), { umbrales: u, pagosPendientes: pendientes })
        : null,
    };
  });

  const filtrados = aplicarFiltro(enriquecidos, _filtro);

  // Paginación
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  if (_pagina > totalPaginas) _pagina = totalPaginas;
  const visibles = filtrados.slice((_pagina - 1) * POR_PAGINA, _pagina * POR_PAGINA);

  const anios = [...new Set(state.pagos.map((p) => Number(p.anio)))].sort((a, b) => b - a);
  if (!anios.includes(anioActual)) anios.unshift(anioActual);

  root.innerHTML = `
    <section class="flex flex-col gap-6">

      <header class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="section-eyebrow">Mensualidades</p>
          <h1 class="section-title">Pagos</h1>
        </div>
        <button type="button" class="btn btn-primary" id="btn-nuevo-pago">
          ${ICON.plus}<span>Nuevo pago</span>
        </button>
      </header>

      <!-- Filtros -->
      <div class="card card-pad">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label class="label" for="f-estudiante">Estudiante</label>
            <select class="select" id="f-estudiante">
              <option value="todos">Todos</option>
              ${[...state.estudiantes].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-MX'))
                .map((e) => `<option value="${escapeHTML(e.id)}" ${_filtro.estudiante === e.id ? 'selected' : ''}>${escapeHTML(e.nombre)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="label" for="f-anio">Año</label>
            <select class="select" id="f-anio">
              <option value="todos">Todos</option>
              ${anios.map((a) => `<option value="${a}" ${String(_filtro.anio) === String(a) ? 'selected' : ''}>${a}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="label" for="f-mes">Mes</label>
            <select class="select" id="f-mes">
              <option value="todos">Todos</option>
              ${Array.from({ length: 12 }, (_, i) => i + 1).map((m) =>
                `<option value="${m}" ${String(_filtro.mes) === String(m) ? 'selected' : ''}>${nombreMes(m)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="label" for="f-estado-pago">Estado</label>
            <select class="select" id="f-estado-pago">
              <option value="todos">Todos</option>
              <option value="pagado" ${_filtro.estado === 'pagado' ? 'selected' : ''}>Pagados</option>
              <option value="pendiente" ${_filtro.estado === 'pendiente' ? 'selected' : ''}>Pendientes</option>
            </select>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 mt-3 pt-3 border-t border-zinc-200">
          <button type="button" class="btn btn-secondary btn-sm" id="f-limpiar">Limpiar filtros</button>
          <div class="flex items-center gap-2">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-export-csv">${ICON.download} CSV</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-export-pdf">${ICON.download} PDF</button>
          </div>
        </div>
      </div>

      <!-- Tabla -->
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Estudiante</th>
              <th class="hidden md:table-cell">Nivel</th>
              <th>Período</th>
              <th>Monto</th>
              <th>Estado</th>
              <th class="hidden lg:table-cell">Pagado</th>
              <th class="text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${visibles.length === 0
              ? `<tr><td colspan="7">
                   <div class="empty-state">
                     <span class="empty-state-icon">${ICON.cash}</span>
                     <span class="empty-state-title">${state.pagos.length === 0 ? 'Sin pagos registrados' : 'Sin resultados'}</span>
                     <span class="empty-state-text">${state.pagos.length === 0
                       ? 'Registra el primer pago para comenzar a llevar el control.'
                       : 'Prueba con otros filtros.'}</span>
                   </div>
                 </td></tr>`
              : visibles.map(filaPago).join('')}
          </tbody>
        </table>
      </div>

      ${totalPaginas > 1 ? `
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-xs text-ink-500">
            Mostrando ${( _pagina - 1 ) * POR_PAGINA + 1}–${Math.min(_pagina * POR_PAGINA, filtrados.length)}
            de ${filtrados.length} pagos
          </p>
          <div class="flex items-center gap-1.5">
            <button type="button" class="btn btn-secondary btn-sm" data-pagina-prev ${_pagina === 1 ? 'disabled' : ''}>Anterior</button>
            <span class="text-xs tabular px-2">${_pagina} / ${totalPaginas}</span>
            <button type="button" class="btn btn-secondary btn-sm" data-pagina-next ${_pagina === totalPaginas ? 'disabled' : ''}>Siguiente</button>
          </div>
        </div>` : ''}

      <p class="text-xs text-ink-400">
        ${filtrados.length} de ${state.pagos.length} pagos ·
        recaudado: <strong>${escapeHTML(formatoMXN(filtrados.filter((p) => p.estado === 'pagado').reduce((a, p) => a + Number(p.monto || 0), 0)))}</strong>
      </p>

    </section>`;

  // ---- Eventos ----
  const ref = root;

  ref.querySelector('#btn-nuevo-pago')?.addEventListener('click', () => openPaymentForm());

  ref.querySelector('#f-estudiante')?.addEventListener('change', (e) => { _filtro.estudiante = e.target.value; _pagina = 1; renderPagos(ref); });
  ref.querySelector('#f-anio')?.addEventListener('change', (e) => { _filtro.anio = e.target.value; _pagina = 1; renderPagos(ref); });
  ref.querySelector('#f-mes')?.addEventListener('change', (e) => { _filtro.mes = e.target.value; _pagina = 1; renderPagos(ref); });
  ref.querySelector('#f-estado-pago')?.addEventListener('change', (e) => { _filtro.estado = e.target.value; _pagina = 1; renderPagos(ref); });

  ref.querySelector('#f-limpiar')?.addEventListener('click', () => {
    _filtro = { estudiante: 'todos', anio: 'todos', mes: 'todos', estado: 'todos' };
    _pagina = 1;
    renderPagos(ref);
  });

  ref.querySelector('[data-pagina-prev]')?.addEventListener('click', () => {
    if (_pagina > 1) { _pagina--; renderPagos(ref); }
  });
  ref.querySelector('[data-pagina-next]')?.addEventListener('click', () => {
    if (_pagina < totalPaginas) { _pagina++; renderPagos(ref); }
  });

  ref.querySelector('#btn-export-csv')?.addEventListener('click', () => exportar(filtrados, 'csv'));
  ref.querySelector('#btn-export-pdf')?.addEventListener('click', () => exportar(filtrados, 'pdf'));

  ref.querySelectorAll('[data-marcar-pagado]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const p = state.pagos.find((x) => x.id === btn.dataset.marcarPagado);
      if (!p) return;
      try {
        await dbPagos.update(p.id, {
          estado: 'pagado',
          fecha_pago: new Date().toISOString().slice(0, 10),
        });
        toast('Pago registrado', 'success');
      } catch (e) {
        toast(mensajeUsuario(e, 'No se pudo registrar el pago'), 'error');
      }
    });
  });

  ref.querySelectorAll('[data-copiar-msg]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      const p = state.pagos.find((x) => x.id === btn.dataset.copiarMsg);
      const e = state.estudiantes.find((x) => x.id === p?.estudiante_id);
      if (e) abrirMenuMensajes(ev.currentTarget, e, { monto: p.monto });
    });
  });

  ref.querySelectorAll('[data-editar-pago]').forEach((btn) => {
    btn.addEventListener('click', () => openPaymentForm(btn.dataset.editarPago));
  });

  ref.querySelectorAll('[data-borrar-pago]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ok = await confirmModal({
        title: '¿Eliminar pago?',
        message: 'Se eliminará el registro de este pago.',
        confirmText: 'Eliminar',
        danger: true,
      });
      if (!ok) return;
      try {
        await dbPagos.remove(btn.dataset.borrarPago);
        toast('Pago eliminado', 'info');
      } catch (e) {
        toast(mensajeUsuario(e, 'No se pudo eliminar el pago'), 'error');
      }
    });
  });
}

// ============================================================================
//  FILTRO + FILA
// ============================================================================

function aplicarFiltro(lista, filtro) {
  return lista
    .filter((p) => {
      if (filtro.estudiante !== 'todos' && p.estudiante_id !== filtro.estudiante) return false;
      if (filtro.anio !== 'todos' && Number(p.anio) !== Number(filtro.anio)) return false;
      if (filtro.mes !== 'todos' && Number(p.mes) !== Number(filtro.mes)) return false;
      if (filtro.estado !== 'todos' && p.estado !== filtro.estado) return false;
      return true;
    })
    .sort((a, b) =>
      (Number(b.anio) - Number(a.anio)) ||
      (Number(b.mes) - Number(a.mes)) ||
      a.nombreEstudiante.localeCompare(b.nombreEstudiante, 'es-MX')
    );
}

function filaPago(p) {
  const pagado = p.estado === 'pagado';
  const e = p.estudiante;

  return `
    <tr>
      <td>
        <div class="flex items-center gap-2.5 min-w-0">
          ${e ? `<span class="avatar size-sm" style="${gradienteAvatar(e)}" aria-hidden="true">${escapeHTML(iniciales(p.nombreEstudiante))}</span>` : ''}
          <div class="min-w-0">
            <div class="font-semibold text-sm truncate">${escapeHTML(p.nombreEstudiante)}</div>
            ${!e ? `<div class="text-[11px] text-ink-400">Estudiante eliminado</div>` : ''}
          </div>
        </div>
      </td>
      <td class="hidden md:table-cell text-xs text-ink-500">${escapeHTML(p.nivelNombre)}</td>
      <td class="text-xs font-medium whitespace-nowrap">${escapeHTML(etiquetaMesAnio(p.anio, p.mes))}</td>
      <td class="tabular font-semibold whitespace-nowrap">${escapeHTML(formatoMXN(p.monto))}</td>
      <td>
        <span class="status">
          <span class="status-dot ${pagado ? 'dot-success' : 'dot-warning'}"></span>
          <span class="text-xs">${pagado ? 'Pagado' : 'Pendiente'}</span>
        </span>
        ${!pagado && p.estadoEstudiante && p.estadoEstudiante.nivel !== 'al_dia'
          ? `<div class="text-[11px] text-ink-400 mt-0.5">${escapeHTML(etiquetaEstadoCobro(p.estadoEstudiante.nivel))}</div>`
          : ''}
      </td>
      <td class="hidden lg:table-cell text-xs text-ink-500 whitespace-nowrap">
        ${pagado ? escapeHTML(formatoFecha(p.fecha_pago)) : '—'}
        ${p.referencia ? `<div class="text-[11px] text-ink-400">Ref. ${escapeHTML(p.referencia)}</div>` : ''}
      </td>
      <td>
        <div class="flex items-center justify-end gap-0.5">
          ${!pagado ? `
            <button type="button" class="icon-btn" data-marcar-pagado="${escapeHTML(p.id)}" title="Marcar como pagado" aria-label="Marcar como pagado">
              ${ICON.check}
            </button>
            <button type="button" class="icon-btn" data-copiar-msg="${escapeHTML(p.id)}" title="Copiar mensaje de cobro" aria-label="Copiar mensaje de cobro">
              ${ICON.chat}
            </button>` : ''}
          <button type="button" class="icon-btn" data-editar-pago="${escapeHTML(p.id)}" title="Editar" aria-label="Editar">
            ${ICON.edit}
          </button>
          <button type="button" class="icon-btn icon-btn-danger" data-borrar-pago="${escapeHTML(p.id)}" title="Eliminar" aria-label="Eliminar">
            ${ICON.trash}
          </button>
        </div>
      </td>
    </tr>`;
}

// ============================================================================
//  EXPORTACIÓN
// ============================================================================

function exportar(filtrados, formato) {
  if (filtrados.length === 0) {
    toast('No hay datos para exportar', 'info');
    return;
  }

  const columnas = ['Estudiante', 'Nivel', 'Año', 'Mes', 'Monto', 'Estado', 'Fecha de pago', 'Referencia'];
  const filas = filtrados.map((p) => [
    p.nombreEstudiante,
    p.nivelNombre,
    p.anio,
    nombreMes(p.mes),
    Number(p.monto || 0),
    p.estado === 'pagado' ? 'Pagado' : 'Pendiente',
    p.fecha_pago || '',
    p.referencia || '',
  ]);

  const sello = new Date().toISOString().slice(0, 10);

  if (formato === 'csv') {
    aCSV(
      filtrados.map((p) => ({
        Estudiante: p.nombreEstudiante,
        Nivel: p.nivelNombre,
        Año: p.anio,
        Mes: nombreMes(p.mes),
        Monto: Number(p.monto || 0),
        Estado: p.estado === 'pagado' ? 'Pagado' : 'Pendiente',
        'Fecha de pago': p.fecha_pago || '',
        Referencia: p.referencia || '',
      })),
      `pagos-iafe-${sello}.csv`,
      columnas
    );
  } else {
    aPDF({
      title: 'Pagos - IAFE',
      subtitle: `Generado: ${new Date().toLocaleString('es-MX')}`,
      columns: columnas,
      rows: filas,
      filename: `pagos-iafe-${sello}.pdf`,
      headStyles: { fillColor: [0, 51, 102], textColor: 255, fontStyle: 'bold' },
    });
  }
  toast(`Exportado a ${formato.toUpperCase()}`, 'success');
}

// ============================================================================
//  FORMULARIO DE PAGO
// ============================================================================

export function openPaymentForm(pagoId = null, estudianteIdPre = null) {
  const editando = Boolean(pagoId);
  const pago = editando ? state.pagos.find((x) => x.id === pagoId) : null;
  const { anio: anioActual, mes: mesActual } = periodoActual();

  const candidatos = state.estudiantes
    .filter((e) => !e.exento)          // los becados no generan cobros
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-MX'));

  const datos = {
    estudiante_id: pago?.estudiante_id || estudianteIdPre || '',
    anio: pago?.anio ?? anioActual,
    mes: pago?.mes ?? mesActual,
    monto: pago?.monto ?? null,
    fecha_pago: pago?.fecha_pago ?? '',
    metodo: pago?.metodo || 'transferencia',
    referencia: pago?.referencia || '',
    notas: pago?.notas || '',
    estado: pago?.estado || 'pendiente',
  };

  const modal = openModal({
    title: editando ? 'Editar pago' : 'Registrar pago',
    subtitle: editando ? `Pago de ${pago?.mes ? etiquetaMesAnio(pago.anio, pago.mes) : ''}` : 'Registra el pago de una mensualidad.',
    size: 'lg',
    body: `
      <form class="form-stack" id="form-pago" novalidate>

        <!-- Estudiante -->
        <div class="form-section">
          <div class="form-section-head">
            <span class="step-num">1</span>
            <span class="form-section-title">Estudiante</span>
          </div>
          <input type="hidden" id="p-estudiante" value="${escapeHTML(datos.estudiante_id)}" />
          <button type="button" class="estudiante-selector ${datos.estudiante_id ? 'is-selected' : ''}" id="p-picker">
            <span class="estudiante-selector-body" id="p-picker-body">${HTMLpickerVacio()}</span>
            <span class="es-change">Cambiar</span>
          </button>
          <div id="p-lista" hidden>
            <input class="input mb-2" type="search" id="p-buscar" placeholder="Buscar estudiante…" />
            <div class="estudiante-lista" id="p-lista-items"></div>
          </div>
          <p id="p-estudiante-error" class="form-error" hidden>Selecciona un estudiante.</p>
        </div>

        <!-- Período -->
        <div class="form-section">
          <div class="form-section-head">
            <span class="step-num">2</span>
            <span class="form-section-title">Período</span>
          </div>
          <div class="form-grid">
            <div>
              <label class="label" for="p-anio">Año</label>
              <select class="select" id="p-anio">
                ${Array.from({ length: 4 }, (_, i) => anioActual + 1 - i).map((a) =>
                  `<option value="${a}" ${datos.anio === a ? 'selected' : ''}>${a}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="label" for="p-mes">Mes</label>
              <select class="select" id="p-mes">
                ${Array.from({ length: 12 }, (_, i) => i + 1).map((m) =>
                  `<option value="${m}" ${datos.mes === m ? 'selected' : ''}>${nombreMes(m)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="period-chips" id="p-chips"></div>
        </div>

        <!-- Monto -->
        <div class="form-section">
          <div class="form-section-head">
            <span class="step-num">3</span>
            <span class="form-section-title">Monto y pago</span>
          </div>
          <div class="form-grid">
            <div>
              <label class="label" for="p-monto">Monto *</label>
              <div class="amount-field">
                <span class="amount-prefix">$</span>
                <input class="amount-input" type="number" id="p-monto" min="0" step="1" value="${datos.monto ?? ''}" required />
              </div>
            </div>
            <div>
              <label class="label" for="p-metodo">Método</label>
              <select class="select" id="p-metodo">
                <option value="transferencia" ${datos.metodo === 'transferencia' ? 'selected' : ''}>Transferencia</option>
                <option value="efectivo" ${datos.metodo === 'efectivo' ? 'selected' : ''}>Efectivo</option>
                <option value="otro" ${datos.metodo === 'otro' ? 'selected' : ''}>Otro</option>
              </select>
            </div>
            <div>
              <label class="label" for="p-fecha">Fecha de pago</label>
              <input class="input" type="date" id="p-fecha" value="${escapeHTML(datos.fecha_pago || '')}" />
            </div>
            <div>
              <label class="label" for="p-referencia">Referencia</label>
              <input class="input" type="text" id="p-referencia" value="${escapeHTML(datos.referencia)}" placeholder="Nº de operación" maxlength="60" />
            </div>
            <div class="form-grid-full">
              <label class="label" for="p-notas">Notas</label>
              <textarea class="textarea" id="p-notas" placeholder="Opcional" maxlength="500">${escapeHTML(datos.notas)}</textarea>
            </div>
          </div>
        </div>

        <div class="payment-summary" id="p-resumen"></div>

        <p id="p-error" class="form-error" hidden></p>
      </form>`,
    footer: `
      <button type="button" class="btn btn-secondary" data-close>Cancelar</button>
      <button type="button" class="btn btn-primary" id="btn-guardar-pago">${editando ? 'Guardar cambios' : 'Registrar pago'}</button>`,
  });

  const panel = modal.panel;
  if (!panel) return;

  const err = panel.querySelector('#p-error');
  let estudianteSeleccionado = datos.estudiante_id;

  // ---- Selector de estudiante ----
  const pintarPicker = () => {
    const cuerpo = panel.querySelector('#p-picker-body');
    const e = state.estudiantes.find((x) => x.id === estudianteSeleccionado);
    if (!e) {
      cuerpo.innerHTML = HTMLpickerVacio();
      panel.querySelector('#p-picker').classList.remove('is-selected');
      return;
    }
    panel.querySelector('#p-picker').classList.add('is-selected');
    cuerpo.innerHTML = `
      <span class="avatar size-sm" style="${gradienteAvatar(e)}" aria-hidden="true">${escapeHTML(iniciales(e.nombre))}</span>
      <span class="min-w-0">
        <span class="es-name block truncate">${escapeHTML(e.nombre)}</span>
        <span class="es-meta">${escapeHTML(nivelDe(e)?.nombre || 'Sin nivel')} · ${escapeHTML(formatoMXN(montoDe(e)))}</span>
      </span>`;
  };

  const pintarLista = (filtro = '') => {
    const cont = panel.querySelector('#p-lista-items');
    const q = filtro.toLowerCase().trim();
    const filtrados = candidatos.filter((e) => !q || e.nombre.toLowerCase().includes(q));
    if (filtrados.length === 0) {
      cont.innerHTML = `<div class="estudiante-lista-vacia">No se encontraron estudiantes.</div>`;
      return;
    }
    cont.innerHTML = filtrados.map((e) => `
      <button type="button" class="estudiante-lista-item ${e.id === estudianteSeleccionado ? 'is-selected' : ''}" data-pick="${escapeHTML(e.id)}">
        <span class="avatar size-sm" style="${gradienteAvatar(e)}" aria-hidden="true">${escapeHTML(iniciales(e.nombre))}</span>
        <span class="min-w-0 flex-1">
          <span class="eli-name block truncate">${escapeHTML(e.nombre)}</span>
          <span class="eli-meta">${escapeHTML(nivelDe(e)?.nombre || 'Sin nivel')}</span>
        </span>
        <span class="eli-monto">${escapeHTML(formatoMXN(montoDe(e)))}</span>
      </button>`).join('');

    cont.querySelectorAll('[data-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        estudianteSeleccionado = b.dataset.pick;
        pintarPicker();
        panel.querySelector('#p-lista').hidden = true;
        panel.querySelector('#p-estudiante-error').hidden = true;
        autocompletarMonto();
        actualizarResumen();
      });
    });
  };

  panel.querySelector('#p-picker')?.addEventListener('click', () => {
    const lista = panel.querySelector('#p-lista');
    lista.hidden = !lista.hidden;
    if (!lista.hidden) {
      pintarLista(panel.querySelector('#p-buscar').value);
      panel.querySelector('#p-buscar').focus();
    }
  });

  panel.querySelector('#p-buscar')?.addEventListener('input', (e) => pintarLista(e.target.value));

  /** Autocompleta el monto con el del nivel (si el campo está vacío). */
  const autocompletarMonto = () => {
    const montoInput = panel.querySelector('#p-monto');
    if (montoInput.value) return;
    const e = state.estudiantes.find((x) => x.id === estudianteSeleccionado);
    if (e) montoInput.value = montoDe(e);
  };

  // ---- Chips de período ----
  const pintarChips = () => {
    const cont = panel.querySelector('#p-chips');
    const aSel = Number(panel.querySelector('#p-anio').value);
    const mSel = Number(panel.querySelector('#p-mes').value);

    const chips = [];
    for (let i = -3; i <= 2; i++) {
      const p = sumarMeses(aSel, mSel, i);
      const key = `${p.anio}-${p.mes}`;
      const yaPagado = state.pagos.some(
        (x) => x.estudiante_id === estudianteSeleccionado &&
               Number(x.anio) === p.anio && Number(x.mes) === p.mes && x.estado === 'pagado'
      );
      const esActual = p.anio === anioActual && p.mes === mesActual;
      const sel = p.anio === aSel && p.mes === mSel;
      chips.push(`
        <button type="button" class="period-chip ${sel ? 'is-selected' : ''} ${yaPagado ? 'is-paid' : ''}"
                data-periodo="${key}" ${yaPagado ? 'disabled' : ''}>
          ${esActual ? 'Este mes' : escapeHTML(etiquetaCorta(p.anio, p.mes))}
          ${yaPagado ? '✓' : ''}
        </button>`);
    }
    cont.innerHTML = chips.join('');

    cont.querySelectorAll('[data-periodo]').forEach((b) => {
      b.addEventListener('click', () => {
        const [a, m] = b.dataset.periodo.split('-').map(Number);
        panel.querySelector('#p-anio').value = String(a);
        panel.querySelector('#p-mes').value = String(m);
        pintarChips();
      });
    });
  };

  panel.querySelector('#p-anio')?.addEventListener('change', pintarChips);
  panel.querySelector('#p-mes')?.addEventListener('change', pintarChips);

  // ---- Resumen ----
  const actualizarResumen = () => {
    const cont = panel.querySelector('#p-resumen');
    const a = Number(panel.querySelector('#p-anio').value);
    const m = Number(panel.querySelector('#p-mes').value);
    const monto = Number(panel.querySelector('#p-monto').value || 0);
    const fecha = panel.querySelector('#p-fecha').value;
    const pagado = fecha ? 'Pagado' : 'Pendiente';

    cont.innerHTML = `
      <div class="summary-row">
        <span class="summary-label">Estudiante</span>
        <span class="summary-value">${escapeHTML(state.estudiantes.find((x) => x.id === estudianteSeleccionado)?.nombre || '—')}</span>
      </div>
      <div class="summary-row">
        <span class="summary-label">Período</span>
        <span class="summary-value">${escapeHTML(etiquetaMesAnio(a, m))}</span>
      </div>
      <div class="summary-row">
        <span class="summary-label">Monto</span>
        <span class="summary-value">${escapeHTML(formatoMXN(monto))}</span>
      </div>
      <div class="summary-row">
        <span class="summary-label">Estado</span>
        <span class="summary-value">${escapeHTML(pagado)}</span>
      </div>`;
  };

  panel.querySelectorAll('#p-monto, #p-fecha').forEach((el) => {
    el.addEventListener('input', actualizarResumen);
    el.addEventListener('change', actualizarResumen);
  });

  pintarPicker();
  pintarChips();
  // Si el estudiante venía preseleccionado (por ejemplo, desde el drawer),
  // autocompletamos su monto.
  autocompletarMonto();
  actualizarResumen();

  // ---- Guardar ----
  panel.querySelector('#btn-guardar-pago')?.addEventListener('click', async () => {
    err.hidden = true;

    if (!estudianteSeleccionado) {
      panel.querySelector('#p-estudiante-error').hidden = false;
      err.textContent = 'Selecciona un estudiante.';
      err.hidden = false;
      return;
    }

    const monto = Number(panel.querySelector('#p-monto').value);
    if (!Number.isFinite(monto) || monto < 0) {
      err.textContent = 'El monto debe ser un número válido.';
      err.hidden = false;
      return;
    }

    const fechaPago = panel.querySelector('#p-fecha').value || null;

    const payload = {
      estudiante_id: estudianteSeleccionado,
      anio: Number(panel.querySelector('#p-anio').value),
      mes: Number(panel.querySelector('#p-mes').value),
      monto,
      estado: fechaPago ? 'pagado' : 'pendiente',
      fecha_pago: fechaPago,
      metodo: panel.querySelector('#p-metodo').value || null,
      referencia: panel.querySelector('#p-referencia').value.trim() || null,
      notas: panel.querySelector('#p-notas').value.trim() || null,
    };

    const btn = panel.querySelector('#btn-guardar-pago');
    btn.disabled = true;
    const texto = btn.textContent;
    btn.innerHTML = '<span class="btn-spinner"></span> Guardando…';

    try {
      if (editando) {
        await dbPagos.update(pago.id, payload);
        toast('Pago actualizado', 'success');
      } else {
        await dbPagos.add(payload);
        toast('Pago registrado', 'success');
      }
      modal.close();
    } catch (ex) {
      // El detalle técnico (duplicate key…) viene en `ex.detalle`; a la
      // interfaz sólo llega un mensaje en español.
      const duplicado = /duplicate key|already exists|23505/i.test(ex.detalle || '');
      err.textContent = duplicado
        ? 'Este estudiante ya tiene un pago registrado para ese período. Edítalo en lugar de crear otro.'
        : mensajeUsuario(ex, 'No se pudo guardar el pago.');
      err.hidden = false;
      btn.disabled = false;
      btn.textContent = texto;
    }
  });
}

function HTMLpickerVacio() {
  return `
    <span class="avatar size-sm" style="--avatar-color:#D1D5DB;" aria-hidden="true">?</span>
    <span class="min-w-0">
      <span class="es-name block">Selecciona un estudiante</span>
      <span class="es-meta">Toca aquí para ver la lista</span>
    </span>`;
}
