// main.js -- entry point, orquestra boot e permalink

import './styles/main.css';
import './styles/sidebar.css';
import './styles/map.css';
import './styles/components.css';

import { createMap } from './map.js';
import * as state from './state.js';
import * as data from './data.js';
import * as choropleth from './choropleth.js';
import { renderMunicipalities, renderStateBorders, refreshStyles } from './layers.js';
import { dbg } from './utils/debug.js';

import * as sidebar from './ui/sidebar.js';
import * as search from './ui/search.js';
import * as stats from './ui/stats.js';
import * as selectedList from './ui/selected-list.js';
import * as radius from './ui/radius.js';
import * as themeSelector from './ui/theme-selector.js';
import * as groups from './ui/groups.js';
import * as comparison from './ui/comparison.js';
import * as exportModule from './ui/export.js';
import * as ranking from './ui/ranking.js';
import * as histogram from './ui/histogram.js';
import * as stateFilter from './ui/state-filter.js';
import * as themeToggle from './ui/theme-toggle.js';
import * as aggregation from './ui/aggregation.js';
import * as scatter from './ui/scatter.js';

const $overlay = document.getElementById('loading-overlay');
const $progressBar = document.getElementById('progress-bar');
const $loadingStatus = document.getElementById('loading-status');
const $loadingError = document.getElementById('loading-error');
const $dismissError = document.getElementById('dismiss-error');
let mapRef = null;
let hashRestoreView = null;

function setProgress(pct, text) {
  $progressBar.style.width = `${pct}%`;
  $progressBar.setAttribute('aria-valuenow', String(pct));
  $loadingStatus.textContent = text;
}

function showError(msg) {
  $loadingError.textContent = msg;
  $loadingError.classList.add('visible');
  $dismissError.classList.remove('hidden');
}

function hideOverlay() {
  setProgress(100, 'Pronto.');
  setTimeout(() => $overlay.classList.add('hidden'), 300);
}

// -- Permalink (URL hash) --
// formato: #t=renda&sv=renda_media&a=3100104,3550308&b=2304400

function encodeHash() {
  const parts = [`t=${state.ui.activeTheme}`];
  if (state.ui.activeSubvar) {
    parts.push(`sv=${state.ui.activeSubvar}`);
  }
  const codesA = state.getGroupCodes('A');
  const codesB = state.getGroupCodes('B');
  if (codesA.length > 0) parts.push(`a=${codesA.join(',')}`);
  if (codesB.length > 0) parts.push(`b=${codesB.join(',')}`);
  if (state.ui.activeUFs?.size > 0) parts.push(`uf=${[...state.ui.activeUFs].join(',')}`);
  if (state.ui.activePanel) parts.push(`p=${state.ui.activePanel}`);
  if (state.ui.compareA) parts.push(`ca=${state.ui.compareA}`);
  if (state.ui.compareB) parts.push(`cb=${state.ui.compareB}`);
  if (state.ui.scatterX) parts.push(`x=${state.ui.scatterX}`);
  if (state.ui.scatterY) parts.push(`y=${state.ui.scatterY}`);
  if (state.ui.aggregateIndicator) parts.push(`ag=${state.ui.aggregateIndicator}`);
  if (state.ui.aggregateLevel) parts.push(`agl=${state.ui.aggregateLevel}`);
  if (mapRef) {
    const center = mapRef.getCenter();
    parts.push(`lat=${center.lat.toFixed(4)}`);
    parts.push(`lng=${center.lng.toFixed(4)}`);
    parts.push(`z=${mapRef.getZoom()}`);
  }
  return '#' + parts.join('&');
}

function updateHash() {
  const hash = encodeHash();
  history.replaceState(null, '', hash);
}

