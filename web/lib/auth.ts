import { isSupabaseConfigured } from "./supabase";
import { getAuthClient } from "./supabase-server";

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export const isAdminEmail = (email?: string | null) => !!email && adminEmails().includes(email.toLowerCase());

/** Mock mode (no Supabase env) lets you open /admin locally in `next dev` only. */
export const mockAdminAllowed = !isSupabaseConfigured && process.env.NODE_ENV !== "production";

export async function getAdmin(): Promise<{ email: string; mock: boolean } | null> {
  if (mockAdminAllowed) return { email: "admin@localhost", mock: true };
  const sb = getAuthClient();
  if (!sb) return null;
  const { data } = await sb.auth.getUser();
  const email = data.user?.email ?? null;
  return isAdminEmail(email) ? { email: email!, mock: false } : null;
}
