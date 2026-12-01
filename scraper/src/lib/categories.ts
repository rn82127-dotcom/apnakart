import { db } from "./db.js";

/** A leaf (sub-)category: products are always assigned to a leaf. */
export interface Leaf {
  slug: string;
  parent: string; // root category slug
  query: string; // store search query (categories.search_query)
}

/**
 * Fallback copy of supabase/migrations/0002_subcategories.sql + 0015_more_categories.sql (150 leaves), used only when the DB read fails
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
  // 0015_more_categories.sql
  { slug: "wired-headphones", parent: "earbuds", query: "wired headphones with mic" },
  { slug: "bluetooth-headphones", parent: "earbuds", query: "bluetooth headphones over ear" },
  { slug: "mangalsutra", parent: "jewellery", query: "mangalsutra" },
  { slug: "nose-rings", parent: "jewellery", query: "nose ring nath" },
  { slug: "maang-tikka", parent: "jewellery", query: "maang tikka" },
  { slug: "pendants", parent: "jewellery", query: "pendant locket" },
  { slug: "men-jeans", parent: "fashion", query: "men jeans" },
  { slug: "women-jeans", parent: "fashion", query: "women jeans" },
  { slug: "men-track-pants", parent: "fashion", query: "men track pants" },
  { slug: "men-shorts", parent: "fashion", query: "men shorts" },
  { slug: "men-kurtas", parent: "fashion", query: "men kurta" },
  { slug: "women-dresses", parent: "fashion", query: "women dress" },
  { slug: "women-nightwear", parent: "fashion", query: "women nightdress" },
  { slug: "women-palazzos", parent: "fashion", query: "women palazzo pants" },
  { slug: "chopping-boards", parent: "kitchen", query: "chopping board" },
  { slug: "kitchen-knives", parent: "kitchen", query: "kitchen knife set" },
  { slug: "spice-boxes", parent: "kitchen", query: "masala box spice rack" },
  { slug: "dinner-sets", parent: "kitchen", query: "dinner plates set" },
  { slug: "coffee-mugs", parent: "kitchen", query: "coffee mug" },
  { slug: "cutlery", parent: "kitchen", query: "spoon set cutlery" },
  { slug: "electric-kettles", parent: "kitchen", query: "electric kettle" },
  { slug: "vegetable-choppers", parent: "kitchen", query: "vegetable chopper manual" },
  { slug: "camera-lens-protectors", parent: "mobile-covers", query: "camera lens protector" },
  { slug: "nail-polish", parent: "beauty", query: "nail polish" },
  { slug: "kajal-eyeliner", parent: "beauty", query: "kajal eyeliner" },
  { slug: "foundation-compact", parent: "beauty", query: "foundation compact powder" },
  { slug: "sunscreen", parent: "beauty", query: "sunscreen spf 50" },
  { slug: "moisturizers", parent: "beauty", query: "face moisturizer cream" },
  { slug: "shampoo", parent: "beauty", query: "shampoo" },
  { slug: "building-blocks", parent: "toys", query: "building blocks toys" },
  { slug: "dolls", parent: "toys", query: "doll for girls" },
  { slug: "curtains", parent: "home-decor", query: "door curtain" },
  { slug: "doormats", parent: "home-decor", query: "door mat" },
  { slug: "photo-frames", parent: "home-decor", query: "photo frame" },
  { slug: "wall-clocks", parent: "home-decor", query: "wall clock" },
  { slug: "pillows", parent: "home-decor", query: "pillow" },
  { slug: "blankets", parent: "home-decor", query: "fleece blanket" },
  { slug: "men-sandals", parent: "footwear", query: "men sandals" },
  { slug: "women-flats", parent: "footwear", query: "women bellies flats" },
  { slug: "men-formal-shoes", parent: "footwear", query: "men formal shoes" },
  { slug: "digital-watches", parent: "watches", query: "digital watch" },
  { slug: "laptop-bags", parent: "bags", query: "laptop bag" },
  { slug: "duffel-bags", parent: "bags", query: "duffel bag travel" },
  { slug: "travel-pouches", parent: "bags", query: "travel pouch organizer" },
  { slug: "clutches", parent: "bags", query: "women clutch" },
  { slug: "smartwatch-straps", parent: "smartwatches", query: "smart watch strap" },
  { slug: "sunglasses", parent: "accessories", query: "sunglasses" },
  { slug: "belts", parent: "accessories", query: "men belt leather" },
  { slug: "caps-hats", parent: "accessories", query: "cap for men" },
  { slug: "hair-accessories", parent: "accessories", query: "hair clips for women" },
  { slug: "stoles-scarves", parent: "accessories", query: "women stole scarf" },
  { slug: "umbrellas", parent: "accessories", query: "umbrella" },
  { slug: "power-banks", parent: "gadgets", query: "power bank 10000mah" },
  { slug: "computer-mouse", parent: "gadgets", query: "wireless mouse" },
  { slug: "keyboards", parent: "gadgets", query: "usb keyboard" },
  { slug: "pendrives", parent: "gadgets", query: "pendrive 64gb" },
  { slug: "memory-cards", parent: "gadgets", query: "micro sd memory card" },
  { slug: "selfie-sticks-tripods", parent: "gadgets", query: "selfie stick tripod" },
  { slug: "ring-lights", parent: "gadgets", query: "ring light" },
  { slug: "trimmers", parent: "personal-care", query: "beard trimmer for men" },
  { slug: "hair-dryers", parent: "personal-care", query: "hair dryer" },
  { slug: "hair-straighteners", parent: "personal-care", query: "hair straightener" },
  { slug: "razors", parent: "personal-care", query: "razor for men" },
  { slug: "beard-care", parent: "personal-care", query: "beard oil" },
  { slug: "bath-body", parent: "personal-care", query: "body wash shower gel" },
  { slug: "massagers", parent: "personal-care", query: "body massager" },
  { slug: "bathroom-accessories", parent: "home-living", query: "bathroom accessories set" },
  { slug: "cleaning-supplies", parent: "home-living", query: "cleaning mop" },
  { slug: "storage-organizers", parent: "home-living", query: "storage organizer box" },
  { slug: "hangers", parent: "home-living", query: "cloth hangers" },
  { slug: "led-bulbs", parent: "home-living", query: "led bulb" },
  { slug: "emergency-lights", parent: "home-living", query: "rechargeable emergency light" },
  { slug: "tool-kits", parent: "home-living", query: "screwdriver tool kit" },
  { slug: "pens", parent: "stationery", query: "pen set" },
  { slug: "notebooks-diaries", parent: "stationery", query: "diary notebook" },
  { slug: "art-supplies", parent: "stationery", query: "colour pencils sketch pens" },
  { slug: "desk-organizers", parent: "stationery", query: "desk organizer pen stand" },
  { slug: "calculators", parent: "stationery", query: "calculator" },
  { slug: "yoga-mats", parent: "sports-fitness", query: "yoga mat" },
  { slug: "dumbbells", parent: "sports-fitness", query: "dumbbells set" },
  { slug: "resistance-bands", parent: "sports-fitness", query: "resistance band" },
  { slug: "skipping-ropes", parent: "sports-fitness", query: "skipping rope" },
  { slug: "badminton", parent: "sports-fitness", query: "badminton racket" },
  { slug: "shaker-bottles", parent: "sports-fitness", query: "protein shaker bottle" },
  { slug: "dog-food", parent: "pet-supplies", query: "dog food" },
  { slug: "cat-food", parent: "pet-supplies", query: "cat food" },
  { slug: "pet-toys", parent: "pet-supplies", query: "dog toys" },
  { slug: "pet-collars-leashes", parent: "pet-supplies", query: "dog collar leash" },
  { slug: "car-mobile-holders", parent: "car-bike", query: "car mobile holder" },
  { slug: "car-chargers", parent: "car-bike", query: "car charger" },
  { slug: "car-perfumes", parent: "car-bike", query: "car perfume" },
  { slug: "bike-covers", parent: "car-bike", query: "bike cover" },
  { slug: "baby-diapers", parent: "baby-care", query: "baby diapers" },
  { slug: "baby-wipes", parent: "baby-care", query: "baby wipes" },
  { slug: "baby-feeding-bottles", parent: "baby-care", query: "baby feeding bottle" },
  { slug: "baby-skincare", parent: "baby-care", query: "baby lotion shampoo" },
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
