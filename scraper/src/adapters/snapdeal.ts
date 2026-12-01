import { config } from "../config.js";
import { fetchHtml, fetchViaProxy } from "../lib/http.js";
import { parsePrice, runPipeline, type PartialItem } from "../lib/parse.js";
import type { Adapter, ScrapedItem } from "../types.js";

// Snapdeal returns 403 to non-Indian IPs. With SNAPDEAL_PROXY_URL set (web route /api/scrape/snapdeal on
// Vercel bom1) the HTML is fetched from India; otherwise we try a direct fetch (works only from an Indian egress).
const PAGE_SIZE = 20;
/** Page 1 is the normal search page; later pages use the AJAX fragment endpoint the site itself calls. */
export const snapdealUrl = (q: string, page: number) =>
  page <= 1
    ? `https://www.snapdeal.com/search?keyword=${encodeURIComponent(q)}&sort=plrty&q=Price%3A0%2C999%7C`
    : `https://www.snapdeal.com/acors/json/product/get/search/0/${(page - 1) * PAGE_SIZE}/${PAGE_SIZE}?q=Price%3A0%2C999%7C&sort=plrty&keyword=${encodeURIComponent(q)}&clickSrc=&viewType=List&lang=en&snr=false`;

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();

/**
 * Product tiles:
 *   <div class="... product-tuple-listing ..." id="<pogId>" data-js-pos="0" ...>
 *     <a class="dp-widget-link" href="https://www.snapdeal.com/product/<slug>/<pogId>">
 *     <img class="product-image" src|data-src="https://g.sdlcdn.com/..." title="...">
 *     <p class="product-title" title="...">
 *     <span class="lfloat product-desc-price strike">Rs. 999</span>
 *     <span class="lfloat product-price" display-price="349" data-price="349">Rs. 349</span>
 *     <div class="filled-stars" style="width:84%">  <p class="product-rating-count">(123)</p>
 */
export function parseSnapdealTiles(html: string): PartialItem[] {
  const starts = [...html.matchAll(/<div[^>]*class="[^"]*\bproduct-tuple-listing\b[^"]*"[^>]*>/g)];
  const out: PartialItem[] = [];
  const seen = new Set<string>();
  starts.forEach((m, k) => {
    const tag = m[0];
    const block = html.slice(m.index!, starts[k + 1]?.index ?? Math.min(html.length, m.index! + 20_000));
    const href = block.match(/href="(https:\/\/www\.snapdeal\.com\/product\/[^"]+)"/)?.[1];
    const id =
      tag.match(/\bdata-pid="(\d+)"/)?.[1] ??
      tag.match(/\bid="(\d+)"/)?.[1] ??
      block.match(/\bpogId="(\d+)"/i)?.[1] ??
      href?.match(/\/(\d{6,})(?:[?#]|$)/)?.[1];
    const title =
      block.match(/class="product-title[^"]*"[^>]*title="([^"]+)"/)?.[1] ??
      block.match(/class="product-title[^"]*"[^>]*>([^<]+)</)?.[1];
    const price = parsePrice(block.match(/display-price="([\d.]+)"/)?.[1] ?? block.match(/class="[^"]*product-price[^"]*"[^>]*>([^<]+)</)?.[1]);
    const mrp = parsePrice(block.match(/class="[^"]*product-desc-price[^"]*"[^>]*>([^<]+)</)?.[1]);
    const img = block.match(/<img[^>]+class="[^"]*product-image[^"]*"[^>]*>/)?.[0] ?? block.match(/<img[^>]*>/)?.[0] ?? "";
    const imageUrl = img.match(/\bdata-src="(https:[^"]+)"/)?.[1] ?? img.match(/\bsrc="(https:[^"]+)"/)?.[1] ?? null;
    const stars = block.match(/class="filled-stars"[^>]*style="width:\s*([\d.]+)%/)?.[1];
    const ratingCount = parsePrice(block.match(/class="[^"]*product-rating-count[^"]*"[^>]*>\(?([\d,]+)/)?.[1]);
    if (!id || !href || !title || !price || seen.has(id)) return;
    seen.add(id);
    out.push({
      storeProductId: id,
      title: decode(title),
      url: href.split("#")[0],
      price,
      mrp: mrp && mrp >= price ? mrp : price,
      imageUrl,
      inStock: !/sold-out|out of stock/i.test(block),
      rating: stars ? Math.round((Number(stars) / 20) * 10) / 10 || null : null,
      ratingCount: ratingCount ?? null,
    });
  });
  return out;
}

export function snapdealAdapter(): Adapter {
  return {
    store: "snapdeal",
    searchUrl: snapdealUrl,
    async fetchPage(query, page): Promise<ScrapedItem[]> {
      const html = config.snapdealProxyUrl
        ? await fetchViaProxy(config.snapdealProxyUrl, { q: query, page, format: "html" })
        : await fetchHtml(snapdealUrl(query, page));
      const { items } = await runPipeline(html, "snapdeal", { regex: parseSnapdealTiles });
      return items;
    },
  };
}
