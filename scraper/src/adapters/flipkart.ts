import { fetchHtml } from "../lib/http.js";
import { parseFlipkartState } from "../lib/flipkartState.js";
import { parsePrice, runPipeline, type PartialItem } from "../lib/parse.js";
import type { Adapter, ScrapedItem } from "../types.js";

/** Listing URLs use popularity sort with a ₹999 price-range filter. Queries come from categories.search_query. */
const ORIGIN = "https://www.flipkart.com";

const listUrl = (q: string, page: number) =>
  `https://www.flipkart.com/search?q=${encodeURIComponent(q)}&p%5B%5D=facets.price_range.from%3DMin&p%5B%5D=facets.price_range.to%3D999&sort=popularity&page=${page}`;

function fromInitialState(html: string): PartialItem[] {
  return parseFlipkartState(html, ORIGIN);
}

/** Fallback when __INITIAL_STATE__ is missing: product links + nearby title/price in rendered markup. */
function fromRegex(html: string): PartialItem[] {
  const out: PartialItem[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/href="(\/[^"]+\/p\/[^"?]+\?pid=([A-Z0-9]+)[^"]*)"[^>]*>([\s\S]{0,1500}?)₹([\d,]+)/g)) {
    if (seen.has(m[2])) continue;
    const block = m[3];
    const title =
      block.match(/title="([^"]{8,})"/)?.[1] ??
      block.match(/<img[^>]+alt="([^"]{8,})"/)?.[1];
    const img = block.match(/<img[^>]+src="(https:\/\/rukminim[^"]+)"/)?.[1] ?? null;
    if (!title) continue;
    seen.add(m[2]);
    out.push({
      storeProductId: m[2],
      url: ORIGIN + m[1].replace(/&amp;/g, "&"),
      price: parsePrice(m[4]) ?? undefined,
      title: title.replace(/&amp;/g, "&").replace(/&quot;/g, '"').trim(),
      imageUrl: img,
    });
  }
  return out;
}

export function flipkartAdapter(): Adapter {
  return {
    store: "flipkart",
    searchUrl: listUrl,
    async fetchPage(query, page): Promise<ScrapedItem[]> {
      const html = await fetchHtml(listUrl(query, page));
      const { items, via } = await runPipeline(html, "flipkart", { embeddedJson: fromInitialState, regex: fromRegex });
      if (process.env.DEBUG) console.log(`[flipkart] ${items.length} items via ${via}`);
      return items;
    },
  };
}
