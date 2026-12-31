// js/views/estudiantes.js
// Módulo de estudiantes: grid, filtros, drawer de detalle, notas, historial
// y cobro de constancia de estudios.

import {
  state, toast, openModal, openDrawer, confirmModal, escapeHTML, ICON,
  montoDe, diaPagoDe, iniciales, nivelDe, abrirMenuMensajes,
  abrirMenuMensajeConstancia, montoConstancia,
  notasDe, contarNotas, pagosDe, constanciasDe, urlWhatsApp, colorNivel,
} from '../app.js';
import { formatoMXN, formatoFecha, fechaRelativa, etiquetaMesAnio } from '../utils/fechas.js';
import { estadoRealEstudiante, etiquetaNivel, etiquetaEstadoCobro, etiquetaCondicion, umbralesMora } from '../services/estado.js';
import { getAllPendientes } from '../services/pendientes.js';
import {
  estudiantes as dbEstudiantes, notas as dbNotas,
  constancias as dbConstancias, mensajeUsuario,
} from '../services/db.js';
import { openPaymentForm } from './pagos.js';

// Filtros persistentes del módulo
let _filtro = { busqueda: '', nivel: 'todos', dia: 'todos', estado: 'todos' };

/** Etiquetas del filtro de estado (binario, como en la ficha). */
const ETIQUETA_ESTADO = {
  adeudo: 'Con adeudo',
  sin_adeudo: 'Sin adeudos',
  exento: 'Becados',
};

export function renderEstudiantes(root) {
  const u = umbralesMora(state.config);

  // Pendientes virtuales: determinan si el estudiante debe o no.
  const pendientes = getAllPendientes(
    state.estudiantes, state.pagos, new Date(), montoDe, { diasAnticipacion: u.diasAnticipacion }
  );

  const lista = state.estudiantes.map((e) => ({
    ...e,
    _estado: estadoRealEstudiante(e, state.pagos, new Date(), { umbrales: u, pagosPendientes: pendientes }),
  }));

  const filtrados = aplicarFiltro(lista, _filtro);

  root.innerHTML = `
    <section class="flex flex-col gap-6">

      <header class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="section-eyebrow">Plantilla</p>
          <h1 class="section-title">Estudiantes</h1>
        </div>
        <button type="button" class="btn btn-primary" id="btn-nuevo-estudiante">
          ${ICON.plus}<span>Nuevo estudiante</span>
        </button>
      </header>

      <!-- Filtros -->
      <div class="card card-pad">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="lg:col-span-2">
            <label class="label" for="f-busqueda">Buscar</label>
            <div class="relative">
              <input class="input pr-8" type="search" id="f-busqueda"
                     placeholder="Buscar por nombre, teléfono o matrícula…" value="${escapeHTML(_filtro.busqueda)}" />
            </div>
          </div>
          <div>
            <label class="label" for="f-nivel">Nivel</label>
            <select class="select" id="f-nivel">
              <option value="todos">Todos</option>
              ${state.niveles.map((n) => `<option value="${escapeHTML(n.nombre)}" ${_filtro.nivel === n.nombre ? 'selected' : ''}>${escapeHTML(n.nombre)}</option>`).join('')}
              <option value="sin_nivel" ${_filtro.nivel === 'sin_nivel' ? 'selected' : ''}>Sin nivel</option>
            </select>
          </div>
          <div>
            <label class="label" for="f-dia">Día de pago</label>
            <select class="select" id="f-dia">
              <option value="todos">Todos</option>
              <option value="1-14" ${_filtro.dia === '1-14' ? 'selected' : ''}>1 – 14</option>
              <option value="15-31" ${_filtro.dia === '15-31' ? 'selected' : ''}>15 – 31</option>
            </select>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 mt-3 pt-3 border-t border-zinc-200">
          <div class="flex flex-wrap items-center gap-2" id="chips-activos"></div>
          <div class="flex items-center gap-2">
            <select class="select w-auto" id="f-estado" aria-label="Filtrar por estado">
              <option value="todos">Todos los estados</option>
              <option value="adeudo" ${_filtro.estado === 'adeudo' ? 'selected' : ''}>Con adeudo</option>
              <option value="sin_adeudo" ${_filtro.estado === 'sin_adeudo' ? 'selected' : ''}>Sin adeudos</option>
              <option value="exento" ${_filtro.estado === 'exento' ? 'selected' : ''}>Becados</option>
            </select>
            <button type="button" class="btn btn-secondary btn-sm" id="f-limpiar">Limpiar filtros</button>
          </div>
        </div>
      </div>

      <!-- Contador -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-xs text-ink-500">
          ${filtrados.length === lista.length
            ? `<strong>${lista.length}</strong> estudiantes en plantilla`
            : `Mostrando <strong>${filtrados.length}</strong> de <strong>${lista.length}</strong>`}
          <span class="ml-2 inline-flex items-center gap-2">
            <span class="status"><span class="status-dot dot-success"></span>${lista.filter((e) => e._estado.nivel === 'al_dia').length} sin adeudos</span>
            <span class="status"><span class="status-dot dot-warning"></span>${lista.filter((e) => e._estado.nivel === 'atraso1' || e._estado.nivel === 'atraso3').length} con atraso</span>
            <span class="status"><span class="status-dot dot-danger"></span>${lista.filter((e) => e._estado.nivel === 'no_asistir').length} críticos</span>
          </span>
        </p>
      </div>

      <!-- Grid -->
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4" id="estudiantes-grid">
        ${filtrados.length === 0
          ? `<div class="card card-pad col-span-full">
               <div class="empty-state">
                 <span class="empty-state-icon">${ICON.users}</span>
                 <span class="empty-state-title">${lista.length === 0 ? 'Aún no hay estudiantes' : 'Sin resultados'}</span>
                 <span class="empty-state-text">${lista.length === 0
                   ? 'Da de alta al primer estudiante para comenzar a registrar sus pagos.'
                   : 'Prueba con otros filtros o limpia la búsqueda.'}</span>
                 ${lista.length === 0
                   ? `<button type="button" class="btn btn-primary btn-sm mt-2" id="btn-nuevo-vacio">${ICON.plus} Nuevo estudiante</button>`
                   : `<button type="button" class="btn btn-secondary btn-sm mt-2" id="btn-limpiar-vacio">Limpiar filtros</button>`}
               </div>
             </div>`
          : filtrados.map(tarjetaEstudiante).join('')}
      </div>

    </section>`;

  // ---- Eventos ----
  const ref = root;

  ref.querySelector('#btn-nuevo-estudiante')?.addEventListener('click', () => abrirFormularioEstudiante());
  ref.querySelector('#btn-nuevo-vacio')?.addEventListener('click', () => abrirFormularioEstudiante());
  ref.querySelector('#btn-limpiar-vacio')?.addEventListener('click', () => limpiarFiltros(ref));

  const inputBusqueda = ref.querySelector('#f-busqueda');
  let debounce;
  inputBusqueda?.addEventListener('input', (e) => {
    clearTimeout(debounce);
    const v = e.target.value;
    debounce = setTimeout(() => {
      _filtro.busqueda = v;
      renderEstudiantes(ref);
      // Reposiciona el cursor
      const nuevo = ref.querySelector('#f-busqueda');
      if (nuevo) { nuevo.focus(); nuevo.setSelectionRange(v.length, v.length); }
    }, 220);
  });

  ref.querySelector('#f-nivel')?.addEventListener('change', (e) => { _filtro.nivel = e.target.value; renderEstudiantes(ref); });
  ref.querySelector('#f-dia')?.addEventListener('change', (e) => { _filtro.dia = e.target.value; renderEstudiantes(ref); });
  ref.querySelector('#f-estado')?.addEventListener('change', (e) => { _filtro.estado = e.target.value; renderEstudiantes(ref); });
  ref.querySelector('#f-limpiar')?.addEventListener('click', () => limpiarFiltros(ref));

  // Chips removibles
  ref.querySelectorAll('[data-quitar-filtro]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const clave = btn.dataset.quitarFiltro;
      _filtro[clave] = clave === 'busqueda' ? '' : 'todos';
      renderEstudiantes(ref);
    });
  });

  // Fichas → drawer (clic, Enter o Espacio)
  ref.querySelectorAll('[data-estudiante]').forEach((card) => {
    card.addEventListener('click', () => abrirDrawerEstudiante(card.dataset.estudiante));
    card.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        abrirDrawerEstudiante(card.dataset.estudiante);
      }
    });
  });

  pintarChips(ref);
}

