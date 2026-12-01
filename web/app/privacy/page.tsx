import type { Metadata } from "next";
import { LegalPage, CONTACT_EMAIL } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Privacy Policy", alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="1 December 2026">
      <p>This policy explains what personal data ApnaKart collects, why, and your rights under the Digital Personal Data Protection Act, 2023 (DPDP Act). ApnaKart is the Data Fiduciary for this data.</p>

      <h2>Data we collect</h2>
      <ul>
        <li><b>Email address</b>, only when you set a price alert or join the newsletter.</li>
        <li><b>Alert details</b>: the product, your target price and whether you want a back-in-stock alert.</li>
        <li><b>Click data</b>: when you click a "Buy" link we log the product, the store, the time, the page you came from, your browser type and a one-way hashed (not readable) form of your IP address, to count clicks and block bots.</li>
        <li><b>Form protection</b>: your IP address is kept for up to 24 hours to stop spam on our forms.</li>
      </ul>
      <p>We do not collect your name, phone number, address or payment details. Your wishlist and recently viewed items stay in your own browser and are not sent to us.</p>

      <h2>Why we use it</h2>
      <ul>
        <li>To send the price alerts and newsletter you asked for, and nothing else.</li>
        <li>To measure which deals are useful and to protect the site from abuse.</li>
      </ul>
      <p>We never sell or rent your email. We do not use it for advertising by third parties.</p>

      <h2>Your consent</h2>
      <p>By entering your email in a price alert or newsletter form, you give consent for us to process it for that purpose. We record the time of your consent. You can withdraw consent at any time, as easily as you gave it: use the unsubscribe link in any email, or email us. Withdrawal does not affect processing done before it.</p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Alert and newsletter emails: until you unsubscribe or ask us to delete them.</li>
        <li>Click logs: up to 12 months, then deleted or made anonymous.</li>
      </ul>

      <h2>Who we share it with</h2>
      <p>Only service providers that run the site for us: Supabase (database, Mumbai region), Vercel (hosting) and an email delivery provider (Brevo or Resend) that sends our alert emails. When you click a store link you leave ApnaKart, and the store and affiliate network handle your visit under their own privacy policies.</p>

      <h2>Your rights</h2>
      <p>Under the DPDP Act you can ask us to tell you what data we hold about you, correct it, delete it, or nominate another person to act for you. You can also raise a grievance with us. To do any of this, email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> from the address concerned. We will reply within 7 days and delete data within 30 days of a valid request. If you are not satisfied, you may complain to the Data Protection Board of India.</p>

      <h2>Children</h2>
      <p>ApnaKart is not meant for children under 18. We do not knowingly collect their data. If you think a child has given us an email, contact us and we will delete it.</p>

      <h2>Contact and grievance officer</h2>
      <p>Email: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>

      <h2>Changes</h2>
      <p>We will update this page when our practices change and show the new date at the top.</p>
    </LegalPage>
  );
}
