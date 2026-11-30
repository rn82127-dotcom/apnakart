/**
 * Data access. Reads Supabase when configured, otherwise lib/mock.ts.
 * Supabase reads go through the `product_cards` and `batch_counts` views (see supabase/migrations).
 */
import "server-only";
import { getPublicClient, getServiceClient, isSupabaseConfigured } from "./supabase";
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

const toCard = (r: Row): ProductCard => ({
  id: r.id,
  slug: r.slug,
  title: r.title,
  brand: r.brand,
  image: r.image_url || "/img/cat-earbuds.jpg",
  categorySlug: r.category_slug,
  categoryName: r.category_name,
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
});

function logErr(where: string, error: unknown) {
  if (error) console.error(`[data] ${where}:`, error);
}

/* ---------- public reads ---------- */

export async function getCategories(): Promise<Category[]> {
  const sb = getPublicClient();
  if (!sb) return MOCK_CATEGORIES;
  const { data, error } = await sb.from("categories").select("id, slug, name, image_url").order("sort");
  logErr("categories", error);
  return (data ?? []).map((r) => ({ id: r.id, slug: r.slug, name: r.name, image: r.image_url || `/img/cat-${r.slug}.jpg` }));
}

export async function getCategory(slug: string) {
  return (await getCategories()).find((c) => c.slug === slug) ?? null;
}

export interface ProductQuery {
  maxPrice?: number;
  category?: string;
  limit?: number;
}

export async function getProducts(q: ProductQuery = {}): Promise<ProductCard[]> {
  const max = Math.min(q.maxPrice ?? MAX_PRICE, MAX_PRICE);
  const limit = q.limit ?? 200;
  const sb = getPublicClient();
  if (!sb) {
    return MOCK_PRODUCTS.filter((p) => p.price <= max && (!q.category || p.categorySlug === q.category)).slice(0, limit);
  }
  let query = sb.from("product_cards").select("*").lte("price", max).order("popularity", { ascending: false }).limit(limit);
  if (q.category) query = query.eq("category_slug", q.category);
  const { data, error } = await query;
  logErr("products", error);
  return (data ?? []).map(toCard);
}

export async function getPriceDrops(limit = 10): Promise<ProductCard[]> {
  const sb = getPublicClient();
  if (!sb) return [...MOCK_PRODUCTS].filter((p) => p.drop > 0).sort((a, b) => b.drop - a.drop).slice(0, limit);
  const { data, error } = await sb.from("product_cards").select("*").gt("drop", 0).order("drop", { ascending: false }).limit(limit);
  logErr("drops", error);
  return (data ?? []).map(toCard);
}

export async function getCoupons(limit = 8): Promise<Coupon[]> {
  const sb = getPublicClient();
  if (!sb) return MOCK_COUPONS.slice(0, limit);
  const { data, error } = await sb
    .from("coupons")
    .select("id, code, title, kind, value, min_order, max_discount, verified_at, stores(slug)")
    .eq("active", true)
    .order("verified_at", { ascending: false, nullsFirst: false })
    .limit(limit);
  logErr("coupons", error);
  return (data ?? []).map(toCoupon);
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

export async function getProductDetail(slug: string): Promise<ProductDetail | null> {
  const sb = getPublicClient();
  if (!sb) return mockProductDetail(slug);

  const { data: cardRow, error: e1 } = await sb.from("product_cards").select("*").eq("slug", slug).maybeSingle();
  logErr("product_card", e1);
  if (!cardRow) return null;
  const card = toCard(cardRow);

  const [{ data: prod }, { data: offerRows }, { data: couponRows }] = await Promise.all([
    sb.from("products").select("images, specs, variant_key").eq("id", card.id).single(),
    sb
      .from("offers")
      .select("id, product_id, url, affiliate_url, price, mrp, in_stock, last_checked_at, stores(slug)")
      .eq("product_id", card.id)
      .order("price"),
    sb
      .from("coupons")
      .select("id, code, title, kind, value, min_order, max_discount, verified_at, stores(slug)")
      .eq("active", true),
  ]);
  const offers = (offerRows ?? []).map(toOffer);
  const { data: hist } = offers.length
    ? await sb
        .from("price_history")
        .select("offer_id, price, recorded_at")
        .in("offer_id", offers.map((o) => o.id))
        .order("recorded_at")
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
    coupons: (couponRows ?? []).map(toCoupon),
  };
}

export async function getSimilar(card: ProductCard, limit = 8): Promise<ProductCard[]> {
  const list = await getProducts({ category: card.categorySlug, maxPrice: MAX_PRICE, limit: limit + 1 });
  const same = list.filter((p) => p.id !== card.id);
  if (same.length >= 4) return same.slice(0, limit);
  const more = (await getProducts({ maxPrice: Math.max(card.price * 1.6, 199), limit: 20 })).filter(
    (p) => p.id !== card.id && !same.some((s) => s.id === p.id),
  );
  return [...same, ...more].slice(0, limit);
}

export async function getAllProductSlugs(): Promise<{ slug: string; updatedAt?: string }[]> {
  const sb = getPublicClient();
  if (!sb) return MOCK_PRODUCTS.map((p) => ({ slug: p.slug }));
  const { data, error } = await sb.from("products").select("slug, updated_at").eq("status", "approved").limit(50000);
  logErr("slugs", error);
  return (data ?? []).map((r) => ({ slug: r.slug, updatedAt: r.updated_at }));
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
    sb.from("clicks").select("id", { count: "exact", head: true }).gte("created_at", todayStart.toISOString()),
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
