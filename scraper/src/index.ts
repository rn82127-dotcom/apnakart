/**
 * ApnaKart scraper entry. Category-driven: leaf categories + search_query come from Supabase.
 *   npx tsx src/index.ts                                   # all stores × all leaf categories
 *   npx tsx src/index.ts --store flipkart                  # one store
 *   npx tsx src/index.ts --store snapdeal --category jewellery        # root slug = all its leaves
 *   npx tsx src/index.ts --store snapdeal --category earrings,rings   # leaf slugs (comma-separated); "popular" works too
 *   npx tsx src/index.ts --store shopsy --slice 2/6        # every 6th leaf starting at #2 (rotating CI slices)
 *   npx tsx src/index.ts --resume                          # skip/continue categories per crawl-progress.json
 *   DRY_RUN=1 npx tsx src/index.ts                         # parse only, no DB writes
 * Env: SCRAPE_MAX_PAGES (default 25 per store × category), SCRAPE_TIME_BUDGET_MIN (stop cleanly), AUTO_APPROVE=1.
 * Pagination per category stops when a page yields 0 new items ≤ ₹999, the store returns no results,
 * 2 pages fail in a row, or SCRAPE_MAX_PAGES is reached.
 */
import { ADAPTERS } from "./adapters/index.js";
import { config } from "./config.js";
import { loadLeaves, selectLeaves, type Leaf } from "./lib/categories.js";
import { filterItems } from "./lib/filter.js";
import { politeDelay, sleep } from "./lib/http.js";
import { finishRun, lookupIds, startRun, upsertItems } from "./lib/db.js";
import { progressKey, readProgress, resumePoint, saveProgress, type ProgressEntry } from "./lib/progress.js";
import { telegram } from "./lib/telegram.js";
import { loadSettings, settings } from "./lib/settings.js";
import type { Adapter, ScrapeStats, StoreSlug } from "./types.js";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

const t0 = Date.now();
const outOfTime = () => config.timeBudgetMin > 0 && Date.now() - t0 > config.timeBudgetMin * 60_000;
/** Store answered "blocked / rate-limited / overloaded" (directly or via the bom1 proxy). */
const isBlocked = (msg: string) => /\b(403|429|529)\b/.test(msg);

type Ids = Awaited<ReturnType<typeof lookupIds>>;
interface StoreResult extends ScrapeStats {
  store: StoreSlug;
  status: string;
  pages: number;
  categories: number;
  skipped: number;
  minutes: number;
  blocked: boolean;
}

/** Crawl one leaf on one store, page by page. Returns why it stopped. */
async function crawlCategory(
  adapter: Adapter,
  leaf: Leaf,
  startPage: number,
  prev: ProgressEntry | undefined,
  ids: Ids | null,
  stats: ScrapeStats,
  counters: { pages: number; requests: number },
): Promise<"exhausted" | "capped" | "failed" | "blocked" | "time"> {
  const store = adapter.store;
  const seen = new Set<string>(); // per category: "new" means not seen earlier in this category crawl
  const entry: ProgressEntry = prev
    ? { ...prev, failed: null }
    : { store, category: leaf.slug, pagesDone: 0, items: 0, exhausted: false, failed: null, startedAt: new Date().toISOString(), updatedAt: "" };
  let consecutiveFailures = 0;
  let blockedHits = 0;
  let outcome: "exhausted" | "capped" | "failed" | "blocked" | "time" = "capped";

  for (let page = startPage; page <= config.maxPages; page++) {
    if (outOfTime()) { outcome = "time"; break; }
    const cap = settings.itemCaps[store] ?? 0;
    if (cap && stats.fetched >= cap) { outcome = "capped"; break; }
    if (counters.requests++ > 0) await politeDelay();
    const url = adapter.searchUrl(leaf.query, page);
    try {
      const raw = await adapter.fetchPage(leaf.query, page);
      const { kept, overPrice, duplicates } = filterItems(raw, seen);
      for (const it of kept) it.categorySlug = leaf.slug; // always the leaf
      stats.duplicates += duplicates;
      stats.skippedOverPrice += overPrice;
      if (ids && kept.length) await upsertItems(kept, ids);
      stats.fetched += kept.length;
      counters.pages++;
      console.log(`[${store}] ${leaf.slug} p${page}: ${raw.length} parsed, ${kept.length} new ≤₹${config.maxPrice} (${overPrice} over, ${duplicates} dup)`);
      if (process.env.DEBUG) for (const it of kept.slice(0, 3)) console.log(`   ${it.title} | ₹${it.price} (MRP ${it.mrp ?? "-"}) | ${it.url}`);

      if (!raw.length && page === 1) {
        // Nothing at all on page 1: either a real empty result or a block page we could not parse.
        stats.failed++;
        consecutiveFailures++;
        stats.errors.push(`${store}/${leaf.slug} p1: 0 items parsed (${url})`);
      } else {
        consecutiveFailures = 0;
        blockedHits = 0;
        entry.pagesDone = page;
        entry.items += kept.length;
        if (!raw.length || !kept.length) {
          entry.exhausted = true;
          outcome = "exhausted";
        }
      }
    } catch (e) {
      const msg = (e as Error).message;
      stats.failed++;
      consecutiveFailures++;
      stats.errors.push(`${store}/${leaf.slug} p${page}: ${msg.slice(0, 160)}`);
      console.error(`[${store}] ${leaf.slug} p${page} failed: ${msg.slice(0, 200)}`);
      if (isBlocked(msg)) {
        blockedHits++;
        if (blockedHits === 1) {
          // First block on this category: back off once, then retry the same page.
          console.error(`[${store}] blocked/rate-limited, backing off ${Math.round(config.blockBackoffMs / 1000)} s`);
          await sleep(config.blockBackoffMs);
          consecutiveFailures = 0;
          page--;
          continue;
        }
        entry.failed = msg.slice(0, 200);
        outcome = "blocked";
        break;
      }
    }
    entry.updatedAt = new Date().toISOString();
    await saveProgress(entry);
    if (entry.exhausted) break;
    if (consecutiveFailures >= config.maxConsecutiveFailures) {
      entry.failed = stats.errors.at(-1) ?? "failed";
      outcome = "failed";
      console.error(`[${store}] ${leaf.slug}: stopping after ${consecutiveFailures} consecutive failures`);
      break;
    }
  }
  entry.updatedAt = new Date().toISOString();
  await saveProgress(entry);
  return outcome;
}

