import { NextResponse, type NextRequest } from "next/server";
import { checkScrapeSecret, passThrough, readQuery, upstreamGet } from "@/lib/scrape-proxy";
import { parseSnapdeal, snapdealUrl } from "@/lib/snapdeal-parse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/scrape/snapdeal?q=earrings&page=1[&format=json]
 * Header: x-scrape-secret: <SCRAPE_SECRET>
 * format=html (default): raw Snapdeal HTML for the scraper to parse. format=json: { url, count, items }.
 */
export async function GET(req: NextRequest) {
  const denied = checkScrapeSecret(req);
  if (denied) return denied;
  const query = readQuery(req);
  if (query instanceof NextResponse) return query;

  const url = snapdealUrl(query.q, query.page);
  try {
    const up = await upstreamGet(url, query.page > 1 ? { Referer: snapdealUrl(query.q, 1), "X-Requested-With": "XMLHttpRequest" } : {});
    if (req.nextUrl.searchParams.get("format") !== "json") return passThrough(up);
    if (up.status !== 200) return NextResponse.json({ error: `upstream HTTP ${up.status}` }, { status: 502 });
    const items = parseSnapdeal(up.body);
    return NextResponse.json({ url, count: items.length, items }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: `fetch failed: ${(e as Error).message}` }, { status: 502 });
  }
}
