import { NextResponse, type NextRequest } from "next/server";
import { checkScrapeSecret, upstreamGet } from "@/lib/scrape-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ALLOWED = /(^|\.)(flipkart\.com|shopsy\.in|snapdeal\.com|jiomart\.com|croma\.com)$/;

/**
 * GET /api/scrape/page?url=<store product URL>  (header x-scrape-secret)
 * Used by the stale-offer verifier (scraper/src/verify.ts). Returns { status, body } so the caller can tell
 * a real 404 (product gone) from a fetch failure. Only store product hosts are allowed.
 */
export async function GET(req: NextRequest) {
  const denied = checkScrapeSecret(req);
  if (denied) return denied;
  const raw = req.nextUrl.searchParams.get("url") ?? "";
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return NextResponse.json({ error: "bad url" }, { status: 400 });
  }
  if (u.protocol !== "https:" || !ALLOWED.test(u.hostname)) return NextResponse.json({ error: "host not allowed" }, { status: 400 });
  try {
    const up = await upstreamGet(u.toString(), {}, 20_000);
    return NextResponse.json({ status: up.status, body: up.body }, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  } catch (e) {
    return NextResponse.json({ error: `fetch failed: ${(e as Error).message}` }, { status: 502 });
  }
}
