import "server-only";
import { getAllProductSlugs } from "@/lib/data";
import { SITE_URL } from "@/lib/site";

/** Products per sitemap file; must match app/sitemap.ts (Google's limit is 50,000 URLs per file). */
export const PRODUCTS_PER_SITEMAP = 40_000;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);

/** Product sitemap number n (2, 3, ...): products after the first (n-1) × 40,000. */
export async function productSitemap(n: number): Promise<Response> {
  const rows = await getAllProductSlugs(PRODUCTS_PER_SITEMAP, (n - 1) * PRODUCTS_PER_SITEMAP);
  const now = new Date().toISOString();
  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    rows
      .map((p) => `<url><loc>${esc(`${SITE_URL}/product/${p.slug}`)}</loc><lastmod>${p.updatedAt ? new Date(p.updatedAt).toISOString() : now}</lastmod><changefreq>daily</changefreq><priority>0.6</priority></url>`)
      .join("\n") +
    `\n</urlset>\n`;
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
}
