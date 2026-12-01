"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminClient, getSettings } from "@/lib/admin";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const back = (flash: Record<string, string>) => redirect(`/admin/settings?${new URLSearchParams(flash)}`);

export async function saveSettings(fd: FormData) {
  const sb = await adminClient();
  if (!sb) back({ error: "Mock mode: set SUPABASE_SERVICE_ROLE_KEY to save settings." });

  const popular = Number(str(fd, "popular_minutes"));
  const othersHours = Number(str(fd, "others_hours"));
  const maxPages = Number(str(fd, "per_run_max_pages"));
  const minRatingRaw = str(fd, "min_rating");
  const minRating = minRatingRaw === "" ? null : Number(minRatingRaw);
  const popularCats = fd.getAll("popular_categories").map(String).filter((s) => /^[a-z0-9-]+$/.test(s));

  if (!Number.isInteger(popular) || popular < 15 || popular > 720) back({ error: "Popular categories: refresh every 15–720 minutes." });
  if (!Number.isFinite(othersHours) || othersHours < 1 || othersHours > 48) back({ error: "Other categories: refresh every 1–48 hours (6–12 recommended)." });
  if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 200) back({ error: "Scrape page cap must be 1–200 pages per run." });
  if (minRating != null && (!Number.isFinite(minRating) || minRating < 0 || minRating > 5)) back({ error: "Minimum rating must be between 0 and 5." });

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
    { key: "auto_approve", value: { enabled: fd.get("auto_approve") === "on", min_rating: minRating }, updated_at: now },
    { key: "scrape_limits", value: { ...storeLimits, per_run_max_pages: maxPages }, updated_at: now },
  ];
  const { error } = await sb!.from("settings").upsert(rows, { onConflict: "key" });
  if (error) back({ error: `Could not save: ${error.message}` });
  revalidatePath("/admin", "layout");
  back({ ok: "Settings saved." });
}
