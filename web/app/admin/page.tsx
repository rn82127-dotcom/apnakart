import Link from "next/link";
import { ClicksChart } from "@/components/admin/ClicksChart";
import { AdminShell } from "@/components/admin/AdminShell";
import { RunStatus } from "@/components/admin/RunStatus";
import { StoreBadge } from "@/components/StoreBadge";
import {
  BarsIcon, BellIcon, BoxIcon, ChevronRightIcon, PulseIcon, SettingsIcon, ShieldCheckIcon, TagIcon, TreeIcon, UploadIcon, XIcon,
} from "@/components/icons";
import { getOverview, requireAdminPage } from "@/lib/admin";
import { getAdminDashboard } from "@/lib/data";
import { duration, timeAgo } from "@/lib/format";
import { STORES } from "@/lib/stores";
import type { StoreSlug } from "@/lib/types";

export const dynamic = "force-dynamic";

const BATCH_BARS: Record<number, string> = {
  199: "linear-gradient(90deg,#FF9F2E,#ef4444)",
  299: "linear-gradient(90deg,#38bdf8,#1f5bff)",
  499: "linear-gradient(90deg,#34d399,#0f9f6e)",
  999: "linear-gradient(90deg,#8B3DFF,#5B2EE6)",
};

const SCREENS = [
  { href: "/admin/approval", label: "Approval Queue", desc: "Review new products", Icon: ShieldCheckIcon, tile: "ad-t-pu" },
  { href: "/admin/products", label: "Products", desc: "Search, edit, bulk actions", Icon: BoxIcon, tile: "ad-t-blue" },
  { href: "/admin/import", label: "CSV Import", desc: "Bulk add, update, delete", Icon: UploadIcon, tile: "ad-t-or" },
  { href: "/admin/categories", label: "Categories", desc: "Roots, leaves, search queries", Icon: TreeIcon, tile: "ad-t-gr" },
  { href: "/admin/coupons", label: "Coupons & Offers", desc: "Codes and bank offers", Icon: TagIcon, tile: "ad-t-or" },
  { href: "/admin/analytics", label: "Clicks Analytics", desc: "Clicks by day, product, store", Icon: BarsIcon, tile: "ad-t-pu" },
  { href: "/admin/runs", label: "Scrape Runs", desc: "Every scraper run and error", Icon: PulseIcon, tile: "ad-t-blue" },
  { href: "/admin/settings", label: "Settings", desc: "Refresh, auto-approve, caps", Icon: SettingsIcon, tile: "ad-t-gr" },
];

