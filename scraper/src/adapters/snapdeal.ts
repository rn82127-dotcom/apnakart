import { fetchHtml } from "../lib/http.js";
import { parsePrice, runPipeline, type PartialItem } from "../lib/parse.js";
import type { Adapter, ScrapedItem } from "../types.js";

// Snapdeal geo-blocks some non-Indian IPs. Run from an Indian egress (Vercel bom1 cron, or a self-hosted
// runner in India) if GitHub-hosted runners get blocked.
const CATEGORY_QUERIES: Record<string, string> = {
  earbuds: "earbuds",
  "mobile-covers": "mobile cover",
  bags: "sling bag",
  footwear: "sneakers",
  toys: "toys",
};

const listUrl = (q: string) => `https://www.snapdeal.com/search?keyword=${encodeURIComponent(q)}&sort=plrty&q=Price%3A0%2C999%7C`;

function embedded(_html: string): PartialItem[] {
  // TODO: Snapdeal tiles carry data attributes; product pages have JSON-LD. Fill in real paths.
  return [];
}

function regex(html: string): PartialItem[] {
  // TODO: verify against live markup. Tiles look like:
  //   <div class="product-tuple-listing" id="<pogId>" ...> ... <p class="product-title" title="...">
  //   <span class="lfloat product-price" display-price="349">  <span class="lfloat product-desc-price strike">Rs. 999</span>
  const out: PartialItem[] = [];
  for (const m of html.matchAll(/class="[^"]*product-tuple-listing[^"]*"\s+id="(\d+)"([\s\S]*?)(?=class="[^"]*product-tuple-listing|$)/g)) {
    const block = m[2];
    const title = block.match(/class="product-title"[^>]*title="([^"]+)"/)?.[1];
    const href = block.match(/href="(https:\/\/www\.snapdeal\.com\/product\/[^"]+)"/)?.[1];
    const price = parsePrice(block.match(/display-price="(\d+)"/)?.[1]);
    const mrp = parsePrice(block.match(/product-desc-price[^>]*>([^<]+)</)?.[1]);
    const img = block.match(/<img[^>]+(?:src|data-src)="(https:[^"]+)"/)?.[1];
    if (title && href && price) out.push({ storeProductId: m[1], title, url: href, price, mrp, imageUrl: img ?? null });
  }
  return out;
}

export function snapdealAdapter(): Adapter {
  return {
    store: "snapdeal",
    listingUrls(category) {
      const cats = category ? [category] : Object.keys(CATEGORY_QUERIES);
      return cats.filter((c) => CATEGORY_QUERIES[c]).map((c) => `${listUrl(CATEGORY_QUERIES[c])}#cat=${c}`);
    },
    async scrapeListing(url): Promise<ScrapedItem[]> {
      const cat = url.split("#cat=")[1] ?? null;
      const html = await fetchHtml(url.split("#")[0]);
      const { items } = await runPipeline(html, "snapdeal", { embeddedJson: embedded, regex });
      return items.map((i) => ({ ...i, categorySlug: i.categorySlug ?? cat }));
    },
  };
}
