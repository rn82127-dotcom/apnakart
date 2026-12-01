"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/auth";
import { getServiceClient } from "@/lib/supabase";

const KINDS = ["flat", "percent", "cashback", "bank"] as const;

async function requireAdmin() {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

function refreshPublic() {
  revalidatePath("/admin/coupons");
  revalidatePath("/coupons");
  revalidatePath("/");
  revalidatePath("/product/[slug]", "page");
}

const back = (msg: string, kind: "error" | "ok" = "error", extra = "") =>
  redirect(`/admin/coupons?${kind}=${encodeURIComponent(msg)}${extra}`);

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const optNum = (fd: FormData, k: string) => {
  const v = str(fd, k);
  return v === "" ? null : Number(v);
};

/** Create (no id) or update (id) a coupon. */
export async function saveCoupon(fd: FormData) {
  await requireAdmin();
  const sb = getServiceClient();
  if (!sb) back("Mock mode: set SUPABASE_SERVICE_ROLE_KEY to save coupons.");

  const id = str(fd, "id");
  const keep = id ? `&edit=${encodeURIComponent(id)}` : "";
  const storeId = Number(str(fd, "store_id"));
  const title = str(fd, "title");
  const kind = str(fd, "kind") as (typeof KINDS)[number];
  const value = Number(str(fd, "value"));
  const minOrder = optNum(fd, "min_order") ?? 0;
  const maxDiscount = optNum(fd, "max_discount");
  const validUntil = str(fd, "valid_until");

  if (!Number.isInteger(storeId) || storeId <= 0) back("Pick a store.", "error", keep);
  if (!title) back("Title is required.", "error", keep);
  if (!KINDS.includes(kind)) back("Pick a coupon type.", "error", keep);
  if (!Number.isFinite(value) || value <= 0) back("Value must be a positive number.", "error", keep);
  if ((kind === "percent" || kind === "bank") && value > 100) back("A percentage can't be over 100.", "error", keep);
  if (!Number.isFinite(minOrder) || minOrder < 0) back("Min order must be 0 or more.", "error", keep);
  if (maxDiscount != null && (!Number.isFinite(maxDiscount) || maxDiscount <= 0)) back("Max discount must be a positive number or empty.", "error", keep);
  if (validUntil && !/^\d{4}-\d{2}-\d{2}$/.test(validUntil)) back("Valid-until must be a date.", "error", keep);

  const row: Record<string, unknown> = {
    store_id: storeId,
    code: str(fd, "code").toUpperCase() || null,
    title,
    kind,
    value,
    min_order: minOrder,
    max_discount: maxDiscount,
    bank: str(fd, "bank") || null,
    // End of the chosen day in India.
    valid_until: validUntil ? `${validUntil}T23:59:59+05:30` : null,
    active: fd.get("active") === "on",
  };
  if (fd.get("verified") === "on") row.verified_at = new Date().toISOString();
  else if (fd.get("verified_was") === "1" && fd.get("verified") !== "on") row.verified_at = null;

  const { error } = id ? await sb!.from("coupons").update(row).eq("id", Number(id)) : await sb!.from("coupons").insert(row);
  if (error) back(`Could not save: ${error.message}`, "error", keep);
  refreshPublic();
  back(id ? "Coupon updated." : "Coupon added.", "ok");
}

/** Toggle active on/off. */
export async function toggleCoupon(fd: FormData) {
  await requireAdmin();
  const sb = getServiceClient();
  if (!sb) back("Mock mode: set SUPABASE_SERVICE_ROLE_KEY to change coupons.");
  const id = Number(str(fd, "id"));
  const active = str(fd, "active") === "1";
  const { error } = await sb!.from("coupons").update({ active }).eq("id", id);
  if (error) back(`Could not update: ${error.message}`);
  refreshPublic();
  back(active ? "Coupon activated." : "Coupon deactivated.", "ok");
}

/** Re-verify: stamps verified_at = now (shows the "Verified" badge on the site). */
export async function verifyCoupon(fd: FormData) {
  await requireAdmin();
  const sb = getServiceClient();
  if (!sb) back("Mock mode: set SUPABASE_SERVICE_ROLE_KEY to change coupons.");
  const { error } = await sb!.from("coupons").update({ verified_at: new Date().toISOString() }).eq("id", Number(str(fd, "id")));
  if (error) back(`Could not update: ${error.message}`);
  refreshPublic();
  back("Coupon marked verified.", "ok");
}
