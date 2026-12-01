import Link from "next/link";
import { AdminShell } from "@/components/admin/AdminShell";
import { Pager } from "@/components/admin/ProductTable";
import { RunStatus } from "@/components/admin/RunStatus";
import { StoreBadge } from "@/components/StoreBadge";
import { listRuns, pendingCount, requireAdminPage } from "@/lib/admin";
import { duration, istDateTime, timeAgo } from "@/lib/format";
import { STORES } from "@/lib/stores";
import type { StoreSlug } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Scrape runs" };

export default async function AdminRunsPage(props: { searchParams: Promise<{ store?: string; status?: string; page?: string }> }) {
  const searchParams = await props.searchParams;
  const admin = await requireAdminPage();
  const f = { store: searchParams.store || undefined, status: searchParams.status || undefined };
  const [runs, pending] = await Promise.all([listRuns({ ...f, page: Number(searchParams.page) || 1 }), pendingCount()]);
  const qs = new URLSearchParams(Object.entries({ ...f, page: searchParams.page }).filter(([, v]) => v) as [string, string][]).toString();
  const back = "/admin/runs" + (qs ? `?${qs}` : "");

  return (
    <AdminShell
      active="runs" email={admin.email} pending={pending}
      title="Scrape Runs"
      subtitle={<>{runs.total.toLocaleString("en-IN")} runs logged by the scraper in scrape_runs. Times are India time.</>}
    >
      <form className="ad-card ad-filters" action="/admin/runs" method="get">
        <select name="store" defaultValue={f.store ?? ""} aria-label="Store">
          <option value="">All stores</option>
          {Object.values(STORES).map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
        </select>
        <select name="status" defaultValue={f.status ?? ""} aria-label="Status">
          <option value="">All statuses</option>
          {["running", "ok", "partial", "failed"].map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
        </select>
        <button className="ad-cta" type="submit">Filter</button>
        {(f.store || f.status) && <Link className="ad-lnk" href="/admin/runs">Reset</Link>}
      </form>

      <section className="ad-card ad-tcard">
        {runs.rows.length ? (
          <div className="ad-tscroll">
            <table className="ad-q ad-runs">
              <thead><tr><th>Run</th><th>Store</th><th>Status</th><th>Started</th><th>Duration</th><th>Fetched</th><th>Failed</th><th>Duplicates</th><th>Error</th></tr></thead>
              <tbody>
                {runs.rows.map((r) => (
                  <tr key={r.id} className={r.status === "failed" ? "ad-bad" : ""}>
                    <td className="ad-mono">#{r.id}</td>
                    <td><span className="ad-sl">{STORES[r.store as StoreSlug] && <StoreBadge store={r.store as StoreSlug} size={24} className="" />}{STORES[r.store as StoreSlug]?.name ?? r.store}</span></td>
                    <td><RunStatus status={r.status} /></td>
                    <td>{istDateTime(r.startedAt)}<small className="ad-mut ad-blk">{timeAgo(r.startedAt)}</small></td>
                    <td>{duration(r.startedAt, r.finishedAt)}{!r.finishedAt && <small className="ad-mut ad-blk">so far</small>}</td>
                    <td className="ad-num">{r.fetched.toLocaleString("en-IN")}</td>
                    <td className={`ad-num${r.failed ? " ad-errtxt" : ""}`}>{r.failed.toLocaleString("en-IN")}</td>
                    <td className="ad-num">{r.duplicates.toLocaleString("en-IN")}</td>
                    <td className="ad-errcell" title={r.error ?? ""}>{r.error ?? <span className="ad-mut">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="ad-empty">No runs match. The scraper writes a row here each time it runs.</p>}
      </section>
      <Pager back={back} page={runs.page} pages={runs.pages} total={runs.total} per={50} />
    </AdminShell>
  );
}
