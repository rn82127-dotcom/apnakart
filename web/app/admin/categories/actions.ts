"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminClient, backUrl, refreshPublic } from "@/lib/admin";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function done(flash: { ok?: string; error?: string }, anchor = ""): never {
  redirect(backUrl("/admin/categories", "/admin/categories", flash) + anchor);
}

function fields(fd: FormData) {
  const name = str(fd, "name");
  const searchQuery = str(fd, "search_query");
  const sort = Number(str(fd, "sort") || 0);
  if (name.length < 2 || name.length > 60) done({ error: "Name must be 2–60 characters." });
  if (searchQuery.length > 120) done({ error: "Search query is too long (max 120)." });
  if (!Number.isInteger(sort) || sort < 0 || sort > 999) done({ error: "Sort must be a whole number 0–999." });
  return { name, search_query: searchQuery || null, sort };
}

/** Edit name / search_query / sort / parent. The tree stays two levels: roots and leaves. */
export async function saveCategory(fd: FormData) {
  const sb = await adminClient();
  if (!sb) done({ error: "Mock mode: set SUPABASE_SERVICE_ROLE_KEY to edit categories." });
  const id = Number(str(fd, "id"));
  const parentRaw = str(fd, "parent_id");
  const row: Record<string, unknown> = fields(fd);
  if (fd.has("parent_id")) {
    const parentId = parentRaw ? Number(parentRaw) : null;
    if (parentId === id) done({ error: "A category can't be its own parent." });
    if (parentId != null) {
      const { data: parent } = await sb.from("categories").select("id, parent_id").eq("id", parentId).maybeSingle();
      if (!parent || parent.parent_id != null) done({ error: "Parent must be a root category." });
      const { count } = await sb.from("categories").select("id", { count: "exact", head: true }).eq("parent_id", id);
      if (count) done({ error: "This category has sub-categories, so it must stay a root." });
    }
    row.parent_id = parentId;
  }
  const { error } = await sb.from("categories").update(row).eq("id", id);
  if (error) done({ error: `Could not save: ${error.message}` });
  const note = await refreshPublic(sb);
  done({ ok: `Saved "${row.name}".` + (note ? ` (${note})` : "") }, `#cat-${id}`);
}

export async function addLeaf(fd: FormData) {
  const sb = await adminClient();
  if (!sb) done({ error: "Mock mode: set SUPABASE_SERVICE_ROLE_KEY to edit categories." });
  const parentId = Number(str(fd, "parent_id"));
  const slug = str(fd, "slug").toLowerCase();
  const f = fields(fd);
  if (!SLUG.test(slug) || slug.length > 60) done({ error: "Slug: lowercase letters, numbers and dashes only (e.g. men-sneakers)." });
  const { data: parent } = await sb.from("categories").select("id, parent_id, name").eq("id", parentId).maybeSingle();
  if (!parent || parent.parent_id != null) done({ error: "Pick a root category for the new leaf." });
  const { error } = await sb.from("categories").insert({ ...f, slug, parent_id: parentId });
  if (error) done({ error: error.code === "23505" ? `The slug "${slug}" is already used.` : `Could not add: ${error.message}` });
  revalidateOnly();
  done({ ok: `Added "${f.name}" under ${parent.name}.` }, `#cat-${parentId}`);
}

/** Remove a leaf. Its products move up to the root category so nothing disappears from the site. */
export async function deleteLeaf(fd: FormData) {
  const sb = await adminClient();
  if (!sb) done({ error: "Mock mode: set SUPABASE_SERVICE_ROLE_KEY to edit categories." });
  const id = Number(str(fd, "id"));
  const { data: cat } = await sb.from("categories").select("id, name, parent_id").eq("id", id).maybeSingle();
  if (!cat) done({ error: "Category not found." });
  if (cat.parent_id == null) done({ error: "Root categories can't be removed here." });
  const { error: e1 } = await sb.from("products").update({ category_id: cat.parent_id }).eq("category_id", id);
  if (e1) done({ error: `Could not move products: ${e1.message}` });
  const { error } = await sb.from("categories").delete().eq("id", id);
  if (error) done({ error: `Could not remove: ${error.message}` });
  const note = await refreshPublic(sb);
  done({ ok: `Removed "${cat.name}". Its products moved to the parent category.` + (note ? ` (${note})` : "") }, `#cat-${cat.parent_id}`);
}

function revalidateOnly() {
  // New empty leaf: no product rows change, so only the cached pages need to drop.
  revalidatePath("/", "layout");
}
