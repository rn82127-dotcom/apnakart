/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { redirect } from "next/navigation";
import { approveProduct, rejectProduct } from "./actions";
import { signOut } from "./login/actions";
import { ClicksChart } from "@/components/admin/ClicksChart";
import { StoreBadge } from "@/components/StoreBadge";
import {
  BarsIcon, BellIcon, BoxIcon, CartIcon, CheckIcon, FlameIcon, HomeIcon, LogoutIcon, PulseIcon,
  SearchIcon, SettingsIcon, ShieldCheckIcon, TagIcon, UsersIcon, XIcon,
} from "@/components/icons";
import { getAdmin } from "@/lib/auth";
import { getAdminDashboard } from "@/lib/data";
import { inr, timeAgo } from "@/lib/format";
import { STORES } from "@/lib/stores";
import type { StoreSlug } from "@/lib/types";

export const dynamic = "force-dynamic";

const KPI_TILES = [
  { key: "productsLive", label: "Products live", tile: "ad-t-blue", Icon: BoxIcon },
  { key: "pending", label: "Pending approval", tile: "ad-t-pu", Icon: ShieldCheckIcon },
  { key: "activeAlerts", label: "Active alerts", tile: "ad-t-gr", Icon: BellIcon },
  { key: "clicksToday", label: "Clicks today", tile: "ad-t-or", Icon: UsersIcon },
] as const;

const BATCH_BARS: Record<number, string> = {
  199: "linear-gradient(90deg,#FF9F2E,#ef4444)",
  299: "linear-gradient(90deg,#38bdf8,#1f5bff)",
  499: "linear-gradient(90deg,#34d399,#0f9f6e)",
  999: "linear-gradient(90deg,#8B3DFF,#5B2EE6)",
};

