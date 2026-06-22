#!/usr/bin/env node
// Final assembly: join aggregates + population + quotes into index.json, and
// inject ranking props into the boundary geojson the choropleth consumes.
const fs = require('fs');
const D = '/home/tmoney/code/vibes/sf311/data';
const OUT = '/home/tmoney/code/vibes/sf311/site/data';
const rd = (f) => JSON.parse(fs.readFileSync(`${D}/${f}`, 'utf8'));
fs.mkdirSync(OUT, { recursive: true });

const dNb = rd('derived_neighborhoods.json');
const dDi = rd('derived_districts.json');
const pop = rd('population.json');
const qNb = rd('quotes.json');
const qDi = rd('quotes_districts.json');
const geoNb = rd('geo_neighborhoods.json');
const geoDi = rd('geo_districts.json');

// drop the few off-theme bureaucratic callbacks the verifier flagged
const OFF = /customer callback|human services|disability aging|rent board|fee housing inventory/i;

// Below this resident count a "neighborhood" is really a park: per-capita
// explodes into a divide-by-near-zero artifact (Golden Gate Park = 49 people).
// We disqualify these from the ranking but keep them on the map, greyed out.
const MINPOP = 500;

function build(list, popMap, quotesMap, geoId) {
  const recs = list.map((r) => {
    const population = popMap[r.key] || null;
    const perCapitaRaw = population ? +((r.total / population) * 1000).toFixed(1) : null;
    const ranked = !!(population && population >= MINPOP);
    const topCats = (r.topCats || []).slice(0, 6).map((c) => ({ name: c.name, count: c.count, pct: c.pct }));
    const quotes = (quotesMap[r.key] || []).filter((q) => !OFF.test(q.detail)).slice(0, 6);
    return {
      key: r.key,
      label: geoId === 'district' ? `District ${r.key.slice(1)}` : r.key,
      total: r.total,
      population,
      ranked,
      perCapita: ranked ? perCapitaRaw : null,
      perCapitaRaw,
      signature: topCats[0] ? { name: topCats[0].name, pct: topCats[0].pct } : null,
      topCats,
      months: r.months || [],
      quotes,
    };
  });
  const ranked = recs.filter((r) => r.ranked).sort((a, b) => b.perCapita - a.perCapita);
  ranked.forEach((r, i) => { r.rank = i + 1; });
  const unranked = recs.filter((r) => !r.ranked).sort((a, b) => (b.perCapitaRaw || 0) - (a.perCapitaRaw || 0));
  unranked.forEach((r) => { r.rank = null; });
  return ranked.concat(unranked);
}

const neighborhoods = build(dNb, pop.neighborhoods, qNb, 'neighborhood');
const districts = build(dDi, pop.districts, qDi, 'district');

// citywide leading category (across neighborhoods, by raw volume)
const catTotals = {};
let grand = 0;
for (const r of dNb) for (const c of (r.allCats || r.topCats)) { catTotals[c.name] = (catTotals[c.name] || 0) + c.count; grand += c.count; }
const [topName, topCount] = Object.entries(catTotals).sort((a, b) => b[1] - a[1])[0];

const totalGeocoded = neighborhoods.reduce((s, r) => s + r.total, 0);
const excludedNoNeighborhood = 11250; // window calls with null analysis_neighborhood (from recon)
const excludedPct = +(100 * excludedNoNeighborhood / (totalGeocoded + excludedNoNeighborhood)).toFixed(2);

const meta = {
  generated: new Date().toISOString().slice(0, 10),
  dateline: 'An Official Civic Index · Twelve months ending June 2026',
  windowStart: '2025-06-21',
  windowEnd: '2026-06-20',
  source: 'DataSF — 311 Cases (vw6y-z8j6)',
  datasetUrl: 'https://data.sfgov.org/City-Infrastructure/311-Cases/vw6y-z8j6',
  totalGeocoded,
  totalCalls: totalGeocoded,
  excludedNoNeighborhood,
  excludedPct,
  perCapitaUnit: 'complaints per 1,000 residents per year',
  topCategoryCity: { name: topName, count: topCount, pct: +(100 * topCount / grand).toFixed(1) },
  popSources: pop.sources ? pop.sources.slice(0, 1) : [],
  rankedCount: {
    neighborhood: neighborhoods.filter((r) => r.ranked).length,
    district: districts.filter((r) => r.ranked).length,
  },
  unranked: neighborhoods.filter((r) => !r.ranked)
    .map((r) => ({ label: r.label, key: r.key, population: r.population, total: r.total, perCapitaRaw: r.perCapitaRaw })),
  worst: {
    neighborhood: { key: neighborhoods[0].key, perCapita: neighborhoods[0].perCapita },
    district: { key: districts[0].key, perCapita: districts[0].perCapita },
  },
};

fs.writeFileSync(`${OUT}/index.json`, JSON.stringify({ meta, neighborhoods, districts }, null, 0));

// inject ranking props into geojson (replace properties with what the map needs)
function inject(fc, recs) {
  const byKey = new Map(recs.map((r) => [r.key, r]));
  let matched = 0;
  for (const f of fc.features) {
    const r = byKey.get(f.properties.key);
    if (r) {
      matched++;
      f.properties = {
        key: r.key, label: r.label, rank: r.rank, ranked: r.ranked,
        perCapita: r.perCapita, total: r.total, population: r.population,
        signature: r.signature ? r.signature.name : '',
      };
    }
  }
  return matched;
}
const mN = inject(geoNb, neighborhoods);
const mD = inject(geoDi, districts);
fs.writeFileSync(`${OUT}/neighborhoods.geojson`, JSON.stringify(geoNb));
fs.writeFileSync(`${OUT}/districts.geojson`, JSON.stringify(geoDi));

console.log(`index.json: ${neighborhoods.length} neighborhoods, ${districts.length} districts`);
console.log(`geojson matched: neighborhoods ${mN}/${geoNb.features.length}, districts ${mD}/${geoDi.features.length}`);
console.log(`citywide top category: ${topName} (${meta.topCategoryCity.pct}%)`);
const rankedNb = neighborhoods.filter((r) => r.ranked);
console.log(`\nTOP 8 WORST (ranked, per-capita complaints / 1k / yr):`);
rankedNb.slice(0, 8).forEach((r) => console.log(`  ${String(r.rank).padStart(2)}. ${r.label.padEnd(32)} ${String(r.perCapita).padStart(7)}  (pop ${r.population}, ${r.total} calls)`));
console.log(`\nLEAST COMPLAINING (bottom 3 ranked):`);
rankedNb.slice(-3).forEach((r) => console.log(`  ${r.rank}. ${r.label} — ${r.perCapita}`));
console.log(`\nDISQUALIFIED (non-residential, pop < 500):`);
meta.unranked.forEach((r) => console.log(`  ${r.label} — ${r.population} residents, ${r.total} calls (${r.perCapitaRaw}/1k)`));
console.log(`\nDISTRICTS by per-capita:`);
districts.forEach((r) => console.log(`  ${String(r.rank).padStart(2)}. ${r.label} — ${r.perCapita} (pop ${r.population})`));
