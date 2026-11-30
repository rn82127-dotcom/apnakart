import type { Browser } from "playwright";
import { config } from "../config.js";
import { extractAssignedJson, runPipeline, type PartialItem } from "../lib/parse.js";
import type { Adapter, ScrapedItem } from "../types.js";

// Shopsy is a client-rendered app, so we load pages in headless Chromium (Playwright).
const CATEGORY_QUERIES: Record<string, string> = {
  jewellery: "earrings",
  fashion: "kurti",
  "mobile-covers": "mobile cover",
  watches: "watch",
  bags: "sling bag",
};

const listUrl = (q: string) => `https://www.shopsy.in/search?q=${encodeURIComponent(q)}&sort=price_asc`;

function embedded(html: string): PartialItem[] {
  const state = extractAssignedJson(html, "window.__INITIAL_STATE__");
  void state;
  // TODO: real path (Shopsy shares Flipkart's front-end stack; product cards sit under a similar widget tree).
  return [];
}

function regex(_html: string): PartialItem[] {
  // TODO: real selectors for rendered product tiles.
  return [];
}

export function shopsyAdapter(): Adapter {
  let browser: Browser | null = null;
  return {
    store: "shopsy",
    listingUrls(category) {
      const cats = category ? [category] : Object.keys(CATEGORY_QUERIES);
      return cats.filter((c) => CATEGORY_QUERIES[c]).map((c) => `${listUrl(CATEGORY_QUERIES[c])}#cat=${c}`);
    },
    async scrapeListing(url): Promise<ScrapedItem[]> {
      const cat = url.split("#cat=")[1] ?? null;
      if (!browser) {
        const { chromium } = await import("playwright");
        browser = await chromium.launch({ headless: true });
      }
      const ctx = await browser.newContext({ userAgent: config.userAgent, locale: "en-IN", viewport: { width: 412, height: 915 } });
      const page = await ctx.newPage();
      try {
        await page.goto(url.split("#")[0], { waitUntil: "domcontentloaded", timeout: 45_000 });
        // TODO: wait for the real product grid selector instead of a fixed pause; scroll to trigger lazy loading.
        await page.waitForTimeout(3000);
        await page.mouse.wheel(0, 4000);
        await page.waitForTimeout(1500);
        const html = await page.content();
        const { items } = await runPipeline(html, "shopsy", { embeddedJson: embedded, regex });
        return items.map((i) => ({ ...i, categorySlug: i.categorySlug ?? cat }));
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
