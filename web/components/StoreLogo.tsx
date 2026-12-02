/* eslint-disable @next/next/no-img-element */
import { StoreBadge } from "./StoreBadge";
import { STORES } from "@/lib/stores";
import type { StoreSlug } from "@/lib/types";

/** Store app icons from Wikimedia Commons; stores without one fall back to the lettered badge. */
const ICON: Partial<Record<StoreSlug, string>> = {
  flipkart: "/img/stores/flipkart-icon.webp",
  snapdeal: "/img/stores/snapdeal-icon.webp",
  myntra: "/img/stores/myntra-icon.webp",
  jiomart: "/img/stores/jiomart-icon.webp",
  shopsy: "/img/stores/shopsy-icon.webp",
  croma: "/img/stores/croma-icon.webp",
};

export function StoreLogo({ store, size = 18, className = "slogo" }: { store: StoreSlug; size?: number; className?: string }) {
  const src = ICON[store];
  if (!src) return <StoreBadge store={store} className={className} size={size} />;
  return <img className={className} src={src} alt={STORES[store]?.name ?? store} width={size} height={size} loading="lazy" />;
}
