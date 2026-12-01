/**
 * Mock data used when Supabase env vars are missing, so the site still renders.
 * Shapes match what lib/data.ts returns from Supabase.
 */
import type {
  AdminDashboard,
  Category,
  Coupon,
  Offer,
  PendingProduct,
  PricePoint,
  ProductCard,
  ProductDetail,
  ScrapeRun,
  StoreSlug,
} from "./types";

const DAY = 86_400_000;
const now = Date.now();
const iso = (t: number) => new Date(t).toISOString();
const isoDate = (t: number) => iso(t).slice(0, 10);

export const MOCK_CATEGORIES: Category[] = [
  ["earbuds", "Earbuds"],
  ["jewellery", "Jewellery"],
  ["fashion", "Fashion"],
  ["kitchen", "Kitchen"],
  ["mobile-covers", "Mobile Covers"],
  ["beauty", "Beauty"],
  ["toys", "Toys"],
  ["home-decor", "Home Decor"],
  ["footwear", "Footwear"],
  ["watches", "Watches"],
  ["bags", "Bags"],
  ["smartwatches", "Smartwatches"],
].map(([slug, name], i) => ({ id: i + 1, slug, name, image: `/img/cat-${slug}.jpg`, parentId: null }));

interface Seed {
  slug: string;
  title: string;
  brand: string;
  cat: string;
  img: string;
  mrp: number;
  offers: [StoreSlug, number][]; // first one is the cheapest
  rating: number;
  reviews: number;
  drop: number;
  ageDays: number;
  colours?: [string, string][];
  specs?: Record<string, string>;
}

