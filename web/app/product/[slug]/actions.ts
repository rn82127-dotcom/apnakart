"use server";
import { getServiceClient } from "@/lib/supabase";
import { EMAIL_RE, allowHit } from "@/lib/guard";
import { confirmEmail, emailProvider, sendMail } from "@/lib/email";

export interface AlertInput {
  productId: string;
  targetPrice: number;
  channels: ("push" | "whatsapp" | "email")[];
  email: string | null;
  backInStock: boolean;
  pushSub?: unknown;
  /** Honeypot: must stay empty. */
  website?: string;
}

export type AlertStatus = "active" | "confirm" | "saved";

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://apanakart.vercel.app").replace(/\/$/, "");

/**
 * Saves a price / back-in-stock alert and starts email double opt-in.
 * - Email already confirmed: the alert is live at once ("active").
 * - First alert for this email: we send a confirm email; the alert goes live after the tap ("confirm").
 * - No email provider configured yet: saved, confirm email is sent by the worker once a key exists ("saved").
 * Push and WhatsApp are stored as preferences only; email is the channel that sends today.
 */
export async function createAlert(input: AlertInput): Promise<{ ok: boolean; mock?: boolean; status?: AlertStatus; error?: string }> {
  if (input.website) return { ok: true, status: "active" }; // bot: pretend success, store nothing
  const target = Math.round(Number(input.targetPrice));
  if (!input.productId || !Number.isFinite(target) || target <= 0 || target > 999) return { ok: false, error: "Enter a target price up to ₹999" };
  const channels = (input.channels || []).filter((c) => ["push", "whatsapp", "email"].includes(c));
  const email = (input.email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Enter a valid email" };
  if (!channels.includes("email")) channels.push("email");

  const sb = getServiceClient();
  if (!sb) return { ok: true, mock: true, status: "saved" };
  if (!(await allowHit(sb, "alert", 10))) return { ok: false, error: "Too many alerts from your network. Please try again in an hour." };

  // The target must be below today's best fresh in-stock price, or the alert would fire on the next run.
  // Products with no live price (out of stock or stale) accept any target.
  const { data: live } = await sb.from("product_cards_mv").select("price").eq("id", input.productId).maybeSingle();
  if (live?.price != null && target >= Number(live.price))
    return { ok: false, error: `Pick a target below today's price (₹${Math.round(Number(live.price)).toLocaleString("en-IN")})` };

  // Opt-in record for this email (created once).
  await sb.from("alert_emails").upsert({ email }, { onConflict: "email", ignoreDuplicates: true });
  const { data: sub, error: se } = await sb
    .from("alert_emails")
    .select("email, confirm_token, confirmed_at, unsubscribed_at, confirm_sent_at")
    .eq("email", email)
    .single();
  if (se || !sub) {
    console.error("[alerts] opt-in row", se);
    return { ok: false, error: "Could not save the alert. Please try again." };
  }

  // Someone who unsubscribed and sets a new alert must confirm again.
  let s = sub;
  if (sub.unsubscribed_at) {
    const { data } = await sb
      .from("alert_emails")
      .update({ unsubscribed_at: null, confirmed_at: null, confirm_token: crypto.randomUUID(), confirm_sent_at: null })
      .eq("email", email)
      .select("email, confirm_token, confirmed_at, unsubscribed_at, confirm_sent_at")
      .single();
    if (data) s = data;
  }

  const { error } = await sb.from("alerts").insert({
    product_id: input.productId,
    target_price: target,
    channels,
    email,
    push_sub: null,
    back_in_stock: !!input.backInStock,
    consent_at: new Date().toISOString(),
  });
  if (error) {
    console.error("[alerts] insert", error);
    return { ok: false, error: "Could not save the alert. Please try again." };
  }
  if (s.confirmed_at) return { ok: true, status: "active" };

  // Double opt-in: one confirm email per 10 minutes per address.
  const recent = s.confirm_sent_at && Date.now() - new Date(s.confirm_sent_at).getTime() < 10 * 60 * 1000;
  if (recent) return { ok: true, status: "confirm" };
  const { data: delivery } = await sb.from("alert_deliveries").insert({ email, kind: "confirm" }).select("id").single();
  if (!emailProvider()) return { ok: true, status: "saved" }; // worker sends it once a key is set

  const { data: prod } = await sb.from("products").select("title").eq("id", input.productId).maybeSingle();
  const r = await sendMail({ to: email, ...confirmEmail(SITE, s.confirm_token, prod?.title ?? null, target) });
  const now = new Date().toISOString();
  if (delivery)
    await sb
      .from("alert_deliveries")
      .update(r.ok ? { status: "sent", attempts: 1, provider: r.provider, provider_id: r.id ?? null, sent_at: now } : { status: "failed", attempts: 1, provider: r.provider, last_error: r.error ?? "unknown" })
      .eq("id", delivery.id);
  if (r.ok) await sb.from("alert_emails").update({ confirm_sent_at: now }).eq("email", email);
  else console.error("[alerts] confirm send failed", r.error);
  return { ok: true, status: r.ok ? "confirm" : "saved" };
}
