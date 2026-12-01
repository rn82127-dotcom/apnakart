import { NextResponse, type NextRequest } from "next/server";
import { checkScrapeSecret, passThrough, readQuery, upstreamGet } from "@/lib/scrape-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ORIGIN = "https://www.jiomart.com";

/** Public storefront credentials embedded in every JioMart page (window.APP_DATA.applicationID / applicationToken). */
function appCredentials(html: string): { id: string; token: string } | null {
  const id = html.match(/"applicationID":"([a-f0-9]{24})"/)?.[1];
  const token = html.match(/"applicationToken":"([^"]{4,64})"/)?.[1];
  return id && token ? { id, token } : null;
}

/**
 * GET /api/scrape/jiomart?q=earrings&page=1   (header x-scrape-secret)
 * JioMart (Fynd) does not server-render search results, so this loads the search page for the storefront
 * credentials and then calls the Fynd catalog API it uses. Returns the API JSON ({ items, page, ... }).
 */
export async function GET(req: NextRequest) {
  const denied = checkScrapeSecret(req);
  if (denied) return denied;
  const query = readQuery(req);
  if (query instanceof NextResponse) return query;
  const searchPage = `${ORIGIN}/search/${encodeURIComponent(query.q)}`;
  try {
    const page = await upstreamGet(searchPage);
    if (page.status !== 200) return passThrough(page);
    const creds = appCredentials(page.body);
    if (!creds) return NextResponse.json({ error: "storefront credentials not found in page" }, { status: 502 });
    const api =
      `${ORIGIN}/api/service/application/catalog/v1.0/products/?q=${encodeURIComponent(query.q)}` +
      `&page_no=${query.page}&page_size=24&page_type=number`;
    const up = await upstreamGet(api, {
      Accept: "application/json, text/plain, */*",
      Authorization: `Bearer ${Buffer.from(`${creds.id}:${creds.token}`).toString("base64")}`,
      Referer: searchPage,
      "x-currency-code": "INR",
      // Fynd rejects catalog calls without a delivery location ("invalid pincode"); default to Mumbai.
      "x-location-detail": JSON.stringify({ pincode: process.env.JIOMART_PINCODE || "400020", country: "India", country_iso_code: "IN", city: "Mumbai" }),
    });
    return passThrough(up, "application/json");
  } catch (e) {
    return NextResponse.json({ error: `fetch failed: ${(e as Error).message}` }, { status: 502 });
  }
}
