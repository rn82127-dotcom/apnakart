import { NextResponse, type NextRequest } from "next/server";
import { checkScrapeSecret, passThrough, readQuery, upstreamGet } from "@/lib/scrape-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Myntra's own price filter: ₹0 to ₹999. */
const PRICE_RF = "Price:0.0_999.0_0.0 TO 999.0";
const pathFor = (q: string) => q.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "search";

/**
 * GET /api/scrape/myntra?q=earrings&page=1   (header x-scrape-secret)
 *   -> raw Myntra search HTML (the scraper parses window.__myx.searchData)
 * GET /api/scrape/myntra?q=earrings&page=1&format=json
 *   -> Myntra's gateway search JSON (fallback when the HTML has no __myx)
 */
export async function GET(req: NextRequest) {
  const denied = checkScrapeSecret(req);
  if (denied) return denied;
  const query = readQuery(req);
  if (query instanceof NextResponse) return query;
  const { q, page } = query;
  const json = req.nextUrl.searchParams.get("format") === "json";
  const url = json
    ? `https://www.myntra.com/gateway/v2/search/${encodeURIComponent(pathFor(q))}?rawQuery=${encodeURIComponent(q)}&rows=50&o=${(page - 1) * 50}&plaEnabled=false&rf=${encodeURIComponent(PRICE_RF)}`
    : `https://www.myntra.com/${pathFor(q)}?rawQuery=${encodeURIComponent(q)}&p=${page}&rf=${encodeURIComponent(PRICE_RF)}`;
  try {
    const up = await upstreamGet(url, json ? { Accept: "application/json", "x-meta-app": "channel=web", "x-myntraweb": "Yes" } : {});
    if (/<title>\s*Site Maintenance/i.test(up.body)) {
      return NextResponse.json({ error: "Myntra returned its maintenance page (blocked egress)" }, { status: 502 });
    }
    return passThrough(up, json ? "application/json" : undefined);
  } catch (e) {
    return NextResponse.json({ error: `fetch failed: ${(e as Error).message}` }, { status: 502 });
  }
}
