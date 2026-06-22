#!/usr/bin/env node
// District-level trivial quotes, same ethics guardrail as the neighborhood pass.
const fs = require('fs');
const OUT = '/home/tmoney/code/vibes/sf311/data/quotes_districts.json';
const BASE = 'https://data.sfgov.org/resource/vw6y-z8j6.json';
const WIN = "2025-06-21T00:00:00";

const BLOCK = /homeless|encampment|tent|sleeping|mental|psych|suicid|overdose|drug|needle|syringe|feces|defecat|urine|human waste|\bbody\b|corpse|blood|injur|weapon|\bgun\b|knife|assault|stab|victim|sfha|eviction|naked|distress|deceased|wellness|welfare/i;
// service categories that are not "trivial aesthetic/infrastructure" — skip
const SERIOUS = new Set(['Encampments', 'Encampment', 'Homeless Concerns', 'SFHA Requests',
  'MUNI Feedback', 'Human Services Agency', 'Rent Board', 'Catch Basin Maintenance']);

const humanize = (s) => (s || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
function detailOf(r) {
  const sub = cap(humanize(r.service_subtype));
  let d = cap(humanize(r.service_details));
  if (!d) d = sub;
  let out = (sub && d && !d.toLowerCase().includes(sub.toLowerCase().slice(0, 10))) ? `${sub}: ${d}` : d;
  return out.slice(0, 140);
}

async function fetchDistrict(n) {
  const p = new URLSearchParams();
  p.set('$select', 'service_name,service_subtype,service_details,requested_datetime,street');
  p.set('$where', `supervisor_district=${n} AND requested_datetime >= '${WIN}' AND service_details IS NOT NULL`);
  p.set('$order', 'requested_datetime DESC');
  p.set('$limit', '600');
  const res = await fetch(`${BASE}?${p}`);
  const rows = await res.json();
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    const blob = `${r.service_name} ${r.service_subtype} ${r.service_details}`;
    if (BLOCK.test(blob)) continue;
    if (SERIOUS.has(r.service_name)) continue;
    const detail = detailOf(r);
    if (!detail || detail.length < 6) continue;
    const k = detail.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({
      service: r.service_name,
      subtype: r.service_subtype || '',
      detail,
      date: (r.requested_datetime || '').slice(0, 10),
      block: (r.street || '').trim(),
    });
    if (out.length >= 6) break;
  }
  return out;
}

(async () => {
  const result = {};
  for (let n = 1; n <= 11; n++) {
    result[`D${n}`] = await fetchDistrict(n);
    console.log(`D${n}: ${result[`D${n}`].length} quotes`);
  }
  fs.writeFileSync(OUT, JSON.stringify(result, null, 0));
  console.log('wrote', OUT);
})();
