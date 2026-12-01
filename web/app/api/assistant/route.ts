import { NextResponse, type NextRequest } from "next/server";
import { askAssistant, type AssistantContext } from "@/lib/assistant";

export const dynamic = "force-dynamic";

/** Small per-IP limit so the AI key (when set) can't be drained. */
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > 20;
}

/** POST /api/assistant { q: string, context?: AssistantContext } -> { answer, products, context, more, ai } */
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) return NextResponse.json({ error: "Too many questions. Try again in a minute." }, { status: 429 });
  let body: { q?: unknown; context?: AssistantContext | null };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const q = String(body.q ?? "").trim().slice(0, 300);
  if (!q) return NextResponse.json({ error: "Ask a question first." }, { status: 400 });
  const prev = body.context && Array.isArray(body.context.cats) ? body.context : null;
  try {
    const r = await askAssistant(q, prev);
    return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[assistant]", e);
    return NextResponse.json({ error: "The assistant hit a problem. Please try again." }, { status: 500 });
  }
}
