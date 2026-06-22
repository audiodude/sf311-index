// Orchestration: load data, drive the map, leaderboard, and dossier, and keep
// them two-way linked. All copy here is deadpan-civic-report voice.

import { loadData } from './data.js';
import { RegionMap } from './map.js';

const $ = (s, r = document) => r.querySelector(s);
const fmt = (n) => Number(n).toLocaleString('en-US');
const fmt1 = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 });

const state = { data: null, geoId: 'neighborhood', sort: 'perCapita', selected: null };
let map;

init();

async function init() {
  try {
    state.data = await loadData();
  } catch (err) {
    $('.masthead__stat').innerHTML = `Could not load the record. <code>${String(err.message)}</code>`;
    return;
  }
  fillMeta(state.data.meta);
  fillHeadline();

  map = new RegionMap('map', { onHover: onMapHover, onSelect: selectRegion });
  await map.setGeography(geo());
  renderLegend(map.breaks);
  renderBoard();

  wireControls();
}

const geo = () => state.data.geographies[state.geoId];
const rankedList = () => geo().list.filter((r) => r.rank != null);
const rankedCount = () => rankedList().length;
const sortedList = () => {
  const list = rankedList().slice();
  if (state.sort === 'perCapita') list.sort((a, b) => b.perCapita - a.perCapita);
  else if (state.sort === 'total') list.sort((a, b) => b.total - a.total);
  else if (state.sort === 'population') list.sort((a, b) => b.population - a.population);
  return list;
};

/* ── Controls ─────────────────────────────────────────────── */
function wireControls() {
  document.querySelectorAll('.seg__btn').forEach((btn) => {
    btn.addEventListener('click', () => switchGeo(btn.dataset.geo));
  });
  $('#sort').addEventListener('change', (e) => { state.sort = e.target.value; renderBoard(); });
}

async function switchGeo(id) {
  if (id === state.geoId) return;
  state.geoId = id;
  document.querySelectorAll('.seg__btn').forEach((b) => {
    const on = b.dataset.geo === id;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  const keep = state.selected && geo().byKey.has(state.selected) ? state.selected : null;
  state.selected = null;
  await map.setGeography(geo());
  renderLegend(map.breaks);
  renderBoard();
  if (keep) selectRegion(keep); else closeDossier();
}

/* ── Leaderboard ──────────────────────────────────────────── */
function renderBoard() {
  const list = sortedList();
  const maxPc = Math.max(...rankedList().map((r) => r.perCapita));
  const ol = $('#board-list');
  ol.innerHTML = '';
  list.forEach((r) => {
    const li = document.createElement('li');
    li.className = 'row';
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    li.dataset.key = r.key;
    if (r.key === state.selected) li.classList.add('is-active');
    const metric = state.sort === 'total'
      ? `${fmt(r.total)}<br><small>complaints</small>`
      : state.sort === 'population'
        ? `${fmt(r.population)}<br><small>residents</small>`
        : `${fmt1(r.perCapita)}<br><small>per 1k/yr</small>`;
    li.innerHTML = `
      <div class="row__rank">${r.rank}</div>
      <div class="row__main">
        <div class="row__name">${esc(r.label || r.key)}</div>
        <div class="row__sig">${esc(r.signature ? r.signature.name : '')}</div>
      </div>
      <div class="row__metric">
        <div class="row__pc">${metric}</div>
        <div class="row__bar"><i style="width:${Math.max(3, 100 * r.perCapita / maxPc)}%"></i></div>
      </div>`;
    li.addEventListener('mouseenter', () => { map.highlight(r.key); li.classList.add('is-hover'); });
    li.addEventListener('mouseleave', () => { map.highlight(null); li.classList.remove('is-hover'); });
    li.addEventListener('click', () => selectRegion(r.key));
    li.addEventListener('keydown', onRowKey);
    ol.appendChild(li);
  });
  renderDisqualified();
}

function renderDisqualified() {
  const host = $('#board-disqualified');
  const dq = (state.geoId === 'neighborhood' && state.data.meta.unranked) || [];
  if (!host) return;
  if (!dq.length) { host.hidden = true; host.innerHTML = ''; return; }
  host.hidden = false;
  host.innerHTML = `<span class="dq__label">Excused (not residential):</span> ` +
    dq.map((r) => `<button class="dq__item" data-key="${cssEsc(r.key)}">${esc(r.label)}</button>`).join('') +
    `<span class="dq__note">parks, where a per-capita rate is meaningless</span>`;
  host.querySelectorAll('.dq__item').forEach((b) =>
    b.addEventListener('click', () => selectRegion(b.dataset.key)));
}

function onRowKey(e) {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectRegion(e.currentTarget.dataset.key); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); e.currentTarget.nextElementSibling?.focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); e.currentTarget.previousElementSibling?.focus(); }
}

