import { createHash } from "node:crypto";
import { NextResponse, after, type NextRequest } from "next/server";
import { getOfferTarget, logClick } from "@/lib/data";
import { buildAffiliateUrl, getAffiliateConfig } from "@/lib/affiliate";

export const dynamic = "force-dynamic";

/** Affiliate redirect: 302s to the affiliate URL at once and logs the click to Supabase `clicks` in the background. */
export async function GET(req: NextRequest, props: { params: Promise<{ offerId: string }> }) {
  const params = await props.params;
  const [target, { cfg, storeSlugs }] = await Promise.all([getOfferTarget(params.offerId), getAffiliateConfig()]);
  if (!target) return NextResponse.redirect(new URL("/", req.url), 302);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "";
  const ipHash = ip ? createHash("sha256").update(ip + (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "salt")).digest("hex").slice(0, 32) : null;

  // Redirect first; the click is logged in the background (after() keeps the function alive until it finishes).
  after(() =>
    logClick({
      offerId: params.offerId,
      productId: target.productId,
      storeId: target.storeId,
      referrer: req.headers.get("referer"),
      userAgent: req.headers.get("user-agent")?.slice(0, 300) ?? null,
      ipHash,
    }).catch((e) => console.error("[go] click log failed", e)),
  );

  const out = buildAffiliateUrl(target.url, target.storeId != null ? storeSlugs.get(Number(target.storeId)) : null, cfg);
  const res = NextResponse.redirect(out.url, 302);
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  res.headers.set("Cache-Control", "no-store");
  return res;
}
