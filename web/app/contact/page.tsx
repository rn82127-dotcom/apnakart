import type { Metadata } from "next";
import { LegalPage, CONTACT_EMAIL } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Contact", alternates: { canonical: "/contact" } };

export default function ContactPage() {
  return (
    <LegalPage title="Contact Us">
      <p>Questions, a wrong price, a broken link, or a request about your data? Email us and we usually reply within 2 working days.</p>
      <p>Email: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      <h2>Order problems</h2>
      <p>We do not sell products. For an order, payment, delivery, return or refund, please contact the store you bought from.</p>
      <h2>Your data</h2>
      <p>To see, correct or delete your email from our price alerts or newsletter, email us from that address. See our <a href="/privacy">Privacy Policy</a>.</p>
    </LegalPage>
  );
}
