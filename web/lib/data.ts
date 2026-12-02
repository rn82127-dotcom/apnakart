/**
 * Data access. Reads Supabase when configured, otherwise lib/mock.ts.
 * Supabase reads go through the `product_cards` and `batch_counts` views (see supabase/migrations).
 */
import "server-only";
import { cache as reqCache } from "react";
import { unstable_cache } from "next/cache";
import { getPublicClient, getServiceClient, getServiceReadClient, isSupabaseConfigured } from "./supabase";
import {
  MOCK_CATEGORIES,
  MOCK_COUPONS,
  MOCK_OFFERS,
  MOCK_PRODUCTS,
  mockAdminDashboard,
  mockBatchCounts,
  mockProductDetail,
} from "./mock";
import { MAX_PRICE } from "./site";
import { STORE_LIST } from "./stores";
import { getStandingOffers } from "./standing-offers";
import { defaultFilters, hashStr, istDay, mixInMemory, seededShuffle, spreadNeighbours, type ListFilters, type ListResult, type SortKey } from "./listing";
import { pctOff } from "./format";
import type {
  AdminDashboard,
  BatchCount,
  Category,
  Coupon,
  Offer,
  PricePoint,
  ProductCard,
  ProductDetail,
  ScrapeRun,
  StoreSlug,
} from "./types";

export { isSupabaseConfigured };

/* ---------- row mappers ---------- */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Q = any;

/** Category names by slug, filled by getCategories(). The lean cards (migration 0016) carry slugs only. */
const catNames = new Map<string, string>();

const toCard = (r: Row): ProductCard => ({
  id: r.id,
  slug: r.slug,
  title: r.title,
  brand: r.brand,
  image: r.image_url || "/img/cat-earbuds.jpg",
  categorySlug: r.category_slug,
  categoryName: r.category_name ?? catNames.get(r.category_slug) ?? "",
  rootCategorySlug: r.root_category_slug ?? r.category_slug,
  rootCategoryName: r.root_category_name ?? catNames.get(r.root_category_slug ?? r.category_slug) ?? r.category_name ?? "",
  storeCount: Number(r.store_count ?? 1),
  price: Number(r.price),
  mrp: Number(r.mrp ?? r.price),
  store: r.store_slug,
  offerId: r.offer_id,
  rating: Number(r.rating ?? 0),
  ratingCount: r.rating_count ?? 0,
  drop: Number(r.drop ?? 0),
  hasCoupon: !!r.has_coupon,
  popularity: r.popularity ?? 0,
  createdAt: r.created_at,
  matchGroupId: r.match_group_id ?? null,
});

const toCoupon = (r: Row): Coupon => ({
  id: String(r.id),
  store: r.stores?.slug ?? r.store_slug,
  code: r.code,
  title: r.title,
  kind: r.kind,
  value: Number(r.value),
  minOrder: Number(r.min_order ?? 0),
  maxDiscount: r.max_discount == null ? null : Number(r.max_discount),
  verified: !!r.verified_at,
  bank: r.bank ?? null,
  validUntil: r.valid_until ?? null,
});

const toOffer = (r: Row): Offer => ({
  id: r.id,
  productId: r.product_id,
  store: r.stores?.slug,
  url: r.url,
  affiliateUrl: r.affiliate_url,
  price: Number(r.price),
  mrp: Number(r.mrp ?? r.price),
  inStock: r.in_stock,
  lastCheckedAt: r.last_checked_at,
  stale: isStale(r.last_checked_at),
});

/** Offers not checked within this many hours are hidden from listings (settings.freshness.stale_hours, same default). */
export const STALE_HOURS = 72;
export const isStale = (iso: string | null | undefined) => !iso || Date.now() - new Date(iso).getTime() > STALE_HOURS * 3_600_000;

function logErr(where: string, error: unknown) {
  if (error) console.error(`[data] ${where}:`, error);
}

/* ---------- categories ---------- */

/** Roots with a photo in public/img (cat-<slug>.jpg). Other roots without image_url show the logo until
 *  category_fill_images() (migration 0015) gives them a product photo. */
const CAT_IMAGES = new Set(["earbuds", "jewellery", "fashion", "kitchen", "mobile-covers", "beauty", "toys", "home-decor", "footwear", "watches", "bags", "smartwatches", "stationery", "pet-supplies", "car-bike", "baby-care"]);
/** Roots whose local photo always wins over the DB image (the DB one was a random product or missing). */
const CAT_IMAGE_FIRST = new Set(["stationery", "pet-supplies", "car-bike", "baby-care"]);

