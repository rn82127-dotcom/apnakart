/**
 * Scraper settings come from the DB `settings` table (admin → Settings). Environment variables are only a
 * fallback when the table or a key is missing. A `--max-pages N` flag on one run wins over both (used for the
 * shallow "popular" refresh).
 */
import { config } from "../config.js";
import { getSetting } from "./db.js";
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
};

export async function loadSettings(cliMaxPages?: number) {
  if (!config.supabaseUrl || !config.serviceKey) return settings;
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
