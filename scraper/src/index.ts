/**
 * ApnaKart scraper entry. Category-driven: leaf categories + search_query come from Supabase.
 *   npx tsx src/index.ts                                   # all stores × all leaf categories
 *   npx tsx src/index.ts --store flipkart                  # one store
 *   npx tsx src/index.ts --store snapdeal --category jewellery        # root slug = all its leaves
 *   npx tsx src/index.ts --store snapdeal --category earrings,rings   # leaf slugs (comma-separated); "popular" works too
 *   npx tsx src/index.ts --store shopsy --slice 2/6        # every 6th leaf starting at #2 (rotating CI slices)
 *   npx tsx src/index.ts --resume                          # skip/continue categories per crawl-progress.json
 *   DRY_RUN=1 npx tsx src/index.ts                         # parse only, no DB writes
 * Env: SCRAPE_MAX_PAGES (default 50 per store × category; settings.scrape_limits.per_run_max_pages wins), SCRAPE_TIME_BUDGET_MIN (stop cleanly), AUTO_APPROVE=1.
 * Pagination per category stops when a page yields 0 new items ≤ ₹999, the store returns no results,
 * 2 pages fail in a row, or SCRAPE_MAX_PAGES is reached.
 */
import { ADAPTERS } from "./adapters/index.js";
import { config } from "./config.js";
import { loadLeaves, selectLeaves } from "./lib/categories.js";
import { lookupIds } from "./lib/db.js";
import { scrapeStore, type StoreResult } from "./lib/crawl.js";
import { telegram } from "./lib/telegram.js";
import { loadSettings, settings, sizeGuard } from "./lib/settings.js";
import type { StoreSlug } from "./types.js";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

async function main() {
  const only = arg("store");
  const stores = (only ? only.split(",") : Object.keys(ADAPTERS)) as StoreSlug[];
  for (const s of stores) if (!ADAPTERS[s]) throw new Error(`Unknown store: ${s}`);

  await loadSettings(Number(arg("max-pages")) || undefined);
  console.log(`[scraper] settings from ${settings.source}: max ${config.maxPages} pages, auto-approve ${settings.approve.enabled ? "rule" : "off"}`);
  const { leaves: all, source } = await loadLeaves();
  const leaves = selectLeaves(all, arg("category"), arg("slice"), settings.popularCategories);
  console.log(`[scraper] ${leaves.length}/${all.length} leaf categories (from ${source}) × ${stores.join(",")}; max ${config.maxPages} pages each${flag("resume") ? "; resume" : ""}`);

  const ids = config.dryRun ? null : await lookupIds();
  if (ids && (await sizeGuard.check(true))) console.log(`[scraper] size guard on (${sizeGuard.sizeMb} MB > ${settings.maxDbMb} MB): refreshing existing offers only`);
  if (ids) {
    const missing = leaves.filter((l) => !ids.category.has(l.slug)).map((l) => l.slug);
    if (missing.length) throw new Error(`Leaf categories missing in DB: ${missing.join(", ")}`);
  }
  const results: StoreResult[] = [];
  for (const s of stores) results.push(await scrapeStore(s, leaves, ids, { resume: flag("resume") }));
  console.table(results.map(({ errors, ...r }) => r));
  // Machine-readable summary for crawl drivers (CI / local batch scripts).
  for (const { errors, ...r } of results) console.log(`RESULT ${JSON.stringify(r)}`);
  if (results.every((r) => r.status === "failed")) process.exitCode = 1;
}

main().catch(async (e) => {
  console.error(e);
  await telegram(`<b>ApnaKart scraper crashed</b>\n${(e as Error).message}`);
  process.exit(1);
});
