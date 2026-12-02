"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminClient, getRefData, getSettings } from "@/lib/admin";
import { PROVIDERS, clearAffiliateCache, isAdmitadLink, type Provider } from "@/lib/affiliate";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const back = (flash: Record<string, string>) => redirect(`/admin/settings?${new URLSearchParams(flash)}`);

export async function saveSettings(fd: FormData) {
  const sb = await adminClient();
  if (!sb) back({ error: "Mock mode: set SUPABASE_SERVICE_ROLE_KEY to save settings." });

  const popular = Number(str(fd, "popular_minutes"));
  const othersHours = Number(str(fd, "others_hours"));
  const maxPages = Number(str(fd, "per_run_max_pages"));
  const popularCats = fd.getAll("popular_categories").map(String).filter((s) => /^[a-z0-9-]+$/.test(s));

  if (!Number.isInteger(popular) || popular < 15 || popular > 720) back({ error: "Popular categories: refresh every 15–720 minutes." });
  if (!Number.isFinite(othersHours) || othersHours < 1 || othersHours > 48) back({ error: "Other categories: refresh every 1–48 hours (6–12 recommended)." });
  if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 200) back({ error: "Scrape page cap must be 1–200 pages per run." });

  const staleHours = Number(str(fd, "stale_hours"));
  const dropWindow = Number(str(fd, "drop_window_hours"));
  const dropMinPct = Number(str(fd, "drop_min_pct"));
  if (!Number.isInteger(staleHours) || staleHours < 12 || staleHours > 336) back({ error: "Hide stale prices after 12–336 hours." });
  if (!Number.isInteger(dropWindow) || dropWindow < 6 || dropWindow > 336) back({ error: "Price drop window must be 6–336 hours." });
  if (!Number.isFinite(dropMinPct) || dropMinPct < 0 || dropMinPct > 90) back({ error: "Minimum drop must be 0–90%." });

  const current = await getSettings();
  const storeLimits: Record<string, number> = {};
  for (const [k, v] of Object.entries(current.scrapeLimits)) {
    if (k === "per_run_max_pages") continue;
    const n = Number(str(fd, `limit_${k}`) || v);
    if (!Number.isInteger(n) || n < 0 || n > 100000) back({ error: `Item cap for ${k} must be 0–100000.` });
    storeLimits[k] = n;
  }

  const now = new Date().toISOString();
  const rows = [
    { key: "refresh_interval_minutes", value: { popular, others: Math.round(othersHours * 60) }, updated_at: now },
    { key: "popular_categories", value: popularCats, updated_at: now },
    {
      key: "auto_approve",
      value: { enabled: fd.get("auto_approve") === "on", rule: "basic", max_price: 999, min_title_length: 16, require_image: true, require_category: true },
      updated_at: now,
    },
    { key: "scrape_limits", value: { ...storeLimits, per_run_max_pages: maxPages }, updated_at: now },
    {
      key: "freshness",
      value: { stale_hours: staleHours, verify_after_hours: Math.min(current.freshness.verifyAfterHours, staleHours), verify_batch: current.freshness.verifyBatch },
      updated_at: now,
    },
    { key: "price_drops", value: { window_hours: dropWindow, min_pct: dropMinPct }, updated_at: now },
  ];
  const { error } = await sb!.from("settings").upsert(rows, { onConflict: "key" });
  if (error) back({ error: `Could not save: ${error.message}` });

  // Affiliate provider per store.
  {
    const { stores } = await getRefData();
    const storesCfg: Record<string, Provider> = {};
    for (const st of stores) {
      const p = str(fd, `aff_${st.slug}`) || "none";
      if (!(PROVIDERS as readonly string[]).includes(p)) back({ error: `${st.name}: unknown affiliate network.` });
      storesCfg[st.slug] = p as Provider;
    }
    const tpl = (k: string, name: string) => {
      const t = str(fd, k);
      if (t && !(/^https:\/\/\S+$/.test(t) && t.includes("{url}"))) back({ error: `${name} template must be an https link containing {url}.` });
      return t;
    };
    const admitadLinks: Record<string, string> = {};
    for (const st of stores) {
      const l = str(fd, `aff_admitad_link_${st.slug}`);
      if (!l) continue;
      if (!isAdmitadLink(l)) back({ error: `${st.name}: Admitad link must be an https link.` });
      admitadLinks[st.slug] = l;
    }
    const value = { stores: storesCfg, inrdeals: { template: tpl("aff_inrdeals_template", "INRDeals") }, admitad: { template: tpl("aff_admitad_template", "Admitad"), links: admitadLinks } };
    const { error: ea } = await sb!.from("settings").upsert({ key: "affiliate", value, updated_at: now }, { onConflict: "key" });
    if (ea) back({ error: `Could not save affiliate settings: ${ea.message}` });
    clearAffiliateCache();
  }

  // Delivery estimates per store (blank fee = unknown, no estimate shown on the product page).
  const { stores } = await getRefData();
  const num = (k: string) => { const t = str(fd, k); return t === "" ? null : Number(t); };
  const del = [];
  for (const st of stores) {
    const fee = num(`del_fee_${st.slug}`);
    const freeAbove = num(`del_free_${st.slug}`);
    if (fee != null && (!Number.isFinite(fee) || fee < 0 || fee > 999)) back({ error: `${st.name}: delivery fee must be 0–999.` });
    if (freeAbove != null && (!Number.isFinite(freeAbove) || freeAbove < 0 || freeAbove > 100000)) back({ error: `${st.name}: free delivery above must be 0–100000.` });
    del.push({ store_id: st.id, fee, free_above: freeAbove, updated_at: now });
  }
  if (del.length) {
    const { error: ed } = await sb!.from("store_delivery_rules").upsert(del, { onConflict: "store_id" });
    if (ed) back({ error: `Could not save delivery rules: ${ed.message}` });
  }
  revalidatePath("/admin", "layout");
  back({ ok: "Settings saved." });
}
