/* Admin data layer: service-role reads for the /admin screens. Server only. */
import "server-only";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdmin } from "./auth";
import { getServiceClient } from "./supabase";
import { STORE_LIST } from "./stores";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export const PER_PAGE = 48;
export const STATUSES = ["pending", "approved", "rejected"] as const;
export type ProductStatus = (typeof STATUSES)[number];

export interface AdminStore { id: number; slug: string; name: string }
export interface AdminCategory { id: number; slug: string; name: string; parentId: number | null; searchQuery: string | null; sort: number; imageUrl: string | null }

/** Page guard: redirects to the login screen when the visitor is not an admin. */
export async function requireAdminPage() {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

/** Action guard + service client. Throws when not an admin; returns null client in mock mode. */
export async function adminClient(): Promise<SupabaseClient | null> {
  const admin = await getAdmin();
  if (!admin) throw new Error("Not authorised");
  return getServiceClient();
}

/**
 * Rebuild product_cards_mv (refresh_product_cards) so admin edits reach the public site, then drop cached pages.
 * The refresh takes ~3 s on a quiet DB but more than the API's 8 s statement timeout while the scraper writes,
 * so it runs in pg_cron (request_product_cards_refresh, migration 0004) and we wait up to ~20 s for it to finish
 * before revalidating, so pages are not re-cached with stale cards. Returns null when the site is up to date,
 * or a short note for the flash message.
 */
export async function refreshPublic(sb: SupabaseClient | null): Promise<string | null> {
  let note: string | null = null;
  if (sb) {
    const req = await sb.rpc("request_product_cards_refresh", { p_force: true });
    if (req.error) {
      // Migration 0004 not applied: refresh directly.
      const { error } = await sb.rpc("refresh_product_cards");
      if (error) note = `site refresh failed: ${error.message}; the 15-minute job will pick it up`;
    } else if (req.data === "scheduled" || req.data === "pending") {
      const until = Date.now() + 20_000;
      await new Promise((r) => setTimeout(r, 1500));
      let pending = true;
      while (Date.now() < until) {
        const { data, error } = await sb.rpc("product_cards_refresh_pending");
        if (error || data === false) { pending = !!error; break; }
        await new Promise((r) => setTimeout(r, 1000));
      }
      if (pending) note = "site refresh still running, live within a minute";
    }
  }
  revalidatePath("/", "layout");
  return note;
}

/** Build a redirect target that keeps the current admin query string and adds a flash message. */
export function backUrl(back: string | null | undefined, fallback: string, flash: { ok?: string; error?: string }) {
  let base = back && back.startsWith("/admin") && !back.startsWith("//") ? back : fallback;
  base = base.replace(/([?&])(ok|error)=[^&]*/g, "$1").replace(/[?&]+$/, "").replace(/\?&/, "?");
  const params = Object.entries(flash).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join("&");
  if (!params) return base;
  return base + (base.includes("?") ? "&" : "?") + params;
}

export async function getRefData(): Promise<{ stores: AdminStore[]; categories: AdminCategory[]; mock: boolean }> {
  const sb = getServiceClient();
  if (!sb) return { stores: STORE_LIST.map((s) => ({ id: s.id, slug: s.slug, name: s.name })), categories: [], mock: true };
  const [s, c] = await Promise.all([
    sb.from("stores").select("id, slug, name").order("id"),
    sb.from("categories").select("id, slug, name, parent_id, search_query, sort, image_url").order("sort").order("name"),
  ]);
  if (s.error) console.error("[admin] stores", s.error.message);
  if (c.error) console.error("[admin] categories", c.error.message);
  return {
    mock: false,
    stores: (s.data ?? []).map((r: Row) => ({ id: r.id, slug: r.slug, name: r.name })),
    categories: (c.data ?? []).map((r: Row) => ({
      id: r.id, slug: r.slug, name: r.name, parentId: r.parent_id, searchQuery: r.search_query, sort: r.sort ?? 0, imageUrl: r.image_url,
    })),
  };
}

/** Roots in sort order, each with its leaves. */
export function categoryTree(cats: AdminCategory[]) {
  const roots = cats.filter((c) => c.parentId == null).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  return roots.map((r) => ({ ...r, leaves: cats.filter((c) => c.parentId === r.id).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)) }));
}

/* ---------- products ---------- */

