/**
 * Reads price and stock from a store PRODUCT page. Returns null when the page could not be understood,
 * so the caller never changes stock on a guess.
 */
import { findProductInfos, flipkartPricing } from "./flipkartState.js";
import { extractAssignedJson, extractNextData } from "./parse.js";

export interface PageCheck {
  price: number | null;
  inStock: boolean;
  how: string;
}

type Json = Record<string, any>;
const num = (v: unknown) => {
  const n = Number(String(v ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};

function fromLdJson(html: string): PageCheck | null {
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let j: unknown;
    try {
      j = JSON.parse(m[1].trim());
    } catch {
      // Some stores (Croma) ship slightly broken JSON-LD: read the Product block with regexes instead.
      const b = m[1];
      if (!/"@type"\s*:\s*"Product"/.test(b)) continue;
      const price = num(b.match(/"(?:price|lowPrice)"\s*:\s*"?([\d.,]+)/)?.[1]);
      const av = b.match(/"availability"\s*:\s*"([^"]+)"/)?.[1] ?? "";
      if (price || /OutOfStock|SoldOut/i.test(av)) return { price, inStock: !/OutOfStock|SoldOut|Discontinued/i.test(av), how: "ld+json-loose" };
      continue;
    }
    const nodes: Json[] = [];
    const walk = (x: unknown) => {
      if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === "object") {
        const o = x as Json;
        if (String(o["@type"]).includes("Product")) nodes.push(o);
        if (o["@graph"]) walk(o["@graph"]);
      }
    };
    walk(j);
    for (const p of nodes) {
      const offers = Array.isArray(p.offers) ? p.offers[0] : p.offers;
      if (!offers) continue;
      const price = num(offers.price ?? offers.lowPrice);
      const av = String(offers.availability ?? "");
      if (!price && !/OutOfStock|SoldOut|Discontinued/i.test(av)) continue;
      return { price, inStock: !/OutOfStock|SoldOut|Discontinued/i.test(av), how: "ld+json" };
    }
  }
  return null;
}

function fromFlipkartState(html: string): PageCheck | null {
  const state = extractAssignedJson(html, "window.__INITIAL_STATE__") ?? extractNextData(html);
  if (!state) return null;
  const infos = findProductInfos(state);
  const v = infos[0];
  if (!v) return null;
  const { price } = flipkartPricing(v.pricing);
  const oos = v.availability?.displayState && /out_of_stock|coming_soon|discontinued/i.test(String(v.availability.displayState));
  if (!price && !oos) return null;
  return { price, inStock: !oos, how: "flipkart-state" };
}

function fromMeta(html: string): PageCheck | null {
  const price =
    num(html.match(/itemprop=["']price["'][^>]*content=["']([\d.,]+)/i)?.[1]) ??
    num(html.match(/property=["'](?:product|og):price:amount["'][^>]*content=["']([\d.,]+)/i)?.[1]);
  const av = html.match(/itemprop=["']availability["'][^>]*(?:content|href)=["']([^"']+)/i)?.[1] ?? "";
  if (!price) return null;
  return { price, inStock: !/OutOfStock|SoldOut/i.test(av), how: "meta" };
}

export function readProductPage(store: string, html: string): PageCheck | null {
  if (store === "flipkart" || store === "shopsy") return fromFlipkartState(html) ?? fromLdJson(html) ?? fromMeta(html);
  return fromLdJson(html) ?? fromMeta(html);
}
