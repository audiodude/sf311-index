# Session summary — building the SF 311 Index

_2026-06-21 / 2026-06-22_

How this site went from idea to deployed, and the decisions made along the way.

## Goal

A sarcastic, deadpan "civic report" that ranks San Francisco neighborhoods worst→best by 311
complaint volume, juxtaposed against how trivial the actual complaints are. Editorial framing
chosen up front (via clarifying questions): **deadpan voice**, **per-capita metric**, **both
neighborhoods + supervisor districts (switchable)**, **real call quotes** as the punchline.

## Data

- **Source:** DataSF "311 Cases" (Socrata `vw6y-z8j6`), 8.7M records 2008→present.
- **Window:** trailing 12 months, 2025-06-21 → 2026-06-20 (~879k geolocated calls; ~1.2% had no
  neighborhood and were dropped).
- **Population denominator:** ACS 2019–2023 (DataSF `4qbq-hvtt`), aggregated to the 41 Analysis
  Neighborhoods and 11 Supervisor Districts. Neighborhood sum ≈ 836k.
- **Pipeline:** `derive.js` (windowed aggregates) → a verified workflow that sourced population,
  boundary GeoJSON, and ethically-filtered quotes → `fetch_district_quotes.js` → `assemble.js`
  writes `site/data/{index.json, *.geojson}`.

### Findings (the joke writes itself)
- **"Street and Sidewalk Cleaning" is the #1 complaint in nearly every neighborhood** (37% of all
  calls citywide). The city's defining grievance is that the pavement is dirty.
- Per-capita reshuffle vs. raw volume is the gag: worst residential neighborhoods are **Mission,
  SoMA, Hayes Valley, Haight, Nob Hill, Castro, Tenderloin, FiDi**; smuggest are **Presidio,
  Treasure Island, Lakeshore**. Worst district: **D9**; calmest: **D4 (Sunset)**.

## Key decisions

1. **Park disqualification.** Per-capita exploded for non-residential "neighborhoods" — Golden
   Gate Park: 49 residents, 8,537 calls = 174,224 per 1,000. Ranking a park as "worst" reads as a
   bug, not a joke. Neighborhoods with <500 residents (Golden Gate Park, McLaren Park, Lincoln
   Park) are disqualified, rendered neutral grey on the map, and excused — deadpan — in the
   methodology, with GGP's absurd figure preserved "for the record."
2. **Ethics guardrail.** "Encampments" is a top-5 category, but mocking homelessness punches down.
   All quoted "case files" are filtered to objects/infrastructure/aesthetics only; an automated
   blocklist grep over all quotes confirmed zero hits on homelessness/medical/human-distress terms.
3. **Blank-base map.** MapLibre GL with no consumer basemap — reads as an official document and is
   fully restyleable. Fixed SF viewport (District 4 legally includes the Farallon Islands ~25mi
   offshore, which would otherwise skew an auto-fit).

## Architecture

Framework-free static site. `site/css/styles.css` holds **all** visuals behind `:root` design
tokens (incl. the choropleth ramp `--ramp-0..5`, read by the map at runtime); `site/js/`
(`data.js`, `map.js`, `app.js`) is the interaction layer (two-way-linked map ↔ leaderboard ↔
dossier). This cleanly separates the *aesthetic* (iterated with Claude Design) from *map layout +
interactivity*. Verified headless with puppeteer-core + system Chrome.

## Deployment

Cloudflare Pages project `sf311-index` → **https://311.audiodude.xyz** (proxied CNAME in the
audiodude.xyz zone). Deploy via `./deploy.sh` (wrangler pinned `@3`; v4 needs Node 22). The deploy
uploads only `site/` (public assets) — no secrets, pipeline scripts, or intermediate `data/`.

## Iteration log (post-launch tweaks)

- Renamed title to **"Someone Call 311! The Worst SF Neighborhoods"** (browser title, H1, OG).
- Added full Open Graph + Twitter Card tags with a 1200×630 screenshot of the default map
  (`og.png`, generated headless by lifting the map to a fullscreen frame and refitting).
- Footer: credit line + **CC BY-SA 4.0** badge (hosted locally) + dual-license notice. Code is
  **MIT** (`LICENSE`), content is CC BY-SA 4.0. Badge centered over the statement (max-width 60%),
  credit centered, all inside the one boxed "This index…" treatment.
- README split into Develop / **local** Preview / Deploy.

## Gotchas worth remembering

- `wrangler@latest` requires Node 22; host has Node 20 → pin `wrangler@3`.
- Headless Chrome needs `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader` for
  MapLibre WebGL.
- `pkill -f http.server` in a chained Bash command poisons the shell exit code (144) — cosmetic,
  but run it standalone.
- OG previews are cached hard by social platforms; re-scrape via their debuggers to refresh.
