import Link from "next/link";
import { AdminShell } from "@/components/admin/AdminShell";
import { SubmitButton } from "@/components/admin/AdminClient";
import { pendingCount, requireAdminPage } from "@/lib/admin";
import { latestAffiliateChecks } from "@/lib/affiliate-check";
import { istDateTime, timeAgo } from "@/lib/format";
import { checkAffiliateLinks } from "./actions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Affiliate links" };

const host = (u: string | null) => { try { return u ? new URL(u).hostname : "–"; } catch { return "–"; } };

export default async function AdminAffiliatePage(props: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const searchParams = await props.searchParams;
  const admin = await requireAdminPage();
  const [checks, pending] = await Promise.all([latestAffiliateChecks(), pendingCount()]);

  return (
    <AdminShell
      active="affiliate" email={admin.email} pending={pending}
      title="Affiliate Links"
      subtitle="Follows one live /go link per store and flags any that land on the store without affiliate parameters."
      flash={searchParams}
    >
      <section className="ad-card">
        <form action={checkAffiliateLinks} style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <SubmitButton>Run link check</SubmitButton>
          <span className="ad-mut">Takes up to a minute. Networks are set per store in <Link className="ad-lnk" href="/admin/settings">Settings</Link>.</span>
        </form>
        <p className="ad-hint">Flipkart, Shopsy, Snapdeal and Croma send plain store links until an affiliate network approves them. Conversions and commission come from each network&apos;s own reports, not from our database.</p>
      </section>

      <section className="ad-card ad-tcard" style={{ marginTop: 16 }}>
        {checks.length ? (
          <div className="ad-tscroll">
            <table className="ad-q">
              <thead><tr><th>Store</th><th>Network</th><th>Result</th><th>Lands on</th><th>Hops</th><th>Checked</th></tr></thead>
              <tbody>
                {checks.map((c) => (
                  <tr key={c.storeId} className={c.ok ? "" : "ad-bad"}>
                    <td><b>{c.storeName}</b></td>
                    <td>{c.provider}</td>
                    <td><span className={`ad-pill ${c.ok ? "ad-p-g" : "ad-p-a"}`}>{c.ok ? "OK" : "Flagged"}</span><small className="ad-mut ad-blk">{c.reason}</small></td>
                    <td className="ad-errcell" title={c.finalUrl ?? ""}>{host(c.finalUrl)}</td>
                    <td title={c.hops.join("\n")}>{c.hops.map(host).join(" → ") || "–"}</td>
                    <td>{istDateTime(c.checkedAt)}<small className="ad-mut ad-blk">{timeAgo(c.checkedAt)}</small></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="ad-empty">No checks yet. Run the link check to test every store.</p>
        )}
      </section>
    </AdminShell>
  );
}
