import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "About Us", alternates: { canonical: "/about" } };

export default function AboutPage() {
  return (
    <LegalPage title="About ApnaKart">
      <p>ApnaKart helps you find the lowest price on everyday products up to ₹999. We compare listings from Flipkart, Shopsy, JioMart, Snapdeal and Croma in one place, show price history, and list coupons and bank offers.</p>
      <h2>How it works</h2>
      <p>We collect public product prices from each store several times a day. Prices and stock can change on the store at any time, so always check the final price on the store before you buy.</p>
      <h2>How we earn</h2>
      <p>When you buy through our links, we may earn a small commission from the store or an affiliate network. You pay the same price. Read our <a href="/affiliate-disclosure">Affiliate Disclosure</a>.</p>
      <h2>Not a seller</h2>
      <p>ApnaKart does not sell products, take payments or handle delivery. Orders, returns and refunds are handled by the store you buy from.</p>
    </LegalPage>
  );
}
