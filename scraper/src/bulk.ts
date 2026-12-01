/**
 * Resumable bulk crawl: grows the catalogue to a target number of approved products. Runs on any Linux box with
 * Node 22 and scraper/.env (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SCRAPE_SECRET, *_PROXY_URL):
 *
 *   npm run bulk -- --stores flipkart,croma --target 120000
 *   npm run bulk                                   # all MVP stores, target RECOMMENDED_TARGET (120000)
 *   npm run bulk -- --stores shopsy --category fashion --max-pages 30
 *   npm run bulk -- --fresh                        # ignore crawl-progress.json and start a new cycle
 *   Other flags: --max-age-hours N (resume window, default 168), --in-order (DB order instead of thinnest leaves first)
 *
 * Iterates over every leaf category × store (stores in parallel; leaves with the fewest approved products first), page by page, saving each page to
 * crawl-progress.json, so a stopped run (Ctrl-C, reboot, lost SSH) continues where it left off: just run it again.
 * Stops cleanly when
 *   - approved products >= --target, or
 *   - the DB size guard trips (db_size_mb() > settings.max_db_mb, default 400 MB of the free 500 MB), or
 *   - Ctrl-C (a second Ctrl-C exits at once; progress up to the last page is saved either way).
 * Shopsy, Snapdeal and JioMart (and Myntra) are fetched only through the web app's /api/scrape/<store> routes
 * (Vercel bom1, Indian IP): the run refuses to start them without SHOPSY_/SNAPDEAL_/JIOMART_PROXY_URL + SCRAPE_SECRET.
 * Admin → Settings per-store item caps do not apply here (they limit the hourly CI runs). The page cap does.
 */
import { config } from "./config.js";
import { db, lookupIds } from "./lib/db.js";
import { loadLeaves, selectLeaves } from "./lib/categories.js";
import { scrapeStore, type StoreResult } from "./lib/crawl.js";
import { PROGRESS_FILE } from "./lib/progress.js";
import { loadSettings, settings, sizeGuard } from "./lib/settings.js";
import type { StoreSlug } from "./types.js";

/**
 * Recommended catalogue size for the free Supabase plan (500 MB disk, Nano: 224 MB shared_buffers), measured on DB1
 * on 2026-12-01 with migration 0016 applied: ~2.4 KB per product on disk (plus ~15% bloat) and a hot working set
 * (lean cards + indexes, products heap, trigram indexes) of ~1.6 KB per product that must stay in RAM for listings
 * and search to stay fast. See HANDOFF.md, "2 lakh plan".
 */
export const RECOMMENDED_TARGET = 120_000;
const DEFAULT_STORES: StoreSlug[] = ["flipkart", "shopsy", "jiomart", "snapdeal", "croma"];
const PROXIED: Partial<Record<StoreSlug, () => string>> = {
  shopsy: () => config.shopsyProxyUrl,
  snapdeal: () => config.snapdealProxyUrl,
  jiomart: () => config.jiomartProxyUrl,
  myntra: () => config.myntraProxyUrl,
};

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

async function approvedCount(): Promise<number | null> {
  const { count, error } = await db().from("products").select("id", { count: "exact", head: true }).eq("status", "approved");
  if (error) {
    console.warn("[bulk] approved count failed:", error.message);
    return null;
  }
  return count ?? 0;
}

