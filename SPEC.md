# The San Francisco 311 Index — design spec

_2026-06-21_

## Premise

A deadpan "civic report" microsite that **ranks San Francisco neighborhoods from worst to
best by per-capita 311 call volume**, then undercuts the ranking by showing the actual
(extremely trivial) calls as evidence. The humor comes entirely from the straight face:
present an absurd metric as serious data journalism and let the triviality of the complaints
speak for itself.

The deadpan thesis writes itself from the data: **"Street and Sidewalk Cleaning" is the #1
complaint in nearly every neighborhood.** San Francisco's defining civic emergency is that the
pavement is dirty.

### Editorial decisions (locked)
- **Voice:** deadpan civic report — straight-faced, no winking.
- **Headline metric:** per-capita (calls per 1,000 residents per year). The reshuffle vs. raw
  volume _is_ the joke (Tenderloin, Financial District, Nob Hill rise; big residential
  neighborhoods fall).
- **Geography:** both 41 Analysis Neighborhoods and 11 Supervisor Districts, switchable.
- **Triviality device:** real, verbatim call quotes pulled from the dataset, per neighborhood.

### Ethics guardrail (hard rule)
The joke is about the **pettiness of infrastructure/aesthetic complaints**, never human
suffering. All "trivial call" quotes are filtered to objects/infrastructure only. Anything
touching homelessness, encampments, mental health, medical need, drugs, violence, or a person
in distress is excluded — both from quotes and from the framing. "Encampments" is a top-5 311
category but is deliberately never used as a punchline.

## Data

- **Source:** DataSF "311 Cases" (Socrata `vw6y-z8j6`), 8.7M records 2008→present.
- **Window:** trailing 12 months, 2025-06-21 → 2026-06-20 (~879k geocoded calls).
- **Excluded:** ~1.2% of calls have no analysis neighborhood (ungeocoded) — dropped, disclosed.
- **Per-capita denominator:** resident population per Analysis Neighborhood (2020 Census
  assigned-to-neighborhood) and per Supervisor District (2022 redistricting), sourced and
  verified.

### Generated artifacts (static, committed, served from `/data`)
- `index.json` — `{ meta, neighborhoods[], districts[] }`, each region:
  `{ key, rank, total, population, perCapita, signature{name,pct}, topCats[], months[], quotes[] }`,
  sorted by `perCapita` desc with `rank` 1..N.
- `neighborhoods.geojson`, `districts.geojson` — boundary polygons; each feature
  `properties.key` joins to `index.json`, plus injected `rank`/`perCapita`/`total` for the
  choropleth + tooltip.
- `meta.json` data is folded into `index.json.meta` (window, totals, sources, methodology).

## Interface (my responsibility: layout + map interactivity)

Single-scroll report. Sections, top to bottom:

1. **Masthead** — report-style title ("The San Francisco 311 Index"), deadpan dateline and a
   single damning headline stat.
2. **Control bar** (sticky) — geography toggle [Neighborhoods | Districts]. Metric is fixed to
   per-capita (the leaderboard offers secondary sorts).
3. **The Map** (centerpiece) — MapLibre GL choropleth, near-blank base (no consumer basemap, so
   it reads as an official document and is fully restyleable). Color ramp = per-capita
   intensity, darker = worse.
   - **Hover** → highlight region + tooltip (name, rank, per-capita, signature complaint) +
     highlight the matching leaderboard row.
   - **Click/tap** → select region (others dim), open its dossier.
4. **The Leaderboard** — "Official Standings" ranked list #1 worst → #N, two-way linked with
   the map (hover ↔ highlight, click → select). Sortable (per-capita default; raw volume,
   population). This is the naming-and-shaming core.
5. **The Dossier** (detail panel — right rail on desktop, bottom sheet on mobile) — for the
   selected region: rank badge, per-capita / population / total, deadpan one-liner, top-category
   mini bar (the "evidence"), monthly sparkline, and 3–6 **real call quotes** styled as case
   files (the punchline).
6. **Methodology** — straight-faced footnote: source, window, per-capita definition, population
   sources, exclusions, and the deadpan caveat that calling 311 a lot may indicate civic
   engagement rather than civic decay.

### Interaction details owned here
- Two-way hover linking (map ↔ leaderboard) via MapLibre feature-state (`promoteId: 'key'`).
- Persistent selection; geography toggle swaps layers + rebuilds leaderboard, preserving
  selection if the key still exists.
- Quantile color breaks recomputed per geography; legend updates.
- Keyboard a11y: leaderboard rows focusable; arrow keys move highlight; Enter selects.
- Mobile: pinch/drag map, bottom-sheet dossier, sticky control bar.
- All data is static JSON loaded once; no backend.

### Tech / separation of concerns
- Framework-free: HTML + vanilla JS modules + MapLibre GL JS (CDN). Deploys as static files.
- **All visuals live in `css/styles.css` behind design tokens** (`:root` custom properties incl.
  the choropleth ramp `--ramp-0..--ramp-5`, read by the map). Interaction logic in `js/` never
  hardcodes color/spacing. This cleanly hands the *aesthetic* to Claude Design while the
  *layout + map interactivity* stays owned here.

## Deployment
- Cloudflare Pages, custom domain **311.audiodude.xyz** (audiodude.xyz already on Cloudflare).
- Static `site/` directory; `wrangler pages deploy` + DNS CNAME for the subdomain.
