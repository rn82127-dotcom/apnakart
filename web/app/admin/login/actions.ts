"use server";
import { redirect } from "next/navigation";
import { isAdminEmail } from "@/lib/auth";
import { getAuthClient } from "@/lib/supabase-server";

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  const sb = await getAuthClient();
  if (!sb) redirect("/admin/login?error=" + encodeURIComponent("Supabase is not configured"));
  if (!isAdminEmail(email)) redirect("/admin/login?error=" + encodeURIComponent("This email is not an admin"));
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) redirect("/admin/login?error=" + encodeURIComponent("Wrong email or password"));
  redirect("/admin");
}

export async function signOut() {
  const sb = await getAuthClient();
  if (sb) await sb.auth.signOut();
  redirect("/admin/login");
}
