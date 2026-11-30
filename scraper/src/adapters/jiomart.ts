import { fetchHtml } from "../lib/http.js";
import { extractJsonLd, extractNextData, runPipeline, type PartialItem } from "../lib/parse.js";
import type { Adapter, ScrapedItem } from "../types.js";

// TODO: map ApnaKart categories to JioMart category/search URLs.
const CATEGORY_URLS: Record<string, string> = {
  kitchen: "https://www.jiomart.com/search/kitchen%20tools",
  "home-decor": "https://www.jiomart.com/search/home%20decor",
  beauty: "https://www.jiomart.com/search/lipstick",
};

function embedded(html: string): PartialItem[] {
  // JioMart listing data often comes from an Algolia-backed API; product pages carry JSON-LD.
  const next = extractNextData(html);
  const ld = extractJsonLd(html);
  void next;
  void ld;
  // TODO: real path into __NEXT_DATA__ / JSON-LD (sku, name, offers.price, image, availability).
  // TODO: consider calling the listing JSON API directly instead of parsing HTML.
  return [];
}

function regex(_html: string): PartialItem[] {
  // TODO: real patterns for JioMart product tiles (data-sku, price spans).
  return [];
}

export function jiomartAdapter(): Adapter {
  return {
    store: "jiomart",
    listingUrls(category) {
      const cats = category ? [category] : Object.keys(CATEGORY_URLS);
      return cats.filter((c) => CATEGORY_URLS[c]).map((c) => `${CATEGORY_URLS[c]}#cat=${c}`);
    },
    async scrapeListing(url): Promise<ScrapedItem[]> {
      const cat = url.split("#cat=")[1] ?? null;
      const html = await fetchHtml(url.split("#")[0]);
      const { items } = await runPipeline(html, "jiomart", { embeddedJson: embedded, regex });
      return items.map((i) => ({ ...i, categorySlug: i.categorySlug ?? cat }));
    },
  };
}
