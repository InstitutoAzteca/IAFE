// js/views/dashboard.js
// Dashboard: KPIs del período, distribución de estudiantes, atención prioritaria
// y cobranza por nivel.

import {
  state, escapeHTML, ICON, montoDe, gradienteAvatar, iniciales,
  abrirMenuMensajes, colorNivel, activarTooltip,
} from '../app.js';
import { formatoMXN, dineroCompacto, etiquetaMesAnio, periodoActual, nombreMes } from '../utils/fechas.js';
import { clasificarPorEstado, getAllPendientes } from '../services/pendientes.js';
import { umbralesMora } from '../services/estado.js';

export function renderDashboard(root) {
  const { anio, mes } = periodoActual();
  const hoy = new Date();

  const estudiantes = state.estudiantes.filter((e) => e.activo !== false);
  const u = umbralesMora(state.config);

  // ---------- Cálculos ----------
  // Un pago cuenta sólo si es del mes en curso.
  const pagadoMes = (e) => state.pagos.find(
    (p) => p.estudiante_id === e.id && Number(p.anio) === anio && Number(p.mes) === mes && p.estado === 'pagado'
  );

  const noExentos = estudiantes.filter((e) => !e.exento);
  const esperado = noExentos.reduce((acc, e) => acc + montoDe(e), 0);

  // Lo recaudado se toma del monto real de cada pago del mes, pero se limita
  // al esperado: si el precio de un nivel cambió después del pago, el % no
  // puede rebasar 100%.
  const recaudadoBruto = noExentos.reduce((acc, e) => {
    const p = pagadoMes(e);
    return acc + (p ? Number(p.monto || 0) : 0);
  }, 0);
  const recaudado = Math.min(recaudadoBruto, esperado);
  const descuadre = recaudadoBruto - recaudado;

  const pendiente = Math.max(0, esperado - recaudado);
  const pctCobrado = esperado > 0 ? Math.round((recaudado / esperado) * 100) : 0;

  const dist = clasificarPorEstado(estudiantes, state.pagos, hoy, { diasAnticipacion: u.diasAnticipacion });

  // Pendientes virtuales (adeudos vencidos + próximos)
  const virtuales = getAllPendientes(estudiantes, state.pagos, hoy, montoDe, { diasAnticipacion: u.diasAnticipacion });
  const vencidos = virtuales
    .filter((p) => p.vencido)
    .map((p) => ({ ...p, estudiante: estudiantes.find((e) => e.id === p.estudiante_id) }))
    .filter((p) => p.estudiante)
    .sort((a, b) => a.diasHastaPago - b.diasHastaPago);

  const proximos = virtuales
    .filter((p) => !p.vencido && p.motivo === 'proximo')
    .map((p) => ({ ...p, estudiante: estudiantes.find((e) => e.id === p.estudiante_id) }))
    .filter((p) => p.estudiante)
    .sort((a, b) => a.diasHastaPago - b.diasHastaPago);

  const nivelActual = nombreMes(mes);

  // ---------- HTML ----------
  root.innerHTML = `
    <section class="flex flex-col gap-8">

      <header class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="section-eyebrow">${escapeHTML(nivelActual)} ${anio}</p>
          <h1 class="section-title">Dashboard</h1>
        </div>
        <div class="flex items-center gap-2">
          <a href="#/estudiantes" class="btn btn-secondary">
            ${ICON.users}<span>Estudiantes</span>
          </a>
          <a href="#/pagos" class="btn btn-primary">
            ${ICON.plus}<span>Nuevo pago</span>
          </a>
        </div>
      </header>

      <!-- KPIs del período -->
      <div class="card">
        <div class="card-pad pb-0 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p class="section-eyebrow">Período actual</p>
            <h2 class="text-xl font-bold tracking-tight">${escapeHTML(etiquetaMesAnio(anio, mes))}</h2>
          </div>
          <div class="text-right">
            <p class="section-eyebrow">Estudiantes</p>
            <p class="text-xl font-bold tracking-tight tabular">${estudiantes.length} en total</p>
            <p class="text-xs text-ink-400 mt-0.5">
              ${estudiantes.filter((e) => pagadoMes(e)).length} con pago ·
              ${estudiantes.filter((e) => e.exento).length} exentos
            </p>
          </div>
        </div>

        <div class="kpi-grid mt-4 border-t border-zinc-200">
          ${kpiBlock('Recaudado', formatoMXN(recaudado), `${noExentos.filter((e) => pagadoMes(e)).length} de ${noExentos.length} pagaron este mes`, 'success')}
          ${kpiBlock('Pendiente', formatoMXN(pendiente), `${dist.vencidos} vencidos · ${dist.proximos} próximos`, pendiente > 0 ? 'warning' : 'neutral')}
          ${kpiBlock('% Cobrado', `${pctCobrado}%`, textoRitmo(pctCobrado), pctCobrado >= 70 ? 'success' : pctCobrado >= 40 ? 'warning' : 'danger')}
          ${kpiBlock('Esperado', formatoMXN(esperado), `${noExentos.length} estudiantes × ${nombreMes(mes).toLowerCase()}`, 'info')}
        </div>

        <!-- Barra de cobranza -->
        <div class="card-pad border-t border-zinc-200">
          <div class="flex items-center justify-between gap-4 mb-2">
            <span class="text-xs font-semibold text-ink-700">Cobranza del mes</span>
            <span class="text-xs tabular">
              <strong>${formatoMXN(recaudado)}</strong>
              <span class="text-ink-400"> de ${formatoMXN(esperado)}</span>
            </span>
          </div>
          <div class="progress progress-lg">
            <div class="bar-paid" style="width:${Math.min(100, pctCobrado)}%"></div>
          </div>
          ${descuadre > 0.5 ? `
            <p class="mt-2 text-[11px] text-ink-400">
              Se cobraron ${escapeHTML(formatoMXN(descuadre))} por encima del esperado
              (el precio de algún nivel cambió después del pago).
            </p>` : ''}
        </div>
      </div>

      <!-- Distribución + Atención prioritaria -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div class="card">
          <div class="card-pad pb-0 flex items-center justify-between gap-4">
            <div>
              <p class="section-eyebrow">Estado del mes</p>
              <h2 class="text-lg font-bold tracking-tight">Distribución de estudiantes</h2>
            </div>
            <span class="text-xs text-ink-400">${escapeHTML(etiquetaMesAnio(anio, mes))}</span>
          </div>

          <div class="distro-grid">
            ${distroStat('Al día', dist.alDia, subAlDia(dist), 'success')}
            ${distroStat('Vencidos', dist.vencidos, subVencidos(dist), 'danger')}
            ${distroStat('Próximos', dist.proximos, subProximos(dist), 'warning')}
          </div>

          <div class="distro-legend">
            ${leyendaItem('var(--success)', dist.alDia, 'Al día')}
            ${leyendaItem('var(--danger)', dist.vencidos, 'Vencidos')}
            ${leyendaItem('var(--warning)', dist.proximos, 'Próximos')}
            ${dist.exentos ? leyendaItem('var(--gray-300)', dist.exentos, 'Becados') : ''}
          </div>
        </div>

        <div class="card">
          <div class="card-pad pb-0 flex items-center justify-between gap-4">
            <div>
              <p class="section-eyebrow">Atención prioritaria</p>
              <h2 class="text-lg font-bold tracking-tight">Adeudos &amp; Próximos</h2>
            </div>
            <div class="flex items-center gap-3 text-xs">
              <span class="flex items-center gap-1 text-danger font-semibold">● ${vencidos.length} vencidos</span>
              <span class="flex items-center gap-1 text-warning font-semibold">● ${proximos.length} próximos</span>
            </div>
          </div>

          <div class="adeudo-list mt-2" id="adeudo-lista">
            ${vencidos.length === 0 && proximos.length === 0
              ? `<div class="empty-state">
                   <span class="empty-state-icon">${ICON.check}</span>
                   <span class="empty-state-title">Todo en orden</span>
                   <span class="empty-state-text">No hay adeudos ni pagos próximos en este momento.</span>
                 </div>`
              : `
                ${vencidos.length ? `
                  <div class="adeudo-group">
                    <div class="adeudo-group-label adeudo-group-label--overdue">
                      <span class="status-dot dot-danger"></span> Vencidos
                      <span class="count-pill">${vencidos.length}</span>
                    </div>
                    ${vencidos.slice(0, 8).map((p) => adeudoRow(p, 'overdue')).join('')}
                  </div>` : ''}
                ${proximos.length ? `
                  <div class="adeudo-group">
                    <div class="adeudo-group-label adeudo-group-label--upcoming">
                      <span class="status-dot dot-warning"></span> Próximos
                      <span class="count-pill">${proximos.length}</span>
                    </div>
                    ${proximos.slice(0, 5).map((p) => adeudoRow(p, 'upcoming')).join('')}
                  </div>` : ''}
              `}
          </div>
        </div>
      </div>

      <!-- Cobranza por nivel -->
      <div class="card">
        <div class="card-pad pb-0 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p class="section-eyebrow">Por nivel</p>
            <h2 class="text-lg font-bold tracking-tight">Cobranza del período</h2>
          </div>
          <div class="text-right">
            <p class="section-eyebrow">Esperado del mes</p>
            <p class="text-lg font-bold tracking-tight tabular">${formatoMXN(esperado)}</p>
          </div>
        </div>
        <div class="card-pad" id="cat-chart-wrap">
          ${graficoNiveles(estudiantes, state.pagos, anio, mes)}
        </div>
      </div>

    </section>`;

  // Mensajes de adeudo
  root.querySelectorAll('[data-msg-moroso]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const est = estudiantes.find((x) => x.id === btn.dataset.msgMoroso);
      if (est) abrirMenuMensajes(btn, est, { monto: montoDe(est) });
    });
  });

  // Tooltips de las gráficas
  root.querySelectorAll('.chart-wrap').forEach((w) => activarTooltip(w));
}

