// Data loading + indexing. The build pipeline emits:
//   data/index.json          { meta, neighborhoods[], districts[] }
//   data/neighborhoods.geojson, data/districts.geojson
// Each geojson feature has properties.key joining to a region record, plus
// injected rank / perCapita / total for the choropleth + tooltip.

const BASE = './data';

export async function loadData() {
  const [index, nGeo, dGeo] = await Promise.all([
    fetchJSON(`${BASE}/index.json`),
    fetchJSON(`${BASE}/neighborhoods.geojson`),
    fetchJSON(`${BASE}/districts.geojson`),
  ]);

  return {
    meta: index.meta,
    geographies: {
      neighborhood: makeGeography(index.neighborhoods, nGeo, 'neighborhood'),
      district: makeGeography(index.districts, dGeo, 'district'),
    },
  };
}

function makeGeography(list, geojson, id) {
  const byKey = new Map(list.map((r) => [r.key, r]));
  return { id, list, geojson, byKey };
}

async function fetchJSON(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  return res.json();
}

// Read the choropleth ramp straight from CSS custom properties so a design
// pass that edits --ramp-* also restyles the map.
export function rampColors() {
  const cs = getComputedStyle(document.documentElement);
  const c = (n) => cs.getPropertyValue(`--ramp-${n}`).trim();
  return [c(0), c(1), c(2), c(3), c(4), c(5)];
}
export function cssVar(name, fallback = '') {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

// Quantile break points (5 internal breaks -> 6 buckets) over a numeric field.
export function quantileBreaks(values, buckets = 6) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return [];
  const breaks = [];
  for (let i = 1; i < buckets; i++) {
    const p = i / buckets;
    const idx = Math.min(v.length - 1, Math.floor(p * v.length));
    breaks.push(v[idx]);
  }
  // ensure strictly increasing for the step expression
  for (let i = 1; i < breaks.length; i++) {
    if (breaks[i] <= breaks[i - 1]) breaks[i] = breaks[i - 1] + 1e-6;
  }
  return breaks;
}