const SEEDS: Seed[] = [
  { slug: "aroma-nb121-pods-tws-earbuds", title: "Aroma NB121 Pods True Wireless Earbuds, Type-C Fast Charging", brand: "Aroma", cat: "earbuds", img: "p-white-earbuds.jpg", mrp: 399, offers: [["flipkart", 249], ["shopsy", 269], ["snapdeal", 289], ["jiomart", 319]], rating: 4.1, reviews: 12480, drop: 150, ageDays: 40, colours: [["Black", "#1f2230"], ["White", "#f4f4f6"], ["Blue", "#2f5bea"]], specs: { "Battery life": "Up to 40 hours with case", Bluetooth: "5.3", "Charging port": "Type-C", "Water resistance": "IPX4", Warranty: "1 year" } },
  { slug: "triggr-kraken-x1-gaming-tws", title: "TRIGGR Kraken X1 Gaming TWS Earbuds with 40ms Low Latency", brand: "TRIGGR", cat: "earbuds", img: "p-gaming-tws.jpg", mrp: 999, offers: [["flipkart", 231], ["snapdeal", 279]], rating: 4.1, reviews: 18000, drop: 120, ageDays: 2, specs: { Latency: "40 ms", Bluetooth: "5.3", "Battery life": "Up to 50 hours" } },
  { slug: "boat-rockerz-wireless-headphones", title: "boAt Rockerz Wireless On-Ear Headphones", brand: "boAt", cat: "earbuds", img: "cat-headphones.jpg", mrp: 2990, offers: [["flipkart", 899], ["snapdeal", 949]], rating: 4.4, reviews: 42000, drop: 300, ageDays: 60 },
  { slug: "gold-plated-hoops-set", title: "Gold Plated Hoops Earrings Set", brand: "Zaveri", cat: "jewellery", img: "cat-jewellery.jpg", mrp: 599, offers: [["flipkart", 195], ["shopsy", 219]], rating: 4.2, reviews: 5000, drop: 80, ageDays: 1 },
  { slug: "chandbali-earrings", title: "Kundan Chandbali Earrings", brand: "Sukkhi", cat: "jewellery", img: "p-chandbali.jpg", mrp: 399, offers: [["shopsy", 118], ["flipkart", 218]], rating: 4.3, reviews: 7000, drop: 100, ageDays: 12 },
  { slug: "bali-hoops-3-pairs", title: "Gold Plated Bali Hoops, 3 Pairs", brand: "Zaveri", cat: "jewellery", img: "p-gold-hoops.jpg", mrp: 470, offers: [["flipkart", 150]], rating: 4.4, reviews: 9000, drop: 0, ageDays: 25 },
  { slug: "peter-england-polo-tshirt", title: "Peter England Men's Solid Polo T-Shirt", brand: "Peter England", cat: "fashion", img: "p-polo.jpg", mrp: 799, offers: [["flipkart", 399], ["shopsy", 429]], rating: 4.3, reviews: 8000, drop: 200, ageDays: 30, colours: [["Navy", "#1B1F5E"], ["White", "#f4f4f6"]] },
  { slug: "womens-printed-kurti", title: "Women's Printed Rayon Straight Kurti", brand: "Anni Designer", cat: "fashion", img: "cat-fashion.jpg", mrp: 999, offers: [["shopsy", 349], ["flipkart", 379], ["snapdeal", 399]], rating: 4.0, reviews: 3100, drop: 50, ageDays: 5 },
  { slug: "steel-hand-whisk", title: "Stainless Steel Hand Whisk", brand: "Prestige", cat: "kitchen", img: "p-whisk.jpg", mrp: 299, offers: [["jiomart", 129], ["flipkart", 149]], rating: 4.2, reviews: 3000, drop: 40, ageDays: 18 },
  { slug: "3-in-1-soap-pump-dispenser", title: "3-in-1 Soap Pump Dispenser with Sponge Holder", brand: "Kuber", cat: "kitchen", img: "p-soap-dispenser.jpg", mrp: 449, offers: [["jiomart", 180], ["flipkart", 199]], rating: 4.2, reviews: 5000, drop: 45, ageDays: 9 },
  { slug: "galaxy-m11-silicone-cover", title: "Galaxy M11 Silicone Back Cover", brand: "Kwine Case", cat: "mobile-covers", img: "p-navy-cover.jpg", mrp: 499, offers: [["shopsy", 145], ["flipkart", 189]], rating: 3.9, reviews: 2000, drop: 60, ageDays: 14 },
  { slug: "iphone-15-clear-case", title: "iPhone 15 Clear Back Case, Shockproof", brand: "Spigen-style", cat: "mobile-covers", img: "p-clear-case.jpg", mrp: 699, offers: [["snapdeal", 189], ["flipkart", 199]], rating: 4.0, reviews: 4000, drop: 0, ageDays: 3 },
  { slug: "matte-lipstick-combo-3", title: "Matte Lipstick Combo, Pack of 3", brand: "Swiss Beauty", cat: "beauty", img: "cat-beauty.jpg", mrp: 599, offers: [["flipkart", 199], ["jiomart", 229]], rating: 4.1, reviews: 6200, drop: 30, ageDays: 7 },
  { slug: "building-blocks-120-pcs", title: "Building Blocks Set, 120 Pieces", brand: "Toyshine", cat: "toys", img: "cat-toys.jpg", mrp: 699, offers: [["snapdeal", 279], ["flipkart", 299]], rating: 4.2, reviews: 2400, drop: 0, ageDays: 20 },
  { slug: "led-fairy-lights-10m", title: "Decorative LED Fairy Lights, 10 m", brand: "Desidiya", cat: "home-decor", img: "cat-home-decor.jpg", mrp: 499, offers: [["jiomart", 179], ["flipkart", 189]], rating: 4.0, reviews: 9800, drop: 20, ageDays: 11 },
  { slug: "mens-casual-sneakers", title: "Men's Casual Sneakers", brand: "Bacca Bucci", cat: "footwear", img: "cat-footwear.jpg", mrp: 1299, offers: [["flipkart", 449], ["snapdeal", 469]], rating: 3.9, reviews: 4100, drop: 70, ageDays: 6 },
  { slug: "mens-analog-wrist-watch", title: "Men's Analog Wrist Watch", brand: "Sonata", cat: "watches", img: "cat-watches.jpg", mrp: 1499, offers: [["flipkart", 299], ["shopsy", 319]], rating: 4.0, reviews: 3500, drop: 0, ageDays: 15 },
  { slug: "sling-bag", title: "Casual Crossbody Sling Bag", brand: "Lavie", cat: "bags", img: "p-sling-bag.jpg", mrp: 999, offers: [["snapdeal", 299], ["shopsy", 329]], rating: 4.0, reviews: 3000, drop: 50, ageDays: 22 },
  { slug: "skybags-backpack", title: "Skybags 22 L Casual Backpack", brand: "Skybags", cat: "bags", img: "p-backpack.jpg", mrp: 1999, offers: [["snapdeal", 899], ["flipkart", 949]], rating: 4.4, reviews: 6000, drop: 100, ageDays: 35 },
  { slug: "bluetooth-calling-smartwatch", title: "Bluetooth Calling Smartwatch, 1.83 inch Display", brand: "Fire-Boltt", cat: "smartwatches", img: "cat-smartwatches.jpg", mrp: 4999, offers: [["flipkart", 949], ["jiomart", 999]], rating: 4.1, reviews: 25000, drop: 150, ageDays: 4 },
];