function limpiarFiltros(ref) {
  _filtro = { busqueda: '', nivel: 'todos', dia: 'todos', estado: 'todos' };
  renderEstudiantes(ref);
}

// ============================================================================
//  FILTRO
// ============================================================================

function aplicarFiltro(lista, filtro) {
  const q = filtro.busqueda.toLowerCase().trim();
  return lista
    .filter((e) => {
      if (filtro.nivel === 'sin_nivel') {
        if (e.nivel_id) return false;
      } else if (filtro.nivel !== 'todos') {
        const n = nivelDe(e);
        if (n?.nombre !== filtro.nivel) return false;
      }

      if (filtro.dia !== 'todos') {
        const d = diaPagoDe(e);
        if (filtro.dia === '1-14' && d > 14) return false;
        if (filtro.dia === '15-31' && d < 15) return false;
      }

      if (filtro.estado !== 'todos' && !coincideEstado(e, filtro.estado)) return false;

      if (q) {
        // El correo no se busca: ya no se muestra en la app (sigue en la base).
        const heno = `${e.nombre} ${e.telefono || ''} ${e.matricula || ''}`.toLowerCase();
        if (!heno.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-MX'));
}

/**
 * ¿El estudiante coincide con el filtro de estado?
 *
 * En pantalla el estado es binario (adeudo / sin adeudos); la severidad
 * interna (atraso1, atraso3, no_asistir) se agrupa en "adeudo".
 */
function coincideEstado(e, filtro) {
  switch (filtro) {
    case 'adeudo':
      return ['atraso1', 'atraso3', 'no_asistir'].includes(e._estado.nivel);
    case 'sin_adeudo':
      return e._estado.nivel === 'al_dia';
    case 'exento':
      return e._estado.nivel === 'exento';
    default:
      return true;
  }
}

function pintarChips(ref) {
  const cont = ref.querySelector('#chips-activos');
  if (!cont) return;
  const chips = [];

  if (_filtro.busqueda) {
    const t = _filtro.busqueda.length > 22 ? _filtro.busqueda.slice(0, 21) + '…' : _filtro.busqueda;
    chips.push(chip('“' + escapeHTML(t) + '”', 'busqueda'));
  }
  if (_filtro.nivel !== 'todos') {
    chips.push(chip(escapeHTML(_filtro.nivel === 'sin_nivel' ? 'Sin nivel' : _filtro.nivel), 'nivel'));
  }
  if (_filtro.dia !== 'todos') {
    chips.push(chip(`Día ${_filtro.dia}`, 'dia'));
  }
  if (_filtro.estado !== 'todos') {
    chips.push(chip(escapeHTML(ETIQUETA_ESTADO[_filtro.estado] || _filtro.estado), 'estado'));
  }

  cont.innerHTML = chips.join('');
}

function chip(texto, clave) {
  return `
    <span class="filter-chip">
      ${texto}
      <button type="button" class="filter-chip-x" data-quitar-filtro="${clave}" aria-label="Quitar filtro">×</button>
    </span>`;
}

// ============================================================================
//  FICHA DEL ESTUDIANTE
//
//  La ficha se lee como una hoja de expediente: encabezado con el nivel y el
//  número de registro, la mensualidad como cifra principal y los datos como
//  campos rotulados. El lomo de color dice el estado de un vistazo.
// ============================================================================

function tarjetaEstudiante(e) {
  const nivel = nivelDe(e);
  const estado = e._estado;
  const nNotas = contarNotas(e.id);
  const constancias = constanciasDe(e.id);
  const constancia = constancias[0] || null;

  return `
    <article class="ficha" data-estudiante="${escapeHTML(e.id)}" role="button" tabindex="0"
             aria-label="Ver ficha de ${escapeHTML(e.nombre)}">
      <span class="ficha-spine" data-nivel="${escapeHTML(estado.nivel)}" aria-hidden="true"></span>
      <div class="ficha-body">
        <header class="ficha-cabecera">
          <div class="ficha-ident">
            <span class="ficha-nivel">${escapeHTML(nivel?.nombre || 'Sin nivel')}</span>
            <h3 class="ficha-nombre">${escapeHTML(e.nombre)}</h3>
            ${e.matricula ? `<span class="ficha-expediente">${escapeHTML(e.matricula)}</span>` : ''}
          </div>
          <div class="ficha-cifra">
            <span class="ficha-cifra-label">Mensualidad</span>
            <span class="ficha-cifra-valor">${escapeHTML(formatoMXN(montoDe(e)))}</span>
          </div>
        </header>

        <div class="ficha-campos">
          <div class="ficha-campo">
            <span class="ficha-campo-label">Estado</span>
            <span class="ficha-campo-valor" data-nivel="${escapeHTML(estado.nivel)}"
                  title="${escapeHTML(etiquetaNivel(estado.nivel))}">${escapeHTML(etiquetaEstadoCobro(estado.nivel))}</span>
          </div>
          <div class="ficha-campo">
            <span class="ficha-campo-label">Condición</span>
            <span class="condicion ${e.exento ? 'is-becado' : 'is-no-becado'}">${escapeHTML(etiquetaCondicion(e))}</span>
          </div>
          <div class="ficha-campo">
            <span class="ficha-campo-label">Día de pago</span>
            <span class="ficha-campo-valor">${diaPagoDe(e)}</span>
          </div>
          ${constancia ? `
            <div class="ficha-campo">
              <span class="ficha-campo-label">Constancia</span>
              <span class="ficha-campo-valor" data-nivel="${constancia.estado === 'pagado' ? 'al_dia' : 'atraso1'}">${constancia.estado === 'pagado' ? 'Pagada' : 'Pendiente'}</span>
            </div>` : ''}
          ${nNotas > 0 ? `
            <div class="ficha-campo">
              <span class="ficha-campo-label">Notas</span>
              <span class="ficha-campo-valor">${nNotas}</span>
            </div>` : ''}
        </div>
      </div>
    </article>`;
}

// ============================================================================
//  DRAWER DE DETALLE
// ============================================================================

export function abrirDrawerEstudiante(estudianteId) {
  const e = state.estudiantes.find((x) => x.id === estudianteId);
  if (!e) return;

  const nivel = nivelDe(e);
  const u = umbralesMora(state.config);
  const pendientes = getAllPendientes(
    state.estudiantes, state.pagos, new Date(), montoDe, { diasAnticipacion: u.diasAnticipacion }
  );
  const est = estadoRealEstudiante(e, state.pagos, new Date(), { umbrales: u, pagosPendientes: pendientes });
  const historial = pagosDe(e.id);
  const nNotas = contarNotas(e.id);
  const constancias = constanciasDe(e.id);

  const drawer = openDrawer({
    title: 'Ficha del estudiante',
    body: `
      <div class="perfil">
        <span class="perfil-avatar" style="--nivel-color:${colorNivel(nivel)};" aria-hidden="true">${escapeHTML(iniciales(e.nombre))}</span>
        <div class="perfil-ident">
          <span class="perfil-nivel">${escapeHTML(nivel?.nombre || 'Sin nivel')}</span>
          <h3 class="perfil-nombre">${escapeHTML(e.nombre)}</h3>
          <p class="perfil-meta">${e.matricula ? `Matrícula ${escapeHTML(e.matricula)}` : 'Sin matrícula registrada'}</p>
          <div class="perfil-sellos">
            <span class="sello" data-nivel="${escapeHTML(est.nivel)}" title="${escapeHTML(etiquetaNivel(est.nivel))}">
              ${ICON.sello}<span>${escapeHTML(etiquetaEstadoCobro(est.nivel))}</span>
            </span>
            <span class="condicion ${e.exento ? 'is-becado' : 'is-no-becado'}">${escapeHTML(etiquetaCondicion(e))}</span>
          </div>
        </div>
      </div>

      <div class="perfil-bloque">
        <h4 class="section-eyebrow">Datos del expediente</h4>
        <div class="detail-list">
          ${detalleRow('Mensualidad', formatoMXN(montoDe(e)))}
          ${detalleRow('Día de pago', String(diaPagoDe(e)))}
          ${detalleRow('Nivel', nivel?.nombre || '—')}
          ${e.matricula ? detalleRow('Matrícula', e.matricula) : ''}
          ${detalleRow('Teléfono', e.telefono || '—')}
          ${detalleRow('Condición', e.exento ? 'Becado · exento de cobros' : 'No becado')}
        </div>
      </div>

      <!-- Constancia de estudios -->
      <div class="perfil-bloque">
        <h4 class="section-eyebrow">Constancia de estudios</h4>
        ${bloqueConstancia(constancias)}
      </div>

      <!-- Notas -->
      <div class="perfil-bloque" id="notas-seccion">
        <div class="flex items-center justify-between gap-3 mb-3">
          <h4 class="section-eyebrow mb-0">Notas (${nNotas})</h4>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-agregar-nota">${ICON.plus} Agregar nota</button>
        </div>
        <div id="notas-lista">${HTMLnotas(e.id)}</div>
      </div>

      <!-- Historial -->
      <div class="perfil-bloque">
        <div class="flex items-center justify-between gap-3 mb-2">
          <h4 class="section-eyebrow mb-0">Historial de pagos</h4>
          <span class="text-xs text-ink-400">${historial.length}</span>
        </div>
        ${historial.length === 0
          ? `<div class="notes-empty">Sin pagos registrados.</div>`
          : `<div class="notes-list">${historial.slice(0, 12).map(filaPago).join('')}</div>`}
      </div>`,
    footer: `
      <button type="button" class="btn btn-primary w-full" id="drawer-registrar-pago">${ICON.cash} Registrar pago</button>
      <div class="perfil-acciones">
        <button type="button" class="btn btn-secondary flex-1" id="drawer-editar" title="Editar los datos del estudiante">${ICON.edit} Editar</button>
        <button type="button" class="btn btn-secondary flex-1" id="drawer-copiar-mensaje" title="Copiar el mensaje de cobro de la mensualidad">${ICON.chat} Copiar mensaje</button>
        <button type="button" class="btn btn-secondary flex-1 text-danger" id="drawer-eliminar" title="Eliminar al estudiante">${ICON.trash} Eliminar</button>
      </div>`,
  });

  const panel = drawer.panel;
  if (!panel) return;

  // --- Constancia de estudios ---
  panel.querySelector('#drawer-cobrar-constancia')?.addEventListener('click', () => {
    drawer.close();
    abrirFormularioConstancia(e);
  });

  panel.querySelector('#drawer-copiar-constancia')?.addEventListener('click', (ev) => {
    abrirMenuMensajeConstancia(ev.currentTarget, e, { monto: montoConstancia() });
  });

  // --- Notas ---
  const recargarNotas = () => {
    const cont = panel.querySelector('#notas-lista');
    if (cont) cont.innerHTML = HTMLnotas(e.id);
    const badge = panel.querySelector('#notas-seccion .section-eyebrow');
    if (badge) badge.textContent = `Notas (${contarNotas(e.id)})`;
  };

  panel.querySelector('#btn-agregar-nota')?.addEventListener('click', () => {
    const cont = panel.querySelector('#notas-lista');
    if (!cont) return;
    cont.innerHTML = `
      <form class="notes-add-form" id="form-nota">
        <textarea class="textarea" id="nota-texto" placeholder="Escribe una nota…" maxlength="1000" required></textarea>
        <div class="flex gap-2 justify-end">
          <button type="button" class="btn btn-ghost btn-sm" id="nota-cancelar">Cancelar</button>
          <button type="submit" class="btn btn-primary btn-sm">Guardar nota</button>
        </div>
      </form>`;

    const form = cont.querySelector('#form-nota');
    cont.querySelector('#nota-texto')?.focus();

    cont.querySelector('#nota-cancelar')?.addEventListener('click', recargarNotas);

    form?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const texto = cont.querySelector('#nota-texto').value.trim();
      if (!texto) return;
      try {
        await dbNotas.add(e.id, texto);
        recargarNotas();
        toast('Nota agregada', 'success');
      } catch (err) {
        toast(mensajeUsuario(err, 'No se pudo guardar la nota'), 'error');
      }
    });
  });

  // Borrar nota
  panel.querySelectorAll('[data-borrar-nota]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ok = await confirmModal({
        title: '¿Eliminar nota?',
        message: 'Esta acción no se puede deshacer.',
        confirmText: 'Eliminar',
        danger: true,
      });
      if (!ok) return;
      try {
        await dbNotas.remove(btn.dataset.borrarNota);
        recargarNotas();
        toast('Nota eliminada', 'info');
      } catch (err) {
        toast(mensajeUsuario(err, 'No se pudo eliminar la nota'), 'error');
      }
    });
  });

  // --- Acciones ---
  panel.querySelector('#drawer-registrar-pago')?.addEventListener('click', () => {
    drawer.close();
    openPaymentForm(null, e.id);
  });

  panel.querySelector('#drawer-copiar-mensaje')?.addEventListener('click', (ev) => {
    abrirMenuMensajes(ev.currentTarget, e, { monto: montoDe(e) });
  });

  panel.querySelector('#drawer-editar')?.addEventListener('click', () => {
    drawer.close();
    abrirFormularioEstudiante(e.id);
  });

  panel.querySelector('#drawer-eliminar')?.addEventListener('click', async () => {
    const ok = await confirmModal({
      title: '¿Eliminar estudiante?',
      message: `Se eliminará a ${e.nombre} junto con su historial de pagos, constancias y notas. Esta acción no se puede deshacer.`,
      confirmText: 'Eliminar',
      danger: true,
    });
    if (!ok) return;
    try {
      await dbEstudiantes.remove(e.id);
      drawer.close();
      toast('Estudiante eliminado', 'info');
    } catch (err) {
      toast(mensajeUsuario(err, 'No se pudo eliminar al estudiante'), 'error');
    }
  });

  // Teléfono → WhatsApp
  const tel = panel.querySelector('[data-tel]');
  if (tel) tel.href = urlWhatsApp(e.telefono);
}

