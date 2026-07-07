// ui/comparison.js -- painel de comparacao side-by-side entre grupos A e B

import * as state from '../state.js';
import * as analytics from '../analytics.js';
import { fmtPop, escapeHtml } from '../utils/format.js';
import { getCompareBtn } from './groups.js';
import { loadChartJS, buildChartOptions } from './charts.js';

const $panel = document.getElementById('comparison-panel');
const $content = document.getElementById('comparison-content');
const $charts = document.getElementById('comparison-charts');
const $close = document.getElementById('close-comparison');

let chart = null;
let visible = false;

export function init() {
  getCompareBtn().addEventListener('click', show);
  $close.addEventListener('click', hide);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$panel.classList.contains('hidden')) {
      hide();
    }
  });

  state.on('selection:changed', () => {
    if (visible) render();
  });
}

export async function show() {
  const codesA = state.getGroupCodes('A');
  const codesB = state.getGroupCodes('B');
  if (codesA.length === 0 || codesB.length === 0) return;

  visible = true;
  state.ui.activePanel = 'comparison';
  state.emit('view:changed');
  $panel.classList.remove('hidden');
  await render();
}

function hide() {
  visible = false;
  if (state.ui.activePanel === 'comparison') {
    state.ui.activePanel = null;
    state.emit('view:changed');
  }
  $panel.classList.add('hidden');
  destroyChart();
}

async function render() {
  const codesA = state.getGroupCodes('A');
  const codesB = state.getGroupCodes('B');
  if (codesA.length === 0 || codesB.length === 0) {
    hide();
    return;
  }

  renderControls();

  const loadResult = await analytics.ensureIndicatorsLoaded([state.ui.compareA, state.ui.compareB]);
  if (!loadResult.success) {
    $charts.innerHTML = '';
    $content.insertAdjacentHTML(
      'beforeend',
      `<div class="analysis-empty">${escapeHtml(loadResult.message || 'Dados indisponiveis.')}</div>`
    );
    return;
  }

  const rows = buildRows(codesA, codesB);
  renderTable(rows);
  await renderChart(rows);
}

function renderControls() {
  const options = analytics
    .getIndicatorOptions()
    .map((indicator) => `<option value="${indicator.id}">${escapeHtml(indicator.label)}</option>`)
    .join('');

  $content.innerHTML =
    '<div class="analysis-controls comparison-controls">' +
    `<select id="comparison-indicator-a">${options}</select>` +
    `<select id="comparison-indicator-b">${options}</select>` +
    '</div>' +
    '<div id="comparison-table-wrap"></div>';

  const $a = $content.querySelector('#comparison-indicator-a');
  const $b = $content.querySelector('#comparison-indicator-b');
  $a.value = state.ui.compareA;
  $b.value = state.ui.compareB;
  $a.addEventListener('change', () => {
    state.ui.compareA = $a.value;
    state.emit('analysis:changed');
    render();
  });
  $b.addEventListener('change', () => {
    state.ui.compareB = $b.value;
    state.emit('analysis:changed');
    render();
  });
}

function buildRows(codesA, codesB) {
  const baseA = analytics.aggregateCodes(codesA, 'populacao');
  const baseB = analytics.aggregateCodes(codesB, 'populacao');
  const rows = [
    {
      label: 'Municipios',
      aRaw: codesA.length,
      bRaw: codesB.length,
      a: fmtPop(codesA.length),
      b: fmtPop(codesB.length),
    },
    {
      label: 'Populacao total',
      aRaw: baseA.totalPop,
      bRaw: baseB.totalPop,
      a: fmtPop(baseA.totalPop),
      b: fmtPop(baseB.totalPop),
    },
  ];

  for (const indicatorId of [state.ui.compareA, state.ui.compareB]) {
    const indicator = analytics.getIndicator(indicatorId);
    const aggA = analytics.aggregateCodes(codesA, indicatorId);
    const aggB = analytics.aggregateCodes(codesB, indicatorId);
    rows.push({
      label: indicator.label,
      aRaw: aggA.value,
      bRaw: aggB.value,
      a: analytics.formatIndicatorValue(aggA.value, indicatorId),
      b: analytics.formatIndicatorValue(aggB.value, indicatorId),
    });
  }

  return rows;
}

function renderTable(rows) {
  const $wrap = $content.querySelector('#comparison-table-wrap');
  $wrap.innerHTML =
    '<table class="comp-table">' +
    '<thead><tr><th>Metrica</th><th class="col-a">Grupo A</th><th class="col-b">Grupo B</th></tr></thead>' +
    '<tbody>' +
    rows
      .map((row) => (
        `<tr><td>${escapeHtml(row.label)}</td>` +
        `<td class="col-a">${escapeHtml(row.a)}</td>` +
        `<td class="col-b">${escapeHtml(row.b)}</td></tr>`
      ))
      .join('') +
    '</tbody></table>';
}

async function renderChart(rows) {
  $charts.innerHTML =
    '<div class="comp-chart-wrap"><canvas id="comp-bar-chart"></canvas></div>';

  try {
    const ChartModule = await loadChartJS();
    const canvas = document.getElementById('comp-bar-chart');
    if (!canvas) return;

    const style = getComputedStyle(document.documentElement);
    const colorA = style.getPropertyValue('--color-group-a').trim() || '#3498db';
    const colorB = style.getPropertyValue('--color-group-b').trim() || '#e74c3c';
    const labels = rows.map((row) => row.label);
    const valuesA = rows.map((row) => normalizeForChart(row.aRaw, row.bRaw, 'a'));
    const valuesB = rows.map((row) => normalizeForChart(row.aRaw, row.bRaw, 'b'));

    destroyChart();
    chart = new ChartModule.Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Grupo A',
            data: valuesA,
            backgroundColor: colorA + 'b3',
            borderColor: colorA,
            borderWidth: 1,
          },
          {
            label: 'Grupo B',
            data: valuesB,
            backgroundColor: colorB + 'b3',
            borderColor: colorB,
            borderWidth: 1,
          },
        ],
      },
      options: buildChartOptions({
        scales: {
          y: {
            min: 0,
            max: 100,
          },
        },
      }),
    });
  } catch (_) {
    $charts.innerHTML =
      '<p style="color:var(--text-muted);font-size:12px;padding:8px">Grafico indisponivel.</p>';
  }
}

function normalizeForChart(a, b, group) {
  const av = Number(a) || 0;
  const bv = Number(b) || 0;
  const max = Math.max(Math.abs(av), Math.abs(bv));
  if (max === 0) return 0;
  return Math.round(((group === 'a' ? av : bv) / max) * 1000) / 10;
}

function destroyChart() {
  if (chart) {
    chart.destroy();
    chart = null;
  }
}
