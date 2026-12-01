"use server";
import { redirect } from "next/navigation";
import { adminClient } from "@/lib/admin";
import { runAffiliateCheck } from "@/lib/affiliate-check";

export async function checkAffiliateLinks() {
  const sb = await adminClient();
  if (!sb) redirect("/admin/affiliate?error=" + encodeURIComponent("Mock mode: set SUPABASE_SERVICE_ROLE_KEY to run the check."));
  const res = await runAffiliateCheck();
  const bad = res.filter((r) => !r.ok).length;
  redirect("/admin/affiliate?ok=" + encodeURIComponent(`Checked ${res.length} stores: ${res.length - bad} OK, ${bad} flagged.`));
}