export default async function AdminPage() {
  const admin = await requireAdminPage();
  const [d, { overview: o, runs, error }] = await Promise.all([getAdminDashboard(), getOverview()]);
  const maxBatch = Math.max(1, ...d.batches.map((b) => b.count));
  const st = o?.byStatus ?? {};
  const approved = st.approved ?? d.kpis.productsLive;
  const pending = st.pending ?? d.kpis.pending;
  const rejected = st.rejected ?? 0;
  const lastRun = runs[0] ?? null;

  const stores = Object.values(STORES).map((s) => {
    const rows = o?.byStore.filter((r) => r.store === s.slug) ?? [];
    const by = (k: string) => rows.find((r) => r.status === k)?.products ?? 0;
    return { slug: s.slug, name: s.name, approved: by("approved"), pending: by("pending"), rejected: by("rejected"), offers: o?.offersByStore[s.slug] ?? 0 };
  });
  const storeTotal = stores.reduce((a, s) => ({ approved: a.approved + s.approved, pending: a.pending + s.pending, rejected: a.rejected + s.rejected, offers: a.offers + s.offers }), { approved: 0, pending: 0, rejected: 0, offers: 0 });

  const kpis = [
    { label: "Products live", value: approved, tile: "ad-t-blue", Icon: BoxIcon, href: "/admin/products?status=approved", note: o ? `${o.liveCards.toLocaleString("en-IN")} on site (≤ ₹999, in stock)` : undefined },
    { label: "Pending approval", value: pending, tile: "ad-t-pu", Icon: ShieldCheckIcon, href: "/admin/approval", note: "Open the queue" },
    { label: "Rejected", value: rejected, tile: "ad-t-or", Icon: XIcon, href: "/admin/products?status=rejected", note: "Hidden from the site" },
    { label: "Active price alerts", value: d.kpis.activeAlerts, tile: "ad-t-gr", Icon: BellIcon, href: "/admin/analytics", note: `${d.kpis.clicksToday.toLocaleString("en-IN")} clicks today` },
  ];

  return (
    <AdminShell
      active="dashboard" email={admin.email} pending={pending} mock={admin.mock}
      title="Hello, Admin"
      subtitle={<>Welcome to the ApnaKart admin panel · last scrape {lastRun ? timeAgo(lastRun.finishedAt ?? lastRun.startedAt) : "never"}</>}
      actions={<Link className="ad-fetch" href="/admin/runs"><span className={`ad-gd${o && o.runsFailed7d ? " ad-gd-r" : ""}`} /><span className="ad-t">{o?.runsRunning ? `${o.runsRunning} scrape${o.runsRunning === 1 ? "" : "s"} running` : "Scraper idle"}</span></Link>}
      flash={{ error: error ? (/timeout/i.test(error) ? "Some dashboard stats timed out while the scraper is busy. Reload in a moment." : `Dashboard stats unavailable: ${error}`) : undefined }}
    >
      <section className="ad-kpis">
        {kpis.map(({ label, value, tile, Icon, href, note }) => (
          <Link className="ad-card ad-kpi ad-kpi-s ad-kpi-l" key={label} href={href}>
            <div className="ad-row">
              <div className={`ad-tile ${tile}`}><Icon size={30} style={{ color: "#fff" }} /></div>
              <div style={{ minWidth: 0 }}>
                <p className="ad-lb">{label}</p>
                <p className="ad-big">{value.toLocaleString("en-IN")}</p>
                {note && <p className="ad-mut">{note}</p>}
              </div>
            </div>
          </Link>
        ))}
      </section>

      <div className="ad-grid2">
        <section className="ad-card" id="stores">
          <div className="ad-ch"><h2>Products by store</h2><div className="ad-r"><Link className="ad-lnk" href="/admin/products">All products →</Link></div></div>
          <div className="ad-tscroll">
            <table className="ad-q ad-stt">
              <thead><tr><th>Store</th><th>Approved</th><th>Pending</th><th>Rejected</th><th>Offers</th></tr></thead>
              <tbody>
                {stores.map((s) => (
                  <tr key={s.slug}>
                    <td><Link className="ad-sl" href={`/admin/products?store=${s.slug}`}><StoreBadge store={s.slug as StoreSlug} size={28} className="" />{s.name}</Link></td>
                    <td className="ad-num">{s.approved.toLocaleString("en-IN")}</td>
                    <td className="ad-num">{s.pending ? <Link href={`/admin/approval?store=${s.slug}`} className="ad-tlink">{s.pending.toLocaleString("en-IN")}</Link> : 0}</td>
                    <td className="ad-num">{s.rejected.toLocaleString("en-IN")}</td>
                    <td className="ad-num">{s.offers.toLocaleString("en-IN")}</td>
                  </tr>
                ))}
                <tr className="ad-tot"><td>All stores <small className="ad-mut">(a product can be on several)</small></td><td className="ad-num">{storeTotal.approved.toLocaleString("en-IN")}</td><td className="ad-num">{storeTotal.pending.toLocaleString("en-IN")}</td><td className="ad-num">{storeTotal.rejected.toLocaleString("en-IN")}</td><td className="ad-num">{storeTotal.offers.toLocaleString("en-IN")}</td></tr>
              </tbody>
            </table>
          </div>
          {o && (o.uncategorised > 0 || o.noOffer > 0) && (
            <p className="ad-hint">
              {o.uncategorised > 0 && <><Link className="ad-tlink" href="/admin/products?cat=none">{o.uncategorised.toLocaleString("en-IN")} uncategorised</Link>&nbsp;·&nbsp;</>}
              {o.noOffer > 0 && <>{o.noOffer.toLocaleString("en-IN")} without any store offer</>}
            </p>
          )}
        </section>

        <section className="ad-card" id="health">
          <div className="ad-ch">
            <h2>Scraper Health</h2>
            <div className="ad-r">
              {o && o.runsFailed7d > 0 && <Link href="/admin/runs?status=failed" className="ad-pill ad-p-r">{o.runsFailed7d} failed (7d)</Link>}
              {o && o.runsPartial7d > 0 && <Link href="/admin/runs?status=partial" className="ad-pill ad-p-a">{o.runsPartial7d} partial (7d)</Link>}
              <Link className="ad-lnk" href="/admin/runs">All runs →</Link>
            </div>
          </div>
          <ul className="ad-tl">
            {runs.slice(0, 6).map((r) => (
              <li key={r.id}>
                <span className={`ad-d${r.status === "ok" ? "" : r.status === "failed" ? " ad-rd" : " ad-am"}`} />
                <div style={{ minWidth: 0 }}>
                  <b>{STORES[r.store as StoreSlug]?.name ?? r.store} <span className="ad-mut">#{r.id}</span></b>
                  <small>{timeAgo(r.startedAt)} · {duration(r.startedAt, r.finishedAt)} · fetched {r.fetched.toLocaleString("en-IN")} · failed {r.failed} · dupes {r.duplicates}</small>
                  {r.error && <small className="ad-errtxt ad-ell">{r.error}</small>}
                </div>
                <RunStatus status={r.status} />
              </li>
            ))}
            {!runs.length && <li><div><b>No runs yet</b><small>The scraper writes to scrape_runs on each run.</small></div></li>}
          </ul>
        </section>
      </div>

      <div className="ad-grid2">
        <ClicksChart data={d.clicksByDay} />
        <section className="ad-card" id="batches">
          <div className="ad-ch"><h2>Price Store Batches</h2><div className="ad-r"><Link className="ad-lnk" href="/under-999" target="_blank">View site →</Link></div></div>
          {d.batches.map((b) => (
            <div className="ad-bt" key={b.limit}>
              <b>₹{b.limit}</b>
              <div className="ad-trk"><i style={{ width: `${Math.round((b.count / maxBatch) * 100)}%`, background: BATCH_BARS[b.limit] }} /></div>
              <em>{b.count.toLocaleString("en-IN")}</em>
            </div>
          ))}
          <p className="ad-hint">Live products in each Price Store (best in-stock price).</p>
        </section>
      </div>

      <section className="ad-screens" aria-label="Admin screens">
        {SCREENS.map(({ href, label, desc, Icon, tile }) => (
          <Link key={href} href={href} className="ad-card ad-screen">
            <div className={`ad-tile ad-tile-sm ${tile}`}><Icon size={22} style={{ color: "#fff" }} /></div>
            <div style={{ minWidth: 0 }}><b>{label}</b><small>{desc}</small></div>
            <ChevronRightIcon size={18} />
          </Link>
        ))}
      </section>
    </AdminShell>
  );
}