/* ── Map hover → tooltip + row highlight ──────────────────── */
function onMapHover(key, point) {
  const tip = $('#tooltip');
  document.querySelectorAll('.row.is-hover').forEach((el) => el.classList.remove('is-hover'));
  if (!key) { tip.hidden = true; return; }
  const r = geo().byKey.get(key);
  if (!r) { tip.hidden = true; return; }
  const row = document.querySelector(`.row[data-key="${cssEsc(key)}"]`);
  if (row) row.classList.add('is-hover');
  const rankLine = r.rank != null
    ? `No.&nbsp;${r.rank} of ${rankedCount()} worst`
    : `Unranked &middot; not residential`;
  const statLine = r.perCapita != null
    ? `${fmt1(r.perCapita)} complaints / 1k residents`
    : `${fmt(r.total)} complaints &middot; ${fmt(r.population)} residents`;
  tip.innerHTML = `<b>${esc(r.label || r.key)}</b><br>
    <span class="tt-rank">${rankLine}</span><br>
    <span class="tt-stat">${statLine}</span><br>
    <span class="tt-stat">${r.signature ? esc(r.signature.name) : ''}</span>`;
  tip.style.left = point.x + 'px';
  tip.style.top = point.y + 'px';
  tip.hidden = false;
}

/* ── Selection + dossier ──────────────────────────────────── */
function selectRegion(key) {
  if (key === null) { closeDossier(); return; }
  state.selected = key;
  map.setSelected(key);
  document.querySelectorAll('.row').forEach((el) => el.classList.toggle('is-active', el.dataset.key === key));
  renderDossier(geo().byKey.get(key));
  const row = document.querySelector(`.row[data-key="${cssEsc(key)}"]`);
  row?.scrollIntoView({ block: 'nearest' });
}

function closeDossier() {
  state.selected = null;
  map?.setSelected(null);
  document.querySelectorAll('.row.is-active').forEach((el) => el.classList.remove('is-active'));
  $('#dossier').classList.remove('is-open');
  $('#dossier-card').hidden = true;
  $('#dossier-empty').hidden = false;
}

function renderDossier(r) {
  if (!r) return;
  const n = rankedCount();
  const ranked = r.rank != null;
  const card = $('#dossier-card');
  const cats = (r.topCats || []).slice(0, 5);
  const maxCat = Math.max(...cats.map((c) => c.pct), 1);
  const pcShown = ranked ? fmt1(r.perCapita) : fmt1(r.perCapitaRaw);
  card.innerHTML = `
    <button class="dossier__close" aria-label="Close">&times;</button>
    <div class="dossier__badge">
      <span>${state.geoId === 'district' ? 'Supervisor District' : 'Analysis Neighborhood'}</span>
      <span class="dossier__rank">${ranked ? `No. ${r.rank} of ${n}` : 'Disqualified'}</span>
    </div>
    <h3 class="dossier__name">${esc(r.label || r.key)}</h3>
    <p class="dossier__verdict">${esc(ranked ? verdict(r.rank, n) : verdictDQ(r))}</p>
    <div class="stats">
      <div class="stat"><div class="stat__num">${pcShown}</div><div class="stat__lbl">per 1k / yr${ranked ? '' : ' *'}</div></div>
      <div class="stat"><div class="stat__num">${fmt(r.total)}</div><div class="stat__lbl">complaints</div></div>
      <div class="stat"><div class="stat__num">${kfmt(r.population)}</div><div class="stat__lbl">residents</div></div>
    </div>
    <div class="dossier__sub">Nature of the grievances</div>
    <div class="cats">
      ${cats.map((c) => `
        <div class="cat"><span>${esc(c.name)}</span><span class="cat__pct">${fmt1(c.pct)}%</span>
        <span class="cat__bar"><i style="width:${100 * c.pct / maxCat}%"></i></span></div>`).join('')}
    </div>
    ${r.months && r.months.length ? `<div class="dossier__sub">Complaint velocity (12&nbsp;mo)</div>${sparkline(r.months)}` : ''}
    <div class="dossier__sub">The record speaks for itself</div>
    <div class="quotes">
      ${(r.quotes || []).map((q) => `
        <div class="quote">
          <div class="quote__detail">${esc(q.detail)}</div>
          <div class="quote__meta">${esc(q.service)}${q.block ? ' · ' + esc(q.block) : ''}${q.date ? ' · ' + esc(q.date) : ''}</div>
        </div>`).join('') || '<p class="quote__meta">No case files on record.</p>'}
    </div>`;
  card.hidden = false;
  $('#dossier-empty').hidden = true;
  $('#dossier').classList.add('is-open');
  card.querySelector('.dossier__close').addEventListener('click', closeDossier);
}

