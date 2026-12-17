// js/views/estadisticas.js
// Estadísticas: KPIs con delta, tendencia mensual, evolución, por nivel e histórico.

import {
  state, escapeHTML, montoDe, colorNivel, activarTooltip,
} from '../app.js';
import {
  formatoMXN, dineroCompacto, nombreMes, mesCorto,
  periodoActual, sumarMeses,
} from '../utils/fechas.js';

let _filtro = { anio: null, mes: 'todos' };

export function renderEstadisticas(root) {
  const { anio: anioActual, mes: mesActual } = periodoActual();
  if (_filtro.anio === null) _filtro.anio = anioActual;

  const anios = [...new Set(state.pagos.map((p) => Number(p.anio)))].sort((a, b) => b - a);
  if (!anios.includes(anioActual)) anios.unshift(anioActual);
  if (!anios.includes(_filtro.anio)) _filtro.anio = anioActual;

  const stats = calcularStats();
  const anterior = calcularAnterior();

  root.innerHTML = `
    <section class="flex flex-col gap-6">

      <header class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="section-eyebrow">Período ${escapeHTML(etiquetaPeriodo())}</p>
          <h1 class="section-title">Estadísticas</h1>
        </div>
        <button type="button" class="btn btn-secondary" id="btn-periodo-actual">Período actual</button>
      </header>

      <!-- Filtros -->
      <div class="card card-pad">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
          <div>
            <label class="label" for="s-anio">Año</label>
            <select class="select" id="s-anio">
              ${anios.map((a) => `<option value="${a}" ${_filtro.anio === a ? 'selected' : ''}>${a}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="label" for="s-mes">Mes</label>
            <select class="select" id="s-mes">
              <option value="todos" ${_filtro.mes === 'todos' ? 'selected' : ''}>Todo el año</option>
              ${Array.from({ length: 12 }, (_, i) => i + 1).map((m) =>
                `<option value="${m}" ${String(_filtro.mes) === String(m) ? 'selected' : ''}>${nombreMes(m)}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>

      <!-- KPIs -->
      <div class="card">
        <div class="card-pad pb-0 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p class="section-eyebrow">Período seleccionado</p>
            <h2 class="text-xl font-bold tracking-tight">${escapeHTML(etiquetaPeriodo())}</h2>
          </div>
          <p class="text-xs text-ink-400">${state.estudiantes.filter((e) => e.activo !== false).length} estudiantes activos</p>
        </div>
        <div class="kpi-grid mt-4 border-t border-zinc-200">
          ${statBlock('Recaudado', formatoMXN(stats.recaudado), `${stats.pct}% del esperado`, deltaInfo(stats.recaudado, anterior.recaudado, false, false), stats.pct >= 70 ? 'success' : 'warning')}
          ${statBlock('Pendiente', formatoMXN(stats.pendiente), `${stats.pendientes} pagos sin completar`, deltaInfo(stats.pendiente, anterior.pendiente, false, true), stats.pendiente > 0 ? 'warning' : 'success')}
          ${statBlock('% Cobrado', `${stats.pct}%`, `${stats.cobrados} de ${stats.jugadores} estudiantes con pago`, deltaInfo(stats.pct, anterior.pct, true, false), stats.pct >= 70 ? 'success' : stats.pct >= 40 ? 'warning' : 'danger')}
          ${statBlock('Esperado', formatoMXN(stats.esperado), `${stats.jugadores} estudiantes × ${stats.meses} mes${stats.meses > 1 ? 'es' : ''}`, null, 'info')}
        </div>
      </div>

      <!-- Tendencia mensual -->
      <div class="card">
        <div class="card-pad pb-0 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p class="section-eyebrow">Tendencia mensual</p>
            <h2 class="text-lg font-bold tracking-tight">Recaudación por mes · ${_filtro.anio}</h2>
          </div>
          <div class="flex items-center gap-4 text-xs text-ink-500">
            <span class="flex items-center gap-1.5">
              <span class="w-3 h-3 rounded-sm" style="background:var(--iafe-primary)"></span> Recaudado
            </span>
            <span class="flex items-center gap-1.5">
              <span class="w-3 h-3 rounded-sm" style="background:#E4E4E7"></span> Pendiente
            </span>
          </div>
        </div>
        <div class="card-pad">
          ${graficoBarras()}
          <div class="flex flex-wrap justify-between gap-4 mt-3 pt-3 border-t border-zinc-200 text-xs text-ink-500">
            <span>Total anual recaudado: <strong>${escapeHTML(formatoMXN(stats.anualRecaudado))}</strong></span>
            <span>Total anual esperado: <strong>${escapeHTML(formatoMXN(stats.anualEsperado))}</strong></span>
            <span>Pico: <strong>${escapeHTML(stats.pico ? `${mesCorto(stats.pico.mes)} · ${formatoMXN(stats.pico.pagado)}` : '—')}</strong></span>
          </div>
        </div>
      </div>

      <!-- Evolución -->
      <div class="card">
        <div class="card-pad pb-0">
          <p class="section-eyebrow">Evolución</p>
          <h2 class="text-lg font-bold tracking-tight">% cobrado por mes · ${_filtro.anio}</h2>
        </div>
        <div class="card-pad">
          ${graficoLineas()}
          <div class="flex flex-wrap justify-between gap-4 mt-3 pt-3 border-t border-zinc-200 text-xs text-ink-500">
            <span>Mínimo: <strong>${escapeHTML(stats.minimo !== null ? `${stats.minimo}%` : '—')}</strong></span>
            <span>Promedio: <strong>${escapeHTML(stats.promedio !== null ? `${stats.promedio}%` : '—')}</strong></span>
            <span>Máximo: <strong>${escapeHTML(stats.maximo !== null ? `${stats.maximo}%` : '—')}</strong></span>
          </div>
        </div>
      </div>

      <!-- Por nivel -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div class="card">
          <div class="card-pad pb-0">
            <p class="section-eyebrow">Por nivel</p>
            <h2 class="text-lg font-bold tracking-tight">Detalle por nivel</h2>
          </div>
          <div class="card-pad">
            ${stats.porNivel.length === 0
              ? `<div class="notes-empty">Sin datos en el período.</div>`
              : `<div class="table-wrap border-0 shadow-none">
                   <table class="table">
                     <thead>
                       <tr>
                         <th>Nivel</th>
                         <th class="text-right">Recaudado</th>
                         <th class="text-right hidden sm:table-cell">Esperado</th>
                         <th class="text-right">%</th>
                       </tr>
                     </thead>
                     <tbody>
                       ${stats.porNivel.map((n) => `
                         <tr>
                           <td>
                             <div class="flex items-center gap-2">
                               <span class="w-2.5 h-2.5 rounded-sm" style="background:${escapeHTML(n.color)}"></span>
                               <span class="text-xs font-semibold">${escapeHTML(n.nombre)}</span>
                             </div>
                           </td>
                           <td class="text-right tabular text-xs">${escapeHTML(formatoMXN(n.pagado))}</td>
                           <td class="text-right tabular text-xs hidden sm:table-cell text-ink-500">${escapeHTML(formatoMXN(n.esperado))}</td>
                           <td class="text-right">
                             <span class="text-xs font-bold tabular" style="color:${n.pct >= 70 ? 'var(--success)' : n.pct >= 40 ? 'var(--warning)' : 'var(--danger)'}">${n.pct}%</span>
                           </td>
                         </tr>`).join('')}
                     </tbody>
                   </table>
                 </div>`}
          </div>
        </div>

        <div class="card">
          <div class="card-pad pb-0">
            <p class="section-eyebrow">Distribución</p>
            <h2 class="text-lg font-bold tracking-tight">Participación por nivel</h2>
          </div>
          <div class="card-pad">
            ${graficoDonut(stats.porNivel)}
          </div>
        </div>
      </div>

      <!-- Histórico -->
      <div class="card">
        <div class="card-pad pb-0">
          <p class="section-eyebrow">Histórico</p>
          <h2 class="text-lg font-bold tracking-tight">Acumulado general</h2>
        </div>
        <div class="card-pad">
          ${cardHistorico()}
        </div>
      </div>

    </section>`;

  // ---- Eventos ----
  const ref = root;
  ref.querySelector('#s-anio')?.addEventListener('change', (e) => { _filtro.anio = Number(e.target.value); renderEstadisticas(ref); });
  ref.querySelector('#s-mes')?.addEventListener('change', (e) => { _filtro.mes = e.target.value === 'todos' ? 'todos' : Number(e.target.value); renderEstadisticas(ref); });
  ref.querySelector('#btn-periodo-actual')?.addEventListener('click', () => {
    _filtro = { anio: anioActual, mes: 'todos' };
    renderEstadisticas(ref);
  });

  // Tooltips de las gráficas
  ref.querySelectorAll('.chart-wrap').forEach((w) => activarTooltip(w));
}

function etiquetaPeriodo() {
  return _filtro.mes === 'todos' ? `Año ${_filtro.anio}` : `${nombreMes(_filtro.mes)} ${_filtro.anio}`;
}

// ============================================================================
//  CÁLCULOS
// ============================================================================

function pagosDelPeriodo() {
  return state.pagos.filter((p) => {
    if (Number(p.anio) !== Number(_filtro.anio)) return false;
    if (_filtro.mes !== 'todos' && Number(p.mes) !== Number(_filtro.mes)) return false;
    return true;
  });
}

function estudiantesActivos() {
  return state.estudiantes.filter((e) => e.activo !== false && !e.exento);
}

function calcularStats() {
  const pagos = pagosDelPeriodo();
  const activos = estudiantesActivos();

  // Meses que abarcan el filtro: 12 para "todo el año", 1 para un mes.
  // Al calcular el esperado de un año usamos sólo los meses YA TRANSCURRIDOS
  // (o con pagos registrados): si no, el esperado de 12 meses comparado con
  // lo cobrado hasta hoy da la falsa impresión de estar muy lejos de la meta.
  const { anio: anioActual, mes: mesActual } = periodoActual();
  const meses = _filtro.mes === 'todos' ? 12 : 1;

  const esperadoMensual = activos.reduce((a, e) => a + montoDe(e), 0);

  let mesesEsperados = meses;
  if (_filtro.mes === 'todos') {
    if (Number(_filtro.anio) === anioActual) {
      // Año en curso: hasta el mes actual.
      mesesEsperados = mesActual;
    } else {
      // Año pasado o futuro: 12 meses (o los que tengan pagos registrados).
      const conPagos = new Set(
        state.pagos.filter((p) => Number(p.anio) === Number(_filtro.anio)).map((p) => Number(p.mes))
      );
      mesesEsperados = Math.max(1, Math.min(12, conPagos.size));
    }
  }

  const esperado = esperadoMensual * mesesEsperados;

  const recaudadoBruto = pagos
    .filter((p) => p.estado === 'pagado')
    .reduce((a, p) => a + Number(p.monto || 0), 0);
  // Se limita al esperado: si el precio de un nivel cambió tras el pago,
  // el % no debe rebasar 100%.
  const recaudado = Math.min(recaudadoBruto, esperado);

  const cobrados = new Set(pagos.filter((p) => p.estado === 'pagado').map((p) => p.estudiante_id)).size;

  // Pagos registrados en el período que no están pagados.
  const pendientes = pagos.filter((p) => p.estado !== 'pagado').length;

  // Por nivel
  const mapa = new Map();
  for (const e of activos) {
    const clave = e.nivel_id || 'sin';
    if (!mapa.has(clave)) {
      const nivel = state.niveles.find((n) => n.id === e.nivel_id);
      mapa.set(clave, { nombre: nivel?.nombre || 'Sin nivel', color: colorNivel(nivel), pagado: 0, esperado: 0 });
    }
    const fila = mapa.get(clave);
    fila.esperado += montoDe(e) * meses;
    // Suma TODOS los pagos pagados del período (no sólo el primero):
    // con el filtro "Todo el año" hay hasta 12 pagos por estudiante.
    fila.pagado += pagos
      .filter((x) => x.estudiante_id === e.id && x.estado === 'pagado')
      .reduce((a, x) => a + Number(x.monto || 0), 0);
  }
  const porNivel = [...mapa.values()]
    .filter((n) => n.esperado > 0)
    .map((n) => ({ ...n, pct: Math.round((n.pagado / n.esperado) * 100) }))
    .sort((a, b) => b.pagado - a.pagado);

  // Agregado por mes del año
  const porMes = [];
  for (let m = 1; m <= 12; m++) {
    const mp = state.pagos.filter((p) => Number(p.anio) === Number(_filtro.anio) && Number(p.mes) === m);
    const pagado = mp.filter((p) => p.estado === 'pagado').reduce((a, p) => a + Number(p.monto || 0), 0);
    porMes.push({ mes: m, pagado, pendiente: Math.max(0, esperadoMensual - pagado), esperado: esperadoMensual });
  }

  const conDatos = porMes.filter((m) => m.esperado > 0);
  const pcts = conDatos.map((m) => Math.round((m.pagado / m.esperado) * 100));
  const pico = porMes.reduce((best, m) => (m.pagado > (best?.pagado ?? -1) ? m : best), null);

  const anualRecaudado = state.pagos
    .filter((p) => Number(p.anio) === Number(_filtro.anio) && p.estado === 'pagado')
    .reduce((a, p) => a + Number(p.monto || 0), 0);
  const anualEsperado = esperadoMensual * mesesEsperados;

  // Histórico global: sólo hasta el mes actual (no se cobra lo que no ha llegado).
  const histRecaudado = state.pagos
    .filter((p) => p.estado === 'pagado')
    .reduce((a, p) => a + Number(p.monto || 0), 0);
  // Histórico global: meses transcurridos desde el primer pago registrado
  // hasta el mes actual (no se cobra lo que todavía no ha llegado).
  const mesesConDatos = new Set(
    state.pagos.filter((p) => p.estado === 'pagado').map((p) => `${p.anio}-${p.mes}`)
  ).size;
  const histEsperado = activos.reduce((a, e) => a + montoDe(e), 0) * Math.max(1, Math.min(12, mesesConDatos));

  return {
    recaudado,
    esperado,
    pendiente: Math.max(0, esperado - recaudado),
    pct: esperado > 0 ? Math.round((recaudado / esperado) * 100) : 0,
    cobrados,
    pendientes,
    jugadores: activos.length,
    meses,
    porNivel,
    porMes,
    minimo: pcts.length ? Math.min(...pcts) : null,
    maximo: pcts.length ? Math.max(...pcts) : null,
    promedio: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null,
    pico,
    anualRecaudado,
    anualEsperado,
    histRecaudado,
    histEsperado,
    histPct: histEsperado > 0 ? Math.round((histRecaudado / histEsperado) * 100) : 0,
  };
}

function calcularAnterior() {
  if (_filtro.mes === 'todos') {
    const anioPrev = Number(_filtro.anio) - 1;
    const activos = estudiantesActivos();
    const esperado = activos.reduce((a, e) => a + montoDe(e), 0) * 12;
    const recaudado = state.pagos
      .filter((p) => Number(p.anio) === anioPrev && p.estado === 'pagado')
      .reduce((a, p) => a + Number(p.monto || 0), 0);
    return {
      recaudado,
      pendiente: Math.max(0, esperado - recaudado),
      pct: esperado > 0 ? Math.round((recaudado / esperado) * 100) : 0,
    };
  }

  const prev = sumarMeses(Number(_filtro.anio), Number(_filtro.mes), -1);
  const activos = estudiantesActivos();
  const esperado = activos.reduce((a, e) => a + montoDe(e), 0);
  const recaudado = state.pagos
    .filter((p) => Number(p.anio) === prev.anio && Number(p.mes) === prev.mes && p.estado === 'pagado')
    .reduce((a, p) => a + Number(p.monto || 0), 0);
  return {
    recaudado,
    pendiente: Math.max(0, esperado - recaudado),
    pct: esperado > 0 ? Math.round((recaudado / esperado) * 100) : 0,
  };
}

// ============================================================================
//  BLOQUES
// ============================================================================

function statBlock(label, value, sub, delta, tone) {
  return `
    <div class="kpi-block">
      <span class="kpi-accent is-${tone}"></span>
      <div class="kpi-head">
        <span class="stat-label">${escapeHTML(label)}</span>
        ${delta ? `<span class="kpi-delta-pill is-${delta.tipo}">${delta.flecha} ${escapeHTML(delta.texto)}</span>` : ''}
      </div>
      <div class="stat-value">${escapeHTML(value)}</div>
      <div class="stat-sub">${escapeHTML(sub)}</div>
    </div>`;
}

/**
 * Calcula la flecha y el texto del delta contra el período anterior.
 * @param {boolean} esPorcentaje
 * @param {boolean} menorEsMejor true para "Pendiente"
 */
function deltaInfo(actual, anterior, esPorcentaje, menorEsMejor) {
  if (anterior === 0 && actual === 0) return { tipo: 'flat', flecha: '·', texto: 'sin datos' };
  if (anterior === 0) return { tipo: 'flat', flecha: '↑', texto: 'nuevo' };

  const diff = actual - anterior;
  if (Math.abs(diff) < 0.01) return { tipo: 'flat', flecha: '·', texto: 'sin cambios' };

  const sube = diff > 0;
  const bueno = menorEsMejor ? !sube : sube;
  const texto = esPorcentaje
    ? `${Math.abs(diff).toFixed(1)} pts`
    : `${Math.abs(Math.round(diff)).toLocaleString('es-MX')}`;

  return { tipo: bueno ? 'up' : 'down', flecha: sube ? '↑' : '↓', texto };
}

// ============================================================================
//  GRÁFICAS SVG
// ============================================================================

function graficoBarras() {
  const activos = estudiantesActivos();
  const esperadoMensual = activos.reduce((a, e) => a + montoDe(e), 0);
  const { anio } = _filtro;

  const datos = [];
  for (let m = 1; m <= 12; m++) {
    const mp = state.pagos.filter((p) => Number(p.anio) === anio && Number(p.mes) === m);
    const pagado = mp.filter((p) => p.estado === 'pagado').reduce((a, p) => a + Number(p.monto || 0), 0);
    datos.push({ mes: m, pagado, pendiente: Math.max(0, esperadoMensual - pagado) });
  }

  const maxVal = Math.max(esperadoMensual, ...datos.map((d) => d.pagado), 1);
  const escala = niceCeil(maxVal);
  const { anio: anioActual, mes: mesActual } = periodoActual();

  const W = 720, H = 260;
  const padTop = 16, padBottom = 40, padLeft = 52, padRight = 12;
  const plotH = H - padTop - padBottom;
  const plotW = W - padLeft - padRight;
  const gap = plotW / 12;
  const ancho = Math.min(38, gap * 0.62);

  const gridlines = [];
  for (let i = 0; i <= 4; i++) {
    const v = (escala / 4) * i;
    const y = padTop + plotH - (v / escala) * plotH;
    gridlines.push(`
      <line x1="${padLeft}" y1="${y}" x2="${W - padRight}" y2="${y}" stroke="#E4E4E7" stroke-width="1" stroke-dasharray="3 3" />
      <text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="#A1A1AA">${escapeHTML(dineroCompacto(v))}</text>`);
  }

  const barras = datos.map((d, i) => {
    const cx = padLeft + gap * i + gap / 2;
    const x = cx - ancho / 2;
    const yBase = padTop + plotH;
    const hPag = (d.pagado / escala) * plotH;
    const hEsp = (d.pendiente / escala) * plotH;
    const esActual = anio === anioActual && d.mes === mesActual;
    const pct = esperadoMensual > 0 ? Math.round((d.pagado / esperadoMensual) * 100) : 0;

    return `
      <g data-nombre="${escapeHTML(nombreMes(d.mes))}"
         data-valor="${escapeHTML(formatoMXN(d.pagado))}"
         data-etiqueta="Recaudado"
         data-extra-pendiente="${escapeHTML(formatoMXN(d.pendiente))}"
         data-extra-porcentaje="${pct}%">
        ${esActual ? `<rect x="${cx - gap / 2 + 2}" y="${padTop}" width="${gap - 4}" height="${plotH}" fill="#F4F6F9" rx="4" />` : ''}
        <rect x="${x}" y="${yBase - hPag}" width="${ancho}" height="${hPag}" fill="var(--iafe-primary)" rx="3" />
        <rect x="${x}" y="${yBase - hPag - hEsp}" width="${ancho}" height="${hEsp}" fill="#E4E4E7" rx="3" />
        <text x="${cx}" y="${yBase + 18}" text-anchor="middle" font-size="11"
              font-weight="${esActual ? '700' : '400'}" fill="${esActual ? '#003366' : '#71717A'}">${escapeHTML(mesCorto(d.mes))}</text>
        <rect class="stat-bar-hit" x="${cx - gap / 2}" y="${padTop}" width="${gap}" height="${plotH}" fill="transparent" />
      </g>`;
  }).join('');

  return `
    <div class="chart-wrap" data-chart="barras">
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de barras de recaudación mensual">
        ${gridlines.join('')}
        ${barras}
      </svg>
      <div class="chart-tooltip" id="tt-barras"></div>
    </div>`;
}

function graficoLineas() {
  const activos = estudiantesActivosSafe();
  const esperadoMensual = activos.reduce((a, e) => a + montoDe(e), 0);
  const { anio } = _filtro;

  const puntos = [];
  for (let m = 1; m <= 12; m++) {
    const mp = state.pagos.filter((p) => Number(p.anio) === anio && Number(p.mes) === m);
    const pagado = mp.filter((p) => p.estado === 'pagado').reduce((a, p) => a + Number(p.monto || 0), 0);
    const pct = esperadoMensual > 0 ? (pagado / esperadoMensual) * 100 : 0;
    puntos.push({ mes: m, pct, pagado });
  }

  const conDatos = puntos.filter((p) => esperadoMensual > 0);
  const promedio = conDatos.length ? conDatos.reduce((a, p) => a + p.pct, 0) / conDatos.length : 0;

  const W = 720, H = 240;
  const padTop = 16, padBottom = 40, padLeft = 44, padRight = 16;
  const plotH = H - padTop - padBottom;
  const plotW = W - padLeft - padRight;

  const x = (i) => padLeft + (plotW / 11) * i;
  const y = (pct) => padTop + plotH - (Math.max(0, Math.min(100, pct)) / 100) * plotH;

  const gridlines = [];
  for (let i = 0; i <= 4; i++) {
    const v = 25 * i;
    const yy = y(v);
    gridlines.push(`
      <line x1="${padLeft}" y1="${yy}" x2="${W - padRight}" y2="${yy}" stroke="#E4E4E7" stroke-width="1" stroke-dasharray="3 3" />
      <text x="${padLeft - 8}" y="${yy + 4}" text-anchor="end" font-size="10" fill="#A1A1AA">${v}%</text>`);
  }

  const coords = puntos.map((p, i) => ({ x: x(i), y: y(p.pct), ...p }));
  const path = smoothPath(coords);
  const area = `${path} L ${coords[11].x} ${padTop + plotH} L ${coords[0].x} ${padTop + plotH} Z`;
  const yProm = y(promedio);

  const { anio: anioActual, mes: mesActual } = periodoActual();

  const dots = coords.map((c, i) => {
    const esActual = anio === anioActual && c.mes === mesActual;
    return `
      <g data-nombre="${escapeHTML(nombreMes(c.mes))}"
         data-valor="${Math.round(c.pct)}%"
         data-etiqueta="Cobrado"
         data-extra-recaudado="${escapeHTML(formatoMXN(c.pagado))}">
        <circle class="stat-dot" cx="${c.x}" cy="${c.y}" r="${esActual ? 6 : 4}"
                fill="${esActual ? 'var(--iafe-primary)' : '#fff'}" stroke="var(--iafe-primary)" stroke-width="2" />
        <rect class="stat-bar-hit" x="${c.x - (plotW / 11) / 2}" y="${padTop}" width="${plotW / 11}" height="${plotH}" fill="transparent" />
      </g>`;
  }).join('');

  const labels = coords.map((c, i) => {
    const esActual = anio === anioActual && c.mes === mesActual;
    return `<text x="${c.x}" y="${padTop + plotH + 20}" text-anchor="middle" font-size="11"
             font-weight="${esActual ? '700' : '400'}" fill="${esActual ? '#003366' : '#71717A'}">${escapeHTML(mesCorto(c.mes))}</text>`;
  }).join('');

  return `
    <div class="chart-wrap" data-chart="lineas">
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de evolución del porcentaje cobrado">
        <defs>
          <linearGradient id="gradArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#003366" stop-opacity="0.18" />
            <stop offset="100%" stop-color="#003366" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        ${gridlines.join('')}
        <path d="${area}" fill="url(#gradArea)" />
        <path d="${path}" fill="none" stroke="var(--iafe-primary)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
        <line x1="${padLeft}" y1="${yProm}" x2="${W - padRight}" y2="${yProm}"
              stroke="var(--iafe-secondary)" stroke-width="1.5" stroke-dasharray="5 4" />
        <text x="${W - padRight}" y="${yProm - 6}" text-anchor="end" font-size="10" fill="var(--iafe-secondary-dark)" font-weight="600">
          Promedio ${Math.round(promedio)}%
        </text>
        ${dots}
        ${labels}
      </svg>
      <div class="chart-tooltip" id="tt-lineas"></div>
    </div>`;
}

function estudiantesActivosSafe() {
  return state.estudiantes.filter((e) => e.activo !== false && !e.exento);
}

function graficoDonut(porNivel) {
  const total = porNivel.reduce((a, n) => a + n.pagado, 0);
  if (total <= 0) {
    return `<div class="notes-empty">Sin recaudación en el período para mostrar.</div>`;
  }

  const size = 200, r = 78, grosor = 22;
  const c = size / 2;
  const circunferencia = 2 * Math.PI * r;
  let offset = 0;

  const segmentos = porNivel.filter((n) => n.pagado > 0).map((n) => {
    const frac = n.pagado / total;
    const largo = frac * circunferencia;
    const seg = `
      <circle class="donut-seg" cx="${c}" cy="${c}" r="${r}" fill="none"
              stroke="${escapeHTML(n.color)}" stroke-width="${grosor}"
              stroke-dasharray="${largo} ${circunferencia - largo}"
              stroke-dashoffset="${-offset}"
              transform="rotate(-90 ${c} ${c})"
              data-nombre="${escapeHTML(n.nombre)}"
              data-valor="${escapeHTML(formatoMXN(n.pagado))}"
              data-etiqueta="Recaudado"
              data-extra-porcentaje="${Math.round(frac * 100)}%" />`;
    offset += largo;
    return seg;
  }).join('');

  return `
    <div class="flex flex-col sm:flex-row items-center gap-6">
      <div class="chart-wrap shrink-0" data-chart="donut">
        <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Gráfico de pastel por nivel">
          ${segmentos}
          <text x="${c}" y="${c - 4}" text-anchor="middle" font-size="18" font-weight="700" fill="#09090B">${escapeHTML(dineroCompacto(total))}</text>
          <text x="${c}" y="${c + 16}" text-anchor="middle" font-size="10" fill="#71717A">${porNivel.filter((n) => n.pagado > 0).length} niveles</text>
        </svg>
        <div class="chart-tooltip" id="tt-donut"></div>
      </div>
      <div class="flex flex-col gap-2 w-full">
        ${porNivel.filter((n) => n.pagado > 0).map((n) => `
          <div class="flex items-center justify-between gap-3 text-xs">
            <span class="flex items-center gap-2 min-w-0">
              <span class="w-2.5 h-2.5 rounded-sm shrink-0" style="background:${escapeHTML(n.color)}"></span>
              <span class="truncate">${escapeHTML(n.nombre)}</span>
            </span>
            <span class="tabular font-semibold shrink-0">${Math.round((n.pagado / total) * 100)}%</span>
          </div>`).join('')}
      </div>
    </div>`;
}

function cardHistorico() {
  const activos = estudiantesActivos();
  const esperadoMensual = activos.reduce((a, e) => a + montoDe(e), 0);
  const recaudado = state.pagos.filter((p) => p.estado === 'pagado').reduce((a, p) => a + Number(p.monto || 0), 0);
  const esperado = esperadoMensual * 12;
  const pendiente = Math.max(0, esperado - recaudado);
  const pct = esperado > 0 ? Math.round((recaudado / esperado) * 100) : 0;

  return `
    <div class="progress progress-lg mb-4">
      <div class="bar-paid" style="width:${Math.min(100, pct)}%"></div>
    </div>
    <div class="grid grid-cols-3 gap-4 text-center">
      <div>
        <div class="section-eyebrow">Esperado</div>
        <div class="font-bold tabular">${escapeHTML(formatoMXN(esperado))}</div>
      </div>
      <div>
        <div class="section-eyebrow">Recaudado</div>
        <div class="font-bold tabular text-success">${escapeHTML(formatoMXN(recaudado))}</div>
      </div>
      <div>
        <div class="section-eyebrow">Pendiente</div>
        <div class="font-bold tabular text-warning">${escapeHTML(formatoMXN(pendiente))}</div>
      </div>
    </div>`;
}

// ============================================================================
//  CURVA SUAVIZADA (Catmull-Rom → Bézier)
// ============================================================================

function smoothPath(coords) {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;

  let d = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i - 1] || coords[i];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[i + 2] || p2;

    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

function niceCeil(n) {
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
