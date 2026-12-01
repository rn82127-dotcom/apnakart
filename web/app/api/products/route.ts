import { NextResponse, type NextRequest } from "next/server";
import { getCardsByIds, queryProducts } from "@/lib/data";
import { parseFilters } from "@/lib/listing";

export const dynamic = "force-dynamic";

/**
 * GET /api/products?max=&store=&cat=&scope=&disc=&rate=&drop=1&coupon=1&q=&sort=&page=&size=
 *   -> one page of the listing ({ items, total, page, pageSize, hasMore }), filters applied in Supabase.
 * GET /api/products?ids=a,b,c -> cards for those product ids (wishlist).
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const ids = sp.get("ids");
  const body = ids != null ? { items: await getCardsByIds(ids.split(",")) } : await queryProducts(parseFilters(sp));
  return NextResponse.json(body, {
    headers: { "Cache-Control": ids != null ? "no-store" : "public, s-maxage=120, stale-while-revalidate=600" },
  });
}
