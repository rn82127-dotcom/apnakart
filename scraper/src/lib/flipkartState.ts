/**
 * Parser for Flipkart-stack listing pages (flipkart.com and shopsy.in).
 * Product cards live in window.__INITIAL_STATE__, e.g.
 *   pageDataV4.page.data["10003"][n].widget.data.products[i].productInfo.value
 * The exact path moves between page versions, so we walk the whole tree for `productInfo.value` objects.
 */
import { extractAssignedJson, extractNextData, parsePrice, type PartialItem } from "./parse.js";

type Json = Record<string, any>;

/** Collect every `productInfo.value` object in the state tree (iterative, no recursion limit issues). */
export function findProductInfos(state: unknown): Json[] {
  const out: Json[] = [];
  const stack: unknown[] = [state];
  while (stack.length) {
    const node = stack.pop();
    // Children are pushed in reverse so items come out in page (listing) order.
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) stack.push(node[i]);
    } else if (node && typeof node === "object") {
      const o = node as Json;
      const v = o.productInfo?.value;
      if (v && typeof v === "object" && typeof v.id === "string") out.push(v);
      const keys = Object.keys(o).filter((k) => k !== "productInfo");
      for (let i = keys.length - 1; i >= 0; i--) stack.push(o[keys[i]]);
    }
  }
  return out;
}

/** Flipkart image templates: http://rukmini1.flixcart.com/image/{@width}/{@height}/...?q={@quality} */
export function flipkartImage(url: unknown): string | null {
  if (typeof url !== "string" || !url) return null;
  return url
    .replace(/\{@width\}/g, "416")
    .replace(/\{@height\}/g, "416")
    .replace(/\{@quality\}/g, "70")
    .replace(/^http:\/\//, "https://");
}

/** Selling price and MRP. Handles both `finalPrice/mrp` and the `prices[]` (FSP / SPECIAL_PRICE) layouts. */
export function flipkartPricing(pricing: Json | undefined): { price: number | null; mrp: number | null } {
  if (!pricing) return { price: null, mrp: null };
  let price = parsePrice(pricing.finalPrice?.value ?? pricing.finalPrice?.decimalValue);
  let mrp = parsePrice(pricing.mrp?.value ?? pricing.mrp?.decimalValue);
  const prices: Json[] = Array.isArray(pricing.prices) ? pricing.prices : [];
  if (prices.length) {
    const val = (p: Json) => parsePrice(p.value ?? p.decimalValue);
    const struck = prices.filter((p) => p.strikeOff).map(val).filter((n): n is number => n != null);
    const live = prices.filter((p) => !p.strikeOff).map(val).filter((n): n is number => n != null);
    if (price == null && live.length) price = Math.min(...live);
    if (mrp == null && struck.length) mrp = Math.max(...struck);
    if (price == null && struck.length) price = Math.min(...struck); // no discount: only one price shown
  }
  if (mrp != null && price != null && mrp < price) mrp = price;
  return { price, mrp };
}

export function itemFromProductInfo(v: Json, origin: string): PartialItem | null {
  const id = v.id as string;
  const title: string | undefined = v.titles?.title || [v.titles?.superTitle, v.titles?.newTitle].filter(Boolean).join(" ") || undefined;
  const { price, mrp } = flipkartPricing(v.pricing);
  const path: string | undefined = v.baseUrl || v.smartUrl;
  if (!id || !title || !price || !path) return null;
  const url = /^https?:/.test(path) ? path : origin + path;
  const display = v.availability?.displayState as string | undefined;
  const brand = (typeof v.productBrand === "string" && v.productBrand) || v.titles?.superTitle || null;
  const rating = parsePrice(v.rating?.average);
  const ratingCount = parsePrice(v.rating?.count);
  const specs: Record<string, string> = {};
  if (v.analyticsData?.vertical) specs.vertical = String(v.analyticsData.vertical);
  // Listing cards carry a few "key specs" (e.g. "Bluetooth 5.3", "Material: Alloy") and a subtitle (colour / size).
  const keySpecs: unknown[] = Array.isArray(v.keySpecs) ? v.keySpecs : [];
  const loose: string[] = [];
  for (const raw of keySpecs.slice(0, 8)) {
    const line = typeof raw === "string" ? raw : (raw as Json)?.text ?? (raw as Json)?.value;
    if (typeof line !== "string" || !line.trim()) continue;
    const m = line.match(/^\s*([^:]{2,40}):\s*(.+)$/);
    if (m) specs[m[1].trim()] = m[2].trim();
    else loose.push(line.trim());
  }
  if (loose.length) specs.highlights = loose.join(" · ");
  if (typeof v.titles?.subtitle === "string" && v.titles.subtitle.trim()) specs.variant = v.titles.subtitle.trim();
  return {
    storeProductId: id,
    title: title.trim(),
    brand,
    url,
    price,
    mrp,
    inStock: display ? display === "IN_STOCK" : v.buyability?.intent !== "negative",
    imageUrl: flipkartImage(v.media?.images?.[0]?.url),
    rating: rating && rating > 0 ? Math.round(rating * 10) / 10 : null,
    ratingCount: ratingCount ?? null,
    specs,
  };
}

/** Parse a Flipkart/Shopsy listing page. `origin` is e.g. https://www.flipkart.com */
export function parseFlipkartState(html: string, origin: string): PartialItem[] {
  // Flipkart uses window.__INITIAL_STATE__; Shopsy (Next.js) keeps the same cards in __NEXT_DATA__.props.pageProps.initialState.
  const state = extractAssignedJson(html, "window.__INITIAL_STATE__") ?? extractNextData(html);
  if (!state) return [];
  const seen = new Set<string>();
  const out: PartialItem[] = [];
  for (const v of findProductInfos(state)) {
    if (seen.has(v.id)) continue;
    seen.add(v.id);
    const item = itemFromProductInfo(v, origin);
    if (item) out.push(item);
  }
  return out;
}
