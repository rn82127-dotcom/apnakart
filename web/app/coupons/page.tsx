import Link from "next/link";
import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { COUPONS_EMPTY, CouponCard } from "@/components/Coupons";
import { StoreBadge } from "@/components/StoreBadge";
import { getCouponsByStore } from "@/lib/data";
import { STORES } from "@/lib/stores";

export const revalidate = 3600; // product_cards_mv refreshes hourly

export const metadata: Metadata = {
  title: "Coupons and bank offers for Flipkart, Shopsy, JioMart, Snapdeal and Croma",
  description: "Active coupon codes and bank offers, grouped by store. Copy a code in one tap.",
  alternates: { canonical: "/coupons" },
};

export default async function CouponsPage() {
  const groups = await getCouponsByStore();
  const n = groups.reduce((s, g) => s + g.coupons.length, 0);
  return (
    <SiteShell>
      <div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link><span>›</span><span>Coupons</span>
        </nav>
        <div className="page-head">
          <h1>Coupons &amp; Bank Offers</h1>
          <p>
            {n ? `${n} active ${n === 1 ? "offer" : "offers"}, grouped by store.` : "Active coupon codes and bank offers, grouped by store."} Always
            check the final price on the store before you pay.
          </p>
        </div>
        {groups.length ? (
          groups.map((g) => (
            <section className="cp-group" key={g.store} id={g.store}>
              <h3><StoreBadge store={g.store} className="sbi" size={24} />{STORES[g.store].name}</h3>
              <div className="row cps cp-grid">
                {g.coupons.map((c) => (
                  <CouponCard key={c.id} c={c} />
                ))}
              </div>
            </section>
          ))
        ) : (
          <div className="empty" style={{ marginTop: 24 }}>{COUPONS_EMPTY}</div>
        )}
      </div>
    </SiteShell>
  );
}
