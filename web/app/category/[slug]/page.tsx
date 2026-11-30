import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { Listing } from "@/components/Listing";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { getCategories, getCategory, getProducts } from "@/lib/data";

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getCategories()).map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const c = await getCategory(params.slug);
  if (!c) return { title: "Category not found" };
  const title = `${c.name} under ₹999: compare prices`;
  const description = `Best ${c.name.toLowerCase()} deals under ₹999. Compare prices across Flipkart, Shopsy, JioMart and Snapdeal, with price history and coupons.`;
  return { title, description, alternates: { canonical: `/category/${c.slug}` }, openGraph: { title, description } };
}

export default async function CategoryPage({ params }: { params: { slug: string } }) {
  const category = await getCategory(params.slug);
  if (!category) notFound();
  const [products, categories] = await Promise.all([getProducts({ category: category.slug, maxPrice: 999 }), getCategories()]);
  return (
    <SiteShell>
      <div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link><span>›</span><Link href="/#categories">Categories</Link><span>›</span><span>{category.name}</span>
        </nav>
        <div className="page-head">
          <h1>{category.name} under ₹999</h1>
          <p>{products.length} products, lowest store price first. Prices refresh every hour.</p>
        </div>
        <Listing products={products} categories={categories} batch={999} title={category.name} lockCategory />
        <RecentlyViewed />
      </div>
    </SiteShell>
  );
}