async function scrapeStore(store: StoreSlug, leaves: Leaf[], ids: Ids | null, resume: boolean): Promise<StoreResult> {
  const adapter = ADAPTERS[store]();
  const stats: ScrapeStats = { fetched: 0, failed: 0, duplicates: 0, skippedOverPrice: 0, errors: [] };
  const runId = ids ? await startRun(store) : null;
  const counters = { pages: 0, requests: 0 };
  const progress = resume ? readProgress() : {};
  let categories = 0, skipped = 0, blockedInARow = 0;
  let abort: string | null = null;

  try {
    const cap = settings.itemCaps[store] ?? 0;
    for (const leaf of leaves) {
      if (outOfTime()) { abort = "time budget reached"; break; }
      if (cap && stats.fetched >= cap) { abort = `item cap ${cap} reached (admin → Settings)`; break; }
      const rp = resume
        ? resumePoint(progress[progressKey(store, leaf.slug)], config.maxPages, config.resumeMaxAgeHours)
        : { skip: false, startPage: 1, entry: undefined };
      if (rp.skip) { skipped++; continue; }
      categories++;
      const outcome = await crawlCategory(adapter, leaf, rp.startPage, rp.entry, ids, stats, counters);
      if (outcome === "time") { abort = "time budget reached"; break; }
      blockedInARow = outcome === "blocked" ? blockedInARow + 1 : 0;
      if (blockedInARow >= config.maxBlockedCategories) {
        abort = `store blocked on ${blockedInARow} categories in a row; skipping ${store}`;
        stats.errors.push(abort);
        console.error(`[${store}] ${abort}`);
        break;
      }
    }
  } finally {
    await adapter.close?.();
  }

  const blocked = blockedInARow >= config.maxBlockedCategories;
  const status = blocked ? "failed" : stats.failed === 0 ? "ok" : stats.fetched > 0 ? "partial" : "failed";
  await finishRun(runId, stats, status);
  if (status !== "ok" && ids) {
    await telegram(`<b>ApnaKart scraper: ${store} ${status.toUpperCase()}</b>\nFetched ${stats.fetched} · Failed ${stats.failed}\n${stats.errors.slice(-3).join("\n")}`);
  }
  if (abort) console.log(`[${store}] ${abort}`);
  return { store, status, blocked, pages: counters.pages, categories, skipped, minutes: Math.round((Date.now() - t0) / 6000) / 10, ...stats };
}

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
  if (ids) {
    const missing = leaves.filter((l) => !ids.category.has(l.slug)).map((l) => l.slug);
    if (missing.length) throw new Error(`Leaf categories missing in DB: ${missing.join(", ")}`);
  }
  const results: StoreResult[] = [];
  for (const s of stores) results.push(await scrapeStore(s, leaves, ids, flag("resume")));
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
