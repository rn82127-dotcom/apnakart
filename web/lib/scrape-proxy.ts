import "server-only";
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Shared helpers for /api/scrape/* — a small fetch proxy that runs in Vercel's Mumbai region (bom1),
 * so the scraper can reach stores that block non-Indian IPs. Every call needs header
 * `x-scrape-secret` equal to env SCRAPE_SECRET; without SCRAPE_SECRET set the routes are disabled.
 */
export const DESKTOP_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

/** Returns an error response when the request is not authorised, otherwise null. */
export function checkScrapeSecret(req: NextRequest): NextResponse | null {
  const expected = process.env.SCRAPE_SECRET;
  if (!expected) return NextResponse.json({ error: "scrape proxy disabled" }, { status: 503 });
  const given = req.headers.get("x-scrape-secret") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  return null;
}

/** Read and validate ?q= and ?page= (page 1–50). */
export function readQuery(req: NextRequest): { q: string; page: number } | NextResponse {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  const page = Number(req.nextUrl.searchParams.get("page") ?? "1");
  if (!q || q.length > 100) return NextResponse.json({ error: "q is required (max 100 chars)" }, { status: 400 });
  if (!Number.isInteger(page) || page < 1 || page > 50) return NextResponse.json({ error: "page must be 1-50" }, { status: 400 });
  return { q, page };
}

/** GET a store page with desktop-browser headers. Throws on network errors/timeouts. */
export async function upstreamGet(url: string, headers: Record<string, string> = {}, timeoutMs = 20_000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      cache: "no-store",
      redirect: "follow",
      headers: {
        "User-Agent": DESKTOP_UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-IN,en;q=0.9",
        ...headers,
      },
    });
    return { status: res.status, body: await res.text(), contentType: res.headers.get("content-type") ?? "" };
  } finally {
    clearTimeout(t);
  }
}

/** Pass the upstream body through (as text) or report the upstream failure as 502. */
export function passThrough(up: { status: number; body: string; contentType: string }, fallbackType = "text/html; charset=utf-8") {
  if (up.status < 200 || up.status >= 300) {
    return NextResponse.json({ error: `upstream HTTP ${up.status}`, snippet: up.body.slice(0, 300) }, { status: 502 });
  }
  return new NextResponse(up.body, {
    status: 200,
    headers: { "Content-Type": up.contentType || fallbackType, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
