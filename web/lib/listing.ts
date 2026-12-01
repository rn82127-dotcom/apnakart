/**
 * Listing filters shared by the server data layer, the /api/products route and the client <Listing>.
 * Client-safe: no server imports here.
 */
import { MAX_PRICE } from "./site";
import type { ProductCard, StoreSlug } from "./types";

export const PAGE_SIZE = 32; // cards per page: initial render and each "Load more"

export type SortKey = "mix" | "pop" | "low" | "disc" | "drop" | "rate" | "new";
export const SORTS: [SortKey, string][] = [
  ["mix", "Recommended"],
  ["pop", "Popular"], // shown only when ListResult.hasPopular (enough 7-day clicks/views)
  ["low", "Lowest price"],
  ["disc", "Highest discount"],
  ["drop", "Biggest drop"],
  ["rate", "Rating"],
  ["new", "Newest"],
];
export const isSortKey = (s: string | null | undefined): s is SortKey => !!s && SORTS.some(([k]) => k === s);

export interface ListFilters {
  /** Price ceiling (₹). Clamped to MAX_PRICE. */
  max: number;
  stores: StoreSlug[];
  /** Root and/or leaf category slugs. A root includes all its sub-categories. */
  cats: string[];
  /** Minimum discount %. */
  disc: number;
  /** Minimum rating. */
  rate: number;
  dropOnly: boolean;
  coupon: boolean;
  q: string;
  /** Fixed category scope of the page (category pages). Always intersected with `cats`. */
  scope: string;
  sort: SortKey;
  page: number;
  pageSize: number;
}

export interface ListResult {
  items: ProductCard[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  /** True when enough products have a 7-day popularity score to offer the Popular sort. */
  hasPopular?: boolean;
}

export const defaultFilters = (o: Partial<ListFilters> = {}): ListFilters => ({
  max: MAX_PRICE,
  stores: [],
  cats: [],
  disc: 0,
  rate: 0,
  dropOnly: false,
  coupon: false,
  q: "",
  scope: "",
  sort: "mix",
  page: 0,
  pageSize: PAGE_SIZE,
  ...o,
});

const STORE_SLUGS: StoreSlug[] = ["flipkart", "shopsy", "jiomart", "snapdeal", "myntra", "croma"];
const list = (v: string | null) => (v ? v.split(",").map((x) => x.trim()).filter(Boolean) : []);
const num = (v: string | null, d: number) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);

export function parseFilters(sp: URLSearchParams, base: Partial<ListFilters> = {}): ListFilters {
  const d = defaultFilters(base);
  const sort = sp.get("sort");
  return {
    max: Math.max(0, Math.min(num(sp.get("max"), d.max), MAX_PRICE)),
    stores: sp.has("store") ? (list(sp.get("store")).filter((s) => STORE_SLUGS.includes(s as StoreSlug)) as StoreSlug[]) : d.stores,
    cats: sp.has("cat") ? list(sp.get("cat")).filter((c) => /^[a-z0-9-]+$/.test(c)).slice(0, 80) : d.cats,
    disc: Math.max(0, Math.min(num(sp.get("disc"), d.disc), 95)),
    rate: Math.max(0, Math.min(num(sp.get("rate"), d.rate), 5)),
    dropOnly: sp.has("drop") ? sp.get("drop") === "1" : d.dropOnly,
    coupon: sp.has("coupon") ? sp.get("coupon") === "1" : d.coupon,
    q: (sp.get("q") ?? d.q).slice(0, 100),
    scope: /^[a-z0-9-]*$/.test(sp.get("scope") ?? "") ? sp.get("scope") ?? d.scope : d.scope,
    sort: isSortKey(sort) ? sort : d.sort,
    page: Math.max(0, Math.floor(num(sp.get("page"), d.page))),
    pageSize: Math.max(1, Math.min(Math.floor(num(sp.get("size"), d.pageSize)), 96)),
  };
}

/** Serialises only what differs from `base` (keeps URLs short). */
export function filtersToParams(f: ListFilters, base: Partial<ListFilters> = {}, withPaging = false): URLSearchParams {
  const d = defaultFilters(base);
  const sp = new URLSearchParams();
  if (f.q.trim()) sp.set("q", f.q.trim());
  if (f.scope !== d.scope) sp.set("scope", f.scope);
  if (f.sort !== d.sort) sp.set("sort", f.sort);
  if (f.max !== d.max) sp.set("max", String(f.max));
  if (f.stores.join() !== d.stores.join()) sp.set("store", f.stores.join(","));
  if (f.cats.join() !== d.cats.join()) sp.set("cat", f.cats.join(","));
  if (f.disc !== d.disc) sp.set("disc", String(f.disc));
  if (f.rate !== d.rate) sp.set("rate", String(f.rate));
  if (f.dropOnly !== d.dropOnly) sp.set("drop", f.dropOnly ? "1" : "0");
  if (f.coupon !== d.coupon) sp.set("coupon", f.coupon ? "1" : "0");
  if (withPaging) {
    if (f.page) sp.set("page", String(f.page));
    if (f.pageSize !== PAGE_SIZE) sp.set("size", String(f.pageSize));
  }
  return sp;
}

/* ---------- deterministic daily shuffle ---------- */

/** Today's date in India (YYYY-MM-DD): the feed reshuffles once a day at IST midnight. */
export const istDay = (now = Date.now()) => new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10);

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(arr: T[], seed: string): T[] {
  const r = rng(hashStr(seed));
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Reorders a page so neighbours differ in store and category where possible (small look-ahead swap). */
export function spreadNeighbours(items: ProductCard[], groupOf: (p: ProductCard) => string = (p) => p.rootCategorySlug): ProductCard[] {
  const a = [...items];
  for (let i = 1; i < a.length; i++) {
    const prev = a[i - 1];
    const clash = (p: ProductCard) => p.store === prev.store || groupOf(p) === groupOf(prev);
    if (!clash(a[i])) continue;
    for (let j = i + 1; j < Math.min(a.length, i + 8); j++) {
      if (!clash(a[j])) {
        [a[i], a[j]] = [a[j], a[i]];
        break;
      }
    }
  }
  return a;
}

/** In-memory round-robin mix by group, daily seeded. Used for mock data and small pools. */
export function mixInMemory(items: ProductCard[], groupOf: (p: ProductCard) => string, seed: string): ProductCard[] {
  const groups = new Map<string, ProductCard[]>();
  for (const p of items) {
    const k = groupOf(p);
    const g = groups.get(k) ?? [];
    g.push(p);
    groups.set(k, g);
  }
  const order = seededShuffle([...groups.keys()].sort(), `${seed}|groups`).map((k) => seededShuffle(groups.get(k)!, `${seed}|${k}`));
  const out: ProductCard[] = [];
  for (let r = 0; out.length < items.length; r++) for (const g of order) if (g[r]) out.push(g[r]);
  return spreadNeighbours(out, groupOf);
}
