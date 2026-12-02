import { autoApproves, sizeGuard } from "./settings.js";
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
export async function upsertItems(items: ScrapedItem[], ids: Awaited<ReturnType<typeof lookupIds>>, opts: { noNew?: boolean } = {}) {
  if (!items.length || config.dryRun) return { inserted: 0, updated: 0, skippedNew: 0 };
  // Size guard (settings.max_db_mb): above it, refresh offers of known products only and create nothing new.
  // opts.noNew: this run reached its per-store new-product cap (admin → Settings).
  const guardOn = (await sizeGuard.check()) || !!opts.noNew;
  const storeId = ids.store.get(items[0].store);
  if (!storeId) throw new Error(`Unknown store ${items[0].store}`);

  const { data: existing, error } = await db()
    .from("offers")
    .select("product_id, store_product_id")
    .eq("store_id", storeId)
    .in("store_product_id", items.map((i) => i.storeProductId));
  if (error) throw error;
  const productByStoreId = new Map((existing ?? []).map((o) => [o.store_product_id as string, o.product_id as string]));

  // New products → pending (or approved when AUTO_APPROVE=1). Cross-store matching runs after the offers are saved
  // (matchProducts below): it needs each product's store and price.
  const slugSeen = new Set<string>();
  const unknown = items.filter((i) => !productByStoreId.has(i.storeProductId)).length;
  const fresh = guardOn ? [] : items.filter((i) => {
    if (productByStoreId.has(i.storeProductId)) return false;
    const slug = slugify(i.title, `${i.store}${i.storeProductId}`);
    if (slugSeen.has(slug)) return false; // Postgres rejects ON CONFLICT hitting the same row twice in one statement
    slugSeen.add(slug);
    return true;
  });
  if (fresh.length) {
    const rows = fresh.map((i) => ({
      slug: slugify(i.title, `${i.store}${i.storeProductId}`),
      title: i.title,
      brand: i.brand ?? null,
      category_id: i.categorySlug ? ids.category.get(i.categorySlug) ?? null : null,
      image_url: i.imageUrl ?? null,
      images: [], // the main image lives in image_url; images holds extras only when a store gives them (0016)
      specs: i.specs ?? {},
      variant_key: i.variantKey ?? null,
      rating: i.rating ?? null,
      rating_count: i.ratingCount ?? 0,
      // Rule-based auto-approve from settings (lib/settings.ts); everything else goes to the approval queue.
      // A price under ₹10 is almost always a scrape glitch (₹0.01, ₹4 placeholders): never auto-approve it.
      status: i.price >= 10 && autoApproves(i, i.categorySlug ? ids.category.get(i.categorySlug) : null) ? "approved" : "pending",
    }));
    // ignoreDuplicates: never overwrite an existing product (e.g. reset an approved one back to pending).
    const { error: e2 } = await db().from("products").upsert(rows, { onConflict: "slug", ignoreDuplicates: true });
    if (e2) throw e2;
    const { data: created, error: e4 } = await db().from("products").select("id, slug").in("slug", rows.map((r) => r.slug));
    if (e4) throw e4;
    const bySlug = new Map((created ?? []).map((p) => [p.slug as string, p.id as string]));
    fresh.forEach((i, k) => {
      const id = bySlug.get(rows[k].slug);
      if (id) productByStoreId.set(i.storeProductId, id);
    });
  }

  // Title updates: stores rename listings (new pack size, colour, typo fixes). Update the title only, never the slug,
  // so product URLs stay stable; the changed products are re-matched across stores below.
  const retitled: string[] = [];
  const known = items.filter((i) => !fresh.includes(i) && productByStoreId.has(i.storeProductId) && i.title?.trim().length >= 8);
  if (known.length) {
    const pids = [...new Set(known.map((i) => productByStoreId.get(i.storeProductId)!))];
    const { data: cur, error: et } = await db().from("products").select("id, title, title_locked").in("id", pids);
    if (et) console.warn("[db] title read", et.message);
    // Titles an admin edited are locked (products.title_locked) and never overwritten by the scraper.
    const titleOf = new Map((cur ?? []).filter((p) => !p.title_locked).map((p) => [p.id as string, p.title as string]));
    const seen = new Set<string>();
    for (const i of known) {
      const id = productByStoreId.get(i.storeProductId)!;
      const t = i.title.trim();
      if (seen.has(id) || !titleOf.has(id) || titleOf.get(id) === t) continue;
      seen.add(id);
      if (retitled.length >= 100) break;
      const { error: eu } = await db().from("products").update({ title: t }).eq("id", id);
      if (eu) console.warn("[db] title update", eu.message);
      else retitled.push(id);
    }
  }

  // Backfill Key Specs on products saved before the scraper read them (only where specs are still thin).
  const rich = items.filter((i) => !fresh.includes(i) && productByStoreId.has(i.storeProductId) && Object.keys(i.specs ?? {}).length > 1);
  if (rich.length) {
    const pids = [...new Set(rich.map((i) => productByStoreId.get(i.storeProductId)!))];
    const { data: cur, error: e5 } = await db().from("products").select("id, specs").in("id", pids);
    if (e5) console.warn("[db] specs read", e5.message);
    const thin = new Set((cur ?? []).filter((p) => Object.keys((p.specs as object) ?? {}).length <= 1).map((p) => p.id as string));
    const updates = rich.filter((i) => thin.has(productByStoreId.get(i.storeProductId)!)).slice(0, 60);
    await Promise.all(
      updates.map(async (i) => {
        const id = productByStoreId.get(i.storeProductId)!;
        const prev = (cur ?? []).find((p) => p.id === id)?.specs ?? {};
        const { error: e6 } = await db().from("products").update({ specs: { ...(prev as object), ...i.specs } }).eq("id", id);
        if (e6) console.warn("[db] specs update", e6.message);
      }),
    );
  }

  const now = new Date().toISOString();
  const offers = items
    .filter((i) => productByStoreId.has(i.storeProductId))
    .map((i) => ({
      product_id: productByStoreId.get(i.storeProductId)!,
      store_id: storeId,
      store_product_id: i.storeProductId,
      url: i.url,
      price: i.price,
      mrp: i.mrp ?? null,
      in_stock: i.inStock,
      last_checked_at: now,
    }));
  if (offers.length) {
    const { error: e3 } = await db().from("offers").upsert(offers, { onConflict: "store_id,store_product_id" });
    if (e3) throw e3;
  }

  // Cross-store matching for the products created in this batch (migration 0006, public.match_products).
  const freshIds = fresh.map((i) => productByStoreId.get(i.storeProductId)).filter((x): x is string => !!x);
  const grouped = await matchProducts([...freshIds, ...retitled]);
  return { inserted: fresh.length, updated: offers.length - fresh.length, grouped, retitled: retitled.length, skippedNew: guardOn ? unknown : 0 };
}

let matchUnavailable = false;
/**
 * Groups the given products with the same item at other stores (sets products.match_group_id). Never throws:
 * a failed match only means the product shows its own store until the next backfill (`npx tsx src/match.ts`).
 */
export async function matchProducts(ids: string[]): Promise<number> {
  if (!ids.length || config.dryRun || matchUnavailable) return 0;
  let grouped = 0;
  for (let i = 0; i < ids.length; i += 50) {
    const { data, error } = await db().rpc("match_products", { p_ids: ids.slice(i, i + 50) });
    if (error) {
      if (/match_products|does not exist|schema cache/i.test(error.message)) {
        matchUnavailable = true;
        console.warn("[db] match_products missing: apply supabase/migrations/0006_match_groups.sql");
      } else console.warn("[db] match_products", error.message);
      return grouped;
    }
    grouped += Number(data ?? 0);
  }
  return grouped;
}
