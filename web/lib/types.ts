export type StoreSlug = "flipkart" | "shopsy" | "jiomart" | "snapdeal" | "myntra" | "croma";

export interface Store {
  id: number;
  slug: StoreSlug;
  name: string;
  color: string;
  textColor: string;
  letter: string;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  image: string;
  /** null for root categories. */
  parentId: number | null;
}

/** Flattened product used by cards and listings (best in-stock offer). */
export interface ProductCard {
  id: string;
  slug: string;
  title: string;
  brand: string | null;
  image: string;
  categorySlug: string;
  categoryName: string;
  /** Top-level category (equals categorySlug when the product sits on a root). */
  rootCategorySlug: string;
  rootCategoryName: string;
  /** Number of stores with an in-stock offer ≤ ₹999. */
  storeCount: number;
  price: number;
  mrp: number;
  store: StoreSlug;
  offerId: string;
  rating: number;
  ratingCount: number;
  /** Rupees the best price fell in the last change (0 if none). */
  drop: number;
  hasCoupon: boolean;
  popularity: number;
  createdAt: string;
  /** Cross-store match group (migration 0006); null when the listing is not matched. */
  matchGroupId?: string | null;
}

export interface Offer {
  id: string;
  productId: string;
  store: StoreSlug;
  url: string;
  affiliateUrl: string | null;
  price: number;
  mrp: number;
  inStock: boolean;
  lastCheckedAt: string;
  /** Not checked within STALE_HOURS: excluded from the lowest price, shown with "Price may have changed". */
  stale?: boolean;
  /** Estimated delivery charge from store_delivery_rules (admin estimate); undefined = unknown. */
  deliveryFee?: number;
}

export interface PricePoint {
  date: string; // ISO date (YYYY-MM-DD)
  price: number;
}

export interface Coupon {
  id: string;
  store: StoreSlug;
  code: string | null;
  title: string;
  kind: "flat" | "percent" | "cashback" | "bank";
  value: number;
  minOrder: number;
  maxDiscount: number | null;
  verified: boolean;
  bank?: string | null;
  validUntil?: string | null;
  /** Page with the offer's full terms (standing bank offers). */
  termsUrl?: string;
}

export interface ProductDetail {
  card: ProductCard;
  images: string[];
  specs: Record<string, string>;
  colours: { name: string; hex: string }[];
  variantKey: string | null;
  offers: Offer[];
  history: PricePoint[]; // daily lowest price across stores, oldest first
  coupons: Coupon[];
}

export interface ScrapeRun {
  store: string;
  startedAt: string;
  finishedAt: string | null;
  fetched: number;
  failed: number;
  duplicates: number;
  status: "running" | "ok" | "partial" | "failed";
  error: string | null;
}

export interface PendingProduct {
  id: string;
  slug: string;
  title: string;
  image: string;
  store: StoreSlug;
  price: number;
  note: string;
}

export interface AdminDashboard {
  kpis: { productsLive: number; pending: number; activeAlerts: number; clicksToday: number };
  queue: PendingProduct[];
  runs: ScrapeRun[];
  clicksByDay: { date: string; count: number }[];
  batches: BatchCount[];
}

export interface BatchCount {
  limit: number;
  count: number;
}
