import { SiteShell } from "@/components/SiteShell";
import { Hero } from "@/components/Hero";
import { PriceStore } from "@/components/PriceStore";
import { Categories } from "@/components/Categories";
import { PriceDrops } from "@/components/PriceDrops";
import { Coupons } from "@/components/Coupons";
import { PromoCards } from "@/components/PromoCards";
import { Listing } from "@/components/Listing";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { getAllOffers, getBatchCounts, getCategories, getDropsFeed, mixByStore, queryProducts } from "@/lib/data";
import { MAX_PRICE } from "@/lib/site";

export const revalidate = 3600; // product_cards_mv refreshes hourly

const HOME_PAGE_SIZE = 32;

export default async function HomePage() {
  const [counts, categories, drops, coupons, feed] = await Promise.all([
    getBatchCounts(),
    getCategories(),
    getDropsFeed(24),
    getAllOffers(24),
    queryProducts({ max: MAX_PRICE, pageSize: HOME_PAGE_SIZE }),
  ]);
  const total = counts.find((c) => c.limit === MAX_PRICE)?.count ?? feed.total;
  const featured = drops.items.slice(0, 2);

  return (
    <SiteShell>
      <Hero productCount={total} dropsToday={drops.dropCount} featured={featured} />
      <div className="wrap">
        <PriceStore counts={counts} />
        <Categories categories={categories} />
        <PriceDrops items={drops.items} mode={drops.mode} />
        <Coupons coupons={mixByStore(coupons)} />
        <PromoCards />
        <Listing initial={feed} categories={categories} batch={MAX_PRICE} tabs pageSize={HOME_PAGE_SIZE} />
        <RecentlyViewed />
      </div>
    </SiteShell>
  );
}
