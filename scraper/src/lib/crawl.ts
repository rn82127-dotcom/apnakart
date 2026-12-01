/**
 * Crawl engine shared by the hourly/CLI scraper (src/index.ts) and the bulk crawl (src/bulk.ts).
 * Pagination per category stops when a page yields 0 new items ≤ ₹999, the store returns no results,
 * 2 pages fail in a row, the page cap is reached, the time budget runs out, or shouldStop() says so.
 */
import { ADAPTERS } from "../adapters/index.js";
import { config } from "../config.js";
import type { Leaf } from "./categories.js";
import { filterItems } from "./filter.js";
import { politeDelay, sleep } from "./http.js";
import { finishRun, lookupIds, startRun, upsertItems } from "./db.js";
import { progressKey, readProgress, resumePoint, saveProgress, type ProgressEntry } from "./progress.js";
import { telegram } from "./telegram.js";
import { settings } from "./settings.js";
import type { Adapter, ScrapeStats, StoreSlug } from "../types.js";

const t0 = Date.now();
const outOfTime = () => config.timeBudgetMin > 0 && Date.now() - t0 > config.timeBudgetMin * 60_000;
/** Store answered "blocked / rate-limited / overloaded" (directly or via the bom1 proxy). */
const isBlocked = (msg: string) => /\b(403|429|529)\b/.test(msg);

export type Ids = Awaited<ReturnType<typeof lookupIds>>;
export interface StoreResult extends ScrapeStats {
  store: StoreSlug;
  status: string;
  pages: number;
  categories: number;
  skipped: number;
  minutes: number;
  blocked: boolean;
}

export interface CrawlOptions {
  /** Skip / continue store × leaf pairs from crawl-progress.json. */
  resume: boolean;
  /** --resume: progress entries younger than this belong to the current crawl cycle (default config.resumeMaxAgeHours). */
  resumeMaxAgeHours?: number;
  /** Checked before every page; a reason string stops the run cleanly (progress saved). Used by the bulk crawl. */
  shouldStop?: () => string | null;
  /** Ignore admin → Settings per-store item caps (bulk crawl). */
  ignoreItemCaps?: boolean;
}

type Outcome = "exhausted" | "capped" | "failed" | "blocked" | "time" | "stopped";

/** Crawl one leaf on one store, page by page. Returns why it stopped. */
export async function crawlCategory(
  adapter: Adapter,
  leaf: Leaf,
  startPage: number,
  prev: ProgressEntry | undefined,
  ids: Ids | null,
  stats: ScrapeStats,
  counters: { pages: number; requests: number },
  opts: Pick<CrawlOptions, "shouldStop" | "ignoreItemCaps"> = {},
): Promise<Outcome> {
  const store = adapter.store;
  const seen = new Set<string>(); // per category: "new" means not seen earlier in this category crawl
  const entry: ProgressEntry = prev
    ? { ...prev, failed: null }
    : { store, category: leaf.slug, pagesDone: 0, items: 0, exhausted: false, failed: null, startedAt: new Date().toISOString(), updatedAt: "" };
  let consecutiveFailures = 0;
  let blockedHits = 0;
  let outcome: Outcome = "capped";

  for (let page = startPage; page <= config.maxPages; page++) {
    if (outOfTime()) { outcome = "time"; break; }
    if (opts.shouldStop?.()) { outcome = "stopped"; break; }
    // Item caps (admin → Settings) limit NEW products per store per run. Refreshing known offers is never capped,
    // otherwise a slice would stop early and its remaining leaves would go stale (72 h freshness rule).
    const cap = opts.ignoreItemCaps ? 0 : settings.itemCaps[store] ?? 0;
    const noNew = !!cap && stats.inserted >= cap;
    if (counters.requests++ > 0) await politeDelay();
    const url = adapter.searchUrl(leaf.query, page);
    try {
      const raw = await adapter.fetchPage(leaf.query, page);
      const { kept, overPrice, duplicates } = filterItems(raw, seen);
      for (const it of kept) it.categorySlug = leaf.slug; // always the leaf
      stats.duplicates += duplicates;
      stats.skippedOverPrice += overPrice;
      if (ids && kept.length) {
        const r = await upsertItems(kept, ids, { noNew });
        stats.inserted += r.inserted;
        stats.skippedNew += r.skippedNew;
      }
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

export async function scrapeStore(store: StoreSlug, leaves: Leaf[], ids: Ids | null, opts: CrawlOptions): Promise<StoreResult> {
  const resume = opts.resume;
  const adapter = ADAPTERS[store]();
  const stats: ScrapeStats = { fetched: 0, inserted: 0, skippedNew: 0, failed: 0, duplicates: 0, skippedOverPrice: 0, errors: [] };
  const runId = ids ? await startRun(store) : null;
  const counters = { pages: 0, requests: 0 };
  const progress = resume ? readProgress() : {};
  let categories = 0, skipped = 0, blockedInARow = 0;
  let abort: string | null = null;
  let capLogged = false;

  try {
    const cap = opts.ignoreItemCaps ? 0 : settings.itemCaps[store] ?? 0;
    for (const leaf of leaves) {
      if (outOfTime()) { abort = "time budget reached"; break; }
      const stop = opts.shouldStop?.();
      if (stop) { abort = stop; break; }
      if (cap && stats.inserted >= cap && !capLogged) {
        // Cap reached: keep refreshing the remaining leaves (freshness) but create no more products this run.
        console.log(`[${store}] new-product cap ${cap} reached (admin → Settings): refreshing known offers only`);
        capLogged = true;
      }
      if (adapter.supports && !adapter.supports(leaf.query)) { skipped++; continue; } // e.g. Croma: electronics only
      const rp = resume
        ? resumePoint(progress[progressKey(store, leaf.slug)], config.maxPages, opts.resumeMaxAgeHours ?? config.resumeMaxAgeHours)
        : { skip: false, startPage: 1, entry: undefined };
      if (rp.skip) { skipped++; continue; }
      categories++;
      const outcome = await crawlCategory(adapter, leaf, rp.startPage, rp.entry, ids, stats, counters, opts);
      if (outcome === "time") { abort = "time budget reached"; break; }
      if (outcome === "stopped") { abort = opts.shouldStop?.() ?? "stopped"; break; }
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

