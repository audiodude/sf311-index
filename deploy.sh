#!/usr/bin/env bash
# Deploy site/ to Cloudflare Pages (project sf311-index → 311.audiodude.xyz).
# Needs a Cloudflare API token with Pages:Edit — read from $CLOUDFLARE_API_TOKEN,
# else $CF_API_TOKEN, else ~/.secrets (which is never committed).
set -euo pipefail
cd "$(dirname "$0")"

if [ -z "${CLOUDFLARE_API_TOKEN:-}" ]; then
  [ -z "${CF_API_TOKEN:-}" ] && [ -f "$HOME/.secrets" ] && source "$HOME/.secrets"
  export CLOUDFLARE_API_TOKEN="${CF_API_TOKEN:?set CF_API_TOKEN or CLOUDFLARE_API_TOKEN}"
fi
export CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-059181f68081f9c0fb55c5c77a969c11}"

# wrangler@latest needs Node 22; pin @3 for Node 20.
exec npx -y wrangler@3 pages deploy site --project-name sf311-index --branch main --commit-dirty=true
