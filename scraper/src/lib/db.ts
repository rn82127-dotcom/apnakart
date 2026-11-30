import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "../config.js";
import type { ScrapeStats, ScrapedItem, StoreSlug } from "../types.js";
import { slugify } from "./slug.js";

let sb: SupabaseClient | null = null;
export function db(): SupabaseClient {
  if (!config.supabaseUrl || !config.serviceKey) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  sb ??= createClient(config.supabaseUrl, config.serviceKey, { auth: { persistSession: false } });
  return sb;
}

export async function lookupIds() {
  const [{ data: stores, error: e1 }, { data: cats, error: e2 }] = await Promise.all([
    db().from("stores").select("id, slug"),
    db().from("categories").select("id, slug"),
  ]);
  if (e1 || e2) throw e1 ?? e2;
  return {
    store: new Map((stores ?? []).map((s) => [s.slug as StoreSlug, s.id as number])),
    category: new Map((cats ?? []).map((c) => [c.slug as string, c.id as number])),
  };
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const { data } = await db().from("settings").select("value").eq("key", key).maybeSingle();
  return (data?.value as T) ?? fallback;
}

export async function startRun(store: StoreSlug): Promise<number | null> {
  if (config.dryRun) return null;
  const { data, error } = await db().from("scrape_runs").insert({ store, status: "running" }).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function finishRun(id: number | null, stats: ScrapeStats, status: "ok" | "partial" | "failed") {
  if (config.dryRun || id == null) return;
  const { error } = await db()
    .from("scrape_runs")
    .update({
      finished_at: new Date().toISOString(),
      fetched: stats.fetched,
      failed: stats.failed,
      duplicates: stats.duplicates,
      status,
      error: stats.errors.slice(0, 5).join(" | ") || null,
    })
    .eq("id", id);
  if (error) console.error("[db] finishRun", error);
}

/**
 * Upsert items: find/create products (new ones land as status 'pending' for the admin queue),
 * then upsert offers on (store_id, store_product_id). The DB trigger writes price_history only on change.
 */
export async function upsertItems(items: ScrapedItem[], ids: Awaited<ReturnType<typeof lookupIds>>) {
  if (!items.length || config.dryRun) return { inserted: 0, updated: 0 };
  const storeId = ids.store.get(items[0].store);
  if (!storeId) throw new Error(`Unknown store ${items[0].store}`);

  const { data: existing, error } = await db()
    .from("offers")
    .select("product_id, store_product_id")
    .eq("store_id", storeId)
    .in("store_product_id", items.map((i) => i.storeProductId));
  if (error) throw error;
  const productByStoreId = new Map((existing ?? []).map((o) => [o.store_product_id as string, o.product_id as string]));

  // New products → pending.
  // TODO: cross-store matching: look up match_group_id by normalised title + brand + variant_key before creating a new product.
  const fresh = items.filter((i) => !productByStoreId.has(i.storeProductId));
  if (fresh.length) {
    const rows = fresh.map((i) => ({
      slug: slugify(i.title, `${i.store}${i.storeProductId}`),
      title: i.title,
      brand: i.brand ?? null,
      category_id: i.categorySlug ? ids.category.get(i.categorySlug) ?? null : null,
      image_url: i.imageUrl ?? null,
      images: i.imageUrl ? [i.imageUrl] : [],
      specs: i.specs ?? {},
      variant_key: i.variantKey ?? null,
      rating: i.rating ?? null,
      rating_count: i.ratingCount ?? 0,
      status: "pending",
    }));
    const { data: created, error: e2 } = await db().from("products").upsert(rows, { onConflict: "slug" }).select("id, slug");
    if (e2) throw e2;
    const bySlug = new Map((created ?? []).map((p) => [p.slug as string, p.id as string]));
    fresh.forEach((i, k) => {
      const id = bySlug.get(rows[k].slug);
      if (id) productByStoreId.set(i.storeProductId, id);
    });
  }

  const now = new Date().toISOString();
  const offers = items
    .filter((i) => productByStoreId.has(i.storeProductId))
    .map((i) => ({
      product_id: productByStoreId.get(i.storeProductId)!,
      store_id: storeId,
      store_product_id: i.storeProductId,
      url: i.url,
      // TODO: build affiliate_url via Cuelinks / store affiliate programme.
      price: i.price,
      mrp: i.mrp ?? null,
      in_stock: i.inStock,
      last_checked_at: now,
    }));
  const { error: e3 } = await db().from("offers").upsert(offers, { onConflict: "store_id,store_product_id" });
  if (e3) throw e3;
  return { inserted: fresh.length, updated: offers.length - fresh.length };
}
