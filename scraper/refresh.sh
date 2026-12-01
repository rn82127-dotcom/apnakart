#!/usr/bin/env bash
# Price refresh run by Hark's scheduled task (stands in for the GitHub Actions hourly crawl).
# Each run: popular leaves (5 pages) + one rotating slice of 4 (every leaf refreshed about once a day at 6-hour runs),
# all stores in parallel, about 17 minutes per run. Logs: /tmp/ak-refresh/<store>.log
cd "$(dirname "$0")"
SLICE=$(( ($(date -u +%s) / 21600) % 4 ))
mkdir -p /tmp/ak-refresh
for s in flipkart shopsy jiomart snapdeal croma; do
  ( SCRAPE_TIME_BUDGET_MIN=5 SCRAPE_MAX_PAGES=5 npx tsx src/index.ts --store $s --category popular > /tmp/ak-refresh/$s.log 2>&1
    SCRAPE_TIME_BUDGET_MIN=11 SCRAPE_MAX_PAGES=10 npx tsx src/index.ts --store $s --slice $SLICE/4 >> /tmp/ak-refresh/$s.log 2>&1 ) &
done
wait
for s in flipkart shopsy jiomart snapdeal croma; do grep RESULT /tmp/ak-refresh/$s.log | sed "s/^/$s /"; done