// ============================================================================
//  BLOQUES
// ============================================================================

function kpiBlock(label, value, sub, tone) {
  return `
    <div class="kpi-block">
      <span class="kpi-accent is-${tone}"></span>
      <div class="kpi-head">
        <span class="stat-label">${escapeHTML(label)}</span>
      </div>
      <div class="stat-value">${escapeHTML(value)}</div>
      <div class="stat-sub">${escapeHTML(sub)}</div>
    </div>`;
}

function distroStat(label, value, sub, tone) {
  return `
    <div class="distro-block">
      <div class="distro-head">
        <span class="status-dot dot-${tone}"></span>
        <span class="distro-label">${escapeHTML(label)}</span>
      </div>
      <div class="distro-number is-${tone}">${value}</div>
      <div class="distro-sub">${escapeHTML(sub)}</div>
    </div>`;
}

function leyendaItem(color, count, label) {
  return `
    <span class="distro-legend-item">
      <span class="distro-legend-swatch" style="background:${color}"></span>
      <span class="distro-legend-count">${count}</span>
      <span>${escapeHTML(label)}</span>
    </span>`;
}

function adeudoRow(p, kind) {
  const e = p.estudiante;
  const nivel = state.niveles.find((n) => n.id === e.nivel_id);
  const overdue = kind === 'overdue';
  const dias = Math.abs(p.diasHastaPago);
  const badge = overdue
    ? (dias >= 5 ? 'adeudo-badge--urgent' : 'adeudo-badge--overdue')
    : 'adeudo-badge--upcoming';
  const texto = overdue ? `${dias}d vencido` : `en ${dias}d`;

  return `
    <div class="adeudo-item ${overdue ? 'adeudo-item--overdue' : 'adeudo-item--upcoming'}">
      <span class="avatar size-sm" style="${gradienteAvatar(e)}" aria-hidden="true">${escapeHTML(iniciales(e.nombre))}</span>
      <div class="ai-body">
        <div class="ai-name">${escapeHTML(e.nombre)}</div>
        <div class="ai-meta">${escapeHTML(nivel?.nombre || 'Sin nivel')} · ${escapeHTML(formatoMXN(p.monto))}</div>
      </div>
      <span class="adeudo-badge ${badge}">${texto}</span>
      <button type="button" class="icon-btn" data-msg-moroso="${escapeHTML(e.id)}" aria-label="Copiar mensaje de cobro" title="Copiar mensaje de cobro">
        ${ICON.chat}
      </button>
    </div>`;
}

