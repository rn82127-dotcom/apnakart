import "server-only";
import { getServiceClient } from "@/lib/supabase";
import { AFFILIATE_PARAMS, buildAffiliateUrl, readAffiliateSettings } from "@/lib/affiliate";

export interface AffiliateCheck {
  storeId: number;
  storeSlug: string;
  storeName: string;
  provider: string;
  startUrl: string | null;
  finalUrl: string | null;
  hops: string[];
  ok: boolean;
  reason: string;
  checkedAt: string;
}

const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

/** Follows redirects by hand (max 10 hops) so we can see each host on the way. */
async function follow(url: string): Promise<{ hops: string[]; final: string; error?: string }> {
  const hops: string[] = [];
  let cur = url;
  for (let i = 0; i < 10; i++) {
    hops.push(cur);
    let res: Response;
    try {
      res = await fetch(cur, { redirect: "manual", headers: { "User-Agent": UA, Accept: "text/html" }, signal: AbortSignal.timeout(9000), cache: "no-store" });
    } catch (e) {
      return { hops, final: cur, error: (e as Error).message.slice(0, 120) };
    }
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      cur = new URL(loc, cur).toString();
      continue;
    }
    // Some networks redirect with a meta refresh or JS; read a small part of the page for a meta refresh.
    if (res.status === 200 && !/flipkart|shopsy|snapdeal|jiomart|myntra|croma/.test(new URL(cur).hostname)) {
      const html = (await res.text().catch(() => "")).slice(0, 20000);
      const m = html.match(/http-equiv=["']?refresh["']?[^>]*url=([^"'>\s]+)/i) || html.match(/window\.location(?:\.href)?\s*=\s*["']([^"']+)["']/i);
      if (m) { cur = new URL(m[1].replace(/&amp;/g, "&"), cur).toString(); continue; }
    }
    return { hops, final: cur };
  }
  return { hops, final: cur, error: "too many redirects" };
}

function hasAffiliateParams(u: string): boolean {
  try {
    const q = new URL(u).searchParams;
    for (const k of q.keys()) if (AFFILIATE_PARAMS.includes(k.toLowerCase())) return true;
    return false;
  } catch {
    return false;
  }
}

/** Checks one recent in-stock offer per store: builds the /go link, follows it, flags a landing with no affiliate parameters. */
export async function runAffiliateCheck(): Promise<AffiliateCheck[]> {
  const sb = getServiceClient();
  if (!sb) return [];
  const [{ cfg }, { data: stores }] = await Promise.all([readAffiliateSettings(), sb.from("stores").select("id, slug, name").order("id")]);
  const out: AffiliateCheck[] = [];
  await Promise.all(
    (stores ?? []).map(async (st) => {
      const { data: offer } = await sb
        .from("offers")
        .select("id, url")
        .eq("store_id", st.id)
        .eq("in_stock", true)
        .order("last_checked_at", { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle();
      const base = { storeId: Number(st.id), storeSlug: String(st.slug), storeName: String(st.name), checkedAt: new Date().toISOString() };
      if (!offer) {
        out.push({ ...base, provider: cfg.stores[st.slug] ?? "cuelinks", startUrl: null, finalUrl: null, hops: [], ok: false, reason: "No in-stock offer to test" });
        return;
      }
      const built = buildAffiliateUrl(offer.url, st.slug, cfg);
      if (built.provider === "none") {
        out.push({ ...base, provider: cfg.stores[st.slug] ?? "none", startUrl: built.url, finalUrl: built.url, hops: [built.url], ok: false, reason: "No affiliate network set (plain store link)" });
        return;
      }
      const f = await follow(built.url);
      const finalHost = (() => { try { return new URL(f.final).hostname; } catch { return ""; } })();
      const onStore = finalHost.includes(String(st.slug)) || (st.slug === "jiomart" && finalHost.includes("jiomart"));
      const tagged = hasAffiliateParams(f.final);
      let ok = false, reason = "";
      if (f.error && !onStore) reason = `Could not follow: ${f.error}`;
      else if (!onStore) reason = `Ended on ${finalHost || "unknown"}, not the store`;
      else if (!tagged) reason = "Lands on the store without affiliate parameters";
      else { ok = true; reason = "Affiliate parameters present"; }
      out.push({ ...base, provider: built.provider, startUrl: built.url, finalUrl: f.final, hops: f.hops, ok, reason });
    }),
  );
  out.sort((a, b) => a.storeId - b.storeId);
  await sb.from("affiliate_checks").insert(
    out.map((c) => ({ store_id: c.storeId, provider: c.provider, start_url: c.startUrl, final_url: c.finalUrl, hops: c.hops, ok: c.ok, reason: c.reason, checked_at: c.checkedAt })),
  );
  return out;
}

/** Latest check per store. */
export async function latestAffiliateChecks(): Promise<AffiliateCheck[]> {
  const sb = getServiceClient();
  if (!sb) return [];
  const [{ data: stores }, { data: rows }] = await Promise.all([
    sb.from("stores").select("id, slug, name").order("id"),
    sb.from("affiliate_checks").select("store_id, provider, start_url, final_url, hops, ok, reason, checked_at").order("checked_at", { ascending: false }).limit(200),
  ]);
  const seen = new Set<number>();
  const by = new Map((stores ?? []).map((s) => [Number(s.id), s]));
  const out: AffiliateCheck[] = [];
  for (const r of rows ?? []) {
    const id = Number(r.store_id);
    if (seen.has(id) || !by.has(id)) continue;
    seen.add(id);
    const st = by.get(id)!;
    out.push({ storeId: id, storeSlug: st.slug, storeName: st.name, provider: r.provider, startUrl: r.start_url, finalUrl: r.final_url, hops: r.hops ?? [], ok: r.ok, reason: r.reason ?? "", checkedAt: r.checked_at });
  }
  return out.sort((a, b) => a.storeId - b.storeId);
}
