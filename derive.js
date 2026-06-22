#!/usr/bin/env node
// Deterministic derivation of per-neighborhood / per-district aggregates from
// the raw Socrata group-by pulls. No population yet (joined later).
const fs = require('fs');
const D = '/home/tmoney/code/vibes/sf311/data';
const rd = f => JSON.parse(fs.readFileSync(`${D}/${f}`, 'utf8'));

const nSvc = rd('raw_nbhd_service.json');
const nMon = rd('raw_nbhd_month.json');
const dSvc = rd('raw_dist_service.json');
const dMon = rd('raw_dist_month.json');

const ym = s => String(s).slice(0, 7); // 2025-06-01T... -> 2025-06

function build(svcRows, monRows, keyField, normKey) {
  const out = {};
  for (const r of svcRows) {
    const raw = r[keyField];
    const k = normKey(raw);
    if (k == null) continue;
    out[k] ??= { key: k, total: 0, cats: {}, months: {} };
    const c = +r.c;
    out[k].total += c;
    out[k].cats[r.service_name] = (out[k].cats[r.service_name] || 0) + c;
  }
  for (const r of monRows) {
    const k = normKey(r[keyField]);
    if (k == null || !out[k]) continue;
    out[k].months[ym(r.ym)] = (out[k].months[ym(r.ym)] || 0) + (+r.c);
  }
  // shape: top categories + sorted monthly series
  return Object.values(out).map(o => {
    const cats = Object.entries(o.cats)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count, pct: +(100 * count / o.total).toFixed(1) }));
    const months = Object.entries(o.months).sort((a, b) => a[0] < b[0] ? -1 : 1)
      .map(([m, count]) => ({ m, count }));
    return { key: o.key, total: o.total, topCats: cats.slice(0, 8), allCats: cats, months };
  }).sort((a, b) => b.total - a.total);
}

const nbhd = build(nSvc, nMon, 'analysis_neighborhood', v => (v && v.trim()) ? v.trim() : null);
const dist = build(dSvc, dMon, 'supervisor_district', v => {
  if (v == null) return null;
  const n = Math.round(+v);
  return (n >= 1 && n <= 11) ? `D${n}` : null; // drop 0.0 junk + null
});

fs.writeFileSync(`${D}/derived_neighborhoods.json`, JSON.stringify(nbhd, null, 0));
fs.writeFileSync(`${D}/derived_districts.json`, JSON.stringify(dist, null, 0));

// canonical keys for downstream agents (exact strings as 311 emits them)
fs.writeFileSync(`${D}/canonical_keys.json`, JSON.stringify({
  neighborhoods: nbhd.map(n => n.key),
  districts: dist.map(d => d.key),
}, null, 2));

const grand = nbhd.reduce((s, n) => s + n.total, 0);
console.log(`neighborhoods: ${nbhd.length}  districts: ${dist.length}  grand(nbhd)=${grand}`);
console.log('\nTop 10 by RAW volume (pre-per-capita):');
nbhd.slice(0, 10).forEach((n, i) =>
  console.log(`${String(i + 1).padStart(2)}. ${n.key.padEnd(34)} ${String(n.total).padStart(7)}  top: ${n.topCats[0].name} (${n.topCats[0].pct}%)`));
console.log('\nDistricts by raw volume:');
dist.forEach(d => console.log(`  ${d.key}  ${String(d.total).padStart(7)}  top: ${d.topCats[0].name}`));
