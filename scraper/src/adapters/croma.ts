import { fetchHtml } from "../lib/http.js";
import { parseLooseJson, parsePrice, type PartialItem } from "../lib/parse.js";
import type { Adapter, ScrapedItem } from "../types.js";

// Croma's public search API (the same one croma.com calls). Answers non-Indian IPs too (checked 30 Nov 2026),
// so no proxy is needed. Sorted price-low-to-high, so the crawler stops once a page has nothing ≤ ₹999.
// currentPage is 0-based; ~21 products per page. Croma is mostly electronics: other categories return few items.
const ORIGIN = "https://www.croma.com";
const api = (q: string, page: number) =>
  `https://api.croma.com/searchservices/v1/search?currentPage=${page - 1}&query=${encodeURIComponent(`${q}:price-asc`)}&fields=FULL&channel=WEB&channelCode=400049&spellOpt=DEFAULT`;

type Json = Record<string, any>;

/**
 * Croma's search is fuzzy (a "perfume" search returns mice), so Croma runs only for categories it really sells,
 * keyed by the category's search query, and each title must match that category's pattern.
 */
const RELEVANT: Record<string, RegExp> = {
  "true wireless earbuds": /\b(earbuds|tws)\b/i,
  "bluetooth neckband": /\bneckband\b/i,
  "wired earphones": /\bwired\b.*\b(earphones?|headphones?|earbuds)\b/i,
  "bluetooth speaker": /\bspeakers?\b/i,
  "mobile charger cable": /\b(chargers?|cables?|adapters?)\b/i,
  "mobile back cover": /\bback (cover|case)\b/i,
  "tempered glass screen guard": /\b(tempered glass|screen (guard|protector))\b/i,
  "mobile holder stand": /\b(holder|stand)\b/i,
  smartwatch: /\bsmart ?watch\b/i,
  "fitness band": /\b(fitness|smart) band\b/i,
  "water bottle": /\b(water bottle|flask|sipper)\b/i,
  "lunch box": /\b(lunch box|tiffin)\b/i,
  "kitchen storage container": /\b(containers?|jars?)\b/i,
  "non stick tawa pan": /\b(tawa|pan|kadai|kadhai)\b/i,
  backpack: /\bbackpack\b/i,
  "sling bag": /\bsling bag\b/i,
  "led string lights": /\b(string light|fairy light|led strip)/i,
  // 0015_more_categories.sql
  "wired headphones with mic": /\bwired\b.*\b(headphones?|headset)\b/i,
  "bluetooth headphones over ear": /\b(headphones?|headset)\b/i,
  "camera lens protector": /\blens (protector|guard)\b/i,
  "smart watch strap": /\bstraps?\b/i,
  "electric kettle": /\bkettle\b/i,
  "laptop bag": /\blaptop (bag|backpack|sleeve)\b/i,
  "power bank 10000mah": /\bpower ?bank\b/i,
  "wireless mouse": /\bmouse\b/i,
  "usb keyboard": /\bkeyboard\b/i,
  "pendrive 64gb": /\b(pen ?drive|flash drive|usb drive)\b/i,
  "micro sd memory card": /\b(memory card|micro ?sd|sd card)\b/i,
  "selfie stick tripod": /\b(selfie stick|tripod)\b/i,
  "ring light": /\bring light\b/i,
  "beard trimmer for men": /\btrimmer\b/i,
  "hair dryer": /\bhair dryer\b/i,
  "hair straightener": /\b(straightener|curler)\b/i,
  "body massager": /\bmassager\b/i,
  "led bulb": /\bled bulb\b/i,
  "car charger": /\bcar charger\b/i,
  calculator: /\bcalculator\b/i,
};
/** Croma search words that work better than our generic category query. */
const CROMA_QUERY: Record<string, string> = { "true wireless earbuds": "earbuds", "bluetooth neckband": "neckband" };

export const cromaRelevant = (query: string) => RELEVANT[query.trim().toLowerCase()];

/** "<ul><li>Battery Life: 30 Hours</li>…" -> { "Battery Life": "30 Hours" } */
function specsFromQuickView(html: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof html !== "string") return out;
  for (const m of html.matchAll(/<li>\s*([^:<]{2,40}):\s*([^<]{1,80})<\/li>/g)) out[m[1].trim()] = m[2].trim();
  return out;
}

export function itemFromCroma(p: Json): PartialItem | null {
  const id = String(p.code ?? "");
  const title = String(p.name ?? "").trim();
  const price = parsePrice(p.price?.value ?? p.pincodePrice?.value);
  if (!id || !title || !price || typeof p.url !== "string") return null;
  const mrp = parsePrice(p.mrp?.value);
  const rating = parsePrice(p.finalReviewRating ?? p.averageRating);
  const count = parsePrice(p.finalReviewRatingCount ?? p.numberOfRatings);
  const stock = Array.isArray(p.stockFlag) ? p.stockFlag.join(" ") : String(p.stockStatus ?? "");
  return {
    storeProductId: id,
    title,
    brand: p.manufacturer ?? null,
    url: ORIGIN + p.url,
    price,
    mrp: mrp && mrp >= price ? mrp : price,
    inStock: !/out.?of.?stock|outofstock/i.test(stock),
    imageUrl: typeof p.plpImage === "string" ? p.plpImage : null,
    rating: rating && rating > 0 ? Math.round(rating * 10) / 10 : null,
    ratingCount: count ? Math.round(count) : null,
    specs: specsFromQuickView(p.quickViewDesc),
  };
}

export function parseCroma(body: string): PartialItem[] {
  const j = parseLooseJson(body) as Json | null;
  const list: Json[] = Array.isArray(j?.products) ? j!.products : [];
  return list.map(itemFromCroma).filter((x): x is PartialItem => !!x);
}

export function cromaAdapter(): Adapter {
  return {
    store: "croma",
    searchUrl: api,
    supports: (query) => !!cromaRelevant(query),
    async fetchPage(query, page): Promise<ScrapedItem[]> {
      const re = cromaRelevant(query);
      if (!re) return []; // category Croma doesn't sell
      const body = await fetchHtml(api(CROMA_QUERY[query.trim().toLowerCase()] ?? query, page));
      return parseCroma(body)
        .filter((i) => i.storeProductId && i.title && i.url && i.price && re.test(i.title))
        .map((i) => ({ ...i, store: "croma", inStock: i.inStock ?? true }) as ScrapedItem);
    },
  };
}
