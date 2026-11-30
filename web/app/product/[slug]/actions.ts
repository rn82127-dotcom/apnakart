"use server";
import { getServiceClient } from "@/lib/supabase";

export interface AlertInput {
  productId: string;
  targetPrice: number;
  channels: ("push" | "whatsapp" | "email")[];
  email: string | null;
  backInStock: boolean;
  pushSub?: unknown;
}

/** Saves a price / back-in-stock alert. Writes go through the service role (RLS blocks public writes). */
export async function createAlert(input: AlertInput): Promise<{ ok: boolean; mock?: boolean; error?: string }> {
  const target = Math.round(Number(input.targetPrice));
  if (!input.productId || !Number.isFinite(target) || target <= 0 || target > 999) return { ok: false, error: "Enter a target price up to ₹999" };
  const channels = (input.channels || []).filter((c) => ["push", "whatsapp", "email"].includes(c));
  if (!channels.length) return { ok: false, error: "Pick at least one channel" };
  if (channels.includes("email") && !/^\S+@\S+\.\S+$/.test(input.email ?? "")) return { ok: false, error: "Enter a valid email" };

  const sb = getServiceClient();
  if (!sb) return { ok: true, mock: true };

  const { error } = await sb.from("alerts").insert({
    product_id: input.productId,
    target_price: target,
    channels,
    email: input.email,
    push_sub: input.pushSub ?? null,
    back_in_stock: !!input.backInStock,
  });
  if (error) {
    console.error("[alerts] insert", error);
    return { ok: false, error: "Could not save the alert. Please try again." };
  }
  return { ok: true };
}
