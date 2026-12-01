/**
 * Scraper settings come from the DB `settings` table (admin → Settings). Environment variables are only a
 * fallback when the table or a key is missing. A `--max-pages N` flag on one run wins over both (used for the
 * shallow "popular" refresh). Page cap: scrape_limits.per_run_max_pages, else SCRAPE_MAX_PAGES, else 50.
 */
import { config } from "../config.js";
import { db, getSetting } from "./db.js";
import type { ScrapedItem } from "../types.js";

export interface ApproveRule {
  enabled: boolean;
  maxPrice: number;
  minTitleLength: number;
  requireImage: boolean;
  requireCategory: boolean;
}

export const settings = {
  approve: { enabled: config.autoApprove, maxPrice: 999, minTitleLength: 16, requireImage: true, requireCategory: true } as ApproveRule,
  refresh: { popular: 60, others: 360 },
  /** Root or leaf slugs from admin → Settings → Popular categories (empty = built-in POPULAR_LEAVES). */
  popularCategories: [] as string[],
  /** Max items saved per store per run from admin → Settings → Scrape limits (0 or missing = no cap). */
  itemCaps: {} as Record<string, number>,
  source: "env" as "env" | "db",
  /** Size guard: above this many MB (pg_database_size, settings.max_db_mb) no new products are created. */
  maxDbMb: Number(process.env.MAX_DB_MB || 400),
};

/**
 * DB size guard (migration 0016: db_size_mb(), settings.max_db_mb, default 400 of the free plan's 500 MB).
 * Above the limit the scraper only refreshes offers of products it already has: prices, stock and freshness keep
 * working, the catalogue just stops growing. Checked at start and every 5 minutes; fails open (keeps the last state)
 * when the function is missing, so an older DB behaves as before.
 */
export const sizeGuard = {
  on: false,
  sizeMb: null as number | null,
  checkedAt: 0,
  missing: false,
  async check(force = false): Promise<boolean> {
    if (config.dryRun || !config.supabaseUrl || !config.serviceKey || this.missing) return this.on;
    if (!force && Date.now() - this.checkedAt < 5 * 60_000) return this.on;
    this.checkedAt = Date.now();
    const { data, error } = await db().rpc("db_size_mb");
    if (error) {
      if (/db_size_mb|does not exist|schema cache/i.test(error.message)) {
        this.missing = true;
        console.warn("[guard] db_size_mb() missing: apply supabase/migrations/0016_slim_db1.sql (size guard off)");
      } else console.warn("[guard] size check failed:", error.message);
      return this.on;
    }
    this.sizeMb = Number(data);
    const was = this.on;
    this.on = this.sizeMb > settings.maxDbMb;
    if (this.on && !was) console.warn(`[guard] DB ${this.sizeMb} MB > max_db_mb ${settings.maxDbMb}: updating existing offers only, no new products`);
    if (!this.on && was) console.log(`[guard] DB ${this.sizeMb} MB ≤ max_db_mb ${settings.maxDbMb}: new products allowed again`);
    return this.on;
  },
};

export async function loadSettings(cliMaxPages?: number) {
  if (!config.supabaseUrl || !config.serviceKey) {
    if (cliMaxPages && cliMaxPages > 0) config.maxPages = cliMaxPages;
    return settings;
  }
  try {
    const limits = await getSetting<Record<string, number> | null>("scrape_limits", null);
    const auto = await getSetting<Record<string, unknown> | null>("auto_approve", null);
    const refresh = await getSetting<{ popular?: number; others?: number } | null>("refresh_interval_minutes", null);
    if (limits?.per_run_max_pages) config.maxPages = Number(limits.per_run_max_pages);
    if (limits) for (const [k, v] of Object.entries(limits)) if (k !== "per_run_max_pages" && Number(v) > 0) settings.itemCaps[k] = Number(v);
    const popular = await getSetting<unknown>("popular_categories", null);
    if (Array.isArray(popular)) settings.popularCategories = popular.map(String).filter((s) => /^[a-z0-9-]+$/.test(s));
    if (auto && typeof auto.enabled === "boolean") {
      settings.approve = {
        enabled: auto.enabled,
        maxPrice: Number(auto.max_price ?? 999),
        minTitleLength: Number(auto.min_title_length ?? 16),
        requireImage: auto.require_image !== false,
        requireCategory: auto.require_category !== false,
      };
    }
    if (refresh) settings.refresh = { popular: Number(refresh.popular ?? 60), others: Number(refresh.others ?? 360) };
    const maxDb = Number(await getSetting<unknown>("max_db_mb", null));
    if (maxDb > 0) settings.maxDbMb = maxDb;
    settings.source = "db";
  } catch (e) {
    console.warn("[settings] using env fallback:", (e as Error).message);
  }
  if (cliMaxPages && cliMaxPages > 0) config.maxPages = cliMaxPages;
  return settings;
}

/** Rule-based auto-approve: price ≤ ₹999, has an image, title longer than 15 chars, valid category. */
export function autoApproves(i: ScrapedItem, categoryId: number | null | undefined): boolean {
  const r = settings.approve;
  if (!r.enabled) return false;
  if (!(i.price > 0 && i.price <= r.maxPrice)) return false;
  if (r.requireImage && !i.imageUrl) return false;
  if ((i.title ?? "").trim().length < r.minTitleLength) return false;
  if (r.requireCategory && !categoryId) return false;
  return true;
}
