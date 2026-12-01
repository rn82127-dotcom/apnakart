import { createHash } from "node:crypto";
import { NextResponse, after, type NextRequest } from "next/server";
import { getServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BOT = /bot|crawl|spider|slurp|preview|headless|python|curl|wget|httpclient|axios|node-fetch|lighthouse|monitor/i;

/** POST /api/view {productId}: one product-page view for the 7-day popularity score (bots skipped, deduped in SQL). */
export async function POST(req: NextRequest) {
  const ua = req.headers.get("user-agent") ?? "";
  let productId = "";
  try {
    productId = String(((await req.json()) as { productId?: string }).productId ?? "");
  } catch {
    /* sendBeacon with an empty or bad body */
  }
  if (!UUID.test(productId) || BOT.test(ua)) return new NextResponse(null, { status: 204 });
  const sb = getServiceClient();
  if (sb) {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
    const ipHash = ip ? createHash("sha256").update(ip + (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "salt")).digest("hex").slice(0, 32) : null;
    after(() =>
      Promise.resolve(sb.from("product_views").insert({ product_id: productId, ip_hash: ipHash, user_agent: ua.slice(0, 300) })).then(({ error }) => {
        if (error) console.error("[view]", error.message);
      }),
    );
  }
  return new NextResponse(null, { status: 204 });
}