export async function getCategories(): Promise<Category[]> {
  const sb = getPublicClient();
  if (!sb) return MOCK_CATEGORIES;
  const { data, error } = await sb.from("categories").select("id, slug, name, image_url, parent_id, sort").order("sort").order("id");
  logErr("categories", error);
  const rows = data ?? [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const img = (r: Row): string => {
    const root = r.parent_id ? byId.get(r.parent_id) : r;
    if (root && CAT_IMAGE_FIRST.has(root.slug)) return `/img/cat-${root.slug}.jpg`;
    if (r.image_url) return r.image_url;
    if (root?.image_url) return root.image_url;
    const slug = root?.slug ?? r.slug;
    return CAT_IMAGES.has(slug) ? `/img/cat-${slug}.jpg` : "/img/logo.webp";
  };
  for (const r of rows) catNames.set(r.slug, r.name);
  const lowerName = new Map(rows.map((r) => [r.id, String(r.name).toLowerCase()]));
  catIdsFor = (t: string) =>
    rows.filter((r) => lowerName.get(r.id)!.includes(t) || (r.parent_id != null && lowerName.get(r.parent_id)?.includes(t))).map((r) => r.id as number);
  // Roots first (by sort), then leaves grouped under their root's order.
  const roots = rows.filter((r) => r.parent_id == null);
  const out: Category[] = [];
  for (const r of roots) out.push({ id: r.id, slug: r.slug, name: r.name, image: img(r), parentId: null });
  for (const root of roots)
    for (const r of rows.filter((x) => x.parent_id === root.id))
      out.push({ id: r.id, slug: r.slug, name: r.name, image: img(r), parentId: r.parent_id });
  return out;
}

export async function getCategory(slug: string) {
  return (await getCategories()).find((c) => c.slug === slug) ?? null;
}

export const rootCategories = (cats: Category[]) => cats.filter((c) => c.parentId == null);
export const childCategories = (cats: Category[], parentId: number) => cats.filter((c) => c.parentId === parentId);

/** Expands slugs to every slug they cover (a root covers itself plus all its sub-categories). */
function expandCats(slugs: string[], cats: Category[]): Set<string> {
  const out = new Set<string>();
  for (const s of slugs) {
    const c = cats.find((x) => x.slug === s);
    if (!c) continue;
    out.add(c.slug);
    if (c.parentId == null) childCategories(cats, c.id).forEach((ch) => out.add(ch.slug));
  }
  return out;
}

/** Category slugs the query is limited to, or null for "all". */
function resolveLeafs(f: ListFilters, cats: Category[]): string[] | null {
  let set: Set<string> | null = f.cats.length ? expandCats(f.cats, cats) : null;
  if (f.scope) {
    const sc = expandCats([f.scope], cats);
    set = set ? new Set([...set].filter((s) => sc.has(s))) : sc;
  }
  return set ? [...set] : null;
}

function rootOf(slug: string, cats: Category[]): string {
  const c = cats.find((x) => x.slug === slug);
  if (!c || c.parentId == null) return slug;
  return cats.find((x) => x.id === c.parentId)?.slug ?? slug;
}

/* ---------- product listings (server-side filters + pagination) ---------- */

const searchTokens = (q: string) =>
  q
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((t) => t.length > 1 && !SEARCH_STOP.has(t))
    .slice(0, 6);
const SEARCH_STOP = new Set(["for", "the", "and", "with", "of", "in", "on", "a", "an", "to", "under", "below", "best", "buy", "online", "price", "rs"]);

/**
 * Where product cards are read from, best first:
 *  - `product_cards_list` (migration 0016): the lean, indexed product_cards_mv joined to products for slug/title/
 *    brand/image on the primary key. Search runs on the products trigram indexes. Category names come from
 *    getCategories() (the lean cards carry slugs only).
 *  - `product_cards_mv` (migration 0003, wide): indexed, has every display column.
 *  - `product_cards` view: slow at scale (see the 0003 header).
 * Probed at runtime, so this code works before and after 0016 is applied (deploy it first).
 */
interface Src {
  sb: Q;
  table: "product_cards_list" | "product_cards_mv" | "product_cards";
  fast: boolean;
  /** Migration 0016: search matches products.category_id instead of the (removed) category_name columns. */
  lean: boolean;
  /** Migration 0006: cards carry is_primary / store_slugs (one card per cross-store match group). */
  grouped: boolean;
}
/** Set by cardSource(); listings then show one card per match group. */
let groupedCards = false;
/** Set by cardSource(): reading product_cards_list (migration 0016). */
let leanCards = false;
/** Category ids (leaf or root) whose own or root name contains the token: the lean search arm for category names. */
let catIdsFor: (token: string) => number[] = () => [];
let srcCache: { v: Src; at: number } | null = null;
async function cardSource(): Promise<Src | null> {
  const pub = getPublicClient();
  if (!pub) return null;
  if (srcCache && Date.now() - srcCache.at < 600_000) return srcCache.v;
  const missing = (e: Row | null) => !!e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache/i.test(e.message ?? ""));
  const lean = await pub.from("product_cards_list").select("id").limit(1);
  let base: Omit<Src, "grouped">;
  let error: Row | null = lean.error;
  if (!lean.error) base = { sb: pub, table: "product_cards_list", fast: true, lean: true };
  else {
    const mv = await pub.from("product_cards_mv").select("id, title").limit(1);
    error = mv.error;
    base = !mv.error
      ? { sb: pub, table: "product_cards_mv", fast: true, lean: false }
      : { sb: getServiceReadClient() ?? pub, table: "product_cards", fast: false, lean: false };
  }
  const probe = await base.sb.from(base.table).select("is_primary").limit(1);
  const v: Src = { ...base, grouped: !probe.error };
  groupedCards = v.grouped;
  leanCards = v.lean;
  // Cache unless the probe hit a transient error (timeout, network).
  if (!error || missing(error) || missing(lean.error)) srcCache = { v, at: Date.now() };
  return v;
}

/** On the slow view, skip the per-row price-drop subquery unless the query needs drops. */
const LIGHT_COLS =
  "id, slug, title, brand, image_url, popularity, rating, rating_count, created_at, category_slug, category_name, root_category_slug, root_category_name, offer_id, price, mrp, store_slug, store_count, has_coupon";
const colsFor = (src: Src, f?: ListFilters) => (src.fast || (f && (f.dropOnly || f.sort === "drop")) ? "*" : LIGHT_COLS);