function restoreFromHash() {
  const hash = location.hash.slice(1);
  if (!hash) return;

  const params = new URLSearchParams(hash);
  const themeId = params.get('t');
  const subvar = params.get('sv');
  const aStr = params.get('a');
  const bStr = params.get('b');
  const ufStr = params.get('uf');
  const panel = params.get('p');
  const compareA = params.get('ca');
  const compareB = params.get('cb');
  const scatterX = params.get('x');
  const scatterY = params.get('y');
  const aggregateIndicator = params.get('ag');
  const aggregateLevel = params.get('agl');
  const lat = parseFloat(params.get('lat'));
  const lng = parseFloat(params.get('lng'));
  const zoom = parseInt(params.get('z'), 10);

  if (themeId && data.THEMES[themeId]) {
    const $sel = document.getElementById('theme-select');
    if ($sel) $sel.value = themeId;
    state.ui.activeTheme = themeId;
  }

  if (subvar) {
    state.ui.activeSubvar = subvar;
  }

  if (aStr) {
    for (const code of aStr.split(',')) {
      if (code.trim()) state.selection.set(code.trim(), 'A');
    }
  }
  if (bStr) {
    for (const code of bStr.split(',')) {
      if (code.trim()) state.selection.set(code.trim(), 'B');
    }
  }

  if (ufStr) {
    stateFilter.setActiveUFs(ufStr.split(',').map((uf) => uf.trim()).filter(Boolean), { zoom: false });
  }

  if (compareA) state.ui.compareA = compareA;
  if (compareB) state.ui.compareB = compareB;
  if (scatterX) state.ui.scatterX = scatterX;
  if (scatterY) state.ui.scatterY = scatterY;
  if (aggregateIndicator) state.ui.aggregateIndicator = aggregateIndicator;
  if (aggregateLevel === 'uf' || aggregateLevel === 'region') state.ui.aggregateLevel = aggregateLevel;
  if (['aggregation', 'scatter', 'comparison'].includes(panel)) {
    state.ui.activePanel = panel;
  }

  if (!isNaN(lat) && !isNaN(lng) && !isNaN(zoom)) {
    hashRestoreView = { lat, lng, zoom };
  }

  if (state.selection.size > 0) {
    state.emit('selection:changed');
  }
}

// -- Boot --

async function boot() {
  dbg('Boot iniciado');

  const map = createMap();
  mapRef = map;

  // init de todos os modulos de UI
  themeToggle.init();
  sidebar.init();
  search.init();
  stats.init();
  selectedList.init();
  radius.init();
  themeSelector.init();
  groups.init();
  comparison.init();
  exportModule.init();
  ranking.init();
  histogram.init();
  stateFilter.init();
  aggregation.init();
  scatter.init();

  state.on('selection:changed', refreshStyles);

  state.on('selection:changed', updateHash);
  state.on('theme:changed', updateHash);
  state.on('subvar:changed', updateHash);
  state.on('filter:changed', updateHash);
  state.on('view:changed', updateHash);
  state.on('analysis:changed', updateHash);

  $dismissError.addEventListener('click', () => {
    $overlay.classList.add('hidden');
  });

  try {
    const geojson = await data.loadMesh(setProgress);
    renderMunicipalities(map, geojson);
    setProgress(60, 'Malha renderizada.');

    await Promise.all([
      data.loadNames(setProgress),
      data.loadPopulation(setProgress),
      data.loadStateBorders().then((borders) => renderStateBorders(map, borders)),
      data.loadMetadata(),
    ]);

    // todos os dados base carregados: nomes, populacao, areas, UFs
    // modulos que dependem de dados completos escutam este evento
    state.emit('data:ready');

    restoreFromHash();

    if (state.ui.activeTheme !== 'populacao') {
      const themeResult = await data.loadTheme(state.ui.activeTheme);
      if (!themeResult.success) {
        showError(themeResult.message || 'Tema do link indisponivel.');
        state.ui.activeTheme = 'populacao';
        state.ui.activeSubvar = null;
      }
    }

    // sincroniza os selects de tema/subvar com o estado restaurado do hash
    themeSelector.syncUI();
    aggregation.syncUI();
    scatter.syncUI();

    choropleth.reapplyAll();
    choropleth.updateLegend(map);

    if (hashRestoreView) {
      map.setView([hashRestoreView.lat, hashRestoreView.lng], hashRestoreView.zoom);
    }
    map.on('moveend', updateHash);

    if (state.ui.activePanel === 'aggregation') aggregation.show();
    if (state.ui.activePanel === 'scatter') scatter.show();
    if (state.ui.activePanel === 'comparison' && state.selection.size > 0) comparison.show();

    hideOverlay();
    dbg('Boot completo');
  } catch (err) {
    console.error('Erro fatal:', err);
    dbg(`ERRO FATAL: ${err.message}`, 'error');
    setProgress(0, 'Erro.');
    showError(`Falha ao carregar dados. ${err.message}`);
  }
}

boot();
