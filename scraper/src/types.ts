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
  /** Optional cleanup (e.g. close Playwright browser). */
  close?(): Promise<void>;
}
