// ui/export.js -- exportacao do recorte atual em CSV e XLSX

import * as state from '../state.js';
import * as data from '../data.js';
import { matchesFilter } from './state-filter.js';
import { dbg } from '../utils/debug.js';

const $csvBtn = document.getElementById('export-csv-btn');
const $xlsxBtn = document.getElementById('export-xlsx-btn');

export function init() {
  $csvBtn.addEventListener('click', exportCSV);
  $xlsxBtn.addEventListener('click', exportXLSX);

  state.on('selection:changed', updateButtons);
  state.on('data:ready', updateButtons);
  state.on('filter:changed', updateButtons);
  updateButtons();
}

function updateButtons() {
  const hasData = state.ui.namesLoaded && state.muniData.size > 0;
  $csvBtn.disabled = !hasData;
  $xlsxBtn.disabled = !hasData;
}

function buildExportData() {
  const themeId = state.ui.activeTheme;
  const subvar = state.ui.activeSubvar;
  const theme = data.THEMES[themeId];
  const selectedOnly = state.selection.size > 0;
  const codes = selectedOnly
    ? [...state.selection.keys()]
    : [...state.muniData.keys()].filter((code) => matchesFilter(code));

  const headers = ['Codigo IBGE', 'Municipio', 'UF', 'Grupo', 'Populacao'];
  const hasThemeCol = themeId !== 'populacao' && theme?.loaded;

  if (hasThemeCol) {
    const label = subvar
      ? theme.subvars?.find((s) => s.id === subvar)?.label || theme.label
      : theme.label;
    headers.push(label);
  }

  const rows = codes.map((code) => {
    const d = state.muniData.get(code) || {};
    const row = [code, d.name || '', d.uf || '', state.selection.get(code) || '', d.pop ?? ''];

    if (hasThemeCol) {
      const val = data.getThemeValue(code, themeId, subvar);
      row.push(val ?? '');
    }

    return row;
  });

  rows.sort((a, b) => (Number(b[4]) || 0) - (Number(a[4]) || 0));

  const ufLabel = state.ui.activeUFs?.size > 0 ? [...state.ui.activeUFs].join(', ') : 'todos';
  const metadata = [
    ['GeoDemoBrasil - Exportacao de dados'],
    ['Data', new Date().toLocaleDateString('pt-BR')],
    ['Fonte', 'IBGE - Censo Demografico 2022'],
    ['Recorte', selectedOnly ? 'municipios selecionados' : 'filtro atual'],
    ['UFs', ufLabel],
    ['Tema ativo', theme?.label || themeId],
    ['Registros', String(rows.length)],
  ];

  return { headers, rows, metadata };
}

function exportCSV() {
  const { headers, rows, metadata } = buildExportData();
  const csvContent = [
    ...metadata.map((row) => row.map(escapeCSV).join(';')),
    '',
    headers.map(escapeCSV).join(';'),
    ...rows.map((row) => row.map(escapeCSV).join(';')),
  ].join('\n');

  const bom = '\uFEFF';
  const blob = new Blob([bom + csvContent], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, generateFilename('csv'));
  dbg(`CSV exportado: ${rows.length} linhas`);
}

async function exportXLSX() {
  try {
    const XLSX = await import('xlsx');
    const { headers, rows, metadata } = buildExportData();

    const wsData = [headers, ...rows];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws['!cols'] = headers.map((_h, i) => {
      if (i === 0) return { wch: 12 };
      if (i === 1) return { wch: 35 };
      return { wch: 18 };
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Municipios');

    const wsMeta = XLSX.utils.aoa_to_sheet(metadata);
    wsMeta['!cols'] = [{ wch: 30 }, { wch: 40 }];
    XLSX.utils.book_append_sheet(wb, wsMeta, 'Metadados');

    const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    downloadBlob(blob, generateFilename('xlsx'));
    dbg(`XLSX exportado: ${rows.length} linhas`);
  } catch (err) {
    dbg(`Erro XLSX: ${err.message}`, 'error');
    alert('Erro ao gerar Excel. Tente CSV.');
  }
}

function escapeCSV(value) {
  const str = String(value ?? '');
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function generateFilename(ext) {
  const date = new Date().toISOString().slice(0, 10);
  return `geodemo-brasil_${date}.${ext}`;
}
