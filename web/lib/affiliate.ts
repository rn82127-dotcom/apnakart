import "server-only";
import { getServiceClient } from "@/lib/supabase";

/** Affiliate networks a store can use. "none" sends the plain store link. */
export const PROVIDERS = ["cuelinks", "inrdeals", "admitad", "none"] as const;
export type Provider = (typeof PROVIDERS)[number];

export interface AffiliateConfig {
  stores: Record<string, Provider>;
  cuelinks: { cid: string };
  inrdeals: { template: string };
  admitad: { template: string };
}

export const AFFILIATE_DEFAULTS: AffiliateConfig = {
  stores: { flipkart: "cuelinks", shopsy: "cuelinks", snapdeal: "cuelinks", jiomart: "cuelinks", myntra: "cuelinks", croma: "cuelinks", amazon: "none" },
  cuelinks: { cid: process.env.CUELINKS_CID || "339420" },
  inrdeals: { template: "" },
  admitad: { template: "" },
};

export function normalizeAffiliate(v: unknown): AffiliateConfig {
  const o = (v && typeof v === "object" ? v : {}) as Partial<AffiliateConfig>;
  const stores: Record<string, Provider> = { ...AFFILIATE_DEFAULTS.stores };
  for (const [k, p] of Object.entries(o.stores ?? {})) if ((PROVIDERS as readonly string[]).includes(String(p))) stores[k] = p as Provider;
  return {
    stores,
    cuelinks: { cid: String(o.cuelinks?.cid || AFFILIATE_DEFAULTS.cuelinks.cid) },
    inrdeals: { template: String(o.inrdeals?.template ?? "") },
    admitad: { template: String(o.admitad?.template ?? "") },
  };
}

let cache: { at: number; cfg: AffiliateConfig; storeSlugs: Map<number, string> } | null = null;
/** Settings row "affiliate" + store id→slug map, cached for 5 minutes per server instance. */
export async function getAffiliateConfig(): Promise<{ cfg: AffiliateConfig; storeSlugs: Map<number, string> }> {
  if (cache && Date.now() - cache.at < 5 * 60 * 1000) return cache;
  const sb = getServiceClient();
  if (!sb) return { cfg: AFFILIATE_DEFAULTS, storeSlugs: new Map() };
  const [{ data: row }, { data: stores }] = await Promise.all([
    sb.from("settings").select("value").eq("key", "affiliate").maybeSingle(),
    sb.from("stores").select("id, slug"),
  ]);
  cache = { at: Date.now(), cfg: normalizeAffiliate(row?.value), storeSlugs: new Map((stores ?? []).map((s) => [Number(s.id), String(s.slug)])) };
  return cache;
}

const NETWORK_HOST = /(^|\.)(linksredirect\.com|clnk\.in|inr\.deals|inrdeals\.com|admitad\.com|ad\.admitad\.com|lenkmio\.com|tjzuh\.com)$/;

/** Builds the outbound link for a store link. Links already pointing at a network, and Amazon, are left alone. */
export function buildAffiliateUrl(url: string, storeSlug: string | null | undefined, cfg: AffiliateConfig): { url: string; provider: Provider } {
  let host = "";
  try { host = new URL(url).hostname; } catch { return { url, provider: "none" }; }
  if (NETWORK_HOST.test(host) || /amazon\./.test(host)) return { url, provider: "none" };
  const provider: Provider = (storeSlug && cfg.stores[storeSlug]) || "cuelinks";
  const enc = encodeURIComponent(url);
  if (provider === "cuelinks") return { url: `https://linksredirect.com/?cid=${encodeURIComponent(cfg.cuelinks.cid)}&source=linkkit&url=${enc}`, provider };
  if (provider === "inrdeals" || provider === "admitad") {
    const tpl = cfg[provider].template.trim();
    // A template is only used when it is a real https link with a {url} slot; otherwise send the plain store link.
    if (/^https:\/\/\S+$/.test(tpl) && tpl.includes("{url}")) return { url: tpl.replace("{url}", enc), provider };
    return { url, provider: "none" };
  }
  return { url, provider: "none" };
}

/** Query parameters that show an affiliate/tracking tag survived the redirect chain. */
export const AFFILIATE_PARAMS = ["affid", "affextparam1", "affextparam2", "aff_id", "affiliate_id", "admitad_uid", "clickid", "click_id", "subid", "sub_id", "tag", "utm_source", "utm_medium", "aff_source", "cuelinks"];

/** Uncached read for the admin pages. */
export async function readAffiliateSettings(): Promise<{ cfg: AffiliateConfig; updatedAt: string | null }> {
  const sb = getServiceClient();
  if (!sb) return { cfg: AFFILIATE_DEFAULTS, updatedAt: null };
  const { data } = await sb.from("settings").select("value, updated_at").eq("key", "affiliate").maybeSingle();
  return { cfg: normalizeAffiliate(data?.value), updatedAt: data?.updated_at ?? null };
}

export function clearAffiliateCache() {
  cache = null;
}
