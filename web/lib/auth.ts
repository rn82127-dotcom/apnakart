import { isSupabaseConfigured } from "./supabase";
import { getAuthClient } from "./supabase-server";
import { devAdminBypass } from "./dev-bypass";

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
  if (devAdminBypass()) return { email: "dev-bypass@localhost", mock: false };
  const sb = await getAuthClient();
  if (!sb) return null;
  const { data } = await sb.auth.getUser();
  const email = data.user?.email ?? null;
  return isAdminEmail(email) ? { email: email!, mock: false } : null;
}
