import { config } from "../config.js";
import { fetchHtml, fetchViaProxy } from "../lib/http.js";
import { extractAssignedJson, parseLooseJson, parsePrice, runPipeline, type PartialItem } from "../lib/parse.js";
import type { Adapter, ScrapedItem } from "../types.js";

/**
 * JioMart runs on Fynd. The search page HTML (window.APP_DATA) does NOT server-render search results;
 * they come from the Fynd catalog API (/api/service/application/catalog/v1.0/products/), which Akamai
 * blocks from non-Indian/non-browser clients. So:
 *   - JIOMART_PROXY_URL set   → call the web app's /api/scrape/jiomart route (Vercel bom1), which calls the API.
 *   - otherwise                → fetch the HTML directly and read any server-rendered listing in APP_DATA.
 * Both paths return Fynd product objects, parsed by fyndProductToItem(). No price filter in the API call:
 * items over ₹999 are dropped after parsing.
 */
const ORIGIN = "https://www.jiomart.com";
const searchUrl = (q: string, page: number) => `${ORIGIN}/search/${encodeURIComponent(q)}${page > 1 ? `?page_no=${page}` : ""}`;

type Json = Record<string, any>;

/** One Fynd catalog product → item. */
export function fyndProductToItem(p: Json): PartialItem | null {
  const id = String(p.uid ?? p.item_code ?? "");
  const title: string | undefined = p.name;
  const price = parsePrice(p.price?.effective?.min ?? p.price?.effective?.max);
  const mrp = parsePrice(p.price?.marked?.max ?? p.price?.marked?.min);
  if (!id || !title || !price || !p.slug) return null;
  const img = (p.medias as Json[] | undefined)?.find((m) => m.type === "image")?.url ?? null;
  const rating = parsePrice(p.rating);
  const specs: Record<string, string> = {};
  const l3 = p.attributes?.["l3-category"];
  if (Array.isArray(l3) && l3[0]) specs.category = String(l3[0]);
  // Useful catalog attributes for the product page's Key Specs (colour, material, size, pack ...).
  const attrs = (p.attributes ?? {}) as Json;
  for (const [k, raw] of Object.entries(attrs)) {
    if (Object.keys(specs).length >= 9) break;
    if (!/colou?r|material|size|quantity|pack|weight|capacity|type|gender|warranty|finish|pattern|occasion/i.test(k) || /category|hsn|code|id$/i.test(k)) continue;
    const v = Array.isArray(raw) ? raw.filter((x) => typeof x === "string" || typeof x === "number").slice(0, 3).join(", ") : raw;
    if ((typeof v === "string" || typeof v === "number") && String(v).trim() && String(v).length <= 60) specs[k] = String(v).trim();
  }
  return {
    storeProductId: id,
    title: title.trim(),
    brand: p.brand?.name ?? null,
    url: `${ORIGIN}/product/${p.slug}`,
    price,
    mrp: mrp && mrp >= price ? mrp : price,
    inStock: p.sellable !== false,
    imageUrl: img,
    rating: rating && rating > 0 ? Math.round(rating * 10) / 10 : null,
    ratingCount: parsePrice(p.rating_count) ?? null,
    specs,
  };
}

function isFyndProduct(o: unknown): o is Json {
  const p = o as Json;
  return !!p && typeof p === "object" && p.type === "product" && typeof p.slug === "string" && !!p.price?.effective;
}

/** Fynd products API response: { items: [...], page: {...} } */
export function parseFyndApi(json: unknown): PartialItem[] {
  const items = (json as Json)?.items;
  if (!Array.isArray(items)) return [];
  return items.filter(isFyndProduct).map(fyndProductToItem).filter((x): x is PartialItem => !!x);
}

/**
 * Server-rendered listing in window.APP_DATA.reduxData.catalog (product_lists / search results).
 * custom.ssrSectionProducts is deliberately ignored: it holds unrelated promo carousels, not the search results.
 */
function embedded(html: string): PartialItem[] {
  const app = extractAssignedJson(html, "window.APP_DATA") as Json | null;
  const catalog = app?.reduxData?.catalog;
  if (!catalog) return [];
  const out: PartialItem[] = [];
  const stack: unknown[] = [catalog.product_lists, catalog.search_results, catalog.product_search_results];
  while (stack.length) {
    const n = stack.pop();
    if (Array.isArray(n)) stack.push(...n);
    else if (isFyndProduct(n)) {
      const it = fyndProductToItem(n);
      if (it) out.push(it);
    } else if (n && typeof n === "object") stack.push(...Object.values(n));
  }
  return out;
}

/** Fallback: rendered tiles linking to /product/<slug> (only present when the page was client-rendered, e.g. Playwright). */
function regex(html: string): PartialItem[] {
  const out: PartialItem[] = [];
  for (const m of html.matchAll(/href="\/product\/([a-z0-9-]+-(\d+))"[\s\S]{0,1500}?(?:alt|title)="([^"]{8,})"[\s\S]{0,800}?₹\s?([\d,]+(?:\.\d+)?)/g)) {
    out.push({ storeProductId: m[2], url: `${ORIGIN}/product/${m[1]}`, title: m[3].replace(/&amp;/g, "&"), price: parsePrice(m[4]) ?? undefined });
  }
  return out;
}

export function jiomartAdapter(): Adapter {
  return {
    store: "jiomart",
    searchUrl,
    async fetchPage(query, page): Promise<ScrapedItem[]> {
      if (config.jiomartProxyUrl) {
        const body = await fetchViaProxy(config.jiomartProxyUrl, { q: query, page });
        const parsed = parseFyndApi(parseLooseJson(body));
        const { items } = await runPipeline("", "jiomart", { embeddedJson: () => parsed });
        return items;
      }
      const html = await fetchHtml(searchUrl(query, page));
      const { items, via } = await runPipeline(html, "jiomart", { embeddedJson: embedded, regex });
      if (process.env.DEBUG) console.log(`[jiomart] ${items.length} items via ${via}`);
      return items;
    },
  };
}