/** Runs a query, retrying once on a statement timeout. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function run(q: Q): Promise<{ data: any; error: any; count: number | null }> {
  let r = await q;
  if (r.error?.code === "57014") r = await q;
  return r;
}

function applyFilters(query: Q, f: ListFilters, leafs: string[] | null, useDiscCol: boolean): Q {
  query = query.lte("price", Math.min(f.max, MAX_PRICE));
  if (groupedCards) query = query.eq("is_primary", true);
  // A store filter shows cards whose best (shown) offer is at that store, so the card logo matches the filter.
  if (f.stores.length) query = query.in("store_slug", f.stores);
  if (leafs) query = query.in("category_slug", leafs);
  if (f.rate) query = query.gte("rating", f.rate);
  if (f.dropOnly) query = query.gt("drop", 0);
  if (f.coupon) query = query.eq("has_coupon", true);
  if (f.disc && useDiscCol) query = query.gte("discount_pct", f.disc);
  for (const t of searchTokens(f.q)) {
    if (leanCards) {
      // All arms on products, so Postgres can BitmapOr the title/brand trigram indexes and products_category_idx.
      const ids = catIdsFor(t);
      query = query.or(`title.ilike.*${t}*,brand.ilike.*${t}*` + (ids.length ? `,category_id.in.(${ids.join(",")})` : ""));
    } else query = query.or(`title.ilike.*${t}*,brand.ilike.*${t}*,category_name.ilike.*${t}*,root_category_name.ilike.*${t}*`);
  }
  return query;
}

function memFilter(items: ProductCard[], f: ListFilters, leafs: string[] | null): ProductCard[] {
  const toks = searchTokens(f.q);
  const leafSet = leafs ? new Set(leafs) : null;
  return items.filter((p) => {
    if (p.price > Math.min(f.max, MAX_PRICE)) return false;
    if (f.stores.length && !f.stores.includes(p.store)) return false;
    if (leafSet && !leafSet.has(p.categorySlug)) return false;
    if (f.rate && p.rating < f.rate) return false;
    if (f.dropOnly && !(p.drop > 0)) return false;
    if (f.coupon && !p.hasCoupon) return false;
    if (f.disc && pctOff(p.price, p.mrp) < f.disc) return false;
    if (toks.length) {
      const hay = `${p.title} ${p.brand ?? ""} ${p.categoryName} ${p.rootCategoryName}`.toLowerCase();
      if (!toks.every((t) => hay.includes(t))) return false;
    }
    return true;
  });
}

const MEM_SORT: Record<Exclude<SortKey, "mix">, (a: ProductCard, b: ProductCard) => number> = {
  pop: (a, b) => b.popularity - a.popularity || a.price - b.price,
  low: (a, b) => a.price - b.price,
  disc: (a, b) => pctOff(b.price, b.mrp) - pctOff(a.price, a.mrp) || a.price - b.price,
  drop: (a, b) => b.drop - a.drop,
  rate: (a, b) => b.rating - a.rating || b.ratingCount - a.ratingCount,
  new: (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt),
};

/** How the mixed feed groups products: by root category, or by sub-category inside one root. */
function groupingFor(leafs: string[] | null, cats: Category[]): { col: "root_category_slug" | "category_slug"; keys: (string | null)[] } {
  if (!leafs) return { col: "root_category_slug", keys: [...rootCategories(cats).map((c) => c.slug), null] };
  const roots = [...new Set(leafs.map((l) => rootOf(l, cats)))];
  if (roots.length > 1) return { col: "root_category_slug", keys: roots };
  return { col: "category_slug", keys: leafs };
}

function memPage(items: ProductCard[], f: ListFilters, leafs: string[] | null, cats: Category[]): ListResult {
  const list = memFilter(items, f, leafs);
  let ordered: ProductCard[];
  if (f.sort === "mix") {
    const { col } = groupingFor(leafs, cats);
    ordered = mixInMemory(list, (p) => (col === "root_category_slug" ? p.rootCategorySlug : p.categorySlug) ?? "", istDay());
  } else ordered = [...list].sort(MEM_SORT[f.sort]);
  const from = f.page * f.pageSize;
  const page = ordered.slice(from, from + f.pageSize);
  return { items: page, total: list.length, page: f.page, pageSize: f.pageSize, hasMore: from + page.length < list.length };
}

const empty = (f: ListFilters): ListResult => ({ items: [], total: 0, page: f.page, pageSize: f.pageSize, hasMore: false });


/* ---------- one-call RPCs for the mixed feed (migration 0017) ---------- */
// Cloudflare Workers free allows 50 sub-requests per request; the per-group queries need ~26.

function rpcFilterArgs(f: ListFilters, leafs: string[] | null, useDisc: boolean) {
  const toks = searchTokens(f.q);
  return {
    p_max: Math.min(f.max, MAX_PRICE),
    p_stores: f.stores.length ? f.stores : null,
    p_leafs: leafs,
    p_rate: f.rate || null,
    p_drop: !!f.dropOnly,
    p_coupon: !!f.coupon,
    p_disc: f.disc && useDisc ? f.disc : null,
    p_tokens: toks.length ? toks : null,
    p_tokcats: toks.length ? toks.map((t) => catIdsFor(t).join(",")) : null,
  };
}

let rpcMissing = false;
async function rpcCounts(src: Src, f: ListFilters, leafs: string[] | null, useDisc: boolean, col: string): Promise<Map<string | null, number> | null> {
  if (rpcMissing) return null;
  const { data, error } = await run((getServiceReadClient() ?? src.sb).rpc("cards_group_counts", { p_col: col, ...rpcFilterArgs(f, leafs, useDisc) }));
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") rpcMissing = true;
    logErr("rpc counts", error);
    return null;
  }
  return new Map(((data ?? []) as { k: string | null; c: number }[]).map((r) => [r.k ?? null, Number(r.c)]));
}

async function rpcMixRows(
  src: Src, f: ListFilters, leafs: string[] | null, useDisc: boolean, col: string, ord: string, asc: boolean,
  windows: { k: string | null; ranges: [number, number][] }[],
): Promise<Map<string | null, Row[]> | null> {
  const specs = windows.flatMap(({ k, ranges }) => ranges.map(([a, b]) => ({ gk: k, a, b })));
  const { data, error } = await run((getServiceReadClient() ?? src.sb).rpc("cards_mix_rows", { p_col: col, p_ord: ord, p_asc: asc, p_specs: specs, ...rpcFilterArgs(f, leafs, useDisc) }));
  if (error) {
    logErr("rpc mix rows", error);
    return null;
  }
  const out = new Map<string | null, Row[]>();
  for (const r of (data ?? []) as { k: string | null; r: Row }[]) {
    const k = r.k ?? null;
    if (!out.has(k)) out.set(k, []);
    out.get(k)!.push(r.r);
  }
  return out;
}

