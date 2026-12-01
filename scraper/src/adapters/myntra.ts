import { config } from "../config.js";
import { fetchHtml, fetchViaProxy } from "../lib/http.js";
import { extractAssignedJson, parseLooseJson, parsePrice, type PartialItem } from "../lib/parse.js";
import type { Adapter, ScrapedItem } from "../types.js";

// Myntra serves a "Site Maintenance" page to non-Indian IPs (seen from our sandbox, 30 Nov 2026).
// MYNTRA_PROXY_URL set → fetch through the web app's /api/scrape/myntra route (Vercel bom1).
// Search pages carry the results in window.__myx.searchData.results.products; the route can also
// return Myntra's gateway search JSON (?format=json), which has the same product objects.
// Untested from India at the time of writing: run `DRY_RUN=1 DEBUG=1 npx tsx src/index.ts --store myntra --category earrings` first.
const ORIGIN = "https://www.myntra.com";
const PRICE_RF = "Price:0.0_999.0_0.0 TO 999.0";
const pathFor = (q: string) => q.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "search";
const listUrl = (q: string, page: number) => `${ORIGIN}/${pathFor(q)}?rawQuery=${encodeURIComponent(q)}&p=${page}&rf=${encodeURIComponent(PRICE_RF)}`;

type Json = Record<string, any>;

/** Walk any JSON tree for Myntra product objects (productId + price). */
function findProducts(root: unknown): Json[] {
  const out: Json[] = [];
  const stack: unknown[] = [root];
  while (stack.length) {
    const n = stack.pop();
    if (Array.isArray(n)) {
      for (let i = n.length - 1; i >= 0; i--) stack.push(n[i]);
    } else if (n && typeof n === "object") {
      const o = n as Json;
      if ((typeof o.productId === "number" || typeof o.productId === "string") && o.price != null && (o.productName || o.product)) {
        out.push(o);
        continue;
      }
      const keys = Object.keys(o);
      for (let i = keys.length - 1; i >= 0; i--) stack.push(o[keys[i]]);
    }
  }
  return out;
}

const httpsImg = (u: unknown) => (typeof u === "string" && u ? u.replace(/^http:\/\//, "https://") : null);

export function itemFromMyntra(p: Json): PartialItem | null {
  const id = String(p.productId ?? "");
  const title = String(p.productName ?? p.product ?? "").trim();
  const price = parsePrice(p.price);
  if (!id || !title || !price) return null;
  const mrp = parsePrice(p.mrp);
  const path = typeof p.landingPageUrl === "string" ? p.landingPageUrl.replace(/^\//, "") : `${id}/buy`;
  const inv: Json[] = Array.isArray(p.inventoryInfo) ? p.inventoryInfo : [];
  const rating = parsePrice(p.rating);
  const specs: Record<string, string> = {};
  if (p.category || p.articleType) specs.vertical = String(p.articleType ?? p.category);
  if (p.primaryColour) specs.colour = String(p.primaryColour);
  if (p.gender) specs["ideal for"] = String(p.gender);
  if (typeof p.additionalInfo === "string" && p.additionalInfo.trim()) specs.highlights = p.additionalInfo.trim();
  if (Array.isArray(p.sizes) ? p.sizes.length : typeof p.sizes === "string" && p.sizes) specs.sizes = Array.isArray(p.sizes) ? p.sizes.join(", ") : String(p.sizes);
  const firstImg = Array.isArray(p.images) ? p.images.find((x: Json) => x?.src)?.src : null;
  return {
    storeProductId: id,
    title: p.brand && !title.toLowerCase().startsWith(String(p.brand).toLowerCase()) ? `${p.brand} ${title}` : title,
    brand: p.brand ?? null,
    url: `${ORIGIN}/${path}`,
    price,
    mrp: mrp && mrp >= price ? mrp : price,
    inStock: inv.length ? inv.some((s) => s.available !== false && (s.inventory ?? 1) > 0) : true,
    imageUrl: httpsImg(p.searchImage ?? firstImg),
    rating: rating && rating > 0 ? Math.round(rating * 10) / 10 : null,
    ratingCount: parsePrice(p.ratingCount) ?? null,
    specs,
  };
}

export function parseMyntra(body: string): PartialItem[] {
  const trimmed = body.trimStart();
  const state = trimmed.startsWith("{") ? parseLooseJson(trimmed) : extractAssignedJson(body, "window.__myx");
  if (!state) return [];
  const seen = new Set<string>();
  const out: PartialItem[] = [];
  for (const p of findProducts(state)) {
    const item = itemFromMyntra(p);
    if (item?.storeProductId && !seen.has(item.storeProductId)) {
      seen.add(item.storeProductId);
      out.push(item);
    }
  }
  return out;
}

const finish = (items: PartialItem[]): ScrapedItem[] =>
  items
    .filter((i) => i.storeProductId && i.title && i.url && i.price)
    .map((i) => ({ ...i, store: "myntra", inStock: i.inStock ?? true }) as ScrapedItem);

export function myntraAdapter(): Adapter {
  return {
    store: "myntra",
    searchUrl: listUrl,
    async fetchPage(query, page): Promise<ScrapedItem[]> {
      if (config.myntraProxyUrl) {
        let items = parseMyntra(await fetchViaProxy(config.myntraProxyUrl, { q: query, page }));
        if (!items.length) items = parseMyntra(await fetchViaProxy(config.myntraProxyUrl, { q: query, page, format: "json" }));
        return finish(items);
      }
      return finish(parseMyntra(await fetchHtml(listUrl(query, page))));
    },
  };
}