export interface ProductFilters { q?: string; store?: string; cat?: string; status?: string; page?: number }
export interface AdminOffer { id: string; storeId: number; store: string; storeProductId: string; url: string; price: number; mrp: number | null; inStock: boolean; lastCheckedAt: string }
export interface AdminProduct {
  id: string; slug: string; title: string; brand: string | null; imageUrl: string | null; status: ProductStatus;
  categoryId: number | null; createdAt: string; updatedAt: string; offers: AdminOffer[];
  /** Cross-store matching (migration 0006). groupSize counts every product in the group, this one included. */
  matchGroupId: string | null; matchLocked: boolean; groupSize: number;
}

const clean = (q: string) => q.replace(/[,()*%\\"]/g, " ").replace(/\s+/g, " ").trim();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listProducts(f: ProductFilters, refs: { stores: AdminStore[]; categories: AdminCategory[] }) {
  const sb = getServiceClient();
  const page = Math.max(1, Math.floor(f.page || 1));
  if (!sb) return { rows: [] as AdminProduct[], total: 0, page, pages: 1, error: null as string | null };

  const storeId = f.store ? refs.stores.find((s) => s.slug === f.store)?.id : undefined;
  const offerSel = "offers" + (storeId ? "!inner" : "") + "(id, store_id, store_product_id, url, price, mrp, in_stock, last_checked_at)";
  // match_locked exists from migration 0006 on; fall back to the old column list before it is applied.
  const probe = await sb.from("products").select("match_locked").limit(1);
  const matchCols = probe.error ? "" : ", match_group_id, match_locked";
  let qb = sb
    .from("products")
    .select(`id, slug, title, brand, image_url, status, category_id, created_at, updated_at${matchCols}, ${offerSel}`, { count: "exact" });

  if (storeId) qb = qb.eq("offers.store_id", storeId);
  if (f.status && (STATUSES as readonly string[]).includes(f.status)) qb = qb.eq("status", f.status);
  if (f.cat === "none") qb = qb.is("category_id", null);
  else if (f.cat) {
    const cat = refs.categories.find((c) => c.slug === f.cat);
    if (cat) {
      const ids = [cat.id, ...refs.categories.filter((c) => c.parentId === cat.id).map((c) => c.id)];
      qb = qb.in("category_id", ids);
    }
  }
  const q = clean(f.q || "");
  if (q) {
    if (UUID.test(q)) qb = qb.eq("id", q);
    else {
      // Also match a store product id exactly (FSN / pid).
      // store_id = any(...) lets the unique (store_id, store_product_id) index serve it (migration 0016).
      const { data: byOffer } = await sb.from("offers").select("product_id").in("store_id", refs.stores.map((s) => s.id)).eq("store_product_id", q).limit(20);
      const ids = (byOffer ?? []).map((o: Row) => o.product_id as string);
      const ors = [`title.ilike."*${q}*"`, `slug.ilike."*${q}*"`, `brand.ilike."*${q}*"`];
      if (ids.length) ors.push(`id.in.(${ids.join(",")})`);
      qb = qb.or(ors.join(","));
    }
  }
  const from = (page - 1) * PER_PAGE;
  const { data, count, error } = await qb.order("created_at", { ascending: false }).order("id").range(from, from + PER_PAGE - 1);
  if (error) console.error("[admin] products", error.message);
  const storeSlug = new Map(refs.stores.map((s) => [s.id, s.slug]));
  const groupIds = [...new Set((data ?? []).map((r: Row) => r.match_group_id as string | null).filter(Boolean))] as string[];
  const groupSize = new Map<string, number>();
  if (groupIds.length) {
    const { data: sizes, error: es } = await sb.rpc("match_group_sizes", { p_groups: groupIds });
    if (es) console.error("[admin] group sizes", es.message);
    for (const g of (sizes ?? []) as Row[]) groupSize.set(g.match_group_id, Number(g.size));
  }
  const rows: AdminProduct[] = (data ?? []).map((r: Row) => ({
    id: r.id, slug: r.slug, title: r.title, brand: r.brand, imageUrl: r.image_url, status: r.status, categoryId: r.category_id,
    createdAt: r.created_at, updatedAt: r.updated_at,
    matchGroupId: r.match_group_id ?? null, matchLocked: !!r.match_locked,
    groupSize: r.match_group_id ? groupSize.get(r.match_group_id) ?? 1 : 1,
    offers: ((r.offers ?? []) as Row[])
      .map((o) => ({
        id: o.id, storeId: o.store_id, store: storeSlug.get(o.store_id) ?? "?", storeProductId: o.store_product_id, url: o.url,
        price: Number(o.price), mrp: o.mrp == null ? null : Number(o.mrp), inStock: !!o.in_stock, lastCheckedAt: o.last_checked_at,
      }))
      .sort((a, b) => a.price - b.price),
  }));
  const total = count ?? rows.length;
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / PER_PAGE)), error: error?.message ?? null };
}