/** Mixed feed: round-robin across category groups, daily-seeded group order and in-group rotation. */
async function mixedPage(src: Src, f: ListFilters, leafs: string[] | null, useDisc: boolean, cats: Category[]): Promise<ListResult> {
  const { col, keys } = groupingFor(leafs, cats);
  const day = istDay();
  const rpc = src.lean && src.grouped ? await rpcCounts(src, f, leafs, useDisc, col) : null;
  const counts = rpc ? keys.map((k) => rpc.get(k ?? null) ?? 0) : await Promise.all(
    keys.map(async (k) => {
      let q = applyFilters(src.sb.from(src.table).select("id", { count: "exact", head: true }), f, leafs, useDisc);
      q = k == null ? q.is(col, null) : q.eq(col, k);
      const { count, error } = await run(q);
      logErr(`mix count ${k}`, error);
      return count ?? 0;
    }),
  );
  const groups = seededShuffle(
    keys.map((k, i) => ({ k, c: counts[i] })).filter((g) => g.c > 0),
    `${day}|groups|${col}`,
  );
  const total = groups.reduce((s, g) => s + g.c, 0);
  const S = f.page * f.pageSize;
  const E = Math.min(S + f.pageSize, total);
  if (S >= total) return { items: [], total, page: f.page, pageSize: f.pageSize, hasMore: false };

  // Walk the round-robin to find which in-group positions land on this page.
  const seq: { k: string | null; r: number }[] = [];
  const need = new Map<string | null, { from: number; to: number }>();
  let pos = 0;
  for (let r = 0; pos < E; r++) {
    const active = groups.filter((g) => g.c > r);
    if (!active.length) break;
    if (pos + active.length <= S) {
      pos += active.length;
      continue;
    }
    for (const g of active) {
      if (pos >= S && pos < E) {
        seq.push({ k: g.k, r });
        const n = need.get(g.k);
        need.set(g.k, n ? { from: Math.min(n.from, r), to: Math.max(n.to, r) } : { from: r, to: r });
      }
      pos++;
    }
  }

  // In-group order: random uuids, ordering column and rotation change daily.
  const ORDERS: [string, boolean][] = [["id", true], ["id", false], ["offer_id", true], ["offer_id", false]];
  const [ordCol, ordAsc] = ORDERS[hashStr(day) % ORDERS.length];
  const fetched = new Map<string | null, Map<number, ProductCard>>();
  const windows = [...need.entries()].map(([k, { from, to }]) => {
    const g = groups.find((x) => x.k === k)!;
    const rot = hashStr(`${day}|${k}`) % g.c;
    const len = to - from + 1;
    const start = (rot + from) % g.c;
    const ranges: [number, number][] = start + len <= g.c ? [[start, start + len - 1]] : [[start, g.c - 1], [0, len - (g.c - start) - 1]];
    return { k, from, ranges };
  });
  const rpcRows = rpc ? await rpcMixRows(src, f, leafs, useDisc, col, ordCol, ordAsc, windows) : null;
  if (rpcRows) {
    for (const { k, from } of windows) {
      const m = new Map<number, ProductCard>();
      (rpcRows.get(k) ?? []).forEach((row, i) => row.slug && m.set(from + i, toCard(row)));
      fetched.set(k, m);
    }
  } else await Promise.all(
    [...need.entries()].map(async ([k, { from, to }]) => {
      const g = groups.find((x) => x.k === k)!;
      const rot = hashStr(`${day}|${k}`) % g.c;
      const len = to - from + 1;
      const start = (rot + from) % g.c;
      const ranges: [number, number][] = start + len <= g.c ? [[start, start + len - 1]] : [[start, g.c - 1], [0, len - (g.c - start) - 1]];
      const rows: Row[] = [];
      for (const [a, b] of ranges) {
        let q = applyFilters(src.sb.from(src.table).select(colsFor(src, f)), f, leafs, useDisc);
        q = k == null ? q.is(col, null) : q.eq(col, k);
        const { data, error } = await run(q.order(ordCol, { ascending: ordAsc }).order("id").range(a, b));
        logErr(`mix rows ${k}`, error);
        rows.push(...(data ?? []));
      }
      const m = new Map<number, ProductCard>();
      rows.forEach((row, i) => row.slug && m.set(from + i, toCard(row))); // no slug: product left since the last mv refresh
      fetched.set(k, m);
    }),
  );
  const seen = new Set<string>();
  const items: ProductCard[] = [];
  for (const { k, r } of seq) {
    const p = fetched.get(k)?.get(r);
    if (p && !seen.has(p.id)) {
      seen.add(p.id);
      items.push(p);
    }
  }
  const groupOf = (p: ProductCard) => (col === "root_category_slug" ? p.rootCategorySlug : p.categorySlug) ?? "";
  return { items: spreadNeighbours(items, groupOf), total, page: f.page, pageSize: f.pageSize, hasMore: E < total };
}

const SORT_COL: Record<Exclude<SortKey, "mix">, [string, boolean][]> = {
  pop: [["popularity", false], ["price", true]],
  low: [["price", true]],
  disc: [["discount_pct", false], ["price", true]],
  drop: [["drop", false]],
  rate: [["rating", false], ["rating_count", false]],
  new: [["created_at", false]],
};

async function sortedPage(src: Src, f: ListFilters, leafs: string[] | null, useDisc: boolean): Promise<ListResult> {
  const sort = f.sort as Exclude<SortKey, "mix">;
  let q = applyFilters(src.sb.from(src.table).select(colsFor(src, f), { count: "exact" }), f, leafs, useDisc);
  for (const [c, asc] of SORT_COL[sort]) q = q.order(c, { ascending: asc, nullsFirst: false });
  const from = f.page * f.pageSize;
  const { data, error, count } = await run(q.order("id").range(from, from + f.pageSize - 1));
  logErr(`sorted ${sort}`, error);
  const items = ((data ?? []) as Row[]).filter((r) => r.slug).map(toCard);
  const total = count ?? items.length;
  return { items, total, page: f.page, pageSize: f.pageSize, hasMore: from + items.length < total };
}

/** Discount filter/sort before migration 0003: filter a capped pool in memory. */
const POOL_MAX = 4000;
async function poolPage(src: Src, f: ListFilters, leafs: string[] | null, cats: Category[]): Promise<ListResult> {
  const base = { ...f, disc: 0 };
  const chunk = 1000;
  const cols = colsFor(src, f);
  const first = await run(applyFilters(src.sb.from(src.table).select(cols, { count: "exact" }), base, leafs, false).order("id").range(0, chunk - 1));
  logErr("pool", first.error);
  const rows: Row[] = [...(first.data ?? [])];
  const total = Math.min(first.count ?? rows.length, POOL_MAX);
  const rest = [];
  for (let a = chunk; a < total; a += chunk)
    rest.push(run(applyFilters(src.sb.from(src.table).select(cols), base, leafs, false).order("id").range(a, Math.min(a + chunk, total) - 1)));
  for (const r of await Promise.all(rest)) {
    logErr("pool chunk", r.error);
    rows.push(...(r.data ?? []));
  }
  return memPage(rows.map(toCard), f, leafs, cats);
}

