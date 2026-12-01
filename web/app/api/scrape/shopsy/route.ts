import { NextResponse, type NextRequest } from "next/server";
import { checkScrapeSecret, passThrough, readQuery, upstreamGet } from "@/lib/scrape-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/scrape/shopsy?q=earrings&page=1   (header x-scrape-secret)
 * Returns the raw Shopsy search HTML; the scraper parses window.__INITIAL_STATE__.
 */
export async function GET(req: NextRequest) {
  const denied = checkScrapeSecret(req);
  if (denied) return denied;
  const query = readQuery(req);
  if (query instanceof NextResponse) return query;
  const url = `https://www.shopsy.in/search?q=${encodeURIComponent(query.q)}&sort=popularity&page=${query.page}`;
  try {
    return passThrough(await upstreamGet(url));
  } catch (e) {
    return NextResponse.json({ error: `fetch failed: ${(e as Error).message}` }, { status: 502 });
  }
}
