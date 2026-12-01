import { createHash } from "node:crypto";
import { NextResponse, after, type NextRequest } from "next/server";
import { getOfferTarget, logClick } from "@/lib/data";

export const dynamic = "force-dynamic";

/** Affiliate redirect: 302s to the affiliate URL at once and logs the click to Supabase `clicks` in the background. */
export async function GET(req: NextRequest, props: { params: Promise<{ offerId: string }> }) {
  const params = await props.params;
  const target = await getOfferTarget(params.offerId);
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

  const res = NextResponse.redirect(withAffiliate(target.url), 302);
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  res.headers.set("Cache-Control", "no-store");
  return res;
}

/** Cuelinks channel (apanakart.vercel.app). Override with CUELINKS_CID. Amazon is excluded (needs its own Associates tag). */
const CUELINKS_CID = process.env.CUELINKS_CID || "339420";
function withAffiliate(url: string): string {
  try {
    const host = new URL(url).hostname;
    if (/(^|\.)(linksredirect\.com|clnk\.in)$/.test(host) || /amazon\./.test(host)) return url;
    return `https://linksredirect.com/?cid=${CUELINKS_CID}&source=linkkit&url=${encodeURIComponent(url)}`;
  } catch {
    return url;
  }
}