/** One page of products with every filter applied server-side. */
/** Popular sort is offered once at least this many live cards have a 7-day popularity score. */
const POPULAR_MIN_PRODUCTS = 50;
let popularCache: { at: number; ok: boolean } | null = null;
async function hasPopularData(): Promise<boolean> {
  if (popularCache && Date.now() - popularCache.at < 10 * 60_000) return popularCache.ok;
  const src = await cardSource();
  if (!src) return false;
  const { count, error } = await run(src.sb.from(src.table).select("id", { count: "exact", head: true }).gt("popularity", 0));
  logErr("popular count", error);
  popularCache = { at: Date.now(), ok: (count ?? 0) >= POPULAR_MIN_PRODUCTS };
  return popularCache.ok;
}

export async function queryProducts(input: Partial<ListFilters> = {}): Promise<ListResult> {
  const f = defaultFilters(input);
  try {
    // Same filters within 10 minutes reuse one result (stored in the ISR data cache), so "Load more"
    // and store filters do not hit Supabase on every click. The day is part of the key (daily mix order).
    return await cachedQuery(JSON.stringify({ ...f, day: istDay() }));
  } catch {
    return queryProductsUncached(f);
  }
}

async function queryProductsUncached(input: Partial<ListFilters>): Promise<ListResult> {
  const [res, hasPopular] = await Promise.all([queryProductsInner(input), hasPopularData()]);
  return { ...res, hasPopular };
}

class NotCacheable extends Error {}
const cachedQuery = unstable_cache(
  async (key: string): Promise<ListResult> => {
    const f = JSON.parse(key) as ListFilters & { day?: string };
    delete f.day;
    const res = await queryProductsUncached(f);
    // A page past the end is fine to cache; an empty page with a non-zero total means a query failed.
    if (!res.items.length && res.total > f.page * f.pageSize) throw new NotCacheable("partial result");
    return res;
  },
  ["queryProducts-v1"],
  { revalidate: 600, tags: ["products"] },
);

async function queryProductsInner(input: Partial<ListFilters> = {}): Promise<ListResult> {
  const f = defaultFilters(input);
  // Popular sort without data falls back to the default mix.
  if (f.sort === "pop" && !(await hasPopularData())) f.sort = "mix";
  const cats = await getCategories();
  const leafs = resolveLeafs(f, cats);
  if (leafs && !leafs.length) return empty(f);
  const src = await cardSource();
  if (!src) return memPage(MOCK_PRODUCTS, f, leafs, cats);
  const needsDisc = f.disc > 0 || f.sort === "disc";
  if (needsDisc && !src.fast) return poolPage(src, f, leafs, cats);
  return f.sort === "mix" ? mixedPage(src, f, leafs, src.fast, cats) : sortedPage(src, f, leafs, src.fast);
}

export interface ProductQuery {
  maxPrice?: number;
  category?: string;
  limit?: number;
}

/** Convenience wrapper: first page of the mixed feed. */
export async function getProducts(q: ProductQuery = {}): Promise<ProductCard[]> {
  const r = await queryProducts({ max: Math.min(q.maxPrice ?? MAX_PRICE, MAX_PRICE), scope: q.category ?? "", pageSize: q.limit ?? 48 });
  return r.items;
}

/** Products by id (wishlist). Unknown or delisted ids are skipped. */
export async function getCardsByIds(ids: string[]): Promise<ProductCard[]> {
  const clean = [...new Set(ids.filter((i) => /^[0-9a-zA-Z-]{1,40}$/.test(i)))].slice(0, 100);
  if (!clean.length) return [];
  const src = await cardSource();
  if (!src) return MOCK_PRODUCTS.filter((p) => clean.includes(p.id));
  if (src.lean && !catNames.size) await getCategories();
  const uuids = clean.filter((i) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(i));
  if (!uuids.length) return [];
  const { data, error } = await run(src.sb.from(src.table).select(colsFor(src)).in("id", uuids));
  logErr("cards by id", error);
  const byId = new Map(((data ?? []) as Row[]).filter((r) => r.slug).map((r) => [r.id, toCard(r)]));
  return clean.map((i) => byId.get(i)).filter(Boolean) as ProductCard[];
}

/* ---------- price drops ---------- */

/** Number of products whose best price fell at the last change; null when it could not be determined. */
export async function getDropCount(): Promise<number | null> {
  const src = await cardSource();
  if (!src) return MOCK_PRODUCTS.filter((p) => p.drop > 0).length;
  let q = src.sb.from(src.table).select("id", { count: "exact", head: true }).gt("drop", 0);
  // On the slow view this scan can take > 8 s: give up after 4 s and treat drops as unknown.
  if (!src.fast) q = q.abortSignal(AbortSignal.timeout(4000));
  const { count, error } = src.fast ? await run(q) : await q;
  logErr("drop count", error && { code: error.code, message: error.message });
  return error ? null : count ?? 0;
}

export interface DropsFeed {
  /** "drops": real price falls between scrapes. "discounts": fallback, biggest % off MRP today. */
  mode: "drops" | "discounts";
  items: ProductCard[];
  dropCount: number;
}

export async function getDropsFeed(limit = 10): Promise<DropsFeed> {
  const dropCount = await getDropCount();
  if (dropCount) {
    const drops = await queryProducts({ dropOnly: true, sort: "drop", pageSize: limit });
    if (drops.items.length) return { mode: "drops", items: drops.items, dropCount };
  }
  const pool = await queryProducts({ sort: "disc", pageSize: 96 });
  // Keep the biggest discounts but spread them across categories.
  const byRoot = new Map<string, ProductCard[]>();
  for (const p of pool.items) {
    const g = byRoot.get(p.rootCategorySlug) ?? [];
    g.push(p);
    byRoot.set(p.rootCategorySlug, g);
  }
  const lists = [...byRoot.values()];
  const items: ProductCard[] = [];
  for (let r = 0; items.length < limit && lists.some((l) => l[r]); r++) for (const l of lists) if (l[r] && items.length < limit) items.push(l[r]);
  return { mode: "discounts", items, dropCount: 0 };
}

/** @deprecated use getDropsFeed */
export async function getPriceDrops(limit = 10): Promise<ProductCard[]> {
  return (await getDropsFeed(limit)).items;
}