/** Estado legible de un cargo de constancia. */
function estadoConstancia(c) {
  if (!c) return 'Sin cobrar';
  return c.estado === 'pagado' ? 'Pagada' : 'Pendiente';
}

/** Bloque de constancia de estudios dentro del perfil. */
function bloqueConstancia(constancias) {
  const monto = montoConstancia();
  const ultima = constancias[0] || null;

  return `
    <div class="constancia" id="constancia-bloque">
      <div class="constancia-top">
        <div>
          <div class="constancia-titulo">Constancia de estudios</div>
          <div class="constancia-precio">${escapeHTML(formatoMXN(monto))}</div>
        </div>
        <span class="constancia-estado ${ultima ? (ultima.estado === 'pagado' ? 'is-pagada' : 'is-pendiente') : ''}">
          ${escapeHTML(estadoConstancia(ultima))}
        </span>
      </div>
      <p class="constancia-nota">
        Es un cargo aparte de la mensualidad: no cambia el adeudo del mes y se
        puede cobrar las veces que se pida.
      </p>
      <div class="constancia-acciones">
        <button type="button" class="btn btn-accent flex-1" id="drawer-cobrar-constancia" title="Registrar el cargo de la constancia">${ICON.documento} Cobrar constancia</button>
        <button type="button" class="btn btn-secondary flex-1" id="drawer-copiar-constancia" title="Copiar el mensaje de cobro de la constancia">${ICON.chat} Copiar mensaje</button>
      </div>
      ${constancias.length ? `
        <div class="constancia-historial">
          ${constancias.slice(0, 6).map(filaConstancia).join('')}
        </div>` : ''}
    </div>`;
}

