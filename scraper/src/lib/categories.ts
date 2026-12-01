import { db } from "./db.js";

/** A leaf (sub-)category: products are always assigned to a leaf. */
export interface Leaf {
  slug: string;
  parent: string; // root category slug
  query: string; // store search query (categories.search_query)
}

/**
 * Fallback copy of supabase/migrations/0002_subcategories.sql, used only when the DB read fails
 * (e.g. DRY_RUN without Supabase credentials). The DB is the source of truth.
 */
export const FALLBACK_LEAVES: Leaf[] = [
  { slug: "true-wireless-earbuds", parent: "earbuds", query: "true wireless earbuds" },
  { slug: "neckband-earphones", parent: "earbuds", query: "bluetooth neckband" },
  { slug: "wired-earphones", parent: "earbuds", query: "wired earphones" },
  { slug: "bluetooth-speakers", parent: "earbuds", query: "bluetooth speaker" },
  { slug: "chargers-cables", parent: "earbuds", query: "mobile charger cable" },
  { slug: "earrings", parent: "jewellery", query: "earrings" },
  { slug: "necklaces", parent: "jewellery", query: "necklace" },
  { slug: "bangles-bracelets", parent: "jewellery", query: "bangles bracelet" },
  { slug: "rings", parent: "jewellery", query: "finger ring" },
  { slug: "anklets", parent: "jewellery", query: "anklet payal" },
  { slug: "jewellery-sets", parent: "jewellery", query: "jewellery set" },
  { slug: "men-tshirts", parent: "fashion", query: "men t shirt" },
  { slug: "men-shirts", parent: "fashion", query: "men casual shirt" },
  { slug: "women-kurtis", parent: "fashion", query: "women kurti" },
  { slug: "women-tops", parent: "fashion", query: "women top" },
  { slug: "sarees", parent: "fashion", query: "saree" },
  { slug: "leggings", parent: "fashion", query: "women leggings" },
  { slug: "kids-wear", parent: "fashion", query: "kids clothing set" },
  { slug: "kitchen-tools", parent: "kitchen", query: "kitchen tools" },
  { slug: "storage-containers", parent: "kitchen", query: "kitchen storage container" },
  { slug: "water-bottles", parent: "kitchen", query: "water bottle" },
  { slug: "lunch-boxes", parent: "kitchen", query: "lunch box" },
  { slug: "cookware", parent: "kitchen", query: "non stick tawa pan" },
  { slug: "back-covers", parent: "mobile-covers", query: "mobile back cover" },
  { slug: "screen-guards", parent: "mobile-covers", query: "tempered glass screen guard" },
  { slug: "mobile-holders", parent: "mobile-covers", query: "mobile holder stand" },
  { slug: "lipstick", parent: "beauty", query: "lipstick" },
  { slug: "face-wash", parent: "beauty", query: "face wash" },
  { slug: "skincare", parent: "beauty", query: "face serum" },
  { slug: "hair-care", parent: "beauty", query: "hair oil" },
  { slug: "makeup-kits", parent: "beauty", query: "makeup kit" },
  { slug: "perfumes", parent: "beauty", query: "perfume" },
  { slug: "soft-toys", parent: "toys", query: "soft toy teddy" },
  { slug: "educational-toys", parent: "toys", query: "educational toys kids" },
  { slug: "rc-toys", parent: "toys", query: "remote control car" },
  { slug: "puzzles-games", parent: "toys", query: "puzzle board game" },
  { slug: "wall-decor", parent: "home-decor", query: "wall sticker" },
  { slug: "artificial-plants", parent: "home-decor", query: "artificial plant" },
  { slug: "cushion-covers", parent: "home-decor", query: "cushion cover" },
  { slug: "bedsheets", parent: "home-decor", query: "double bedsheet" },
  { slug: "decor-lights", parent: "home-decor", query: "led string lights" },
  { slug: "men-sneakers", parent: "footwear", query: "men sneakers" },
  { slug: "women-sandals", parent: "footwear", query: "women sandals" },
  { slug: "slippers", parent: "footwear", query: "slippers flip flops" },
  { slug: "kids-shoes", parent: "footwear", query: "kids shoes" },
  { slug: "men-watches", parent: "watches", query: "men analog watch" },
  { slug: "women-watches", parent: "watches", query: "women analog watch" },
  { slug: "kids-watches", parent: "watches", query: "kids watch" },
  { slug: "backpacks", parent: "bags", query: "backpack" },
  { slug: "handbags", parent: "bags", query: "women handbag" },
  { slug: "wallets", parent: "bags", query: "men wallet" },
  { slug: "sling-bags", parent: "bags", query: "sling bag" },
  { slug: "smart-watches", parent: "smartwatches", query: "smartwatch" },
  { slug: "fitness-bands", parent: "smartwatches", query: "fitness band" },
];

/** Leaves people browse most: refreshed more often by the GitHub Actions crawl. */
export const POPULAR_LEAVES = ["earrings", "true-wireless-earbuds", "back-covers", "men-tshirts", "women-kurtis", "smart-watches", "lipstick", "backpacks"];

/** Load all leaf categories (parent_id not null) with their search_query from Supabase. */
export async function loadLeaves(): Promise<{ leaves: Leaf[]; source: "db" | "fallback" }> {
  try {
    const { data, error } = await db().from("categories").select("id, slug, parent_id, search_query, sort");
    if (error) throw error;
    const rows = data ?? [];
    const slugById = new Map(rows.map((r) => [r.id as number, r.slug as string]));
    const sortById = new Map(rows.map((r) => [r.id as number, (r.sort as number) ?? 0]));
    const leaves = rows
      .filter((r) => r.parent_id != null)
      .sort((a, b) => (sortById.get(a.parent_id) ?? 0) - (sortById.get(b.parent_id) ?? 0) || a.parent_id - b.parent_id || (a.sort ?? 0) - (b.sort ?? 0))
      .map((r) => ({ slug: r.slug as string, parent: slugById.get(r.parent_id as number) ?? "", query: ((r.search_query as string) || (r.slug as string).replace(/-/g, " ")).trim() }));
    if (!leaves.length) throw new Error("no leaf categories in DB");
    return { leaves, source: "db" };
  } catch (e) {
    console.warn(`[categories] DB read failed (${(e as Error).message}); using built-in fallback list`);
    return { leaves: FALLBACK_LEAVES, source: "fallback" };
  }
}

/**
 * Resolve --category: a leaf slug, a root slug (= all its leaves), a comma-separated list of either,
 * "popular", or undefined (= all leaves). Optional --slice k/n keeps every n-th leaf starting at k (0-based).
 */
export function selectLeaves(all: Leaf[], category?: string, slice?: string, popular: string[] = []): Leaf[] {
  let out = all;
  if (category) {
    const wanted = category.split(",").map((s) => s.trim()).filter(Boolean).flatMap((s) => (s === "popular" ? (popular.length ? popular : POPULAR_LEAVES) : [s]));
    out = all.filter((l) => wanted.includes(l.slug) || wanted.includes(l.parent));
    const unknown = wanted.filter((w) => !all.some((l) => l.slug === w || l.parent === w));
    if (unknown.length) throw new Error(`Unknown category: ${unknown.join(", ")}`);
  }
  if (slice) {
    const m = slice.match(/^(\d+)\/(\d+)$/);
    if (!m || Number(m[1]) >= Number(m[2])) throw new Error(`--slice must look like k/n with k < n, got ${slice}`);
    const [k, n] = [Number(m[1]), Number(m[2])];
    out = out.filter((_, i) => i % n === k);
  }
  return out;
}
