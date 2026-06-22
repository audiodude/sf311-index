# The San Francisco 311 Index

A deadpan ranking of San Francisco neighborhoods, worst to best, by **per-capita 311 complaint
volume** — set against how trivial the actual complaints are. The city's #1 grievance, in nearly
every neighborhood, is that the sidewalk is dirty.

**Live:** https://311.audiodude.xyz

## Data

- [DataSF 311 Cases](https://data.sfgov.org/City-Infrastructure/311-Cases/vw6y-z8j6) — trailing 12 months (~879k calls).
- Population (per-capita denominator): U.S. Census / ACS 2019–2023.
- Parks (<500 residents) are disqualified — dividing thousands of calls by ~50 residents is meaningless. Quotes are filtered to infrastructure/aesthetics only.

## Develop

Static site, no build step — edit `site/` directly (see Layout below). Rebuild `site/data/`
from the live DataSF API when the underlying data needs refreshing:

```bash
node derive.js && node fetch_district_quotes.js && node assemble.js
```

## Preview

Local edit-run-debug loop — serve `site/` and reload the browser as you edit:

```bash
cd site && python3 -m http.server 8311   # → http://localhost:8311
```

Or emulate the Cloudflare Pages runtime locally:

```bash
npx wrangler@3 pages dev site            # → http://localhost:8788
```

## Deploy

Production → https://311.audiodude.xyz :

```bash
./deploy.sh
```

Needs a Cloudflare API token with `Pages:Edit`, read from `$CLOUDFLARE_API_TOKEN`, else
`$CF_API_TOKEN`, else `~/.secrets`. Wrangler is pinned to `@3` (v4 requires Node 22).

## Layout

- `site/` — the deployable static site.
- `site/css/styles.css` — all visuals, behind `:root` tokens (incl. the choropleth ramp).
- `site/js/` — interaction layer: `map.js` (MapLibre choropleth), `app.js`, `data.js`.
- `derive.js` / `fetch_district_quotes.js` / `assemble.js` — the data pipeline.

## License

Code: [MIT](./LICENSE). Content/site: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). 311 data: City & County of San Francisco (DataSF).
