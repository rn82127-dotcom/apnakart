import "server-only";
import { headers } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";

export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[a-z]{2,24}$/i;

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
}

/** True when allowed. Fails open if the limiter itself errors, so a DB hiccup never blocks real users. */
export async function allowHit(sb: SupabaseClient, action: string, max: number): Promise<boolean> {
  const { data, error } = await sb.rpc("rate_limit_hit", { p_ip: await clientIp(), p_action: action, p_max: max });
  if (error) {
    console.error("[rate-limit]", error);
    return true;
  }
  return data !== false;
}
