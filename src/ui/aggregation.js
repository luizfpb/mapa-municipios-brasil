// ui/aggregation.js -- agregacao por UF/regiao do indicador selecionado

import * as state from '../state.js';
import * as analytics from '../analytics.js';
import { matchesFilter } from './state-filter.js';
import { escapeHtml, fmtPop } from '../utils/format.js';

let $panel = null;
let $toggleBtn = null;
let $indicator = null;
let $level = null;
let $body = null;
let visible = false;

export function init() {
  const container = document.getElementById('map-container');

  $toggleBtn = document.createElement('button');
  $toggleBtn.id = 'aggregation-toggle';
  $toggleBtn.className = 'btn btn-ghost map-action map-action-aggregate';
  $toggleBtn.textContent = 'UF/Regiao';
  $toggleBtn.title = 'Agregacao por UF ou regiao';
  container.appendChild($toggleBtn);

  $panel = document.createElement('div');
  $panel.id = 'aggregation-panel';
  $panel.className = 'analysis-panel hidden';
  $panel.innerHTML =
    '<div class="analysis-header">' +
    '<span class="analysis-title">Agregacao territorial</span>' +
    '<button class="btn-close" id="aggregation-close" aria-label="Fechar agregacao">&times;</button>' +
    '</div>' +
    '<div class="analysis-controls">' +
    '<select id="aggregation-indicator"></select>' +
    '<select id="aggregation-level">' +
    '<option value="uf">UF</option>' +
    '<option value="region">Regiao</option>' +
    '</select>' +
    '</div>' +
    '<div id="aggregation-body" class="analysis-body"></div>';
  container.appendChild($panel);

  $indicator = $panel.querySelector('#aggregation-indicator');
  $level = $panel.querySelector('#aggregation-level');
  $body = $panel.querySelector('#aggregation-body');

  $indicator.innerHTML = analytics
    .getIndicatorOptions()
    .map((indicator) => `<option value="${indicator.id}">${escapeHtml(indicator.label)}</option>`)
    .join('');

  state.ui.aggregateIndicator = state.ui.aggregateIndicator || 'populacao';
  state.ui.aggregateLevel = state.ui.aggregateLevel || 'uf';
  $indicator.value = state.ui.aggregateIndicator;
  $level.value = state.ui.aggregateLevel;

  $toggleBtn.addEventListener('click', () => (visible ? hide() : show()));
  $panel.querySelector('#aggregation-close').addEventListener('click', hide);
  $indicator.addEventListener('change', () => {
    state.ui.aggregateIndicator = $indicator.value;
    state.emit('analysis:changed');
    refresh();
  });
  $level.addEventListener('change', () => {
    state.ui.aggregateLevel = $level.value;
    state.emit('analysis:changed');
    refresh();
  });

  state.on('filter:changed', refresh);
  state.on('data:loaded', refresh);
}

export async function show() {
  visible = true;
  state.ui.activePanel = 'aggregation';
  state.emit('view:changed');
  $panel.classList.remove('hidden');
  $toggleBtn.classList.add('active');
  await refresh();
}

export function hide() {
  visible = false;
  if (state.ui.activePanel === 'aggregation') {
    state.ui.activePanel = null;
    state.emit('view:changed');
  }
  $panel.classList.add('hidden');
  $toggleBtn.classList.remove('active');
}

export function syncUI() {
  if (!$indicator) return;
  $indicator.value = state.ui.aggregateIndicator || 'populacao';
  $level.value = state.ui.aggregateLevel || 'uf';
}

async function refresh() {
  if (!visible || !$body) return;
  syncUI();

  const indicatorId = state.ui.aggregateIndicator || 'populacao';
  const result = await analytics.ensureIndicatorLoaded(indicatorId);
  if (!result.success) {
    $body.innerHTML = `<div class="analysis-empty">${escapeHtml(result.message || 'Dados indisponiveis.')}</div>`;
    return;
  }

  const rows = state.ui.aggregateLevel === 'region'
    ? analytics.aggregateByRegion(indicatorId, matchesFilter)
    : analytics.aggregateByUF(indicatorId, matchesFilter);

  rows.sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));

  if (rows.length === 0) {
    $body.innerHTML = '<div class="analysis-empty">Sem dados para o recorte atual.</div>';
    return;
  }

  const tableRows = rows
    .map((row) => (
      '<tr>' +
      `<td>${escapeHtml(row.label)}</td>` +
      `<td>${analytics.formatIndicatorValue(row.value, indicatorId)}</td>` +
      `<td>${fmtPop(row.codeCount)}</td>` +
      `<td>${fmtPop(row.totalPop)}</td>` +
      '</tr>'
    ))
    .join('');

  $body.innerHTML =
    '<table class="analysis-table">' +
    '<thead><tr><th>Recorte</th><th>Valor</th><th>Munic.</th><th>Pop.</th></tr></thead>' +
    `<tbody>${tableRows}</tbody>` +
    '</table>';
}
