/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { childCategories, getCategories, rootCategories } from "@/lib/data";

export const revalidate = 3600; // product_cards_mv refreshes hourly

export const metadata: Metadata = {
  title: "All categories under ₹999",
  description: "Browse every category and sub-category on ApnaKart and compare prices under ₹999.",
  alternates: { canonical: "/categories" },
};

export default async function CategoriesPage() {
  const cats = await getCategories();
  return (
    <SiteShell>
      <div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link><span>›</span><span>Categories</span>
        </nav>
        <div className="page-head">
          <h1>All categories</h1>
          <p>Pick a category, or jump straight to a sub-category.</p>
        </div>
        <div className="allcats">
          {rootCategories(cats).map((r) => (
            <section key={r.slug} className="allcat">
              <Link href={`/category/${r.slug}`} className="allcat-head">
                <img src={r.image} alt="" loading="lazy" />
                <h2>{r.name}</h2>
              </Link>
              <div className="batch-links">
                {childCategories(cats, r.id).map((s) => (
                  <Link key={s.slug} href={`/category/${s.slug}`}>{s.name}</Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </SiteShell>
  );
}
