/**
 * ApnaKart scraper entry.
 *   npx tsx src/index.ts                      # all stores
 *   npx tsx src/index.ts --store flipkart     # one store
 *   npx tsx src/index.ts --store snapdeal --category earbuds
 *   DRY_RUN=1 npx tsx src/index.ts            # parse only, no DB writes
 */
import { ADAPTERS } from "./adapters/index.js";
import { config } from "./config.js";
import { filterItems } from "./lib/filter.js";
import { politeDelay } from "./lib/http.js";
import { finishRun, lookupIds, startRun, upsertItems } from "./lib/db.js";
import { telegram } from "./lib/telegram.js";
import type { ScrapeStats, StoreSlug } from "./types.js";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

async function scrapeStore(store: StoreSlug, category: string | undefined, ids: Awaited<ReturnType<typeof lookupIds>> | null) {
  const adapter = ADAPTERS[store]();
  const stats: ScrapeStats = { fetched: 0, failed: 0, duplicates: 0, skippedOverPrice: 0, errors: [] };
  const runId = ids ? await startRun(store) : null;
  const seen = new Set<string>();
  const urls = adapter.listingUrls(category).slice(0, config.maxPages);

  try {
    for (const [k, url] of urls.entries()) {
      if (k > 0) await politeDelay();
      try {
        const raw = await adapter.scrapeListing(url);
        const { kept, overPrice, duplicates } = filterItems(raw, seen);
        stats.fetched += kept.length;
        stats.duplicates += duplicates;
        stats.skippedOverPrice += overPrice;
        if (ids) await upsertItems(kept, ids);
        console.log(`[${store}] ${url.split("#")[0]} → ${kept.length} kept (${overPrice} over ₹${config.maxPrice}, ${duplicates} dup)`);
      } catch (e) {
        stats.failed++;
        stats.errors.push(`${url.split("#")[0]}: ${(e as Error).message}`);
        console.error(`[${store}] failed`, url, e);
      }
    }
  } finally {
    await adapter.close?.();
  }

  const status = stats.failed === 0 ? "ok" : stats.fetched > 0 ? "partial" : "failed";
  await finishRun(runId, stats, status);
  if (status !== "ok") {
    await telegram(`<b>ApnaKart scraper: ${store} ${status.toUpperCase()}</b>\nFetched ${stats.fetched} · Failed ${stats.failed}\n${stats.errors.slice(0, 3).join("\n")}`);
  }
  return { store, status, ...stats };
}

async function main() {
  const only = arg("store") as StoreSlug | undefined;
  const category = arg("category");
  const stores = only ? [only] : (Object.keys(ADAPTERS) as StoreSlug[]);
  for (const s of stores) if (!ADAPTERS[s]) throw new Error(`Unknown store: ${s}`);

  const ids = config.dryRun ? null : await lookupIds();
  const results = [];
  for (const s of stores) results.push(await scrapeStore(s, category, ids));
  console.table(results.map(({ errors, ...r }) => r));
  if (results.every((r) => r.status === "failed")) process.exitCode = 1;
}

main().catch(async (e) => {
  console.error(e);
  await telegram(`<b>ApnaKart scraper crashed</b>\n${(e as Error).message}`);
  process.exit(1);
});