export const MOCK_COUPONS: Coupon[] = [
  { id: "c1", store: "flipkart", code: "FKSAVE50", title: "Flat ₹50 off on ₹499+", kind: "flat", value: 50, minOrder: 499, maxDiscount: null, verified: true },
  { id: "c2", store: "flipkart", code: null, title: "10% instant off with HDFC cards", kind: "bank", value: 10, minOrder: 750, maxDiscount: 100, verified: true },
  { id: "c3", store: "shopsy", code: "UPI25", title: "₹25 cashback on UPI", kind: "cashback", value: 25, minOrder: 199, maxDiscount: null, verified: true },
  { id: "c4", store: "jiomart", code: "JIO30", title: "Extra ₹30 off on ₹299+", kind: "flat", value: 30, minOrder: 299, maxDiscount: null, verified: true },
  { id: "c5", store: "flipkart", code: "SAVE20", title: "₹20 off on ₹199+", kind: "flat", value: 20, minOrder: 199, maxDiscount: null, verified: false },
];

const cat = (slug: string) => MOCK_CATEGORIES.find((c) => c.slug === slug)!;

function seedToCard(s: Seed, i: number): ProductCard {
  const [store, price] = s.offers[0];
  const c = cat(s.cat);
  return {
    id: `p${i + 1}`,
    slug: s.slug,
    title: s.title,
    brand: s.brand,
    image: `/img/${s.img}`,
    categorySlug: c.slug,
    categoryName: c.name,
    rootCategorySlug: c.slug,
    rootCategoryName: c.name,
    storeCount: new Set(s.offers.map(([st]) => st)).size,
    price,
    mrp: s.mrp,
    store,
    offerId: `o${i + 1}-0`,
    rating: s.rating,
    ratingCount: s.reviews,
    drop: s.drop,
    hasCoupon: MOCK_COUPONS.some((cp) => cp.store === store && price >= cp.minOrder),
    popularity: s.reviews,
    createdAt: iso(now - s.ageDays * DAY),
  };
}

export const MOCK_PRODUCTS: ProductCard[] = SEEDS.map(seedToCard);

export const MOCK_OFFERS: Offer[] = SEEDS.flatMap((s, i) =>
  s.offers.map(([store, price], j) => ({
    id: `o${i + 1}-${j}`,
    productId: `p${i + 1}`,
    store,
    url: `https://www.${store}.com/`,
    affiliateUrl: null,
    price,
    mrp: s.mrp,
    inStock: !(i === 1 && store === "snapdeal"),
    lastCheckedAt: iso(now - (5 + j * 7) * 60_000),
  })),
);

