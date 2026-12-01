export type StoreSlug = "flipkart" | "shopsy" | "jiomart" | "snapdeal" | "myntra" | "croma";

/** One product as seen on a store listing/product page, normalised. */
export interface ScrapedItem {
  store: StoreSlug;
  storeProductId: string; // FSN / pid / sku: unique per store
  url: string;
  title: string;
  brand?: string | null;
  price: number; // ₹, selling price
  mrp?: number | null;
  inStock: boolean;
  imageUrl?: string | null;
  rating?: number | null;
  ratingCount?: number | null;
  categorySlug?: string | null;
  variantKey?: string | null; // e.g. "colour:black", "storage:64GB"
  specs?: Record<string, string>;
}

export interface ScrapeStats {
  fetched: number;
  /** New products created (the per-store item cap in admin → Settings counts these). */
  inserted: number;
  /** New products not created: DB size guard (settings.max_db_mb) on, or the run reached its new-product cap. */
  skippedNew: number;
  failed: number;
  duplicates: number;
  skippedOverPrice: number;
  errors: string[];
}

export interface Adapter {
  store: StoreSlug;
  /** The store's search URL for a query/page (≤ ₹999 price filter in the URL where the store supports it). */
  searchUrl(query: string, page: number): string;
  /** Fetch + parse one search-result page. Returns normalised items (unfiltered, no categorySlug). */
  fetchPage(query: string, page: number): Promise<ScrapedItem[]>;
  /** Optional: false for categories the store does not sell (skipped, not counted as a failure). */
  supports?(query: string): boolean;
  /** Optional cleanup (e.g. close Playwright browser). */
  close?(): Promise<void>;
}
