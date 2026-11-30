import { config } from "../config.js";
import type { ScrapedItem } from "../types.js";

/** Keep only sane items priced ≤ ₹999; drop duplicates within a run. */
export function filterItems(items: ScrapedItem[], seen: Set<string>) {
  const kept: ScrapedItem[] = [];
  let overPrice = 0, duplicates = 0;
  for (const it of items) {
    const key = `${it.store}:${it.storeProductId}`;
    if (seen.has(key)) { duplicates++; continue; }
    seen.add(key);
    if (!(it.price > 0) || it.price > config.maxPrice) { overPrice++; continue; }
    if (it.mrp != null && it.mrp < it.price) it.mrp = it.price; // bad MRP data
    kept.push(it);
  }
  return { kept, overPrice, duplicates };
}