async function main() {
  const stores = (arg("stores") ?? arg("store") ?? DEFAULT_STORES.join(",")).split(",").map((s) => s.trim()).filter(Boolean) as StoreSlug[];
  const allowed = new Set<StoreSlug>(["flipkart", "shopsy", "jiomart", "snapdeal", "myntra", "croma"]);
  for (const s of stores) if (!allowed.has(s)) throw new Error(`Unknown store: ${s}`);
  const target = Number(arg("target") ?? RECOMMENDED_TARGET);
  if (!Number.isInteger(target) || target <= 0) throw new Error("--target must be a positive whole number");
  const maxAgeHours = flag("fresh") ? 0 : Number(arg("max-age-hours") ?? 24 * 7);

  for (const s of stores) {
    const proxy = PROXIED[s];
    if (proxy && (!proxy() || !config.scrapeSecret))
      throw new Error(`${s} is fetched only through the scrape proxy: set ${s.toUpperCase()}_PROXY_URL and SCRAPE_SECRET in scraper/.env`);
  }
  if (!config.dryRun && (!config.supabaseUrl || !config.serviceKey)) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required (or DRY_RUN=1)");

  await loadSettings(Number(arg("max-pages")) || undefined);
  const { leaves: all, source } = await loadLeaves();
  let leaves = selectLeaves(all, arg("category"));
  const ids = config.dryRun ? null : await lookupIds();
  if (ids && !flag("in-order")) {
    // Thinnest categories first (the 0015 leaves start at 0), so a run that stops at the target or the size guard
    // leaves a balanced catalogue instead of re-crawling the big old leaves first. --in-order keeps the DB order.
    const { data, error } = await db().rpc("admin_category_counts");
    if (error) console.warn("[bulk] admin_category_counts:", error.message, "(keeping category order)");
    else {
      const approvedBy = new Map(((data ?? []) as { category_id: number; approved: number }[]).map((r) => [Number(r.category_id), Number(r.approved)]));
      const n = (slug: string) => approvedBy.get(ids.category.get(slug) ?? -1) ?? 0;
      leaves = [...leaves].sort((a, b) => n(a.slug) - n(b.slug));
    }
  }
  if (ids) {
    const missing = leaves.filter((l) => !ids.category.has(l.slug)).map((l) => l.slug);
    if (missing.length) throw new Error(`Leaf categories missing in DB (apply 0015_more_categories.sql?): ${missing.join(", ")}`);
  }
  if (!settings.approve.enabled) console.warn("[bulk] auto-approve is OFF (admin → Settings): new products wait in the approval queue and do not count toward --target");

  let stopReason: string | null = null;
  let approved: number | null = null;
  const check = async () => {
    if (config.dryRun) return;
    approved = (await approvedCount()) ?? approved;
    await sizeGuard.check(true);
    if (approved != null && approved >= target) stopReason = `target reached: ${approved} approved products ≥ ${target}`;
    else if (sizeGuard.on) stopReason = `size guard: DB ${sizeGuard.sizeMb} MB > max_db_mb ${settings.maxDbMb}`;
  };
  await check();
  console.log(
    `[bulk] ${stores.join(",")} × ${leaves.length}/${all.length} leaves (from ${source}); max ${config.maxPages} pages each; ` +
      `target ${target}; now ${approved ?? "?"} approved, DB ${sizeGuard.sizeMb ?? "?"} MB (guard ${settings.maxDbMb} MB); progress ${PROGRESS_FILE}` +
      (maxAgeHours ? ` (resume entries < ${maxAgeHours} h)` : " (fresh cycle)"),
  );
  if (stopReason) {
    console.log(`[bulk] nothing to do: ${stopReason}`);
    return;
  }

  const timer = setInterval(() => void check().catch((e) => console.warn("[bulk] check:", (e as Error).message)), 60_000);
  let interrupts = 0;
  process.on("SIGINT", () => {
    if (++interrupts > 1) process.exit(130);
    stopReason = "interrupted (Ctrl-C again to exit now)";
    console.log("\n[bulk] stopping after the current page; progress is saved. Run the same command to resume.");
  });

  const t0 = Date.now();
  let results: StoreResult[] = [];
  try {
    results = await Promise.all(
      stores.map((s) => scrapeStore(s, leaves, ids, { resume: true, resumeMaxAgeHours: maxAgeHours, shouldStop: () => stopReason, ignoreItemCaps: true })),
    );
  } finally {
    clearInterval(timer);
  }
  await check().catch(() => {});

  if (ids) {
    // New roots get a product photo; listings pick up the new products now instead of at the next 15-minute refresh.
    const fill = await db().rpc("category_fill_images");
    if (fill.error && !/does not exist|schema cache/i.test(fill.error.message)) console.warn("[bulk] category_fill_images:", fill.error.message);
    const req = await db().rpc("request_product_cards_refresh");
    if (req.error) console.warn("[bulk] product_cards refresh request failed (the 15-minute pg_cron job will pick it up):", req.error.message);
  }

  console.table(results.map(({ errors, ...r }) => r));
  for (const { errors, ...r } of results) console.log(`RESULT ${JSON.stringify(r)}`);
  const inserted = results.reduce((s, r) => s + r.inserted, 0);
  console.log(
    `[bulk] done in ${Math.round((Date.now() - t0) / 60_000)} min: +${inserted} new products; ${approved ?? "?"} approved; DB ${sizeGuard.sizeMb ?? "?"} MB. ` +
      (stopReason ? `Stopped: ${stopReason}.` : "Every leaf × store crawled to its page cap or the end of results."),
  );
  if (results.length && results.every((r) => r.status === "failed")) process.exitCode = 1;
}

main().catch((e) => {
  console.error("[bulk]", (e as Error).message);
  process.exit(1);
});
