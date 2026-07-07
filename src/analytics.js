// analytics.js -- contratos de indicadores, agregacoes e correlacao

import * as state from './state.js';
import * as data from './data.js';
import { fmtPop, fmtDec, fmtPercent, fmtCurrency } from './utils/format.js';

export const UF_ORDER = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS',
  'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC',
  'SP', 'SE', 'TO',
];

export const REGION_BY_UF = {
  AC: 'Norte',
  AM: 'Norte',
  AP: 'Norte',
  PA: 'Norte',
  RO: 'Norte',
  RR: 'Norte',
  TO: 'Norte',
  AL: 'Nordeste',
  BA: 'Nordeste',
  CE: 'Nordeste',
  MA: 'Nordeste',
  PB: 'Nordeste',
  PE: 'Nordeste',
  PI: 'Nordeste',
  RN: 'Nordeste',
  SE: 'Nordeste',
  DF: 'Centro-Oeste',
  GO: 'Centro-Oeste',
  MS: 'Centro-Oeste',
  MT: 'Centro-Oeste',
  ES: 'Sudeste',
  MG: 'Sudeste',
  RJ: 'Sudeste',
  SP: 'Sudeste',
  PR: 'Sul',
  RS: 'Sul',
  SC: 'Sul',
};

export const REGION_ORDER = ['Norte', 'Nordeste', 'Centro-Oeste', 'Sudeste', 'Sul'];

const INDICATORS = [
  {
    id: 'populacao',
    themeId: 'populacao',
    label: 'Populacao',
    unit: 'hab.',
    aggregation: 'sum',
  },
  {
    id: 'densidade',
    themeId: 'densidade',
    label: 'Densidade demografica',
    unit: 'hab/km2',
    aggregation: 'density',
  },
  {
    id: 'urbanizacao:pct_urbana',
    themeId: 'urbanizacao',
    subvar: 'pct_urbana',
    label: '% urbana',
    unit: '%',
    aggregation: 'weightedMean',
  },
  {
    id: 'urbanizacao:pct_rural',
    themeId: 'urbanizacao',
    subvar: 'pct_rural',
    label: '% rural',
    unit: '%',
    aggregation: 'weightedMean',
  },
  {
    id: 'faixa-etaria:pct_0_14',
    themeId: 'faixa-etaria',
    subvar: 'pct_0_14',
    label: '% 0-14 anos',
    unit: '%',
    aggregation: 'weightedMean',
  },
  {
    id: 'faixa-etaria:pct_15_29',
    themeId: 'faixa-etaria',
    subvar: 'pct_15_29',
    label: '% 15-29 anos',
    unit: '%',
    aggregation: 'weightedMean',
  },
  {
    id: 'faixa-etaria:pct_30_49',
    themeId: 'faixa-etaria',
    subvar: 'pct_30_49',
    label: '% 30-49 anos',
    unit: '%',
    aggregation: 'weightedMean',
  },
  {
    id: 'faixa-etaria:pct_50_64',
    themeId: 'faixa-etaria',
    subvar: 'pct_50_64',
    label: '% 50-64 anos',
    unit: '%',
    aggregation: 'weightedMean',
  },
  {
    id: 'faixa-etaria:pct_65_mais',
    themeId: 'faixa-etaria',
    subvar: 'pct_65_mais',
    label: '% 65+ anos',
    unit: '%',
    aggregation: 'weightedMean',
  },
  {
    id: 'educacao',
    themeId: 'educacao',
    label: 'Taxa de alfabetizacao',
    unit: '%',
    aggregation: 'weightedMean',
  },
  {
    id: 'renda',
    themeId: 'renda',
    label: 'Rendimento per capita',
    unit: 'R$',
    aggregation: 'weightedMean',
  },
];

const INDICATOR_BY_ID = new Map(INDICATORS.map((indicator) => [indicator.id, indicator]));

export function getIndicatorOptions() {
  return INDICATORS.map((indicator) => ({ ...indicator }));
}

export function getIndicator(id) {
  return INDICATOR_BY_ID.get(id) || INDICATOR_BY_ID.get('populacao');
}

export function indicatorForTheme(themeId, subvar = null) {
  if (themeId === 'populacao' || themeId === 'densidade' || themeId === 'educacao' || themeId === 'renda') {
    return themeId;
  }
  return `${themeId}:${subvar || data.THEMES[themeId]?.subvars?.[0]?.id || ''}`;
}

export async function ensureIndicatorLoaded(id) {
  const indicator = getIndicator(id);
  if (!indicator || indicator.themeId === 'populacao') return { success: true };
  return data.loadTheme(indicator.themeId);
}

