"use server";
import { getServiceClient } from "@/lib/supabase";
import { EMAIL_RE, allowHit } from "@/lib/guard";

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

/**
 * Saves a price / back-in-stock alert. Sending is not live yet (no worker), so the UI tells the user
 * "We'll email you when alerts go live". Email is required, because email is the first channel we will send on.
 */
export async function createAlert(input: AlertInput): Promise<{ ok: boolean; mock?: boolean; error?: string }> {
  if (input.website) return { ok: true }; // bot: pretend success, store nothing
  const target = Math.round(Number(input.targetPrice));
  if (!input.productId || !Number.isFinite(target) || target <= 0 || target > 999) return { ok: false, error: "Enter a target price up to ₹999" };
  const channels = (input.channels || []).filter((c) => ["push", "whatsapp", "email"].includes(c));
  const email = (input.email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Enter a valid email" };
  if (!channels.includes("email")) channels.push("email");

  const sb = getServiceClient();
  if (!sb) return { ok: true, mock: true };
  if (!(await allowHit(sb, "alert", 10))) return { ok: false, error: "Too many alerts from your network. Please try again in an hour." };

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
  return { ok: true };
}
