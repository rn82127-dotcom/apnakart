import type { MetadataRoute } from "next";
import { getAllProductSlugs, getCategories } from "@/lib/data";
import { BATCHES, SITE_URL } from "@/lib/site";
import { PRODUCTS_PER_SITEMAP } from "@/lib/sitemapXml";

// Products after the first 40,000 are in /sitemap-2.xml and /sitemap-3.xml (listed in robots.txt).
const LEGAL = ["about", "contact", "privacy", "terms", "affiliate-disclosure"];

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories] = await Promise.all([getAllProductSlugs(PRODUCTS_PER_SITEMAP), getCategories()]);
  const now = new Date();
  return [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "hourly", priority: 1 },
    ...BATCHES.map((b) => ({ url: `${SITE_URL}/under-${b}`, lastModified: now, changeFrequency: "hourly" as const, priority: 0.9 })),
    { url: `${SITE_URL}/price-drops`, lastModified: now, changeFrequency: "hourly", priority: 0.8 },
    { url: `${SITE_URL}/coupons`, lastModified: now, changeFrequency: "daily", priority: 0.7 },
    // Root and sub-category pages.
    ...categories.map((c) => ({ url: `${SITE_URL}/category/${c.slug}`, lastModified: now, changeFrequency: "daily" as const, priority: c.parentId == null ? 0.8 : 0.7 })),
    ...LEGAL.map((p) => ({ url: `${SITE_URL}/${p}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.3 })),
    ...products.map((p) => ({ url: `${SITE_URL}/product/${p.slug}`, lastModified: p.updatedAt ? new Date(p.updatedAt) : now, changeFrequency: "daily" as const, priority: 0.6 })),
  ];
}
