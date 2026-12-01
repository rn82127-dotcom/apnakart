import { NextResponse, type NextRequest } from "next/server";
import { unsubscribeAlertEmail } from "@/lib/alerts";

export const dynamic = "force-dynamic";

/** RFC 8058 one-click unsubscribe (mail apps POST here from the List-Unsubscribe header). */
export async function POST(req: NextRequest) {
  const t = req.nextUrl.searchParams.get("t") ?? "";
  const r = await unsubscribeAlertEmail(t);
  return new NextResponse(r.ok ? "Unsubscribed" : "Invalid link", { status: r.ok ? 200 : 400, headers: { "Cache-Control": "no-store" } });
}

/** A click on the link in the email body opens the confirm page (GET never unsubscribes by itself). */
export async function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get("t") ?? "";
  return NextResponse.redirect(new URL(`/alerts/unsubscribe?t=${encodeURIComponent(t)}`, req.url), 302);
}