export async function ensureIndicatorsLoaded(ids) {
  for (const id of ids) {
    const result = await ensureIndicatorLoaded(id);
    if (!result.success) return result;
  }
  return { success: true };
}

export function getIndicatorValue(code, indicatorId) {
  const indicator = getIndicator(indicatorId);
  if (!indicator) return null;
  if (indicator.id === 'populacao') return state.muniData.get(code)?.pop ?? null;
  return data.getThemeValue(code, indicator.themeId, indicator.subvar);
}

export function formatIndicatorValue(value, indicatorId) {
  const indicator = getIndicator(indicatorId);
  if (value == null || isNaN(value)) return '-';
  switch (indicator?.unit) {
    case 'hab.':
      return fmtPop(value);
    case 'hab/km2':
      return `${fmtDec(value)} hab/km2`;
    case '%':
      return fmtPercent(value);
    case 'R$':
      return fmtCurrency(value);
    default:
      return fmtDec(value);
  }
}

export function getCodes(filterFn = null) {
  const codes = [];
  state.muniData.forEach((_d, code) => {
    if (!filterFn || filterFn(code)) codes.push(code);
  });
  return codes;
}

export function aggregateCodes(codes, indicatorId) {
  const indicator = getIndicator(indicatorId);
  let totalPop = 0;
  let totalArea = 0;
  let sum = 0;
  let weightSum = 0;
  let valueCount = 0;

  for (const code of codes) {
    const muni = state.muniData.get(code);
    const pop = Number(muni?.pop) || 0;
    const area = Number(muni?.area) || 0;
    const value = getIndicatorValue(code, indicatorId);

    totalPop += pop;
    if (area > 0) totalArea += area;

    if (value == null || isNaN(value)) continue;
    valueCount++;

    if (indicator.aggregation === 'sum') {
      sum += value;
    } else if (indicator.aggregation === 'density') {
      // Densidade agregada deve usar soma(pop) / soma(area).
      continue;
    } else if (indicator.aggregation === 'weightedMean') {
      if (pop > 0) {
        sum += value * pop;
        weightSum += pop;
      } else {
        sum += value;
        weightSum += 1;
      }
    } else {
      sum += value;
      weightSum += 1;
    }
  }

  let value = null;
  if (indicator.aggregation === 'sum') {
    value = sum;
  } else if (indicator.aggregation === 'density') {
    value = totalArea > 0 ? totalPop / totalArea : null;
  } else {
    value = weightSum > 0 ? sum / weightSum : null;
  }

  return {
    codeCount: codes.length,
    valueCount,
    totalPop,
    totalArea,
    value,
  };
}

export function aggregateByUF(indicatorId, filterFn = null) {
  const groups = new Map();
  state.muniData.forEach((muni, code) => {
    if (!muni.uf || (filterFn && !filterFn(code))) return;
    if (!groups.has(muni.uf)) groups.set(muni.uf, []);
    groups.get(muni.uf).push(code);
  });
  return UF_ORDER
    .filter((uf) => groups.has(uf))
    .map((uf) => ({ id: uf, label: uf, ...aggregateCodes(groups.get(uf), indicatorId) }));
}

export function aggregateByRegion(indicatorId, filterFn = null) {
  const groups = new Map();
  state.muniData.forEach((muni, code) => {
    const region = REGION_BY_UF[muni.uf];
    if (!region || (filterFn && !filterFn(code))) return;
    if (!groups.has(region)) groups.set(region, []);
    groups.get(region).push(code);
  });
  return REGION_ORDER
    .filter((region) => groups.has(region))
    .map((region) => ({ id: region, label: region, ...aggregateCodes(groups.get(region), indicatorId) }));
}

export function collectPairs(xIndicatorId, yIndicatorId, filterFn = null) {
  const pairs = [];
  state.muniData.forEach((muni, code) => {
    if (filterFn && !filterFn(code)) return;
    const x = getIndicatorValue(code, xIndicatorId);
    const y = getIndicatorValue(code, yIndicatorId);
    if (x == null || y == null || isNaN(x) || isNaN(y)) return;
    pairs.push({
      code,
      name: muni.name || code,
      uf: muni.uf || '',
      x,
      y,
      pop: muni.pop || 0,
    });
  });
  return pairs;
}

export function pearson(pairs) {
  const n = pairs.length;
  if (n < 2) return null;

  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;

  for (const pair of pairs) {
    sx += pair.x;
    sy += pair.y;
    sxx += pair.x * pair.x;
    syy += pair.y * pair.y;
    sxy += pair.x * pair.y;
  }

  const numerator = n * sxy - sx * sy;
  const denominator = Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy));
  if (denominator === 0) return null;
  return numerator / denominator;
}
