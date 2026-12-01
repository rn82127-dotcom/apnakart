import { config } from "../config.js";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Random delay between requests so we stay polite (2.5–6 s by default). */
export const politeDelay = () => sleep(config.delayMin + Math.random() * (config.delayMax - config.delayMin));

/** GET with browser-like headers, timeout and simple exponential backoff on 429/5xx. */
export async function fetchHtml(url: string, { retries = 2, timeoutMs = 20_000 } = {}): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: ctrl.signal,
        headers: {
          "User-Agent": config.userAgent,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-IN,en;q=0.9",
        },
      });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) throw new Error(`HTTP ${res.status} (not retried)`);
      return await res.text();
    } catch (e) {
      lastErr = e;
      if (String(e).includes("not retried")) break;
      await sleep(2 ** attempt * 3000);
    } finally {
      clearTimeout(t);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

/**
 * GET through the ApnaKart scrape proxy (Next.js route on Vercel bom1). Auth via x-scrape-secret.
 * `params` become query-string parameters; the route builds the store URL itself.
 */
export async function fetchViaProxy(proxyUrl: string, params: Record<string, string | number>, { timeoutMs = 30_000 } = {}): Promise<string> {
  if (!config.scrapeSecret) throw new Error("SCRAPE_SECRET is required to use the scrape proxy");
  const u = new URL(proxyUrl);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(u, { signal: ctrl.signal, headers: { "x-scrape-secret": config.scrapeSecret } });
    const body = await res.text();
    if (!res.ok) throw new Error(`proxy HTTP ${res.status}: ${body.slice(0, 200)}`);
    return body;
  } finally {
    clearTimeout(t);
  }
}