export default async function AdminPage() {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  const d = await getAdminDashboard();
  const lastRun = d.runs.map((r) => r.finishedAt ?? r.startedAt).sort().pop();
  const maxBatch = Math.max(1, ...d.batches.map((b) => b.count));

  return (
    <div className="ad-app">
      <aside className="ad-side">
        <div className="ad-logo">
          <div className="ad-sq"><CartIcon size={24} style={{ color: "#fff" }} /></div>
          <div><b>Apna<i>Kart</i></b><small>Admin Panel</small></div>
        </div>
        <nav className="ad-nav">
          <a className="ad-on" href="#"><HomeIcon size={22} />Dashboard</a>
          <a href="#queue"><ShieldCheckIcon size={22} />Approval{d.kpis.pending > 0 && <span className="ad-badge">{d.kpis.pending}</span>}</a>
          {/* TODO: Products, Coupons, Batches, Alerts, Users, Settings screens */}
          <a href="#"><BoxIcon size={22} />Products</a>
          <a href="#"><TagIcon size={22} />Coupons &amp; Offers</a>
          <a href="#batches"><FlameIcon size={22} />Deals &amp; Batches</a>
          <a href="#"><BellIcon size={22} />Alerts</a>
          <a href="#health"><PulseIcon size={22} />Scraper Health</a>
          <a href="#clicks"><BarsIcon size={22} />Analytics</a>
          <a href="#"><SettingsIcon size={22} />Settings</a>
        </nav>
        <div className="ad-prof">
          <div className="ad-av"><UsersIcon size={22} style={{ color: "#5B2EE6" }} /></div>
          <div><b>Admin</b><small>{admin.email}</small></div>
        </div>
        <form action={signOut}>
          <button className="ad-out" type="submit" style={{ background: "none", border: 0, cursor: "pointer", font: "inherit" }}><LogoutIcon size={20} />Logout</button>
        </form>
      </aside>

      <main className="ad-main">
        <div className="ad-top">
          <label className="ad-search"><SearchIcon size={20} /><input placeholder="Search products, brands and more…" aria-label="Search" /></label>
          <div className="ad-fetch"><span className="ad-gd" /><span className="ad-t">Last fetch: {lastRun ? timeAgo(lastRun) : "never"}</span></div>
          <div className="ad-me">A</div>
        </div>
        {admin.mock && <p className="ad-mockbar">Mock mode: Supabase env is not set, showing sample data. Approve and reject do nothing.</p>}

        <div className="ad-hello">
          <div>
            <h1>Hello, Admin</h1>
            <p>Welcome to the ApnaKart admin panel</p>
          </div>
        </div>

        <section className="ad-kpis">
          {KPI_TILES.map(({ key, label, tile, Icon }) => (
            <div className="ad-card ad-kpi" key={key}>
              <div className="ad-row">
                <div className={`ad-tile ${tile}`}><Icon size={30} style={{ color: "#fff" }} /></div>
                <div><p className="ad-lb">{label}</p><p className="ad-big">{d.kpis[key].toLocaleString("en-IN")}</p></div>
              </div>
            </div>
          ))}
        </section>

        <div className="ad-grid2">
          <section className="ad-card" id="queue">
            <div className="ad-ch"><h2>Approval Queue <small>({d.queue.length})</small></h2></div>
            {d.queue.length ? (
              <table className="ad-q">
                <thead><tr><th>Product</th><th>Store</th><th>Price</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {d.queue.map((p) => (
                    <tr key={p.id}>
                      <td><div className="ad-pr"><img src={p.image} alt="" /><div><b>{p.title}</b><small>{p.note}</small></div></div></td>
                      <td><StoreBadge store={p.store as StoreSlug} size={34} className="" /><span className="sr-only">{STORES[p.store]?.name}</span></td>
                      <td className="ad-price">{inr(p.price)}</td>
                      <td><span className="ad-pill ad-p-a">Pending</span></td>
                      <td>
                        <div className="ad-acts">
                          <form action={approveProduct}><input type="hidden" name="id" value={p.id} /><button className="ad-ib ad-ok" aria-label={`Approve ${p.title}`}><CheckIcon size={18} /></button></form>
                          <form action={rejectProduct}><input type="hidden" name="id" value={p.id} /><button className="ad-ib ad-no" aria-label={`Reject ${p.title}`}><XIcon size={18} /></button></form>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="ad-empty">Nothing waiting for approval.</p>
            )}
          </section>

          <section className="ad-card" id="health">
            <div className="ad-ch"><h2>Scraper Health</h2></div>
            <ul className="ad-tl">
              {d.runs.map((r) => (
                <li key={r.store}>
                  <span className={`ad-d${r.status === "ok" ? "" : " ad-am"}`} />
                  <div>
                    <b>{STORES[r.store as StoreSlug]?.name ?? r.store}</b>
                    <small>{timeAgo(r.finishedAt ?? r.startedAt)} · Fetched {r.fetched.toLocaleString("en-IN")} · Failed {r.failed} · Duplicates {r.duplicates}</small>
                    {r.error && <small>{r.error}</small>}
                  </div>
                  <span className={`ad-pill ${r.status === "ok" ? "ad-p-g" : r.status === "running" ? "ad-p-b" : "ad-p-a"}`}>{r.status.toUpperCase()}</span>
                </li>
              ))}
              {!d.runs.length && <li><div><b>No runs yet</b><small>The hourly GitHub Action writes to scrape_runs.</small></div></li>}
            </ul>
          </section>
        </div>

        <div className="ad-grid2">
          <ClicksChart data={d.clicksByDay} />
          <section className="ad-card" id="batches">
            <div className="ad-ch"><h2>Price Store Batches</h2><div className="ad-r"><Link className="ad-lnk" href="/under-999">View site →</Link></div></div>
            {d.batches.map((b) => (
              <div className="ad-bt" key={b.limit}>
                <b>₹{b.limit}</b>
                <div className="ad-trk"><i style={{ width: `${Math.round((b.count / maxBatch) * 100)}%`, background: BATCH_BARS[b.limit] }} /></div>
                <em>{b.count.toLocaleString("en-IN")}</em>
              </div>
            ))}
            <p className="ad-hint">Batch limits live in the settings table (key: batch_limits).</p>
          </section>
        </div>
      </main>
    </div>
  );
}
