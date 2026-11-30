import type { Store, StoreSlug } from "./types";

export const STORES: Record<StoreSlug, Store> = {
  flipkart: { id: 1, slug: "flipkart", name: "Flipkart", color: "#FFD21F", textColor: "#2874F0", letter: "F" },
  shopsy: { id: 2, slug: "shopsy", name: "Shopsy", color: "#7B2FF7", textColor: "#fff", letter: "S" },
  jiomart: { id: 3, slug: "jiomart", name: "JioMart", color: "#0B5BD3", textColor: "#fff", letter: "J" },
  snapdeal: { id: 4, slug: "snapdeal", name: "Snapdeal", color: "#E40046", textColor: "#fff", letter: "S" },
};
export const STORE_LIST = Object.values(STORES);
export const storeBySlug = (s: string) => STORES[s as StoreSlug];