// ============================================================================
//  GRÁFICO POR NIVEL (SVG)
// ============================================================================

function graficoNiveles(estudiantes, pagos, anio, mes) {
  const porNivel = new Map();

  for (const n of state.niveles) {
    porNivel.set(n.id, { nivel: n, pagado: 0, esperado: 0, estudiantes: 0 });
  }

  for (const e of estudiantes) {
    if (e.exento) continue;
    const key = e.nivel_id || 'sin';
    if (!porNivel.has(key)) {
      porNivel.set(key, {
        nivel: { nombre: 'Sin nivel', color: '#9CA3AF' },
        pagado: 0, esperado: 0, estudiantes: 0,
      });
    }
    const fila = porNivel.get(key);
    fila.esperado += montoDe(e);
    fila.estudiantes++;
    const p = pagos.find(
      (x) => x.estudiante_id === e.id && Number(x.anio) === anio && Number(x.mes) === mes && x.estado === 'pagado'
    );
    if (p) fila.pagado += Number(p.monto || 0);
  }

  const filas = [...porNivel.values()]
    .filter((f) => f.esperado > 0)
    .sort((a, b) => b.esperado - a.esperado);

  if (filas.length === 0) {
    return `
      <div class="empty-state">
        <span class="empty-state-icon">${ICON.chart || ICON.cash}</span>
        <span class="empty-state-title">Sin datos todavía</span>
        <span class="empty-state-text">Registra estudiantes con nivel para ver la cobranza por nivel.</span>
      </div>`;
  }

  const W = 640, H = 240;
  const padTop = 16, padBottom = 64, padLeft = 52, padRight = 16;
  const plotH = H - padTop - padBottom;
  const plotW = W - padLeft - padRight;
  const maxVal = Math.max(...filas.map((f) => f.esperado));
  const escalaY = niceCeil(maxVal);
  const anchoBarra = Math.min(72, (plotW / filas.length) * 0.55);
  const gap = plotW / filas.length;

  // Gridlines
  const lineas = [];
  for (let i = 0; i <= 4; i++) {
    const v = (escalaY / 4) * i;
    const y = padTop + plotH - (v / escalaY) * plotH;
    lineas.push(`
      <line x1="${padLeft}" y1="${y}" x2="${W - padRight}" y2="${y}" stroke="#E4E4E7" stroke-width="1" />
      <text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="#A1A1AA">${escapeHTML(dineroCompacto(v))}</text>`);
  }

  const barras = filas.map((f, i) => {
    const cx = padLeft + gap * i + gap / 2;
    const x = cx - anchoBarra / 2;
    const hEsperado = (f.esperado / escalaY) * plotH;
    const hPagado = (f.pagado / escalaY) * plotH;
    const yBase = padTop + plotH;
    const pct = f.esperado > 0 ? Math.round((f.pagado / f.esperado) * 100) : 0;
    const color = f.nivel.color || colorNivel(f.nivel);
    const tono = pct >= 70 ? 'var(--success)' : pct >= 40 ? 'var(--warning)' : 'var(--danger)';
    const nombre = f.nivel.nombre.length > 14 ? f.nivel.nombre.slice(0, 13) + '…' : f.nivel.nombre;

    return `
      <g data-nombre="${escapeHTML(f.nivel.nombre)}"
         data-valor="${escapeHTML(formatoMXN(f.pagado))}"
         data-etiqueta="Cobrado"
         data-extra-pendiente="${escapeHTML(formatoMXN(Math.max(0, f.esperado - f.pagado)))}"
         data-extra-esperado="${escapeHTML(formatoMXN(f.esperado))}"
         data-extra-porcentaje="${pct}%"
         data-extra-estudiantes="${f.estudiantes}">
        <rect x="${x}" y="${yBase - hEsperado}" width="${anchoBarra}" height="${hEsperado}"
              fill="#E4E4E7" rx="3" />
        <rect x="${x}" y="${yBase - hPagado}" width="${anchoBarra}" height="${hPagado}"
              fill="${escapeHTML(color)}" rx="3" />
        <circle cx="${cx}" cy="${yBase - hPagado - 10}" r="5" fill="${tono}" stroke="#fff" stroke-width="2" />
        <text x="${cx}" y="${yBase + 18}" text-anchor="middle" font-size="11" font-weight="600" fill="#27272A">${escapeHTML(nombre)}</text>
        <text x="${cx}" y="${yBase + 33}" text-anchor="middle" font-size="10" fill="#71717A">${pct}% · ${f.estudiantes} est.</text>
        <rect class="cat-bar-hit" x="${cx - gap / 2}" y="${padTop}" width="${gap}" height="${plotH}" fill="transparent" />
      </g>`;
  }).join('');

  return `
    <div class="chart-wrap" data-chart="niveles">
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de cobranza por nivel">
        ${lineas.join('')}
        ${barras}
      </svg>
      <div class="chart-tooltip" id="tt-niveles"></div>
    </div>
    <div class="flex flex-wrap items-center gap-x-5 gap-y-2 mt-3 pt-3 border-t border-zinc-200 text-xs text-ink-500">
      <span class="flex items-center gap-1.5">
        <span class="w-3 h-3 rounded-sm" style="background:var(--iafe-primary)"></span> Cobrado
      </span>
      <span class="flex items-center gap-1.5">
        <span class="w-3 h-3 rounded-sm" style="background:#E4E4E7"></span> Por cobrar
      </span>
      <span class="flex items-center gap-1.5">
        <span class="w-2.5 h-2.5 rounded-full" style="background:var(--success)"></span> ≥70%
      </span>
      <span class="flex items-center gap-1.5">
        <span class="w-2.5 h-2.5 rounded-full" style="background:var(--warning)"></span> 40–69%
      </span>
      <span class="flex items-center gap-1.5">
        <span class="w-2.5 h-2.5 rounded-full" style="background:var(--danger)"></span> &lt;40%
      </span>
    </div>`;
}

