import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getOfferTarget, logClick } from "@/lib/data";

export const dynamic = "force-dynamic";

/** Affiliate redirect: logs a click to Supabase `clicks`, then 302s to the affiliate URL. */
export async function GET(req: NextRequest, { params }: { params: { offerId: string } }) {
  const target = await getOfferTarget(params.offerId);
  if (!target) return NextResponse.redirect(new URL("/", req.url), 302);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.ip || "";
  const ipHash = ip ? createHash("sha256").update(ip + (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "salt")).digest("hex").slice(0, 32) : null;

  // Don't let logging failures block the shopper.
  await logClick({
    offerId: params.offerId,
    productId: target.productId,
    storeId: target.storeId,
    referrer: req.headers.get("referer"),
    userAgent: req.headers.get("user-agent")?.slice(0, 300) ?? null,
    ipHash,
  }).catch((e) => console.error("[go] click log failed", e));

  const res = NextResponse.redirect(target.url, 302);
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  res.headers.set("Cache-Control", "no-store");
  return res;
}