/* ---------- coupons ---------- */

const COUPON_COLS = "id, code, title, kind, value, min_order, max_discount, bank, valid_until, verified_at, stores(slug)";
const nowMinute = () => new Date(Math.floor(Date.now() / 60_000) * 60_000).toISOString();

/** Active coupons that have not expired. Never invented: empty when the table is empty. */
export async function getCoupons(limit = 200): Promise<Coupon[]> {
  const sb = getPublicClient();
  if (!sb) return MOCK_COUPONS.slice(0, limit);
  const { data, error } = await sb
    .from("coupons")
    .select(COUPON_COLS)
    .eq("active", true)
    .or(`valid_until.is.null,valid_until.gt."${nowMinute()}"`)
    .order("verified_at", { ascending: false, nullsFirst: false })
    .order("id", { ascending: false })
    .limit(limit);
  logErr("coupons", error);
  return (data ?? []).map(toCoupon).filter((c) => !!c.store);
}

/**
 * Everything for the "Coupons & Bank Offers" sections: admin-added coupons first, then the
 * standing bank-card offers from lib/standing-offers.ts, so the section is never empty.
 */
export async function getAllOffers(limit = 500): Promise<Coupon[]> {
  const db = await getCoupons(limit);
  return [...db, ...getStandingOffers()].slice(0, limit);
}

/** Interleaves offers so a strip shows every store early instead of one store's block. */
export function mixByStore(list: Coupon[]): Coupon[] {
  const groups = STORE_LIST.map((s) => list.filter((c) => c.store === s.slug));
  const out: Coupon[] = [];
  for (let r = 0; groups.some((g) => g[r]); r++) for (const g of groups) if (g[r]) out.push(g[r]);
  return out;
}

export async function getCouponsByStore(): Promise<{ store: StoreSlug; coupons: Coupon[] }[]> {
  const all = await getAllOffers(500);
  return STORE_LIST.map((s) => ({ store: s.slug, coupons: all.filter((c) => c.store === s.slug) })).filter((g) => g.coupons.length);
}

export async function getBatchCounts(): Promise<BatchCount[]> {
  const sb = getPublicClient();
  if (!sb) return mockBatchCounts();
  const { data, error } = await sb.from("batch_counts").select("limit_price, product_count").order("limit_price");
  logErr("batch_counts", error);
  return (data ?? []).map((r) => ({ limit: r.limit_price, count: Number(r.product_count) }));
}

/** Daily lowest price across offers, carrying the last known price forward (history stores changes only). */
function dailyLowest(events: { offer_id: string; price: number; recorded_at: string }[], days = 90): PricePoint[] {
  const byOffer = new Map<string, { t: number; p: number }[]>();
  for (const e of events) {
    const arr = byOffer.get(e.offer_id) ?? [];
    arr.push({ t: new Date(e.recorded_at).getTime(), p: Number(e.price) });
    byOffer.set(e.offer_id, arr);
  }
  byOffer.forEach((a) => a.sort((x, y) => x.t - y.t));
  const out: PricePoint[] = [];
  const today = new Date();
  today.setUTCHours(23, 59, 59, 999);
  for (let d = days - 1; d >= 0; d--) {
    const end = today.getTime() - d * 86_400_000;
    let min = Infinity;
    byOffer.forEach((a) => {
      let last: number | null = null;
      for (const e of a) if (e.t <= end) last = e.p;
      if (last != null) min = Math.min(min, last);
    });
    if (min !== Infinity) out.push({ date: new Date(end).toISOString().slice(0, 10), price: min });
  }
  return out;
}

/** Card-shaped row for an approved product that has no fresh in-stock offer (so it is not in product_cards). */
async function staleCardRow(sb: NonNullable<ReturnType<typeof getPublicClient>>, slug: string): Promise<Row | null> {
  const { data: p, error } = await sb
    .from("products")
    .select("id, slug, title, brand, image_url, status, popularity, rating, rating_count, created_at, match_group_id, categories(slug, name, parent:categories(slug, name)), offers(id, price, mrp, in_stock, stores(slug))")
    .eq("slug", slug)
    .eq("status", "approved")
    .maybeSingle();
  logErr("stale card", error);
  if (!p) return null;
  const offers = ((p.offers ?? []) as Row[]).sort((a, b) => Number(b.in_stock) - Number(a.in_stock) || Number(a.price) - Number(b.price));
  const o = offers[0];
  if (!o) return null;
  const c = (p.categories ?? {}) as Row;
  return {
    ...p,
    category_slug: c.slug,
    category_name: c.name,
    root_category_slug: c.parent?.slug ?? c.slug,
    root_category_name: c.parent?.name ?? c.name,
    offer_id: o.id,
    price: o.price,
    mrp: o.mrp ?? o.price,
    store_slug: o.stores?.slug,
    store_count: new Set(offers.map((x) => x.stores?.slug)).size,
    drop: 0,
    has_coupon: false,
    group_size: 1,
    is_primary: true,
  };
}

export interface DeliveryRule { freeAbove: number | null; fee: number | null; note: string | null }
let deliveryCache: { at: number; map: Map<string, DeliveryRule> } | null = null;
/** Per-store delivery estimates (migration 0010). Cached 10 min; empty on error. */
export async function getDeliveryRules(): Promise<Map<string, DeliveryRule>> {
  if (deliveryCache && Date.now() - deliveryCache.at < 600_000) return deliveryCache.map;
  const sb = getPublicClient();
  const map = new Map<string, DeliveryRule>();
  if (sb) {
    const { data, error } = await sb.from("store_delivery_rules").select("free_above, fee, note, stores(slug)");
    if (error) console.warn("[data] delivery rules", error.message);
    for (const r of (data ?? []) as Row[]) {
      const slug = (Array.isArray(r.stores) ? r.stores[0]?.slug : r.stores?.slug) as string | undefined;
      if (slug) map.set(slug, { freeAbove: r.free_above == null ? null : Number(r.free_above), fee: r.fee == null ? null : Number(r.fee), note: r.note ?? null });
    }
  }
  deliveryCache = { at: Date.now(), map };
  return map;
}

export const getProductDetail = reqCache(getProductDetailRaw);