function filaConstancia(c) {
  const pagado = c.estado === 'pagado';
  return `
    <div class="constancia-fila">
      <span class="status-dot ${pagado ? 'dot-success' : 'dot-warning'}"></span>
      <div class="min-w-0 flex-1">
        <div class="text-xs font-semibold">${escapeHTML(formatoFecha(c.fecha_pago || c.created_at))}</div>
        <div class="note-meta">${pagado ? 'Pagada' : 'Pendiente'}${c.referencia ? ` · Ref. ${escapeHTML(c.referencia)}` : ''}</div>
      </div>
      <div class="text-xs font-bold tabular">${escapeHTML(formatoMXN(c.monto))}</div>
    </div>`;
}

function HTMLnotas(estudianteId) {
  const lista = notasDe(estudianteId);
  if (lista.length === 0) {
    return `<div class="notes-empty">Aún no hay notas para este estudiante.</div>`;
  }
  return `<div class="notes-list">${lista.map((n) => `
    <div class="note-item">
      <div class="flex-1 min-w-0">
        <div class="note-text">${escapeHTML(n.texto)}</div>
        <div class="note-meta">${escapeHTML(fechaRelativa(n.created_at))}</div>
      </div>
      <button type="button" class="note-del" data-borrar-nota="${escapeHTML(n.id)}" aria-label="Eliminar nota" title="Eliminar nota">
        ${ICON.trash}
      </button>
    </div>`).join('')}</div>`;
}

