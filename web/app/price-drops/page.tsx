import Link from "next/link";
import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { Listing } from "@/components/Listing";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { getCategories, getDropCount, queryProducts } from "@/lib/data";
import { MAX_PRICE } from "@/lib/site";

export const revalidate = 3600; // product_cards_mv refreshes hourly

export const metadata: Metadata = {
  title: "Price drops today: products under ₹999 that just got cheaper",
  description: "Products under ₹999 whose price fell since our last check across Flipkart, Shopsy, JioMart, Snapdeal and Croma.",
  alternates: { canonical: "/price-drops" },
};

export default async function PriceDropsPage() {
  const [dropCount, categories] = await Promise.all([getDropCount(), getCategories()]);
  const realDrops = (dropCount ?? 0) > 0;
  const base = realDrops ? { max: MAX_PRICE, dropOnly: true, sort: "drop" as const } : { max: MAX_PRICE, sort: "disc" as const };
  const feed = await queryProducts(base);

  return (
    <SiteShell>
      <div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link><span>›</span><span>Price Drops</span>
        </nav>
        <div className="page-head">
          {realDrops ? (
            <>
              <h1>Today&apos;s Price Drops</h1>
              <p>
                {(dropCount ?? 0).toLocaleString("en-IN")} products got cheaper since our previous price check. Biggest rupee drop first.
              </p>
            </>
          ) : (
            <>
              <h1>Biggest discounts today</h1>
              <p>
                {dropCount === 0
                  ? "No price drops recorded yet: we need two price checks to spot a drop, and they will show here as soon as prices fall."
                  : "Price drops show here as soon as we record a price falling between two checks."}{" "}
                Meanwhile, these are today&apos;s biggest discounts off MRP.
              </p>
            </>
          )}
        </div>
        <Listing
          initial={feed}
          categories={categories}
          batch={MAX_PRICE}
          base={base}
          title={realDrops ? "Price Drops" : "Biggest discounts"}
        />
        <RecentlyViewed />
      </div>
    </SiteShell>
  );
}
