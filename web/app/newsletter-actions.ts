"use server";
import { getServiceClient } from "@/lib/supabase";
import { EMAIL_RE, allowHit } from "@/lib/guard";

export async function subscribe(emailRaw: string, honeypot: string): Promise<{ ok: boolean; error?: string }> {
  if (honeypot) return { ok: true };
  const email = (emailRaw ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Enter a valid email" };
  const sb = getServiceClient();
  if (!sb) return { ok: true };
  if (!(await allowHit(sb, "newsletter", 5))) return { ok: false, error: "Too many sign-ups from your network. Please try again in an hour." };
  const { error } = await sb.from("subscribers").upsert({ email, consent_at: new Date().toISOString() }, { onConflict: "email", ignoreDuplicates: true });
  if (error) {
    console.error("[newsletter]", error);
    return { ok: false, error: "Could not subscribe. Please try again." };
  }
  return { ok: true };
}
