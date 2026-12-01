import { productSitemap } from "@/lib/sitemapXml";

export const revalidate = 3600;

export function GET() {
  return productSitemap(2);
}
