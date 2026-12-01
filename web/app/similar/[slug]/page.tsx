import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { Listing } from "@/components/Listing";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { getCategories, getProductDetail, queryProducts, similarCeiling, similarScope } from "@/lib/data";
import { inr } from "@/lib/format";

export const revalidate = 3600;

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const params = await props.params;
  const d = await getProductDetail(params.slug);
  if (!d) return { title: "Product not found" };
  const under = similarCeiling(d.card.price);
  return {
    title: `Products similar to ${d.card.title.slice(0, 60)} under ${inr(under)}`,
    alternates: { canonical: `/similar/${d.card.slug}` },
    robots: { index: false, follow: true },
  };
}

/** "View all" target of the product page's similar-products strip: every match, with filters and Load more. */
export default async function SimilarPage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const d = await getProductDetail(params.slug);
  if (!d) notFound();
  const { card } = d;
  const { scope, under } = await similarScope(card);
  const [feed, categories] = await Promise.all([queryProducts({ max: under, scope }), getCategories()]);
  const scopeName = categories.find((c) => c.slug === scope)?.name ?? card.categoryName;

  return (
    <SiteShell>
      <div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link><span>›</span>
          <Link href={`/category/${scope}`}>{scopeName}</Link><span>›</span>
          <Link href={`/product/${card.slug}`}>{card.title.slice(0, 40)}{card.title.length > 40 ? "…" : ""}</Link><span>›</span>
          <span>Similar products</span>
        </nav>
        <div className="page-head">
          <h1>Similar products under {inr(under)}</h1>
          <p>
            {feed.total.toLocaleString("en-IN")} {scopeName.toLowerCase()} under {inr(under)}, like{" "}
            <Link href={`/product/${card.slug}`} style={{ color: "var(--pur1)", fontWeight: 600 }}>{card.title.slice(0, 60)}</Link>. Compare prices across stores.
          </p>
        </div>
        <Listing
          initial={feed}
          categories={categories}
          batch={under}
          base={{ max: under, scope }}
          categoryFilter={categories.some((c) => c.slug === scope && c.parentId == null) ? "children" : "none"}
          title="Similar products"
        />
        <RecentlyViewed />
      </div>
    </SiteShell>
  );
}
