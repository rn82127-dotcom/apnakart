"use server";
import { adminClient, refreshPublic } from "@/lib/admin";
import { checkRows, IMPORT_MAX_ROWS, parseCsv, parseDeleteKeys, slugify, type ImportRow } from "@/lib/csv";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export interface ImportResult { ok: boolean; message: string; inserted?: number; updated?: number; skipped?: number; errors?: string[] }

/**
 * Validate the CSV again on the server (never trust the browser preview) and upsert products + offers.
 * Products are matched by (store, store_product_id) through offers, like the scraper does. New products get
 * status approved (when `approve`) or pending; existing products keep their status but take the CSV's
 * title / brand / category / image. The offers trigger records price history when the price changes.
 */
export async function importCsv(csv: string, approve: boolean): Promise<ImportResult> {
  const sb = await adminClient();
  if (!sb) return { ok: false, message: "Mock mode: set SUPABASE_SERVICE_ROLE_KEY to import." };

  const [{ data: stores }, { data: cats }] = await Promise.all([
    sb.from("stores").select("id, slug"),
    sb.from("categories").select("id, slug"),
  ]);
  const storeId = new Map((stores ?? []).map((s: Row) => [String(s.slug), Number(s.id)]));
  const catId = new Map((cats ?? []).map((c: Row) => [String(c.slug), Number(c.id)]));

  const table = parseCsv(csv);
  if (table.length - 1 > IMPORT_MAX_ROWS) return { ok: false, message: `Too many rows: ${table.length - 1}. The limit is ${IMPORT_MAX_ROWS} per import.` };
  const { rows: checked, missing } = checkRows(table, { stores: [...storeId.keys()], categories: [...catId.keys()] });
  if (missing.length) return { ok: false, message: `Missing columns: ${missing.join(", ")}` };
  const valid = checked.filter((c) => c.row).map((c) => c.row!) as ImportRow[];
  const skipped = checked.length - valid.length;
  if (!valid.length) return { ok: false, message: "No valid rows to import.", skipped };

  let inserted = 0;
  let updated = 0;
  const errors: string[] = [];
  const now = new Date().toISOString();

  // Group by store: offers are unique per (store_id, store_product_id).
  const byStore = new Map<string, ImportRow[]>();
  for (const r of valid) byStore.set(r.store, [...(byStore.get(r.store) ?? []), r]);

  for (const [store, items] of byStore) {
    const sid = storeId.get(store)!;
    for (let i = 0; i < items.length; i += 300) {
      const chunk = items.slice(i, i + 300);
      const { data: existing, error } = await sb.from("offers").select("product_id, store_product_id").eq("store_id", sid).in("store_product_id", chunk.map((c) => c.store_product_id));
      if (error) { errors.push(`${store}: ${error.message}`); continue; }
      const productBySpid = new Map((existing ?? []).map((o: Row) => [String(o.store_product_id), String(o.product_id)]));

      // Update existing products' editable fields.
      for (const r of chunk.filter((c) => productBySpid.has(c.store_product_id))) {
        const { error: e } = await sb.from("products").update({
          title: r.title, brand: r.brand, category_id: catId.get(r.category_slug) ?? null, ...(r.image_url ? { image_url: r.image_url } : {}),
        }).eq("id", productBySpid.get(r.store_product_id)!);
        if (e) errors.push(`line ${r.line}: ${e.message}`);
        else updated++;
      }

      // Create new products.
      const fresh = chunk.filter((c) => !productBySpid.has(c.store_product_id));
      if (fresh.length) {
        const rows = fresh.map((r) => ({
          slug: slugify(r.title, `${r.store}${r.store_product_id}`),
          title: r.title, brand: r.brand, category_id: catId.get(r.category_slug) ?? null,
          image_url: r.image_url, images: r.image_url ? [r.image_url] : [],
          status: approve ? "approved" : "pending",
        }));
        const uniq = [...new Map(rows.map((r) => [r.slug, r])).values()];
        const { error: e2 } = await sb.from("products").upsert(uniq, { onConflict: "slug", ignoreDuplicates: true });
        if (e2) { errors.push(`${store}: ${e2.message}`); continue; }
        const { data: created, error: e3 } = await sb.from("products").select("id, slug").in("slug", uniq.map((r) => r.slug));
        if (e3) { errors.push(`${store}: ${e3.message}`); continue; }
        const bySlug = new Map((created ?? []).map((p: Row) => [String(p.slug), String(p.id)]));
        fresh.forEach((r, k) => {
          const id = bySlug.get(rows[k].slug);
          if (id) productBySpid.set(r.store_product_id, id);
        });
        inserted += fresh.filter((r) => productBySpid.has(r.store_product_id)).length;
      }

      const offers = chunk.filter((r) => productBySpid.has(r.store_product_id)).map((r) => ({
        product_id: productBySpid.get(r.store_product_id)!, store_id: sid, store_product_id: r.store_product_id, url: r.url,
        price: r.price, mrp: r.mrp, in_stock: r.in_stock, last_checked_at: now,
      }));
      const { error: e4 } = await sb.from("offers").upsert(offers, { onConflict: "store_id,store_product_id" });
      if (e4) errors.push(`${store} offers: ${e4.message}`);
    }
  }

  const note = await refreshPublic(sb);
  return {
    ok: errors.length === 0,
    inserted, updated, skipped, errors: errors.slice(0, 20),
    message: `Imported: ${inserted} new, ${updated} updated${skipped ? `, ${skipped} invalid rows skipped` : ""}.` + (note ? ` (${note})` : " Site updated."),
  };
}

