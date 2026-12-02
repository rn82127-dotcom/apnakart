#!/usr/bin/env bash
# Build and deploy to Cloudflare Workers (worker "my" -> https://my.apnakart.workers.dev).
# Needs CLOUDFLARE_API_TOKEN (and CLOUDFLARE_ACCOUNT_ID) in the environment.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf .open-next .next
NEXT_PUBLIC_SITE_URL="${NEXT_PUBLIC_SITE_URL:-https://my.apnakart.workers.dev}" npx opennextjs-cloudflare build
# Pages prerendered at build time become the fallback of the D1 cache (see cf/d1-incremental-cache.ts).
mkdir -p .open-next/assets/cdn-cgi/_next_cache
cp -r .open-next/cache/. .open-next/assets/cdn-cgi/_next_cache/
npx wrangler deploy