function filaPago(p) {
  const pagado = p.estado === 'pagado';
  return `
    <div class="note-item">
      <span class="status-dot ${pagado ? 'dot-success' : 'dot-warning'}"></span>
      <div class="flex-1 min-w-0">
        <div class="text-xs font-semibold">${escapeHTML(etiquetaMesAnio(p.anio, p.mes))}</div>
        <div class="note-meta">${pagado
          ? escapeHTML(`${formatoFecha(p.fecha_pago)}${p.referencia ? ` · Ref. ${p.referencia}` : ''}`)
          : 'Pendiente'}</div>
      </div>
      <div class="text-xs font-bold tabular">${escapeHTML(formatoMXN(p.monto))}</div>
    </div>`;
}

function detalleRow(label, value) {
  return `
    <div class="detail-row">
      <span class="detail-label">${escapeHTML(label)}</span>
      <span class="detail-value">${escapeHTML(value)}</span>
    </div>`;
}

// ============================================================================
//  COBRO DE CONSTANCIA
// ============================================================================

/**
 * Modal para registrar el cobro de una constancia de estudios.
 *
 * @param {Object} estudiante
 */
export function abrirFormularioConstancia(estudiante) {
  const monto = montoConstancia();

  const modal = openModal({
    title: 'Cobrar constancia de estudios',
    subtitle: estudiante?.nombre || '',
    size: 'sm',
    body: `
      <form class="form-stack" id="form-constancia" novalidate>
        <div class="constancia-precio-caja">
          <span class="constancia-precio-grande">${escapeHTML(formatoMXN(monto))}</span>
          <span class="constancia-precio-nota">Cargo de constancia de estudios</span>
        </div>

        <div class="form-grid">
          <div>
            <label class="label" for="c-monto">Monto</label>
            <div class="amount-field">
              <span class="amount-prefix">$</span>
              <input class="amount-input" type="number" id="c-monto" min="0" step="1" value="${monto}" required />
            </div>
          </div>
          <div>
            <label class="label" for="c-fecha">Fecha de pago</label>
            <input class="input" type="date" id="c-fecha" />
            <p class="form-hint">Si la dejas vacía queda pendiente.</p>
          </div>
          <div>
            <label class="label" for="c-metodo">Método</label>
            <select class="select" id="c-metodo">
              <option value="transferencia">Transferencia</option>
              <option value="efectivo">Efectivo</option>
              <option value="otro">Otro</option>
            </select>
          </div>
          <div>
            <label class="label" for="c-referencia">Referencia</label>
            <input class="input" type="text" id="c-referencia" placeholder="Nº de operación" maxlength="60" />
          </div>
          <div class="form-grid-full">
            <label class="label" for="c-notas">Notas</label>
            <textarea class="textarea" id="c-notas" placeholder="Opcional" maxlength="500"></textarea>
          </div>
        </div>

        <p id="c-error" class="form-error" hidden></p>
      </form>`,
    footer: `
      <button type="button" class="btn btn-secondary" data-close>Cancelar</button>
      <button type="button" class="btn btn-accent" id="btn-guardar-constancia">Registrar constancia</button>`,
  });

  const panel = modal.panel;
  if (!panel) return;

  const err = panel.querySelector('#c-error');

  panel.querySelector('#btn-guardar-constancia')?.addEventListener('click', async () => {
    err.hidden = true;

    const valor = Number(panel.querySelector('#c-monto').value);
    if (!Number.isFinite(valor) || valor < 0) {
      err.textContent = 'El monto debe ser un número válido.';
      err.hidden = false;
      return;
    }

    const fechaPago = panel.querySelector('#c-fecha').value || null;

    const payload = {
      estudiante_id: estudiante.id,
      monto: valor,
      estado: fechaPago ? 'pagado' : 'pendiente',
      fecha_pago: fechaPago,
      metodo: panel.querySelector('#c-metodo').value || null,
      referencia: panel.querySelector('#c-referencia').value.trim() || null,
      notas: panel.querySelector('#c-notas').value.trim() || null,
    };

    const btn = panel.querySelector('#btn-guardar-constancia');
    btn.disabled = true;
    const textoOriginal = btn.textContent;
    btn.innerHTML = '<span class="btn-spinner"></span> Guardando…';

    try {
      await dbConstancias.add(payload);
      modal.close();
      toast(fechaPago ? 'Constancia registrada y pagada' : 'Constancia registrada', 'success');
    } catch (ex) {
      err.textContent = mensajeUsuario(ex, 'No se pudo registrar la constancia.');
      err.hidden = false;
      btn.disabled = false;
      btn.textContent = textoOriginal;
    }
  });
}

