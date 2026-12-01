import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Affiliate Disclosure", alternates: { canonical: "/affiliate-disclosure" } };

export default function AffiliateDisclosurePage() {
  return (
    <LegalPage title="Affiliate Disclosure" updated="1 December 2026">
      <p>ApnaKart is free to use. To keep it running, some &quot;Buy&quot; links on this site are affiliate links. If you click one and buy something, we may earn a small commission from the store or from an affiliate network such as Cuelinks, INRDeals or Admitad.</p>
      <ul>
        <li>You pay the same price. The commission never adds to your cost.</li>
        <li>Commissions do not decide which store we show as cheapest. Stores are ranked by price.</li>
        <li>Not every link earns a commission, and some stores have no affiliate programme with us.</li>
      </ul>
      <p>Prices are updated several times a day. Please check the final price on the store before you buy.</p>
    </LegalPage>
  );
}
