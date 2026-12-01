"use server";
import { redirect } from "next/navigation";
import { adminClient, backUrl, refreshPublic, STATUSES, type ProductStatus } from "@/lib/admin";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idsOf = (fd: FormData) => [...new Set(fd.getAll("ids").map(String).filter((x) => UUID.test(x)))];

function done(fd: FormData, flash: { ok?: string; error?: string }): never {
  redirect(backUrl(str(fd, "back"), "/admin/products", flash));
}

async function setStatus(fd: FormData, ids: string[], status: ProductStatus) {
  const sb = await adminClient();
  if (!sb) done(fd, { error: "Mock mode: set SUPABASE_SERVICE_ROLE_KEY to change products." });
  if (!ids.length) done(fd, { error: "Select at least one product." });
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await sb.from("products").update({ status }).in("id", ids.slice(i, i + 200));
    if (error) done(fd, { error: `Could not update: ${error.message}` });
  }
  const refreshErr = await refreshPublic(sb);
  const n = ids.length;
  done(fd, {
    ok: `${n} product${n === 1 ? "" : "s"} ${status}.` + (refreshErr ? ` (${refreshErr})` : " Site updated."),
  });
}

async function remove(fd: FormData, ids: string[]) {
  const sb = await adminClient();
  if (!sb) done(fd, { error: "Mock mode: set SUPABASE_SERVICE_ROLE_KEY to delete products." });
  if (!ids.length) done(fd, { error: "Select at least one product." });
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await sb.from("products").delete().in("id", ids.slice(i, i + 200));
    if (error) done(fd, { error: `Could not delete: ${error.message}` });
  }
  await refreshPublic(sb);
  done(fd, { ok: `${ids.length} product${ids.length === 1 ? "" : "s"} deleted.` });
}

/* single row */
export async function approveOne(fd: FormData) { await setStatus(fd, idsOf(fd), "approved"); }
export async function rejectOne(fd: FormData) { await setStatus(fd, idsOf(fd), "rejected"); }
export async function deleteOne(fd: FormData) { await remove(fd, idsOf(fd)); }

/* bulk (checkboxes with form="bulk") */
export async function bulkApprove(fd: FormData) { await setStatus(fd, idsOf(fd), "approved"); }
export async function bulkReject(fd: FormData) { await setStatus(fd, idsOf(fd), "rejected"); }
export async function bulkDelete(fd: FormData) { await remove(fd, idsOf(fd)); }

/** Inline edit: title, brand, category, image, status. */
export async function updateProduct(fd: FormData) {
  const sb = await adminClient();
  if (!sb) done(fd, { error: "Mock mode: set SUPABASE_SERVICE_ROLE_KEY to edit products." });
  const id = str(fd, "ids");
  const title = str(fd, "title");
  const brand = str(fd, "brand");
  const image = str(fd, "image_url");
  const status = str(fd, "status") as ProductStatus;
  const cat = str(fd, "category_id");
  if (!UUID.test(id)) done(fd, { error: "Unknown product." });
  if (title.length < 3 || title.length > 300) done(fd, { error: "Title must be 3–300 characters." });
  if (!STATUSES.includes(status)) done(fd, { error: "Pick a status." });
  if (image && !/^https:\/\/\S+$/i.test(image) && !image.startsWith("/img/")) done(fd, { error: "Image must be an https:// URL." });
  if (cat && !/^\d+$/.test(cat)) done(fd, { error: "Pick a category." });

  const row = { title, brand: brand || null, image_url: image || null, status, category_id: cat ? Number(cat) : null };
  const { data: before } = await sb.from("products").select("images, title").eq("id", id).maybeSingle();
  const images: string[] = before?.images ?? [];
  // A title changed by hand is locked, so the next crawl does not put the store's title back.
  const locked = before && before.title !== title ? { title_locked: true } : {};
  const patch = image && !images.includes(image) ? { ...row, ...locked, images: [image, ...images] } : { ...row, ...locked };
  const { error } = await sb.from("products").update(patch).eq("id", id);
  if (error) done(fd, { error: `Could not save: ${error.message}` });
  const refreshErr = await refreshPublic(sb);
  fd.set("back", str(fd, "back").replace(/([?&])edit=[^&]*/, "$1"));
  done(fd, { ok: "Product saved." + (refreshErr ? ` (${refreshErr})` : " Site updated.") });
}

/* cross-store matching (migration 0006) */
export async function unlinkMatch(fd: FormData) {
  const sb = await adminClient();
  if (!sb) done(fd, { error: "Mock mode: set SUPABASE_SERVICE_ROLE_KEY to change matches." });
  const id = str(fd, "ids");
  if (!UUID.test(id)) done(fd, { error: "Unknown product." });
  const { data, error } = await sb.rpc("match_unlink", { p_id: id });
  if (error) done(fd, { error: `Could not unlink: ${error.message}` });
  const refreshErr = await refreshPublic(sb);
  const left = Number(data ?? 0);
  done(fd, {
    ok: `Product unlinked and kept out of automatic matching.${left ? ` ${left} products stay in the group.` : " The group was removed."}` +
      (refreshErr ? ` (${refreshErr})` : " Site updated."),
  });
}

export async function unlockMatch(fd: FormData) {
  const sb = await adminClient();
  if (!sb) done(fd, { error: "Mock mode: set SUPABASE_SERVICE_ROLE_KEY to change matches." });
  const id = str(fd, "ids");
  if (!UUID.test(id)) done(fd, { error: "Unknown product." });
  const { data, error } = await sb.rpc("match_unlock", { p_id: id });
  if (error) done(fd, { error: `Could not re-enable matching: ${error.message}` });
  const refreshErr = await refreshPublic(sb);
  done(fd, { ok: (data ? "Matching re-enabled; product matched to a group." : "Matching re-enabled; no match found yet.") + (refreshErr ? ` (${refreshErr})` : "") });
}