// ============================================================================
//  FORMULARIO
// ============================================================================

export function abrirFormularioEstudiante(estudianteId = null) {
  const editando = Boolean(estudianteId);
  const e = editando ? state.estudiantes.find((x) => x.id === estudianteId) : null;

  const datos = {
    nombre: e?.nombre || '',
    telefono: e?.telefono || '',
    matricula: e?.matricula || '',
    nivel_id: e?.nivel_id || '',
    monto_override: e?.monto_override ?? null,
    dia_pago: e?.dia_pago ?? null,
    exento: e?.exento || false,
  };

  const modal = openModal({
    title: editando ? 'Editar estudiante' : 'Nuevo estudiante',
    subtitle: editando ? e.nombre : 'Registra un estudiante para começar a cobrar su mensualidad.',
    size: 'lg',
    body: `
      <form class="form-stack" id="form-estudiante" novalidate>

        <!-- 1. Identidad -->
        <div class="form-section">
          <div class="form-section-head">
            <span class="step-num">1</span>
            <span class="form-section-title">Identidad</span>
          </div>
          <div class="form-grid">
            <div class="form-grid-full">
              <label class="label" for="e-nombre">Nombre completo *</label>
              <input class="input" type="text" id="e-nombre" value="${escapeHTML(datos.nombre)}" placeholder="Nombre y apellidos" required maxlength="120" />
            </div>
            <div>
              <label class="label" for="e-telefono">Teléfono</label>
              <input class="input" type="tel" id="e-telefono" value="${escapeHTML(datos.telefono)}" placeholder="55 1234 5678" maxlength="30" />
            </div>
            <div>
              <label class="label" for="e-matricula">Matrícula</label>
              <input class="input" type="text" id="e-matricula" value="${escapeHTML(datos.matricula)}" placeholder="Opcional" maxlength="40" />
            </div>
          </div>
        </div>

        <!-- 2. Nivel -->
        <div class="form-section">
          <div class="form-section-head">
            <span class="step-num">2</span>
            <span class="form-section-title">Nivel y monto</span>
          </div>
          <input type="hidden" id="e-nivel-id" value="${escapeHTML(datos.nivel_id || '')}" />
          <div class="cat-cards" id="e-nivel-cards">
            ${state.niveles.filter((n) => n.activo !== false).length === 0
              ? `<p class="text-xs text-ink-400">Cargando niveles…</p>`
              : state.niveles.filter((n) => n.activo !== false).map((n) => `
                  <button type="button" class="cat-card ${datos.nivel_id === n.id ? 'is-selected' : ''}" data-nivel="${escapeHTML(n.id)}">
                    <span class="cat-card-name">${escapeHTML(n.nombre)}</span>
                    <span class="cat-card-amt">${escapeHTML(formatoMXN(n.monto))} · día ${n.dia_pago}</span>
                  </button>`).join('')}
          </div>
          ${state.niveles.length === 0 ? `
            <p class="form-hint">
              Si no hay niveles, <a href="#/niveles" class="text-brand-500 underline">créate uno primero</a>
              en la sección Niveles.
            </p>` : ''}
          <p id="e-nivel-error" class="form-error" hidden>Selecciona un nivel.</p>

          <div class="form-grid">
            <div>
              <label class="label" for="e-monto">Monto especial</label>
              <div class="amount-field">
                <span class="amount-prefix">$</span>
                <input class="amount-input" type="number" id="e-monto" min="0" step="1"
                       value="${datos.monto_override ?? ''}" placeholder="Del nivel" />
                <span class="amount-suffix">opcional</span>
              </div>
              <p class="form-hint">Si lo dejas vacío se usa el monto de su nivel.</p>
            </div>
            <div>
              <label class="label" for="e-dia-pago">Día de pago</label>
              <input class="input" type="number" id="e-dia-pago" min="1" max="31"
                     value="${datos.dia_pago ?? ''}" placeholder="Del nivel" />
              <p class="form-hint">Si lo dejas vacío se usa el día de su nivel.</p>
            </div>
          </div>
        </div>

        <!-- 3. Condición -->
        <div class="form-section">
          <div class="form-section-head">
            <span class="step-num">3</span>
            <span class="form-section-title">Condición</span>
          </div>
          <div class="space-y-3">
            <label class="switch-row">
              <span class="switch">
                <input type="checkbox" id="e-exento" ${datos.exento ? 'checked' : ''} />
                <span class="switch-track"><span class="switch-knob"></span></span>
              </span>
              <span>
                <span class="switch-title">Becado / exento</span>
                <span class="switch-sub">No genera cobros ni aparece en adeudos.</span>
              </span>
            </label>
          </div>
        </div>

        <!-- Vista previa -->
        <div class="form-section form-section--preview p-4 border border-dashed border-zinc-300 rounded-lg bg-gray-50">
          <div class="form-section-head mb-2">
            <span class="step-num">4</span>
            <span class="form-section-title">Vista previa</span>
          </div>
          <div id="e-preview"></div>
        </div>

        <p id="e-error" class="form-error" hidden></p>
      </form>`,
    footer: `
      <button type="button" class="btn btn-secondary" data-close>Cancelar</button>
      <button type="button" class="btn btn-primary" id="btn-guardar-estudiante">${editando ? 'Guardar cambios' : 'Crear estudiante'}</button>`,
  });

  const panel = modal.panel;
  if (!panel) return;

  const form = panel.querySelector('#form-estudiante');
  const err = panel.querySelector('#e-error');

  // Selección de nivel por cards
  panel.querySelectorAll('[data-nivel]').forEach((card) => {
    card.addEventListener('click', () => {
      panel.querySelectorAll('[data-nivel]').forEach((c) => c.classList.remove('is-selected'));
      card.classList.add('is-selected');
      panel.querySelector('#e-nivel-id').value = card.dataset.nivel;
      panel.querySelector('#e-nivel-error').hidden = true;
      actualizarPreview();
    });
  });

  // Vista previa en vivo
  const actualizarPreview = () => {
    const nombre = panel.querySelector('#e-nombre').value.trim();
    const nivelId = panel.querySelector('#e-nivel-id').value;
    const nivel = state.niveles.find((n) => n.id === nivelId);
    const montoRaw = panel.querySelector('#e-monto').value;
    const monto = montoRaw !== '' ? Number(montoRaw) : Number(nivel?.monto ?? 0);
    const diaRaw = panel.querySelector('#e-dia-pago').value;
    const dia = diaRaw !== '' ? Number(diaRaw) : Number(nivel?.dia_pago ?? 1);
    const exento = panel.querySelector('#e-exento').checked;

    const cont = panel.querySelector('#e-preview');
    if (!nombre) {
      cont.innerHTML = `<div class="preview-empty text-xs text-ink-400">Escribe el nombre para ver la vista previa.</div>`;
      return;
    }

    cont.innerHTML = `
      <div class="flex items-center gap-3">
        <span class="avatar size-lg" style="--avatar-color:${colorNivel(nivel)};" aria-hidden="true">${escapeHTML(iniciales(nombre))}</span>
        <div>
          <div class="font-semibold text-sm">${escapeHTML(nombre)}</div>
          <div class="text-xs text-ink-400">${escapeHTML(nivel?.nombre || 'Sin nivel')}</div>
        </div>
        <div class="ml-auto text-right">
          <div class="text-[11px] uppercase tracking-wider text-ink-300 font-semibold">Mensualidad</div>
          <div class="font-bold tabular">${escapeHTML(formatoMXN(exento ? 0 : monto))}</div>
          <div class="text-[11px] text-ink-400">Día ${dia}</div>
        </div>
      </div>`;
  };

  panel.querySelectorAll('#e-nombre, #e-monto, #e-dia-pago, #e-exento').forEach((el) => {
    el.addEventListener('input', actualizarPreview);
    el.addEventListener('change', actualizarPreview);
  });
  actualizarPreview();

  // Guardar
  panel.querySelector('#btn-guardar-estudiante')?.addEventListener('click', async () => {
    err.hidden = true;

    const nombre = panel.querySelector('#e-nombre').value.trim();
    const nivelId = panel.querySelector('#e-nivel-id').value;

    if (!nombre) {
      err.textContent = 'El nombre es obligatorio.';
      err.hidden = false;
      panel.querySelector('#e-nombre').focus();
      return;
    }
    if (!nivelId) {
      const nErr = panel.querySelector('#e-nivel-error');
      nErr.hidden = false;
      err.textContent = 'Selecciona un nivel.';
      err.hidden = false;
      return;
    }

    const montoRaw = panel.querySelector('#e-monto').value;
    const diaRaw = panel.querySelector('#e-dia-pago').value;

    const payload = {
      nombre,
      telefono: panel.querySelector('#e-telefono').value.trim() || null,
      matricula: panel.querySelector('#e-matricula').value.trim() || null,
      nivel_id: nivelId,
      monto_override: montoRaw === '' ? null : Number(montoRaw),
      dia_pago: diaRaw === '' ? null : Number(diaRaw),
      exento: panel.querySelector('#e-exento').checked,
      // El correo no se edita aquí, pero tampoco se borra: la columna
      // `email` se queda como está en la base de datos.
    };

    const btn = panel.querySelector('#btn-guardar-estudiante');
    btn.disabled = true;
    const textoOriginal = btn.textContent;
    btn.innerHTML = '<span class="btn-spinner"></span> Guardando…';

    try {
      if (editando) {
        await dbEstudiantes.update(e.id, payload);
        toast('Estudiante actualizado', 'success');
      } else {
        await dbEstudiantes.add(payload);
        toast('Estudiante creado', 'success');
      }
      modal.close();
    } catch (ex) {
      err.textContent = mensajeUsuario(ex, 'No se pudo guardar el estudiante.');
      err.hidden = false;
      btn.disabled = false;
      btn.textContent = textoOriginal;
    }
  });
}
