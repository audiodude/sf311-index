# The San Francisco 311 Index

A deadpan ranking of San Francisco neighborhoods, worst to best, by **per-capita 311 complaint
volume** — set against how trivial the actual complaints are. The city's #1 grievance, in nearly
every neighborhood, is that the sidewalk is dirty.

**Live:** https://311.audiodude.xyz

## Data

- [DataSF 311 Cases](https://data.sfgov.org/City-Infrastructure/311-Cases/vw6y-z8j6) — trailing 12 months (~879k calls).
- Population (per-capita denominator): U.S. Census / ACS 2019–2023.
- Parks (<500 residents) are disqualified — dividing thousands of calls by ~50 residents is meaningless. Quotes are filtered to infrastructure/aesthetics only.

## Run

```bash
cd site && python3 -m http.server 8311   # → localhost:8311
```

Static site, no build. Rebuild data: `node derive.js && node fetch_district_quotes.js && node assemble.js` → `site/data/`.

Deploy: `./deploy.sh` (Cloudflare Pages; needs a CF API token in env or `~/.secrets`).

## Layout

- `site/` — the deployable static site.
- `site/css/styles.css` — all visuals, behind `:root` tokens (incl. the choropleth ramp).
- `site/js/` — interaction layer: `map.js` (MapLibre choropleth), `app.js`, `data.js`.
- `derive.js` / `fetch_district_quotes.js` / `assemble.js` — the data pipeline.
