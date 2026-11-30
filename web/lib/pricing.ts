import type { Coupon } from "./types";

/** Best price after applying the most valuable eligible coupon (cashback and bank offers included). */
export function effectivePrice(price: number, coupons: Coupon[]) {
  let best: { price: number; coupon: Coupon | null } = { price, coupon: null };
  for (const c of coupons) {
    if (price < c.minOrder) continue;
    let off = c.kind === "percent" || c.kind === "bank" ? (price * c.value) / 100 : c.value;
    if (c.maxDiscount != null) off = Math.min(off, c.maxDiscount);
    const p = Math.max(0, Math.round(price - off));
    if (p < best.price) best = { price: p, coupon: c };
  }
  return best;
}
