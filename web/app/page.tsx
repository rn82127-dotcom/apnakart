import { SiteShell } from "@/components/SiteShell";
import { Hero } from "@/components/Hero";
import { PriceStore } from "@/components/PriceStore";
import { Categories } from "@/components/Categories";
import { PriceDrops } from "@/components/PriceDrops";
import { Coupons } from "@/components/Coupons";
import { PromoCards } from "@/components/PromoCards";
import { Listing } from "@/components/Listing";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { getBatchCounts, getCategories, getCoupons, getPriceDrops, getProducts } from "@/lib/data";

export const revalidate = 3600;

export default async function HomePage() {
  const [counts, categories, drops, coupons, products] = await Promise.all([
    getBatchCounts(),
    getCategories(),
    getPriceDrops(10),
    getCoupons(4),
    getProducts({ maxPrice: 999, limit: 400 }),
  ]);
  const total = counts.find((c) => c.limit === 999)?.count ?? products.length;
  const featured = [...products].sort((a, b) => b.drop - a.drop).slice(0, 2);

  return (
    <SiteShell>
      <Hero productCount={total} dropsToday={drops.length} featured={featured} />
      <div className="wrap">
        <PriceStore counts={counts} />
        <Categories categories={categories} />
        <PriceDrops items={drops} />
        <Coupons coupons={coupons} />
        <PromoCards />
        <Listing products={products} categories={categories} batch={499} tabs />
        <RecentlyViewed />
      </div>
    </SiteShell>
  );
}