async function getProductDetailRaw(slug: string): Promise<ProductDetail | null> {
  const sb = getPublicClient();
  if (!sb) return mockProductDetail(slug);

  const src = (await cardSource())!;
  if (src.lean && !catNames.size) await getCategories();
  const { data: cardRow0, error: e1 } = await run(src.sb.from(src.table).select("*").eq("slug", slug).maybeSingle());
  logErr("product_card", e1);
  // Product hidden from listings because all its offers are stale / out of stock: keep the page, built from the product row.
  const cardRow = cardRow0 ?? (await staleCardRow(sb, slug));
  if (!cardRow) return null;
  const card = toCard(cardRow);

  const [{ data: prod }, coupons] = await Promise.all([
    sb.from("products").select("images, specs, variant_key, match_group_id").eq("id", card.id).single(),
    getCoupons(200),
  ]);
  // Cross-store matching (migration 0006): the same item listed at other stores shares match_group_id.
  let productIds = [card.id];
  const groupId = (prod?.match_group_id as string | null) ?? null;
  if (groupId) {
    const { data: members, error: eg } = await sb.from("products").select("id").eq("match_group_id", groupId).eq("status", "approved").limit(20);
    logErr("match group", eg);
    productIds = [...new Set([card.id, ...(members ?? []).map((m: Row) => m.id as string)])];
  }
  const { data: offerRows, error: eo } = await sb
    .from("offers")
    .select("id, product_id, url, affiliate_url, price, mrp, in_stock, last_checked_at, stores(slug)")
    .in("product_id", productIds)
    .order("price");
  logErr("offers", eo);
  // In-stock offers first, each group by price; one row per store (its cheapest offer).
  const sorted = (offerRows ?? []).map(toOffer).filter((o: Offer) => !!o.store).sort((a: Offer, b: Offer) => Number(b.inStock && !b.stale) - Number(a.inStock && !a.stale) || Number(b.inStock) - Number(a.inStock) || a.price - b.price);
  const seenStore = new Set<string>();
  const offers = sorted.filter((o: Offer) => (seenStore.has(o.store) ? false : (seenStore.add(o.store), true)));
  const rules = await getDeliveryRules();
  for (const o of offers) {
    const r = rules.get(o.store);
    if (r && r.fee != null) o.deliveryFee = r.freeAbove != null && o.price >= r.freeAbove ? 0 : r.fee;
  }
  const { data: hist } = offers.length
    ? await (getServiceReadClient() ?? sb) // price_history is not readable by anon (migration 0014)
        .from("price_history")
        .select("offer_id, price, recorded_at")
        .in("offer_id", offers.map((o) => o.id))
        .order("recorded_at")
        .limit(5000)
    : { data: [] };

  const specs = (prod?.specs ?? {}) as Record<string, unknown>;
  const colours = Array.isArray(specs.colours) ? (specs.colours as { name: string; hex: string }[]) : [];
  const flatSpecs: Record<string, string> = {};
  for (const [k, v] of Object.entries(specs)) if (k !== "colours" && v != null) flatSpecs[k] = String(v);

  return {
    card,
    images: prod?.images?.length ? prod.images : [card.image],
    specs: flatSpecs,
    colours,
    variantKey: prod?.variant_key ?? null,
    offers,
    history: dailyLowest(hist ?? []),
    coupons,
  };
}

/** Price ceiling used by "Similar products under ₹X" (a little above this product's price, max ₹999). */
export const similarCeiling = (price: number) => Math.max(199, Math.min(MAX_PRICE, Math.ceil((price * 1.6) / 100) * 100 - 1));

/** Category scope for the similar-products list: the leaf when it has enough items, else the root. */
export async function similarScope(card: ProductCard, under = similarCeiling(card.price)): Promise<{ scope: string; under: number }> {
  if (!card.rootCategorySlug || card.rootCategorySlug === card.categorySlug) return { scope: card.categorySlug, under };
  const leaf = await queryProducts({ scope: card.categorySlug, max: under, pageSize: 1 });
  return { scope: leaf.total >= 13 ? card.categorySlug : card.rootCategorySlug, under };
}

/** Up to `limit` products like this one under the ceiling: same sub-category first, then its root category. */
export async function getSimilar(card: ProductCard, limit = 24, under = similarCeiling(card.price)): Promise<ProductCard[]> {
  const out: ProductCard[] = [];
  const add = (list: ProductCard[]) => {
    for (const p of list)
      if (p.id !== card.id && !(card.matchGroupId && p.matchGroupId === card.matchGroupId) && !out.some((x) => x.id === p.id) && out.length < limit)
        out.push(p);
  };
  add((await queryProducts({ scope: card.categorySlug, max: under, pageSize: limit + 1 })).items);
  if (out.length < limit && card.rootCategorySlug && card.rootCategorySlug !== card.categorySlug)
    add((await queryProducts({ scope: card.rootCategorySlug, max: under, pageSize: limit + 1 })).items);
  if (out.length < 8) add((await queryProducts({ scope: card.rootCategorySlug || card.categorySlug, max: MAX_PRICE, pageSize: limit + 1 })).items);
  return out;
}

export async function getAllProductSlugs(max = 50000, start = 0): Promise<{ slug: string; updatedAt?: string }[]> {
  const sb = getPublicClient();
  if (!sb) return MOCK_PRODUCTS.map((p) => ({ slug: p.slug }));
  const out: { slug: string; updatedAt?: string }[] = [];
  const chunk = 1000; // PostgREST caps responses at 1000 rows
  const end = start + max;
  for (let from = start; from < end; from += chunk) {
    const { data, error } = await sb
      .from("products")
      .select("slug, updated_at")
      .eq("status", "approved")
      .order("id")
      .range(from, Math.min(from + chunk, end) - 1);
    logErr("slugs", error);
    const rows = data ?? [];
    out.push(...rows.map((r) => ({ slug: r.slug, updatedAt: r.updated_at })));
    if (rows.length < chunk) break;
  }
  return out;
}

/* ---------- affiliate redirect ---------- */