/** Deterministic stepped history: starts near the old price, drops to today's. */
function mockHistory(s: Seed, days = 90): PricePoint[] {
  const price = s.offers[0][1];
  const start = Math.min(s.mrp, price + Math.max(s.drop, Math.round(price * 0.25)));
  const steps = [start, Math.round(start - (start - price) * 0.35), Math.round(start - (start - price) * 0.55), start, price + s.drop, price];
  const out: PricePoint[] = [];
  for (let d = days - 1; d >= 0; d--) {
    const idx = d === 0 ? 5 : Math.min(4, Math.floor(((days - 1 - d) / days) * 5));
    out.push({ date: isoDate(now - d * DAY), price: steps[idx] });
  }
  return out;
}

export function mockProductDetail(slug: string): ProductDetail | null {
  const i = SEEDS.findIndex((s) => s.slug === slug);
  if (i < 0) return null;
  const s = SEEDS[i];
  const card = MOCK_PRODUCTS[i];
  const altImg = `/img/cat-${s.cat}.jpg`;
  return {
    card,
    images: [card.image, altImg, card.image, altImg],
    specs: { Brand: s.brand, ...(s.specs ?? { Material: "See store listing" }) },
    colours: (s.colours ?? []).map(([name, hex]) => ({ name, hex })),
    variantKey: s.colours ? "colour" : null,
    offers: MOCK_OFFERS.filter((o) => o.productId === card.id).sort((a, b) => a.price - b.price),
    history: mockHistory(s),
    coupons: MOCK_COUPONS,
  };
}

const runs: ScrapeRun[] = [
  { store: "flipkart", startedAt: iso(now - 4 * 60_000), finishedAt: iso(now - 2 * 60_000), fetched: 3120, failed: 4, duplicates: 38, status: "ok", error: null },
  { store: "shopsy", startedAt: iso(now - 12 * 60_000), finishedAt: iso(now - 9 * 60_000), fetched: 1410, failed: 2, duplicates: 21, status: "ok", error: null },
  { store: "jiomart", startedAt: iso(now - 8 * 60_000), finishedAt: iso(now - 6 * 60_000), fetched: 1280, failed: 0, duplicates: 12, status: "ok", error: null },
  { store: "snapdeal", startedAt: iso(now - 20 * 60_000), finishedAt: iso(now - 17 * 60_000), fetched: 640, failed: 41, duplicates: 9, status: "partial", error: "41 pages timed out" },
];

const pending: PendingProduct[] = [
  { id: "q1", slug: "bali-hoops-3-pairs", title: "Gold Plated Bali Hoops, 3 Pairs", image: "/img/p-gold-hoops.jpg", store: "flipkart", price: 150, note: "New listing" },
  { id: "q2", slug: "galaxy-m11-silicone-cover", title: "Galaxy M11 Silicone Cover", image: "/img/p-navy-cover.jpg", store: "shopsy", price: 145, note: "Matches Galaxy M11 Cover" },
  { id: "q3", slug: "3-in-1-soap-pump-dispenser", title: "3-in-1 Soap Pump Dispenser", image: "/img/p-soap-dispenser.jpg", store: "jiomart", price: 180, note: "Price fell 60%" },
  { id: "q4", slug: "iphone-15-clear-case", title: "iPhone 15 Clear Back Case", image: "/img/p-clear-case.jpg", store: "snapdeal", price: 189, note: "New listing" },
];

export function mockBatchCounts() {
  return [199, 299, 499, 999].map((limit) => ({ limit, count: MOCK_PRODUCTS.filter((p) => p.price <= limit).length }));
}

export function mockAdminDashboard(): AdminDashboard {
  const clicks = [310, 290, 355, 402, 380, 420, 460, 445, 510, 498, 530, 575, 560, 612];
  return {
    kpis: { productsLive: MOCK_PRODUCTS.length, pending: pending.length, activeAlerts: 1284, clicksToday: clicks[clicks.length - 1] },
    queue: pending,
    runs,
    clicksByDay: clicks.map((count, k) => ({ date: isoDate(now - (clicks.length - 1 - k) * DAY), count })),
    batches: mockBatchCounts(),
  };
}
