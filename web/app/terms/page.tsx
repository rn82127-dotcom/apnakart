import type { Metadata } from "next";
import { LegalPage, CONTACT_EMAIL } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Terms of Use", alternates: { canonical: "/terms" } };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use" updated="1 December 2026">
      <p>By using ApnaKart you agree to these terms. If you do not agree, please do not use the site.</p>
      <h2>What we provide</h2>
      <p>ApnaKart is a free price comparison service. We show prices, offers and coupons collected from third-party stores. We are not a seller and are not a party to any purchase you make.</p>
      <h2>Prices and accuracy</h2>
      <p>Prices are updated several times a day, but stores can change prices, stock, coupons and delivery charges at any time. The price on the store at checkout is final. We are not responsible for differences, expired coupons or errors in store data.</p>
      <h2>Purchases</h2>
      <p>All orders, payments, delivery, returns, refunds and warranties are between you and the store. Please read the store&apos;s own terms before buying.</p>
      <h2>Affiliate links</h2>
      <p>Some links earn us a commission at no extra cost to you. See our <a href="/affiliate-disclosure">Affiliate Disclosure</a>.</p>
      <h2>Acceptable use</h2>
      <ul>
        <li>Do not scrape, overload or attack the site, or misuse our forms.</li>
        <li>Do not copy our content for commercial use without permission.</li>
      </ul>
      <h2>Trademarks</h2>
      <p>Store names, logos and product images belong to their owners and are used only to identify the products and stores.</p>
      <h2>Limitation of liability</h2>
      <p>The site is provided &quot;as is&quot;. To the extent allowed by law, ApnaKart is not liable for any loss arising from your use of the site or from any purchase made on a third-party store.</p>
      <h2>Governing law</h2>
      <p>These terms are governed by the laws of India.</p>
      <h2>Contact</h2>
      <p>Email: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
    </LegalPage>
  );
}