export async function getOfferTarget(offerId: string): Promise<{ url: string; productId: string; storeId: number | null } | null> {
  const sb = getServiceClient() ?? getPublicClient();
  if (!sb) {
    const o = MOCK_OFFERS.find((x) => x.id === offerId);
    return o ? { url: o.affiliateUrl || o.url, productId: o.productId, storeId: null } : null;
  }
  const { data, error } = await sb.from("offers").select("url, affiliate_url, product_id, store_id").eq("id", offerId).maybeSingle();
  logErr("offer", error);
  return data ? { url: data.affiliate_url || data.url, productId: data.product_id, storeId: data.store_id } : null;
}

export async function logClick(c: { offerId: string; productId: string; storeId: number | null; referrer: string | null; userAgent: string | null; ipHash: string | null }) {
  const sb = getServiceClient();
  if (!sb) return; // mock mode: nothing to log
  const { error } = await sb.from("clicks").insert({
    offer_id: c.offerId,
    product_id: c.productId,
    store_id: c.storeId,
    referrer: c.referrer,
    user_agent: c.userAgent,
    ip_hash: c.ipHash,
  });
  logErr("click insert", error);
}

/* ---------- admin ---------- */

export async function getAdminDashboard(): Promise<AdminDashboard> {
  const sb = getServiceClient();
  if (!sb) return mockAdminDashboard();

  const since = new Date(Date.now() - 13 * 86_400_000);
  since.setUTCHours(0, 0, 0, 0);
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const [live, pend, alerts, clicksToday, queue, runs, clicks, batches] = await Promise.all([
    sb.from("products").select("id", { count: "exact", head: true }).eq("status", "approved"),
    sb.from("products").select("id", { count: "exact", head: true }).eq("status", "pending"),
    sb.from("alerts").select("id", { count: "exact", head: true }).eq("active", true),
    sb.from("clicks").select("created_at", { count: "exact", head: true }).gte("created_at", todayStart.toISOString()),
    sb
      .from("products")
      .select("id, slug, title, image_url, created_at, offers(price, stores(slug))")
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(20),
    sb.from("scrape_runs").select("*").order("started_at", { ascending: false }).limit(40),
    sb.from("clicks").select("created_at").gte("created_at", since.toISOString()).limit(100000),
    sb.from("batch_counts").select("limit_price, product_count").order("limit_price"),
  ]);

  // Latest run per store
  const latest = new Map<string, ScrapeRun>();
  for (const r of runs.data ?? []) {
    if (latest.has(r.store)) continue;
    latest.set(r.store, {
      store: r.store,
      startedAt: r.started_at,
      finishedAt: r.finished_at,
      fetched: r.fetched ?? 0,
      failed: r.failed ?? 0,
      duplicates: r.duplicates ?? 0,
      status: r.status,
      error: r.error,
    });
  }

  const days: { date: string; count: number }[] = [];
  for (let i = 0; i < 14; i++) days.push({ date: new Date(since.getTime() + i * 86_400_000).toISOString().slice(0, 10), count: 0 });
  for (const c of clicks.data ?? []) {
    const d = days.find((x) => x.date === String(c.created_at).slice(0, 10));
    if (d) d.count++;
  }

  return {
    kpis: {
      productsLive: live.count ?? 0,
      pending: pend.count ?? 0,
      activeAlerts: alerts.count ?? 0,
      clicksToday: clicksToday.count ?? 0,
    },
    queue: (queue.data ?? []).map((p: Row) => {
      const offers = (p.offers ?? []) as Row[];
      const best = offers.sort((a, b) => Number(a.price) - Number(b.price))[0];
      return {
        id: p.id,
        slug: p.slug,
        title: p.title,
        image: p.image_url || "/img/cat-earbuds.jpg",
        store: (best?.stores?.slug ?? "flipkart") as StoreSlug,
        price: Number(best?.price ?? 0),
        note: offers.length > 1 ? `${offers.length} store offers` : "New listing",
      };
    }),
    runs: [...latest.values()],
    clicksByDay: days,
    batches: (batches.data ?? []).map((r) => ({ limit: r.limit_price, count: Number(r.product_count) })),
  };
}

/* ---------- admin: coupons ---------- */

export interface AdminCoupon {
  id: number;
  storeId: number;
  store: StoreSlug | null;
  code: string | null;
  title: string;
  kind: Coupon["kind"];
  value: number;
  minOrder: number;
  maxDiscount: number | null;
  bank: string | null;
  validUntil: string | null;
  verifiedAt: string | null;
  active: boolean;
  createdAt: string;
}

export async function getAdminCoupons(): Promise<{ coupons: AdminCoupon[]; stores: { id: number; slug: StoreSlug; name: string }[]; mock: boolean }> {
  const sb = getServiceClient();
  if (!sb) {
    return {
      mock: true,
      stores: STORE_LIST.map((s) => ({ id: s.id, slug: s.slug, name: s.name })),
      coupons: MOCK_COUPONS.map((c, i) => ({
        id: i + 1,
        storeId: STORE_LIST.find((s) => s.slug === c.store)?.id ?? 1,
        store: c.store,
        code: c.code,
        title: c.title,
        kind: c.kind,
        value: c.value,
        minOrder: c.minOrder,
        maxDiscount: c.maxDiscount,
        bank: null,
        validUntil: null,
        verifiedAt: null,
        active: true,
        createdAt: new Date().toISOString(),
      })),
    };
  }
  const [{ data: rows, error }, { data: stores, error: e2 }] = await Promise.all([
    sb.from("coupons").select("*, stores(slug)").order("active", { ascending: false }).order("created_at", { ascending: false }).limit(500),
    sb.from("stores").select("id, slug, name").order("id"),
  ]);
  logErr("admin coupons", error);
  logErr("admin stores", e2);
  return {
    mock: false,
    stores: (stores ?? []).map((s) => ({ id: s.id, slug: s.slug, name: s.name })),
    coupons: (rows ?? []).map((r: Row) => ({
      id: r.id,
      storeId: r.store_id,
      store: r.stores?.slug ?? null,
      code: r.code,
      title: r.title,
      kind: r.kind,
      value: Number(r.value),
      minOrder: Number(r.min_order ?? 0),
      maxDiscount: r.max_discount == null ? null : Number(r.max_discount),
      bank: r.bank,
      validUntil: r.valid_until,
      verifiedAt: r.verified_at,
      active: !!r.active,
      createdAt: r.created_at,
    })),
  };
}
