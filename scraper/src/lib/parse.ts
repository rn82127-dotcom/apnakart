/**
 * Common parse pipeline used by every adapter:
 *   1. embedded JSON (window.__INITIAL_STATE__, __NEXT_DATA__, JSON-LD)
 *   2. regex patterns on raw HTML
 *   3. AI fallback (placeholder, not wired)
 * Each step returns partial items; the first step that yields valid items wins.
 */
import type { ScrapedItem, StoreSlug } from "../types.js";

export type PartialItem = Partial<ScrapedItem> & { storeProductId?: string };

export interface ParseStrategy {
  /** Pull embedded JSON objects out of the page (store specific). */
  embeddedJson?: (html: string) => PartialItem[];
  /** Regex fallback (store specific). */
  regex?: (html: string) => PartialItem[];
}

/** Grab the JSON assigned to a global, e.g. `window.__INITIAL_STATE__ = {...};` */
export function extractAssignedJson(html: string, varName: string): unknown | null {
  const i = html.indexOf(varName);
  if (i < 0) return null;
  const start = html.indexOf("{", i);
  if (start < 0) return null;
  // Brace-match to find the end of the object (ignores braces inside strings).
  let depth = 0, inStr = false, esc = false;
  for (let k = start; k < html.length; k++) {
    const ch = html[k];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) {
      return parseLooseJson(html.slice(start, k + 1));
    }
  }
  return null;
}

/** JSON.parse that also accepts serialize-javascript output with bare `undefined` values. */
export function parseLooseJson(text: string): unknown | null {
  try {
    return JSON.parse(text);
  } catch {
    try {
      return JSON.parse(text.replace(/([:\[,])undefined(?=[,}\]])/g, "$1null"));
    } catch {
      return null;
    }
  }
}

/** `<script id="__NEXT_DATA__" type="application/json">…</script>` */
export function extractNextData(html: string): unknown | null {
  const m = html.match(/<script[^>]+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

/** All JSON-LD blocks; Product / ItemList entries are the useful ones. */
export function extractJsonLd(html: string): unknown[] {
  const out: unknown[] = [];
  for (const m of html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      out.push(JSON.parse(m[1].trim()));
    } catch {
      /* ignore broken blocks */
    }
  }
  return out;
}

/** Parse "₹1,299" / "Rs. 499" / 499 → 499 */
export function parsePrice(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const m = v.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : null;
}

/**
 * AI fallback: send a trimmed HTML snippet to an LLM and ask for ScrapedItem JSON.
 * TODO: implement with OPENAI_API_KEY (or similar), cap tokens/cost per run, and log usage to scrape_runs.error.
 */
export async function aiFallback(_html: string, _store: StoreSlug): Promise<PartialItem[]> {
  return [];
}

function isComplete(p: PartialItem): p is PartialItem & { storeProductId: string; title: string; price: number; url: string } {
  return !!p.storeProductId && !!p.title && typeof p.price === "number" && p.price > 0 && !!p.url;
}

export async function runPipeline(html: string, store: StoreSlug, strategy: ParseStrategy): Promise<{ items: ScrapedItem[]; via: string }> {
  const steps: [string, () => PartialItem[] | Promise<PartialItem[]>][] = [
    ["embedded-json", () => strategy.embeddedJson?.(html) ?? []],
    ["regex", () => strategy.regex?.(html) ?? []],
    ["ai", () => aiFallback(html, store)],
  ];
  for (const [via, fn] of steps) {
    let parsed: PartialItem[] = [];
    try {
      parsed = await fn();
    } catch (e) {
      console.warn(`[parse:${store}] ${via} failed:`, (e as Error).message);
    }
    const items = parsed.filter(isComplete).map((p) => ({ inStock: true, ...p, store }) as ScrapedItem);
    if (items.length) return { items, via };
  }
  return { items: [], via: "none" };
}
