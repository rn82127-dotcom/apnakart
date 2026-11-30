import { fetchHtml } from "../lib/http.js";
import { extractAssignedJson, parsePrice, runPipeline, type PartialItem } from "../lib/parse.js";
import type { Adapter, ScrapedItem } from "../types.js";

/** Category → search/listing URL. Sorted low→high with a ₹999 price cap. */
const CATEGORY_QUERIES: Record<string, string> = {
  earbuds: "true wireless earbuds",
  jewellery: "earrings",
  fashion: "men t shirt",
  kitchen: "kitchen tools",
  "mobile-covers": "mobile back cover",
  beauty: "lipstick",
  toys: "toys",
  "home-decor": "home decor",
  footwear: "sneakers",
  watches: "analog watch",
  bags: "backpack",
  smartwatches: "smartwatch",
};

const listUrl = (q: string, page: number) =>
  `https://www.flipkart.com/search?q=${encodeURIComponent(q)}&p%5B%5D=facets.price_range.from%3DMin&p%5B%5D=facets.price_range.to%3D999&sort=popularity&page=${page}`;

function fromInitialState(html: string): PartialItem[] {
  const state = extractAssignedJson(html, "window.__INITIAL_STATE__");
  if (!state) return [];
  // TODO: real path. Flipkart nests product cards under multiWidgetState.widgetsData.slots[].widget.data.products[].productInfo.value
  //       (fields: id, titles.title, pricing.finalPrice.value, pricing.mrp.value, media.images[0].url, availability.displayState, rating.average, rating.count, baseUrl)
  return [];
}

function fromRegex(html: string): PartialItem[] {
  // TODO: real selectors/patterns. Product links look like /<slug>/p/<itm…>?pid=<PID>; prices like ₹1,299.
  const out: PartialItem[] = [];
  for (const m of html.matchAll(/href="(\/[^"]+\/p\/[^"?]+\?pid=([A-Z0-9]+)[^"]*)"[^>]*>([\s\S]{0,600}?)₹([\d,]+)/g)) {
    out.push({ storeProductId: m[2], url: "https://www.flipkart.com" + m[1].replace(/&amp;/g, "&"), price: parsePrice(m[4]) ?? undefined, title: undefined });
  }
  return out.filter((x) => x.title); // titles not extracted yet → effectively disabled until TODO is done
}

export function flipkartAdapter(): Adapter {
  return {
    store: "flipkart",
    listingUrls(category) {
      const cats = category ? [category] : Object.keys(CATEGORY_QUERIES);
      return cats.flatMap((c) => [1, 2].map((p) => `${listUrl(CATEGORY_QUERIES[c] ?? c, p)}#cat=${c}`));
    },
    async scrapeListing(url): Promise<ScrapedItem[]> {
      const cat = url.split("#cat=")[1] ?? null;
      const html = await fetchHtml(url.split("#")[0]);
      const { items, via } = await runPipeline(html, "flipkart", { embeddedJson: fromInitialState, regex: fromRegex });
      if (process.env.DEBUG) console.log(`[flipkart] ${items.length} items via ${via}`);
      return items.map((i) => ({ ...i, categorySlug: i.categorySlug ?? cat }));
    },
  };
}