export interface DeletePreview {
  ok: boolean; message: string; kind?: "store_product_id" | "slug";
  matches?: { productId: string; slug: string; title: string; store: string | null; offerId: string | null; deletesProduct: boolean }[];
  unmatched?: string[]; products?: number; offers?: number;
}

async function resolveDelete(csv: string): Promise<DeletePreview> {
  const sb = await adminClient();
  if (!sb) return { ok: false, message: "Mock mode: set SUPABASE_SERVICE_ROLE_KEY to delete." };
  const { kind, keys, store } = parseDeleteKeys(csv);
  if (!keys.length) return { ok: false, message: "No store_product_id or slug values found." };
  if (keys.length > IMPORT_MAX_ROWS) return { ok: false, message: `Too many keys: ${keys.length}. The limit is ${IMPORT_MAX_ROWS}.` };
  const { data: stores } = await sb.from("stores").select("id, slug");
  const storeSlug = new Map((stores ?? []).map((s: Row) => [Number(s.id), String(s.slug)]));
  const storeFilter = store ? (stores ?? []).find((s: Row) => s.slug === store)?.id : undefined;
  const matches: NonNullable<DeletePreview["matches"]> = [];
  const found = new Set<string>();

  for (let i = 0; i < keys.length; i += 300) {
    const chunk = keys.slice(i, i + 300);
    if (kind === "slug") {
      const { data, error } = await sb.from("products").select("id, slug, title").in("slug", chunk);
      if (error) return { ok: false, message: error.message };
      for (const p of data ?? []) {
        found.add(p.slug);
        matches.push({ productId: p.id, slug: p.slug, title: p.title, store: null, offerId: null, deletesProduct: true });
      }
    } else {
      let q = sb.from("offers").select("id, store_id, store_product_id, product_id, products(slug, title)").in("store_product_id", chunk);
      // store_id = any(...) lets the unique (store_id, store_product_id) index serve the lookup (migration 0016).
      q = storeFilter ? q.eq("store_id", storeFilter) : q.in("store_id", [...storeSlug.keys()]);
      const { data, error } = await q;
      if (error) return { ok: false, message: error.message };
      for (const o of (data ?? []) as Row[]) {
        found.add(o.store_product_id);
        matches.push({
          productId: o.product_id, slug: o.products?.slug ?? "", title: o.products?.title ?? "", store: storeSlug.get(o.store_id) ?? null,
          offerId: o.id, deletesProduct: false,
        });
      }
    }
  }
  // A product whose every offer is in the list goes away entirely.
  if (kind === "store_product_id") {
    const perProduct = new Map<string, number>();
    matches.forEach((m) => perProduct.set(m.productId, (perProduct.get(m.productId) ?? 0) + 1));
    const ids = [...perProduct.keys()];
    const total = new Map<string, number>();
    for (let i = 0; i < ids.length; i += 300) {
      const { data: offs } = await sb.from("offers").select("product_id").in("product_id", ids.slice(i, i + 300));
      for (const o of (offs ?? []) as Row[]) total.set(o.product_id, (total.get(o.product_id) ?? 0) + 1);
    }
    for (const m of matches) if ((perProduct.get(m.productId) ?? 0) >= (total.get(m.productId) ?? 0)) m.deletesProduct = true;
  }
  const products = new Set(matches.filter((m) => m.deletesProduct).map((m) => m.productId)).size;
  const offers = kind === "store_product_id" ? matches.filter((m) => !m.deletesProduct).length : 0;
  return {
    ok: true, kind, matches, products, offers,
    unmatched: keys.filter((k) => !found.has(k)),
    message: `${matches.length} of ${keys.length} ${kind === "slug" ? "slugs" : "store product ids"} matched${store ? ` (store: ${store})` : ""}.`,
  };
}

export async function previewDelete(csv: string): Promise<DeletePreview> {
  const r = await resolveDelete(csv);
  if (r.matches && r.matches.length > 200) return { ...r, matches: r.matches.slice(0, 200) };
  return r;
}

/** Deletes whole products (slug, or a store id that is the product's last offer) and single offers otherwise. */
export async function confirmDelete(csv: string): Promise<DeletePreview> {
  const sb = await adminClient();
  const r = await resolveDelete(csv);
  if (!r.ok || !sb || !r.matches) return r;
  const productIds = [...new Set(r.matches.filter((m) => m.deletesProduct).map((m) => m.productId))];
  const offerIds = r.matches.filter((m) => !m.deletesProduct && m.offerId).map((m) => m.offerId!);
  for (let i = 0; i < productIds.length; i += 200) {
    const { error } = await sb.from("products").delete().in("id", productIds.slice(i, i + 200));
    if (error) return { ok: false, message: `Delete failed: ${error.message}` };
  }
  for (let i = 0; i < offerIds.length; i += 200) {
    const { error } = await sb.from("offers").delete().in("id", offerIds.slice(i, i + 200));
    if (error) return { ok: false, message: `Delete failed: ${error.message}` };
  }
  const note = await refreshPublic(sb);
  return { ok: true, message: `Deleted ${productIds.length} products and ${offerIds.length} store offers.` + (note ? ` (${note})` : " Site updated.") };
}
