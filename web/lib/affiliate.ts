import "server-only";
import { getServiceClient } from "@/lib/supabase";

/** Affiliate networks a store can use. "none" sends the plain store link. */
export const PROVIDERS = ["inrdeals", "admitad", "none"] as const;
export type Provider = (typeof PROVIDERS)[number];

export interface AffiliateConfig {
  stores: Record<string, Provider>;
  inrdeals: { template: string };
  /** links: per-store Admitad deeplink (each Admitad programme has its own /g/<id>/ link). */
  admitad: { template: string; links: Record<string, string> };
}

export const AFFILIATE_DEFAULTS: AffiliateConfig = {
  stores: { flipkart: "none", shopsy: "none", snapdeal: "none", jiomart: "inrdeals", myntra: "inrdeals", ajio: "inrdeals", croma: "none", amazon: "none" },
  inrdeals: { template: "" },
  admitad: { template: "", links: {} },
};

/** Accepts an Admitad link as a full template with {url} or a bare https deeplink base (…/g/<id>/). */
export function isAdmitadLink(v: string): boolean {
  return /^https:\/\/\S+$/.test(v);
}
function normalizeLinks(v: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (v && typeof v === "object") for (const [k, t] of Object.entries(v as Record<string, unknown>)) { const x = String(t ?? "").trim(); if (x && isAdmitadLink(x)) out[k] = x; }
  return out;
}
/** Puts the encoded store link into an Admitad link: {url} slot, an existing ulp=, or a new ulp= parameter. */
export function fillAdmitad(link: string, enc: string): string {
  if (link.includes("{url}")) return link.replace("{url}", enc);
  if (/[?&]ulp=/.test(link)) return link.replace(/([?&]ulp=)[^&]*/, `$1${enc}`);
  return link + (link.includes("?") ? "&" : "?") + "ulp=" + enc;
}

export function normalizeAffiliate(v: unknown): AffiliateConfig {
  const o = (v && typeof v === "object" ? v : {}) as Partial<AffiliateConfig>;
  const stores: Record<string, Provider> = { ...AFFILIATE_DEFAULTS.stores };
  for (const [k, p] of Object.entries(o.stores ?? {})) if ((PROVIDERS as readonly string[]).includes(String(p))) stores[k] = p as Provider;
  return {
    stores,
    inrdeals: { template: String(o.inrdeals?.template ?? "") },
    admitad: { template: String(o.admitad?.template ?? ""), links: normalizeLinks(o.admitad?.links) },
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

/** INRDeals publisher inventory ("sanjeeb pradhan X Website") and the campaign id of each store.
 *  Access checked 1 Dec 2026: JioMart, Myntra, Ajio granted; Flipkart needs approval; Snapdeal paused; Shopsy/Croma not on INRDeals. */
export const INRDEALS_INVENTORY = process.env.INRDEALS_INVENTORY || "Ag0UBR";
export const INRDEALS_CAMPAIGNS: Record<string, string> = { jiomart: "Zc4YCr", myntra: "cXLVcq", ajio: "TCIa8W", flipkart: "qmVTBs", snapdeal: "WDJBNx" };

const NETWORK_HOST = /(^|\.)(linkinr\.com|inr\.deals|inrdeals\.com|admitad\.com|ad\.admitad\.com|lenkmio\.com|tjzuh\.com)$/;

/** Builds the outbound link for a store link. Links already pointing at a network, and Amazon, are left alone. */
export function buildAffiliateUrl(url: string, storeSlug: string | null | undefined, cfg: AffiliateConfig): { url: string; provider: Provider } {
  let host = "";
  try { host = new URL(url).hostname; } catch { return { url, provider: "none" }; }
  if (NETWORK_HOST.test(host) || /amazon\./.test(host)) return { url, provider: "none" };
  const provider: Provider = (storeSlug && cfg.stores[storeSlug]) || "none";
  const enc = encodeURIComponent(url);
  if (provider === "admitad" && storeSlug && cfg.admitad.links[storeSlug]) return { url: fillAdmitad(cfg.admitad.links[storeSlug], enc), provider };
  if (provider === "inrdeals" || provider === "admitad") {
    const tpl = cfg[provider].template.trim();
    // A template is only used when it is a real https link with a {url} slot; otherwise send the plain store link.
    if (/^https:\/\/\S+$/.test(tpl) && tpl.includes("{url}")) return { url: tpl.replace("{url}", enc), provider };
    const camp = provider === "inrdeals" && storeSlug ? INRDEALS_CAMPAIGNS[storeSlug] : undefined;
    if (camp) return { url: `https://linkinr.com/?campaign_id=${camp}&inventory_id=${encodeURIComponent(INRDEALS_INVENTORY)}&url=${enc}`, provider };
    return { url, provider: "none" };
  }
  return { url, provider: "none" };
}

/** Query parameters that show an affiliate/tracking tag survived the redirect chain. */
export const AFFILIATE_PARAMS = ["affid", "affextparam1", "affextparam2", "aff_id", "affiliate_id", "admitad_uid", "clickid", "click_id", "subid", "sub_id", "tag", "utm_source", "utm_medium", "aff_source"];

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
