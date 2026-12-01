/**
 * Key specs for the product page. Store listing pages give us little structured data,
 * so we combine whatever the scraper saved (products.specs) with facts read from the
 * title and the live offers. Every line comes from real data; nothing is guessed.
 */
import { inr, pctOff } from "./format";
import { STORES } from "./stores";
import type { Offer, PricePoint, ProductCard } from "./types";

export type SpecRow = [label: string, value: string];

const MATERIALS = [
  "Sterling Silver", "925 Silver", "Stainless Steel", "Gold Plated", "Silver Plated", "Rose Gold Plated", "Oxidised", "Oxidized",
  "American Diamond", "Kundan", "Pearl", "Crystal", "Alloy", "Brass", "Copper", "Zinc", "Aluminium", "Aluminum", "Metal",
  "Cotton", "Polyester", "Rayon", "Viscose", "Nylon", "Linen", "Denim", "Wool", "Silk", "Georgette", "Chiffon", "Lycra", "Spandex",
  "Leather", "PU", "Canvas", "Jute", "Rubber", "Silicone", "TPU", "Polycarbonate", "Plastic", "Acrylic", "Glass", "Borosilicate",
  "Ceramic", "Porcelain", "Melamine", "Wood", "Wooden", "Bamboo", "MDF", "Iron", "Steel",
];
const COLOURS = [
  "Black", "White", "Red", "Blue", "Navy", "Green", "Yellow", "Pink", "Purple", "Orange", "Brown", "Grey", "Gray", "Silver",
  "Gold", "Golden", "Beige", "Maroon", "Teal", "Olive", "Multicolor", "Multicolour", "Transparent", "Cream", "Peach", "Lavender",
];
const IDEAL_FOR: [RegExp, string][] = [
  [/\b(women|woman|ladies|female)\b/i, "Women"],
  [/\b(men|mens|men's|gents|male)\b/i, "Men"],
  [/\bgirls?\b/i, "Girls"],
  [/\bboys?\b/i, "Boys"],
  [/\b(kids?|children|baby)\b/i, "Kids"],
  [/\bunisex\b/i, "Unisex"],
];

const word = (w: string) => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`, "i");

/** "WomenFashionEarring" / "mobile_cover" -> "Women Fashion Earring" / "Mobile Cover" */
export const prettyKey = (s: string) =>
  s
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());

/** Facts read straight from the product title. */
export function specsFromTitle(title: string): SpecRow[] {
  const out: SpecRow[] = [];
  const mats = MATERIALS.filter((m) => word(m).test(title));
  // Drop generic words when a specific one is present ("Alloy" + "Metal" -> "Alloy").
  const mat = mats.filter((m) => !(["Metal", "Steel", "Wooden"].includes(m) && mats.length > 1));
  if (mat.length) out.push(["Material", [...new Set(mat)].slice(0, 3).join(", ")]);

  const pack = title.match(/pack\s*of\s*(\d+)/i) ?? title.match(/\bset\s*of\s*(\d+)/i) ?? title.match(/\b(\d+)\s*(?:pairs?|pcs|pieces?|pc)\b/i);
  if (pack) out.push(["Pack", /pair/i.test(pack[0]) ? `${pack[1]} pairs` : `${pack[1]} pieces`]);

  const colours = COLOURS.filter((c) => word(c).test(title));
  if (colours.length) out.push(["Colour", colours.slice(0, 3).join(", ")]);

  const size = title.match(/\b(\d+(?:\.\d+)?)\s*(ml|ltr|litres?|liters?|l|gm|g|kg|cm|mm|inch|inches|mah|w)\b/i);
  if (size) out.push(["Size / capacity", `${size[1]} ${size[2].toLowerCase() === "mah" ? "mAh" : size[2]}`]);

  const bt = title.match(/bluetooth\s*(?:v(?:ersion)?\s*)?(\d(?:\.\d)?)?/i);
  if (bt) out.push(["Connectivity", bt[1] ? `Bluetooth ${bt[1]}` : "Bluetooth"]);
  const play = title.match(/(\d+)\s*(?:\+\s*)?(?:hrs?|hours?)\b/i);
  if (play) out.push(["Battery / playtime", `Up to ${play[1]} hours`]);

  const ideal = IDEAL_FOR.filter(([re]) => re.test(title)).map(([, l]) => l);
  if (ideal.length) out.push(["Ideal for", [...new Set(ideal)].join(", ")]);
  return out;
}

export function buildKeySpecs(card: ProductCard, saved: Record<string, string>, offers: Offer[], history: PricePoint[]): SpecRow[] {
  const rows: SpecRow[] = [];
  const has = (label: string) => rows.some(([l]) => l.toLowerCase() === label.toLowerCase());
  const push = (l: string, v: string | null | undefined) => {
    if (v && String(v).trim() && !has(l)) rows.push([l, String(v).trim()]);
  };

  push("Brand", card.brand);
  push("Product type", saved.vertical ? prettyKey(saved.vertical) : saved.category ? prettyKey(saved.category) : card.categoryName);
  push(
    "Category",
    card.rootCategoryName && card.rootCategoryName !== card.categoryName ? `${card.rootCategoryName} › ${card.categoryName}` : card.categoryName,
  );

  // Anything else the scraper or admin saved (key specs, highlights) comes before the derived lines.
  for (const [k, v] of Object.entries(saved)) {
    if (["vertical", "category", "colours"].includes(k)) continue;
    push(prettyKey(k), v);
  }
  for (const [l, v] of specsFromTitle(card.title)) push(l, v);

  const inStock = offers.filter((o) => o.inStock);
  const best = inStock[0] ?? offers[0];
  if (best) push("Best price", `${inr(best.price)} on ${STORES[best.store]?.name ?? best.store}`);
  if (card.mrp > (best?.price ?? card.price)) push("MRP", `${inr(card.mrp)} (${pctOff(best?.price ?? card.price, card.mrp)}% off)`);
  if (history.length > 1) {
    const low = Math.min(...history.map((h) => h.price));
    push("Lowest in 90 days", inr(low));
  }
  push("Available on", `${inStock.length || offers.length} ${(inStock.length || offers.length) === 1 ? "store" : "stores"}${inStock.length < offers.length ? ` (${offers.length - inStock.length} out of stock)` : ""}`);
  if (card.ratingCount > 0) push("Rating", `${card.rating.toFixed(1)} ★ from ${card.ratingCount.toLocaleString("en-IN")} ratings`);
  return rows;
}
