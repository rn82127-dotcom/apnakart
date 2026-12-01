/**
 * Stale-offer verifier. Re-checks the OLDEST offers (not refreshed by search crawls for settings.freshness
 * .verify_after_hours) on their own product pages, a small batch per run.
 *
 *  - Page read OK  -> save price + stock, set last_checked_at (price over ₹999 is saved too; listings hide it).
 *  - HTTP 404/410  -> product removed by the store: mark out of stock.
 *  - Anything else (blocked, timeout, page not understood) -> change NOTHING. Never mark out of stock on a failure.
 *
 * Run: npx tsx src/verify.ts [--batch 60]   (env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SCRAPE_SECRET, PAGE_PROXY_URL)
 */
import { config } from "./config.js";
import { db, getSetting } from "./lib/db.js";
import { sleep } from "./lib/http.js";
import { readProductPage } from "./lib/pageCheck.js";

const PAGE_PROXY_URL = process.env.PAGE_PROXY_URL || "https://apanakart.vercel.app/api/scrape/page";

async function fetchPage(url: string): Promise<{ status: number; body: string } | null> {
  const u = new URL(PAGE_PROXY_URL);
  u.searchParams.set("url", url);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 30_000);
  try {
    const res = await fetch(u, { signal: ctrl.signal, headers: { "x-scrape-secret": config.scrapeSecret } });
    if (!res.ok) return null;
    return (await res.json()) as { status: number; body: string };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** Writes are skipped with DRY_RUN=1. */
async function save(id: string, patch: Record<string, unknown>) {
  if (config.dryRun) return null;
  const { error } = await db().from("offers").update(patch).eq("id", id);
  return error;
}

const VERIFY_STORES = ["flipkart", "shopsy", "snapdeal", "croma"];

async function main() {
  if (!config.scrapeSecret) throw new Error("SCRAPE_SECRET is required");
  const fresh = await getSetting<{ verify_after_hours?: number; verify_batch?: number }>("freshness", {});
  const argBatch = Number(process.argv[process.argv.indexOf("--batch") + 1]);
  const batch = Number.isFinite(argBatch) && argBatch > 0 ? argBatch : fresh.verify_batch ?? 60;
  const after = fresh.verify_after_hours ?? 48;
  const cutoff = new Date(Date.now() - after * 3_600_000).toISOString();

  const { data, error } = await db()
    .from("offers")
    .select("id, url, price, in_stock, stores!inner(slug)")
    // Only stores whose product pages we can read. JioMart/Myntra pages are unreadable here and never get
    // last_checked_at stamped, so including them would return the same rows every run and starve the rest.
    .in("stores.slug", VERIFY_STORES)
    .lt("last_checked_at", cutoff)
    .eq("in_stock", true)
    .order("last_checked_at", { ascending: true })
    .limit(batch);
  if (error) throw error;
  const rows = (data ?? []) as any[];
  const stats = { checked: rows.length, updated: 0, outOfStock: 0, gone: 0, unreadable: 0, failed: 0 };

  for (const o of rows) {
    const store = o.stores?.slug as string;
    if (store === "myntra" || store === "meesho") {
      stats.unreadable++;
      continue;
    }
    const page = await fetchPage(o.url);
    const now = new Date().toISOString();
    if (!page) {
      stats.failed++;
    } else if (page.status === 404 || page.status === 410) {
      await save(o.id, { in_stock: false, last_checked_at: now });
      stats.gone++;
    } else if (page.status !== 200) {
      stats.failed++;
    } else {
      const r = readProductPage(store, page.body);
      if (!r) stats.unreadable++;
      else {
        const patch: Record<string, unknown> = { in_stock: r.inStock, last_checked_at: now };
        if (r.price) patch.price = r.price;
        const e = await save(o.id, patch);
        if (e) stats.failed++;
        else if (!r.inStock) stats.outOfStock++;
        else stats.updated++;
      }
    }
    if (config.dryRun) console.log(store, o.id, page?.status, page ? readProductPage(store, page.body) : null);
    await sleep(800 + Math.random() * 1200);
  }
  console.log("RESULT verify", JSON.stringify(stats));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
