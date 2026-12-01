import "server-only";
import { getServiceClient } from "@/lib/supabase";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Confirms an email from the double opt-in link. Returns the email (masked) or null for a bad/expired token. */
export async function confirmAlertEmail(token: string): Promise<{ ok: boolean; email?: string; already?: boolean }> {
  if (!UUID.test(token)) return { ok: false };
  const sb = getServiceClient();
  if (!sb) return { ok: false };
  const { data } = await sb.from("alert_emails").select("email, confirmed_at, unsubscribed_at").eq("confirm_token", token).maybeSingle();
  if (!data) return { ok: false };
  if (data.confirmed_at && !data.unsubscribed_at) return { ok: true, email: mask(data.email), already: true };
  const { error } = await sb.from("alert_emails").update({ confirmed_at: new Date().toISOString(), unsubscribed_at: null }).eq("confirm_token", token);
  if (error) return { ok: false };
  return { ok: true, email: mask(data.email) };
}

/** One-click unsubscribe: stops every alert for this email. Safe to call twice. */
export async function unsubscribeAlertEmail(token: string): Promise<{ ok: boolean; email?: string }> {
  if (!UUID.test(token)) return { ok: false };
  const sb = getServiceClient();
  if (!sb) return { ok: false };
  const { data } = await sb.from("alert_emails").select("email").eq("unsubscribe_token", token).maybeSingle();
  if (!data) return { ok: false };
  await sb.from("alert_emails").update({ unsubscribed_at: new Date().toISOString() }).eq("unsubscribe_token", token);
  await sb.from("alerts").update({ active: false }).eq("email", data.email).eq("active", true);
  return { ok: true, email: mask(data.email) };
}

export function mask(email: string): string {
  const [u, d] = email.split("@");
  return `${u.slice(0, 1)}***@${d}`;
}
