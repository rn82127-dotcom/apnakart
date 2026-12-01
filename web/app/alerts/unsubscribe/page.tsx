import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";
import { unsubscribe } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false, follow: false } };

export default async function UnsubscribePage(props: { searchParams: Promise<{ t?: string; done?: string }> }) {
  const { t = "", done } = await props.searchParams;
  if (done === "1")
    return (
      <LegalPage title="You're unsubscribed">
        <p>We won&apos;t send you any more alert emails. You can set a new alert on any product page whenever you like.</p>
        <p><Link href="/">Back to ApnaKart</Link></p>
      </LegalPage>
    );
  return (
    <LegalPage title="Unsubscribe from alerts">
      {done === "0" ? <p>This link is not valid any more. If you still get emails, reply to one and we&apos;ll remove you.</p> : <p>Stop all ApnaKart price and stock alert emails to this address?</p>}
      {done !== "0" && (
        <form action={unsubscribe}>
          <input type="hidden" name="t" value={t} />
          <button type="submit" className="btn-saf" style={{ marginTop: 8, border: 0, cursor: "pointer" }}>Unsubscribe</button>
        </form>
      )}
      <p><Link href="/">Back to ApnaKart</Link></p>
    </LegalPage>
  );
}
