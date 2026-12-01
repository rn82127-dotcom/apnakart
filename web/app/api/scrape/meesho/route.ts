import { NextResponse, type NextRequest } from "next/server";
import { checkScrapeSecret, readQuery } from "@/lib/scrape-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/scrape/meesho?q=earrings&page=1   (header x-scrape-secret)
 * Experimental: Meesho's own web search API. Meesho sits behind Akamai bot protection and answered
 * "Access Denied" to non-Indian IPs (30 Nov 2026); this route checks whether Mumbai egress gets through.
 * Meesho has no affiliate program, so its products are for comparison only (no commission).
 */
export async function GET(req: NextRequest) {
  const denied = checkScrapeSecret(req);
  if (denied) return denied;
  const query = readQuery(req);
  if (query instanceof NextResponse) return query;
  const { q, page } = query;
  try {
    const r = await fetch("https://www.meesho.com/api/v1/products/search", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/plain, */*",
        origin: "https://www.meesho.com",
        referer: `https://www.meesho.com/search?q=${encodeURIComponent(q)}`,
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        "accept-language": "en-IN,en;q=0.9",
      },
      body: JSON.stringify({ query: q, type: "text_search", page, offset: (page - 1) * 20, limit: 20, cursor: null, isDevicePhone: false }),
      cache: "no-store",
    });
    const body = await r.text();
    if (r.status === 403 || /Access Denied/i.test(body.slice(0, 500))) {
      return NextResponse.json({ error: "Meesho blocked the request (Akamai Access Denied)" }, { status: 502 });
    }
    return new NextResponse(body, { status: r.status, headers: { "content-type": r.headers.get("content-type") ?? "application/json" } });
  } catch (e) {
    return NextResponse.json({ error: `fetch failed: ${(e as Error).message}` }, { status: 502 });
  }
}