// ============================================================================
//  HELPERS DE TEXTO
// ============================================================================

function textoRitmo(pct) {
  if (pct >= 100) return 'Período cerrado';
  if (pct >= 50) return 'En curso, buen ritmo';
  if (pct >= 25) return 'En curso, bajo ritmo';
  if (pct > 0) return 'Recién empezando';
  return 'Sin cobros aún';
}

function subAlDia(d) {
  if (d.alDia === 0) return 'Sin estudiantes al corriente';
  return 'Sin adeudos este mes';
}

function subVencidos(d) {
  if (d.vencidos === 0) return 'Necesitan seguimiento';
  return 'Requieren gestión inmediata';
}

function subProximos(d) {
  if (d.proximos === 0) return 'Sin pendientes próximos';
  return 'Recordatorio anticipado';
}

/** Redondea a un número "bonito" (1, 2, 5 × 10^n) para la escala del eje Y. */
export function niceCeil(n) {
  if (n <= 0) return 1;
  const exp = Math.floor(Math.log10(n));
  const base = Math.pow(10, exp);
  const frac = n / base;
  let mult;
  if (frac <= 1) mult = 1;
  else if (frac <= 2) mult = 2;
  else if (frac <= 5) mult = 5;
  else mult = 10;
  return mult * base;
}
