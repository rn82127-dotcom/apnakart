#!/usr/bin/env bash
# Price refresh run by Hark's scheduled task (stands in for the GitHub Actions hourly crawl).
# Each run: popular leaves (5 pages) + one rotating slice of 4, all stores in parallel, about 17 minutes per run.
# Page caps, auto-approve and refresh intervals come from the DB settings table (admin → Settings); env is a fallback.
# Logs: /tmp/ak-refresh/<store>.log
cd "$(dirname "$0")"
SLICE=$(( ($(date -u +%s) / 21600) % 4 ))
mkdir -p /tmp/ak-refresh
for s in flipkart shopsy jiomart snapdeal croma; do
  ( if npx tsx src/gate.ts popular $s | grep -q run=true; then
      SCRAPE_TIME_BUDGET_MIN=5 npx tsx src/index.ts --store $s --category popular --max-pages 5 > /tmp/ak-refresh/$s.log 2>&1
    fi
    if npx tsx src/gate.ts others $s 4 | grep -q run=true; then
      SCRAPE_TIME_BUDGET_MIN=11 npx tsx src/index.ts --store $s --slice $SLICE/4 >> /tmp/ak-refresh/$s.log 2>&1
    fi ) &
done
wait
# Stale-offer verifier (oldest offers, small batch, product pages).
npx tsx src/verify.ts > /tmp/ak-refresh/verify.log 2>&1; grep RESULT /tmp/ak-refresh/verify.log
for s in flipkart shopsy jiomart snapdeal croma; do grep RESULT /tmp/ak-refresh/$s.log | sed "s/^/$s /"; done