export async function pendingCount(): Promise<number> {
  const sb = getServiceClient();
  if (!sb) return 0;
  const { count } = await sb.from("products").select("id", { count: "exact", head: true }).eq("status", "pending");
  return count ?? 0;
}

/* ---------- dashboard ---------- */

export interface ScrapeRunRow { id: number; store: string; startedAt: string; finishedAt: string | null; fetched: number; failed: number; duplicates: number; status: string; error: string | null }
const toRun = (r: Row): ScrapeRunRow => ({
  id: r.id, store: r.store, startedAt: r.started_at, finishedAt: r.finished_at, fetched: r.fetched ?? 0, failed: r.failed ?? 0,
  duplicates: r.duplicates ?? 0, status: r.status, error: r.error,
});

export interface Overview {
  byStatus: Record<string, number>;
  byStore: { store: string; status: string; products: number }[];
  offersByStore: Record<string, number>;
  noOffer: number; uncategorised: number; runsFailed7d: number; runsPartial7d: number; runsRunning: number; clicks7d: number; liveCards: number;
}

export async function getOverview(): Promise<{ overview: Overview | null; runs: ScrapeRunRow[]; error: string | null }> {
  const sb = getServiceClient();
  if (!sb) return { overview: null, runs: [], error: null };
  const [ov, runs] = await Promise.all([
    sb.rpc("admin_overview"),
    sb.from("scrape_runs").select("*").order("started_at", { ascending: false }).limit(8),
  ]);
  if (ov.error) console.error("[admin] overview", ov.error.message);
  const o = ov.data as Row | null;
  return {
    error: ov.error?.message ?? null,
    runs: (runs.data ?? []).map(toRun),
    overview: o && {
      byStatus: o.by_status ?? {}, byStore: o.by_store ?? [], offersByStore: o.offers_by_store ?? {}, noOffer: o.no_offer ?? 0,
      uncategorised: o.uncategorised ?? 0, runsFailed7d: o.runs_failed_7d ?? 0, runsPartial7d: o.runs_partial_7d ?? 0,
      runsRunning: o.runs_running ?? 0, clicks7d: o.clicks_7d ?? 0, liveCards: o.live_cards ?? 0,
    },
  };
}

export async function listRuns(f: { store?: string; status?: string; page?: number }) {
  const sb = getServiceClient();
  const page = Math.max(1, Math.floor(f.page || 1));
  if (!sb) return { rows: [] as ScrapeRunRow[], total: 0, page, pages: 1 };
  let qb = sb.from("scrape_runs").select("*", { count: "exact" });
  if (f.store) qb = qb.eq("store", f.store);
  if (f.status) qb = qb.eq("status", f.status);
  const per = 50;
  const { data, count, error } = await qb.order("started_at", { ascending: false }).range((page - 1) * per, page * per - 1);
  if (error) console.error("[admin] runs", error.message);
  return { rows: (data ?? []).map(toRun), total: count ?? 0, page, pages: Math.max(1, Math.ceil((count ?? 0) / per)) };
}

/* ---------- analytics ---------- */

export interface ClickStats {
  total: number; prevTotal: number;
  byDay: { date: string; count: number }[];
  topProducts: { id: string; slug: string; title: string; image: string | null; clicks: number }[];
  byStore: { store: string; name: string; clicks: number }[];
  byCategory: { slug: string; name: string; clicks: number }[];
}

