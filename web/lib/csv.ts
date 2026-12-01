/* CSV parsing + import row validation, shared by the admin import screen (client preview) and its server actions. */

export const IMPORT_COLUMNS = ["title", "brand", "category_slug", "store", "store_product_id", "url", "price", "mrp", "image_url", "in_stock"] as const;
export const IMPORT_MAX_ROWS = 5000;
export const IMPORT_MAX_PRICE = 999;

/** RFC 4180-ish parser: quoted fields, escaped quotes, CRLF/LF, BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let q = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else q = false;
      } else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

export interface ImportRow {
  line: number;
  title: string; brand: string | null; category_slug: string; store: string; store_product_id: string; url: string;
  price: number; mrp: number | null; image_url: string | null; in_stock: boolean;
}
export interface CheckedRow { line: number; row: ImportRow | null; raw: Record<string, string>; errors: string[] }

const truthy = (v: string) => {
  const t = v.trim().toLowerCase();
  if (t === "" ) return true;
  if (["1", "true", "yes", "y", "in stock", "in_stock"].includes(t)) return true;
  if (["0", "false", "no", "n", "out of stock", "oos"].includes(t)) return false;
  return null;
};
const num = (v: string) => {
  const t = v.replace(/[₹,\s]/g, "");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};
const isUrl = (v: string) => /^https?:\/\/[^\s]+\.[^\s]+$/i.test(v);

/** Map header → index; returns missing required columns. */
export function headerIndex(header: string[]) {
  const idx = new Map<string, number>();
  header.forEach((h, i) => idx.set(h.trim().toLowerCase().replace(/\s+/g, "_"), i));
  const required = ["title", "category_slug", "store", "store_product_id", "url", "price"];
  return { idx, missing: required.filter((c) => !idx.has(c)) };
}

/** Validate parsed CSV rows (header first) against known stores and categories. */
export function checkRows(table: string[][], known: { stores: string[]; categories: string[] }): { rows: CheckedRow[]; missing: string[] } {
  if (!table.length) return { rows: [], missing: ["title", "category_slug", "store", "store_product_id", "url", "price"] };
  const { idx, missing } = headerIndex(table[0]);
  if (missing.length) return { rows: [], missing };
  const stores = new Set(known.stores.map((s) => s.toLowerCase()));
  const cats = new Set(known.categories.map((s) => s.toLowerCase()));
  const seen = new Set<string>();
  const get = (r: string[], k: string) => (idx.has(k) ? (r[idx.get(k)!] ?? "").trim() : "");

  const rows = table.slice(1).map((r, i): CheckedRow => {
    const line = i + 2;
    const raw = Object.fromEntries(IMPORT_COLUMNS.map((c) => [c, get(r, c)]));
    const errors: string[] = [];
    const title = raw.title;
    const store = raw.store.toLowerCase();
    const cat = raw.category_slug.toLowerCase();
    const spid = raw.store_product_id;
    const price = num(raw.price);
    const mrp = num(raw.mrp);
    const inStock = truthy(raw.in_stock);
    if (title.length < 3) errors.push("title missing");
    if (title.length > 300) errors.push("title over 300 chars");
    if (!stores.has(store)) errors.push(store ? `unknown store "${raw.store}"` : "store missing");
    if (!cats.has(cat)) errors.push(cat ? `unknown category "${raw.category_slug}"` : "category_slug missing");
    if (!spid) errors.push("store_product_id missing");
    if (!isUrl(raw.url)) errors.push("url must be http(s)");
    if (price == null || Number.isNaN(price) || price <= 0) errors.push("price must be a positive number");
    else if (price > IMPORT_MAX_PRICE) errors.push(`price over ₹${IMPORT_MAX_PRICE}`);
    if (mrp != null && (Number.isNaN(mrp) || mrp < 0)) errors.push("mrp must be a number");
    else if (mrp != null && price != null && !Number.isNaN(price) && mrp < price) errors.push("mrp below price");
    if (raw.image_url && !isUrl(raw.image_url)) errors.push("image_url must be http(s)");
    if (inStock == null) errors.push("in_stock must be true/false");
    const key = `${store}|${spid}`;
    if (spid && stores.has(store)) {
      if (seen.has(key)) errors.push("duplicate store + store_product_id in file");
      seen.add(key);
    }
    return {
      line, raw, errors,
      row: errors.length ? null : {
        line, title, brand: raw.brand || null, category_slug: cat, store, store_product_id: spid, url: raw.url,
        price: price!, mrp: mrp ?? null, image_url: raw.image_url || null, in_stock: inStock!,
      },
    };
  });
  return { rows, missing: [] };
}

/** Same slug scheme as the scraper (scraper/src/lib/slug.ts). */
export function slugify(title: string, suffix: string) {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .slice(0, 70)
    .replace(/-+$/, "");
  return `${base}-${suffix.toLowerCase().replace(/[^a-z0-9]/g, "").slice(-6)}`;
}

/** Keys for bulk delete: a header row named store_product_id or slug, or a plain one-per-line list. */
export function parseDeleteKeys(text: string): { kind: "store_product_id" | "slug"; keys: string[]; store: string | null } {
  const table = parseCsv(text);
  if (!table.length) return { kind: "slug", keys: [], store: null };
  const head = table[0].map((h) => h.trim().toLowerCase());
  let col = head.indexOf("store_product_id");
  let kind: "store_product_id" | "slug" = "store_product_id";
  let body = table.slice(1);
  if (col < 0) {
    col = head.indexOf("slug");
    kind = "slug";
  }
  if (col < 0) {
    // No header: plain list. Slugs contain dashes and lowercase words; anything else is treated as a store id.
    col = 0;
    body = table;
    kind = table.every((r) => /^[a-z0-9]+(-[a-z0-9]+)+$/.test((r[0] ?? "").trim())) ? "slug" : "store_product_id";
  }
  const storeCol = head.indexOf("store");
  const stores = storeCol >= 0 ? [...new Set(body.map((r) => (r[storeCol] ?? "").trim().toLowerCase()).filter(Boolean))] : [];
  const keys = [...new Set(body.map((r) => (r[col] ?? "").trim()).filter(Boolean))];
  return { kind, keys, store: stores.length === 1 ? stores[0] : null };
}
