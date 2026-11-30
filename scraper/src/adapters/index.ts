import type { Adapter, StoreSlug } from "../types.js";
import { flipkartAdapter } from "./flipkart.js";
import { jiomartAdapter } from "./jiomart.js";
import { shopsyAdapter } from "./shopsy.js";
import { snapdealAdapter } from "./snapdeal.js";

export const ADAPTERS: Record<StoreSlug, () => Adapter> = {
  flipkart: flipkartAdapter,
  shopsy: shopsyAdapter,
  jiomart: jiomartAdapter,
  snapdeal: snapdealAdapter,
};
