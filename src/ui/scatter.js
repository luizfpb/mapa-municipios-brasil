// ui/scatter.js -- correlacao entre dois indicadores municipais

import * as state from '../state.js';
import * as analytics from '../analytics.js';
import { matchesFilter } from './state-filter.js';
import { loadChartJS, buildChartOptions } from './charts.js';
import { escapeHtml, fmtDec } from '../utils/format.js';

let $panel = null;
let $toggleBtn = null;
let $x = null;
let $y = null;
let $summary = null;
let $canvas = null;
let chart = null;
let visible = false;
let currentPairs = [];

export function init() {
  const container = document.getElementById('map-container');

  $toggleBtn = document.createElement('button');
  $toggleBtn.id = 'scatter-toggle';
  $toggleBtn.className = 'btn btn-ghost map-action map-action-scatter';
  $toggleBtn.textContent = 'Correlacao';
  $toggleBtn.title = 'Dispersao entre indicadores';
  container.appendChild($toggleBtn);

  $panel = document.createElement('div');
  $panel.id = 'scatter-panel';
  $panel.className = 'analysis-panel hidden';
  $panel.innerHTML =
    '<div class="analysis-header">' +
    '<span class="analysis-title">Correlacao municipal</span>' +
    '<button class="btn-close" id="scatter-close" aria-label="Fechar correlacao">&times;</button>' +
    '</div>' +
    '<div class="analysis-controls">' +
    '<select id="scatter-x"></select>' +
    '<select id="scatter-y"></select>' +
    '</div>' +
    '<div id="scatter-summary" class="analysis-summary"></div>' +
    '<div class="scatter-canvas-wrap"><canvas id="scatter-canvas"></canvas></div>';
  container.appendChild($panel);

  $x = $panel.querySelector('#scatter-x');
  $y = $panel.querySelector('#scatter-y');
  $summary = $panel.querySelector('#scatter-summary');
  $canvas = $panel.querySelector('#scatter-canvas');

  const options = analytics
    .getIndicatorOptions()
    .map((indicator) => `<option value="${indicator.id}">${escapeHtml(indicator.label)}</option>`)
    .join('');
  $x.innerHTML = options;
  $y.innerHTML = options;

  state.ui.scatterX = state.ui.scatterX || 'renda';
  state.ui.scatterY = state.ui.scatterY || 'educacao';
  syncUI();

  $toggleBtn.addEventListener('click', () => (visible ? hide() : show()));
  $panel.querySelector('#scatter-close').addEventListener('click', hide);
  $x.addEventListener('change', onIndicatorChange);
  $y.addEventListener('change', onIndicatorChange);

  state.on('filter:changed', refresh);
  state.on('data:loaded', refresh);
}

export async function show() {
  visible = true;
  state.ui.activePanel = 'scatter';
  state.emit('view:changed');
  $panel.classList.remove('hidden');
  $toggleBtn.classList.add('active');
  await refresh();
}

export function hide() {
  visible = false;
  if (state.ui.activePanel === 'scatter') {
    state.ui.activePanel = null;
    state.emit('view:changed');
  }
  $panel.classList.add('hidden');
  $toggleBtn.classList.remove('active');
}

export function syncUI() {
  if (!$x) return;
  $x.value = state.ui.scatterX || 'renda';
  $y.value = state.ui.scatterY || 'educacao';
}

function onIndicatorChange() {
  state.ui.scatterX = $x.value;
  state.ui.scatterY = $y.value;
  state.emit('analysis:changed');
  refresh();
}

async function refresh() {
  if (!visible || !$canvas) return;
  syncUI();

  const xId = state.ui.scatterX || 'renda';
  const yId = state.ui.scatterY || 'educacao';
  const loadResult = await analytics.ensureIndicatorsLoaded([xId, yId]);
  if (!loadResult.success) {
    destroyChart();
    $summary.textContent = loadResult.message || 'Dados indisponiveis.';
    return;
  }

  currentPairs = analytics.collectPairs(xId, yId, matchesFilter);
  const r = analytics.pearson(currentPairs);
  const rText = r == null ? '-' : fmtDec(r);
  $summary.textContent = `r = ${rText} | n = ${currentPairs.length.toLocaleString('pt-BR')}`;

  if (currentPairs.length < 2) {
    destroyChart();
    return;
  }

  try {
    const ChartModule = await loadChartJS();
    const xIndicator = analytics.getIndicator(xId);
    const yIndicator = analytics.getIndicator(yId);

    destroyChart();
    chart = new ChartModule.Chart($canvas, {
      type: 'scatter',
      data: {
        datasets: [
          {
            label: `${xIndicator.label} x ${yIndicator.label}`,
            data: currentPairs.map((pair) => ({ x: pair.x, y: pair.y })),
            pointRadius: currentPairs.map((pair) => Math.max(2, Math.min(8, Math.sqrt(pair.pop || 1) / 800))),
            pointHoverRadius: 7,
            pointBackgroundColor: 'rgba(74, 144, 217, 0.55)',
            pointBorderColor: 'rgba(74, 144, 217, 0.9)',
            pointBorderWidth: 1,
          },
        ],
      },
      options: buildChartOptions({
        animation: { duration: 150 },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items) => {
                const pair = currentPairs[items[0]?.dataIndex];
                return pair ? `${pair.name} - ${pair.uf}` : '';
              },
              label: (item) => {
                const pair = currentPairs[item.dataIndex];
                if (!pair) return '';
                return [
                  `${xIndicator.label}: ${analytics.formatIndicatorValue(pair.x, xId)}`,
                  `${yIndicator.label}: ${analytics.formatIndicatorValue(pair.y, yId)}`,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            title: { display: true, text: xIndicator.label },
          },
          y: {
            title: { display: true, text: yIndicator.label },
          },
        },
      }),
    });
  } catch (_) {
    destroyChart();
    $summary.textContent = 'Grafico indisponivel.';
  }
}

function destroyChart() {
  if (chart) {
    chart.destroy();
    chart = null;
  }
}
