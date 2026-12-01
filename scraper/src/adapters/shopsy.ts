import type { Browser } from "playwright";
import { config } from "../config.js";
import { parseFlipkartState } from "../lib/flipkartState.js";
import { fetchViaProxy } from "../lib/http.js";
import { parsePrice, runPipeline, type PartialItem } from "../lib/parse.js";
import type { Adapter, ScrapedItem } from "../types.js";

// Shopsy answered plain fetches from our (non-Indian) sandbox with HTTP 529 ("Site is overloaded").
// SHOPSY_PROXY_URL set → fetch via the web app's /api/scrape/shopsy route (Vercel bom1).
// Otherwise → headless Chromium (Playwright); this also timed out from a non-Indian sandbox.
// No price filter in Shopsy URLs: items over ₹999 are dropped after parsing.
const ORIGIN = "https://www.shopsy.in";
const listUrl = (q: string, page: number) => `${ORIGIN}/search?q=${encodeURIComponent(q)}&sort=popularity&page=${page}`;

// Shopsy shares Flipkart's front-end stack: same window.__INITIAL_STATE__ / productInfo.value cards.
const embedded = (html: string): PartialItem[] => parseFlipkartState(html, ORIGIN);

/** Fallback for rendered markup: product links /<slug>/p/<itm>?pid=<PID> followed by a ₹ price. */
function regex(html: string): PartialItem[] {
  const out: PartialItem[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/href="(\/[^"]+\/p\/[^"?]+\?pid=([A-Z0-9]+)[^"]*)"[^>]*>([\s\S]{0,1500}?)₹([\d,]+)/g)) {
    const title = m[3].match(/<img[^>]+alt="([^"]{8,})"/)?.[1] ?? m[3].match(/title="([^"]{8,})"/)?.[1];
    if (!title || seen.has(m[2])) continue;
    seen.add(m[2]);
    out.push({ storeProductId: m[2], url: ORIGIN + m[1].replace(/&amp;/g, "&"), title: title.replace(/&amp;/g, "&"), price: parsePrice(m[4]) ?? undefined });
  }
  return out;
}

export function shopsyAdapter(): Adapter {
  let browser: Browser | null = null;
  return {
    store: "shopsy",
    searchUrl: listUrl,
    async fetchPage(query, page): Promise<ScrapedItem[]> {
      if (config.shopsyProxyUrl) {
        const html = await fetchViaProxy(config.shopsyProxyUrl, { q: query, page });
        const { items } = await runPipeline(html, "shopsy", { embeddedJson: embedded, regex });
        return items;
      }
      if (!browser) {
        const { chromium } = await import("playwright");
        browser = await chromium.launch({ headless: true });
      }
      const ctx = await browser.newContext({ userAgent: config.userAgent, locale: "en-IN", viewport: { width: 1366, height: 900 }, extraHTTPHeaders: { "Accept-Language": "en-IN,en;q=0.9" } });
      const tab = await ctx.newPage();
      try {
        await tab.goto(listUrl(query, page), { waitUntil: "domcontentloaded", timeout: 45_000 });
        // Expect __INITIAL_STATE__ in the server HTML (as on Flipkart); the pause + scroll helps the regex fallback.
        await tab.waitForTimeout(3000);
        await tab.mouse.wheel(0, 4000);
        await tab.waitForTimeout(1500);
        const html = await tab.content();
        const { items } = await runPipeline(html, "shopsy", { embeddedJson: embedded, regex });
        return items;
      } finally {
        await ctx.close();
      }
    },
    async close() {
      await browser?.close();
      browser = null;
    },
  };
}
