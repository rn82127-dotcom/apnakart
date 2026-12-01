import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";
import { confirmAlertEmail } from "@/lib/alerts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Confirm your alert", robots: { index: false, follow: false } };

export default async function ConfirmAlertPage(props: { searchParams: Promise<{ t?: string }> }) {
  const { t = "" } = await props.searchParams;
  const r = await confirmAlertEmail(t);
  return (
    <LegalPage title={r.ok ? "Your alerts are on" : "Link not valid"}>
      {r.ok ? (
        <p>
          {r.already ? "This email was already confirmed." : "Thanks, your email is confirmed."} We&apos;ll email {r.email} when a price drops to your target or an item is back in stock. Every email has a one-click unsubscribe link.
        </p>
      ) : (
        <p>This confirm link is not valid any more. Set the alert again on the product page and we&apos;ll send a fresh link.</p>
      )}
      <p><Link href="/">Back to ApnaKart</Link></p>
    </LegalPage>
  );
}