function verdict(rank, n) {
  const f = rank / n;
  if (rank === 1) return 'Officially the worst neighborhood in San Francisco, by the only metric we measured.';
  if (rank === n) return 'The most content corner of the city. We find this deeply suspicious.';
  if (f <= 0.15) return 'A leading center of municipal grievance. Residents are vigilant.';
  if (f <= 0.4) return 'Above-average civic agitation. The forms are being filed.';
  if (f <= 0.7) return 'Complains a perfectly normal amount. Unremarkable.';
  return 'Suspiciously serene. Either genuinely content, or simply not paying attention.';
}

function verdictDQ(r) {
  return `Excused from the ranking on the grounds that it is a park. Its ${fmt(r.population)} residents `
    + `filed ${fmt(r.total)} complaints — a rate of ${fmt1(r.perCapitaRaw)} per 1,000, which we have `
    + `chosen to disregard. (*) The figure is noted for the record.`;
}

function sparkline(months) {
  const vals = months.map((m) => m.count);
  const max = Math.max(...vals, 1), min = Math.min(...vals);
  const W = 240, H = 34, pad = 2;
  const span = max - min || 1;
  const pts = vals.map((v, i) => {
    const x = pad + (W - 2 * pad) * (i / (vals.length - 1 || 1));
    const y = pad + (H - 2 * pad) * (1 - (v - min) / span);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <polyline fill="none" stroke="currentColor" stroke-width="1.5" points="${pts.join(' ')}"/></svg>`;
}

/* ── Legend ───────────────────────────────────────────────── */
function renderLegend(breaks) {
  const cs = getComputedStyle(document.documentElement);
  const colors = [0, 1, 2, 3, 4, 5].map((i) => cs.getPropertyValue(`--ramp-${i}`).trim());
  const el = $('#legend');
  el.innerHTML = `
    <div class="legend__title">Complaint intensity →</div>
    <div class="legend__scale">${colors.map((c) => `<span class="legend__swatch" style="background:${c}"></span>`).join('')}</div>
    <div class="legend__ticks"><span>fewer</span><span>per&nbsp;capita</span><span>more</span></div>`;
}

/* ── Masthead + methodology ───────────────────────────────── */
function fillHeadline() {
  const m = state.data.meta || {};
  const total = m.totalGeocoded || m.totalCalls;
  const top = m.topCategoryCity;
  let html = `<strong>${fmt(total)}</strong> formal complaints logged to 311 in twelve months.`;
  if (top) html += ` The single most common, citywide: <strong>${esc(top.name)}</strong> &mdash; ${fmt1(top.pct)}% of everything. The city's defining grievance is that the pavement needs sweeping.`;
  $('.masthead__stat').innerHTML = html;
}

function fillMeta(m = {}) {
  if (m.dateline) $('[data-meta="dateline"]').textContent = m.dateline;
  const src = m.datasetUrl || 'https://data.sfgov.org/City-Infrastructure/311-Cases/vw6y-z8j6';
  const pop = (m.popSources || []).map((s) => `<a href="${esc(s)}" target="_blank" rel="noopener">source</a>`).join(', ');
  $('[data-meta="method"]').innerHTML = `
    <p><strong>Source.</strong> All complaint data is drawn from the City and County of San Francisco's
       <a href="${esc(src)}" target="_blank" rel="noopener">311 Cases</a> open dataset, covering
       ${esc(m.windowStart || '')} through ${esc(m.windowEnd || '')}
       (${fmt(m.totalGeocoded || m.totalCalls || 0)} geolocated requests).</p>
    <p><strong>The metric.</strong> Neighborhoods and supervisor districts are ranked by complaints per
       1,000 residents per year &mdash; total requests divided by resident population. This deliberately
       rewards places where people are most inclined to pick up the phone.</p>
    <p><strong>Population.</strong> Resident counts come from the U.S. Census / American Community Survey,
       assigned to San Francisco's official Analysis Neighborhoods and 2022 Supervisor Districts.${pop ? ' (' + pop + ')' : ''}</p>
    <p><strong>Exclusions.</strong> ${fmt(m.excludedNoNeighborhood || 0)} requests (~${fmt1(m.excludedPct || 1.2)}%)
       lacked a neighborhood assignment and were omitted. Complaints relating to housing, health, or human
       welfare are excluded from the quoted "case files," which are restricted to matters of infrastructure
       and aesthetics.</p>
    ${dqParagraph(m)}`;
}

function dqParagraph(m) {
  const dq = m.unranked || [];
  if (!dq.length) return '';
  const items = dq.map((r) => `${esc(r.label)} (${fmt(r.population)} residents, ${fmt(r.total)} complaints — ${fmt1(r.perCapitaRaw)} per 1,000)`);
  return `<p><strong>The disqualified.</strong> Three "neighborhoods" were excused for being parks, where dividing
     by a near-zero resident population produces a meaningless rate: ${items.join('; ')}. Golden Gate Park's
     figure, in particular, is noted only for the historical record.</p>`;
}

/* ── utils ────────────────────────────────────────────────── */
function kfmt(n) { return n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : fmt(n); }
function esc(s) { return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function cssEsc(s) { return (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/"/g, '\\"'); }
