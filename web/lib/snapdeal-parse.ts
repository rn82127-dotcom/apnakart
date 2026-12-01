/**
 * Snapdeal listing parser (keep in sync with scraper/src/adapters/snapdeal.ts).
 * Tiles: <div class="... product-tuple-listing ..." id="<pogId>"> with product-title, product-price[display-price],
 * product-desc-price (MRP) and product-image (src or data-src).
 */
export interface SnapdealItem {
  storeProductId: string;
  title: string;
  url: string;
  price: number;
  mrp: number | null;
  imageUrl: string | null;
}

const num = (v: string | undefined) => {
  const m = v?.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : null;
};
const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();

export function snapdealUrl(q: string, page: number) {
  return page <= 1
    ? `https://www.snapdeal.com/search?keyword=${encodeURIComponent(q)}&sort=plrty&q=Price%3A0%2C999%7C`
    : `https://www.snapdeal.com/acors/json/product/get/search/0/${(page - 1) * 20}/20?q=Price%3A0%2C999%7C&sort=plrty&keyword=${encodeURIComponent(q)}&clickSrc=&viewType=List&lang=en&snr=false`;
}

export function parseSnapdeal(html: string): SnapdealItem[] {
  const starts = Array.from(html.matchAll(/<div[^>]*class="[^"]*\bproduct-tuple-listing\b[^"]*"[^>]*>/g));
  const out: SnapdealItem[] = [];
  const seen = new Set<string>();
  starts.forEach((m, k) => {
    const block = html.slice(m.index!, starts[k + 1]?.index ?? Math.min(html.length, m.index! + 20_000));
    const href = block.match(/href="(https:\/\/www\.snapdeal\.com\/product\/[^"]+)"/)?.[1];
    const id =
      m[0].match(/\bdata-pid="(\d+)"/)?.[1] ?? m[0].match(/\bid="(\d+)"/)?.[1] ?? href?.match(/\/(\d{6,})(?:[?#]|$)/)?.[1];
    const title =
      block.match(/class="product-title[^"]*"[^>]*title="([^"]+)"/)?.[1] ?? block.match(/class="product-title[^"]*"[^>]*>([^<]+)</)?.[1];
    const price = num(block.match(/display-price="([\d.]+)"/)?.[1] ?? block.match(/class="[^"]*product-price[^"]*"[^>]*>([^<]+)</)?.[1]);
    const mrp = num(block.match(/class="[^"]*product-desc-price[^"]*"[^>]*>([^<]+)</)?.[1]);
    const img = block.match(/<img[^>]+class="[^"]*product-image[^"]*"[^>]*>/)?.[0] ?? "";
    const imageUrl = img.match(/\bdata-src="(https:[^"]+)"/)?.[1] ?? img.match(/\bsrc="(https:[^"]+)"/)?.[1] ?? null;
    if (!id || !href || !title || !price || seen.has(id)) return;
    seen.add(id);
    out.push({ storeProductId: id, title: decode(title), url: href.split("#")[0], price, mrp: mrp && mrp >= price ? mrp : price, imageUrl });
  });
  return out;
}
