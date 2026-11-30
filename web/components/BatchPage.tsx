import Link from "next/link";
import type { Metadata } from "next";
import { SiteShell } from "./SiteShell";
import { Listing } from "./Listing";
import { RecentlyViewed } from "./RecentlyViewed";
import { getCategories, getProducts } from "@/lib/data";
import { BATCHES, SITE_NAME } from "@/lib/site";

export function batchMetadata(limit: number): Metadata {
  const title = `Best deals under ₹${limit}: compare prices across stores`;
  const description = `Hand-picked products under ₹${limit} from Flipkart, Shopsy, JioMart and Snapdeal. Compare store prices, see price history and grab coupons on ${SITE_NAME}.`;
  return {
    title,
    description,
    alternates: { canonical: `/under-${limit}` },
    openGraph: { title, description, url: `/under-${limit}` },
  };
}

export async function BatchPage({ limit }: { limit: number }) {
  const [products, categories] = await Promise.all([getProducts({ maxPrice: limit, limit: 400 }), getCategories()]);
  return (
    <SiteShell>
      <div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link><span>›</span><span>Under ₹{limit}</span>
        </nav>
        <div className="page-head">
          <h1>Products under ₹{limit}</h1>
          <p>
            {products.length.toLocaleString("en-IN")} deals under ₹{limit}, compared across Flipkart, Shopsy, JioMart and Snapdeal.
            Prices refresh every hour.
          </p>
          <div className="batch-links">
            {BATCHES.map((b) => (
              <Link key={b} href={`/under-${b}`} className={b === limit ? "on" : ""}>Under ₹{b}</Link>
            ))}
          </div>
        </div>
        <Listing products={products} categories={categories} batch={limit} title={`₹${limit} Store`} />
        <RecentlyViewed />
      </div>
    </SiteShell>
  );
}