export async function getClickStats(days: number): Promise<ClickStats & { error: string | null }> {
  const sb = getServiceClient();
  const empty: ClickStats = { total: 0, prevTotal: 0, byDay: [], topProducts: [], byStore: [], byCategory: [] };
  if (!sb) return { ...empty, error: null };
  const { data, error } = await sb.rpc("admin_click_stats", { p_days: days });
  if (error) console.error("[admin] click stats", error.message);
  const d = (data ?? {}) as Row;
  return {
    error: error?.message ?? null,
    total: Number(d.total ?? 0), prevTotal: Number(d.prev_total ?? 0),
    byDay: (d.by_day ?? []).map((x: Row) => ({ date: x.date, count: Number(x.count) })),
    topProducts: (d.top_products ?? []).map((x: Row) => ({ ...x, clicks: Number(x.clicks) })),
    byStore: (d.by_store ?? []).map((x: Row) => ({ ...x, clicks: Number(x.clicks) })),
    byCategory: (d.by_category ?? []).map((x: Row) => ({ ...x, clicks: Number(x.clicks) })),
  };
}

/* ---------- categories ---------- */

export async function getCategoryCounts(): Promise<Map<number, { products: number; approved: number }>> {
  const sb = getServiceClient();
  const m = new Map<number, { products: number; approved: number }>();
  if (!sb) return m;
  const { data, error } = await sb.rpc("admin_category_counts");
  if (error) console.error("[admin] category counts", error.message);
  for (const r of (data ?? []) as Row[]) m.set(r.category_id, { products: Number(r.products), approved: Number(r.approved) });
  return m;
}

/* ---------- settings ---------- */

export interface AdminSettings {
  refresh: { popular: number; others: number };
  popularCategories: string[];
  autoApprove: { enabled: boolean };
  scrapeLimits: Record<string, number> & { per_run_max_pages: number };
  freshness: { staleHours: number; verifyAfterHours: number; verifyBatch: number };
  priceDrops: { windowHours: number; minPct: number };
  updatedAt: Record<string, string>;
}

export const SETTINGS_DEFAULTS: AdminSettings = {
  refresh: { popular: 60, others: 360 },
  popularCategories: [],
  autoApprove: { enabled: true },
  scrapeLimits: { flipkart: 3000, shopsy: 1500, jiomart: 1500, snapdeal: 800, per_run_max_pages: 40 },
  freshness: { staleHours: 72, verifyAfterHours: 48, verifyBatch: 60 },
  priceDrops: { windowHours: 48, minPct: 5 },
  updatedAt: {},
};

export async function getSettings(): Promise<AdminSettings> {
  const sb = getServiceClient();
  if (!sb) return SETTINGS_DEFAULTS;
  const { data, error } = await sb.from("settings").select("key, value, updated_at");
  if (error) console.error("[admin] settings", error.message);
  const by = new Map((data ?? []).map((r: Row) => [r.key as string, r]));
  const v = (k: string) => by.get(k)?.value;
  const refresh = v("refresh_interval_minutes") ?? {};
  const auto = v("auto_approve") ?? {};
  return {
    refresh: { popular: Number(refresh.popular ?? 60), others: Number(refresh.others ?? 360) },
    popularCategories: Array.isArray(v("popular_categories")) ? v("popular_categories") : [],
    autoApprove: { enabled: !!auto.enabled },
    scrapeLimits: { ...SETTINGS_DEFAULTS.scrapeLimits, ...(v("scrape_limits") ?? {}) },
    freshness: {
      staleHours: Number(v("freshness")?.stale_hours ?? 72),
      verifyAfterHours: Number(v("freshness")?.verify_after_hours ?? 48),
      verifyBatch: Number(v("freshness")?.verify_batch ?? 60),
    },
    priceDrops: { windowHours: Number(v("price_drops")?.window_hours ?? 48), minPct: Number(v("price_drops")?.min_pct ?? 5) },
    updatedAt: Object.fromEntries((data ?? []).map((r: Row) => [r.key, r.updated_at])),
  };
}

/* ---------- delivery rules (migration 0010) ---------- */

export interface AdminDeliveryRule { storeId: number; freeAbove: number | null; fee: number | null; updatedAt: string | null }
export async function getDeliveryRulesAdmin(): Promise<Map<number, AdminDeliveryRule>> {
  const sb = getServiceClient();
  const m = new Map<number, AdminDeliveryRule>();
  if (!sb) return m;
  const { data, error } = await sb.from("store_delivery_rules").select("store_id, free_above, fee, updated_at");
  if (error) console.error("[admin] delivery rules", error.message);
  for (const r of (data ?? []) as Row[])
    m.set(Number(r.store_id), { storeId: Number(r.store_id), freeAbove: r.free_above == null ? null : Number(r.free_above), fee: r.fee == null ? null : Number(r.fee), updatedAt: r.updated_at ?? null });
  return m;
}
