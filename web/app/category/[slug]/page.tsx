import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { Listing } from "@/components/Listing";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { childCategories, getCategories, queryProducts } from "@/lib/data";
import { MAX_PRICE } from "@/lib/site";

export const revalidate = 3600; // product_cards_mv refreshes hourly

// Pre-render root categories; sub-category pages render on first request (ISR).
export async function generateStaticParams() {
  return (await getCategories()).filter((c) => c.parentId == null).map((c) => ({ slug: c.slug }));
}

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const params = await props.params;
  const cats = await getCategories();
  const c = cats.find((x) => x.slug === params.slug);
  if (!c) return { title: "Category not found" };
  const title = `${c.name} under ₹999: compare prices`;
  const description = `Best ${c.name.toLowerCase()} deals under ₹999. Compare prices across Flipkart, Shopsy, JioMart, Snapdeal and Croma, with price history and coupons.`;
  return { title, description, alternates: { canonical: `/category/${c.slug}` }, openGraph: { title, description } };
}

export default async function CategoryPage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const categories = await getCategories();
  const category = categories.find((c) => c.slug === params.slug);
  if (!category) notFound();
  const root = category.parentId == null ? category : categories.find((c) => c.id === category.parentId) ?? null;
  const subs = category.parentId == null ? childCategories(categories, category.id) : [];
  const feed = await queryProducts({ max: MAX_PRICE, scope: category.slug });

  return (
    <SiteShell>
      <div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link><span>›</span><Link href="/#categories">Categories</Link><span>›</span>
          {root && root.slug !== category.slug && (
            <>
              <Link href={`/category/${root.slug}`}>{root.name}</Link><span>›</span>
            </>
          )}
          <span>{category.name}</span>
        </nav>
        <div className="page-head">
          <h1>{category.name} under ₹999</h1>
          <p>
            {feed.total.toLocaleString("en-IN")} products compared across Flipkart, Shopsy, JioMart, Snapdeal and Croma. Prices updated several times a day.
          </p>
          {subs.length > 0 && (
            <div className="batch-links" aria-label={`${category.name} sub-categories`}>
              <Link href={`/category/${category.slug}`} className="on">All {category.name}</Link>
              {subs.map((s) => (
                <Link key={s.slug} href={`/category/${s.slug}`}>{s.name}</Link>
              ))}
            </div>
          )}
          {root && root.slug !== category.slug && (
            <div className="batch-links" aria-label={`More in ${root.name}`}>
              <Link href={`/category/${root.slug}`}>All {root.name}</Link>
              {childCategories(categories, root.id).map((s) => (
                <Link key={s.slug} href={`/category/${s.slug}`} className={s.slug === category.slug ? "on" : ""}>{s.name}</Link>
              ))}
            </div>
          )}
        </div>
        <Listing
          initial={feed}
          categories={categories}
          batch={MAX_PRICE}
          base={{ max: MAX_PRICE, scope: category.slug }}
          categoryFilter={subs.length ? "children" : "none"}
          title={category.name}
        />
        <RecentlyViewed />
      </div>
    </SiteShell>
  );
}
