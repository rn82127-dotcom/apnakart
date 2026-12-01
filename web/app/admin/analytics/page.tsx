/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { AdminShell } from "@/components/admin/AdminShell";
import { DayBars, ShareBars } from "@/components/admin/DayBars";
import { StoreBadge } from "@/components/StoreBadge";
import { BarsIcon, CartIcon, GridIcon, TrendIcon } from "@/components/icons";
import { getClickStats, pendingCount, requireAdminPage } from "@/lib/admin";
import { STORES } from "@/lib/stores";
import type { StoreSlug } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Clicks analytics" };

export default async function AdminAnalyticsPage(props: { searchParams: Promise<{ days?: string }> }) {
  const searchParams = await props.searchParams;
  const admin = await requireAdminPage();
  const days = searchParams.days === "30" ? 30 : 7;
  const [st, pending] = await Promise.all([getClickStats(days), pendingCount()]);
  const trend = st.prevTotal ? Math.round(((st.total - st.prevTotal) / st.prevTotal) * 100) : null;
  const perDay = st.total / days;
  const topStore = st.byStore[0];
  const topCat = st.byCategory[0];

  return (
    <AdminShell
      active="analytics" email={admin.email} pending={pending}
      title="Clicks Analytics"
      subtitle="Outbound affiliate clicks logged by /go/[offerId]. Days are India time."
      actions={
        <div className="ad-seg" role="tablist" aria-label="Range">
          <Link href="/admin/analytics" className={days === 7 ? "ad-on" : ""} aria-selected={days === 7} role="tab">Last 7 days</Link>
          <Link href="/admin/analytics?days=30" className={days === 30 ? "ad-on" : ""} aria-selected={days === 30} role="tab">Last 30 days</Link>
        </div>
      }
      flash={{ error: st.error ?? undefined }}
    >
      <section className="ad-kpis">
        <Kpi tile="ad-t-pu" Icon={BarsIcon} label={`Clicks, last ${days} days`} value={st.total.toLocaleString("en-IN")}
          note={trend == null ? "No earlier data" : `${trend >= 0 ? "↑ +" : "↓ "}${trend}% vs previous ${days} days`} good={trend == null || trend >= 0} />
        <Kpi tile="ad-t-blue" Icon={TrendIcon} label="Average per day" value={perDay.toFixed(perDay < 10 ? 1 : 0)} />
        <Kpi tile="ad-t-or" Icon={CartIcon} label="Top store" value={topStore ? topStore.name : "–"} note={topStore ? `${topStore.clicks.toLocaleString("en-IN")} clicks` : undefined} />
        <Kpi tile="ad-t-gr" Icon={GridIcon} label="Top category" value={topCat ? topCat.name : "–"} note={topCat ? `${topCat.clicks.toLocaleString("en-IN")} clicks` : undefined} />
      </section>

      <div className="ad-grid2">
        <section className="ad-card">
          <div className="ad-ch"><h2>Clicks over time <small>(last {days} days)</small></h2></div>
          <DayBars data={st.byDay} />
          {st.total === 0 && <p className="ad-hint">No clicks in this range yet. Every &quot;Buy&quot; tap on the site is logged here.</p>}
        </section>
        <section className="ad-card">
          <div className="ad-ch"><h2>By store</h2></div>
          <ShareBars
            empty="No store clicks yet."
            rows={st.byStore.map((s) => ({
              key: s.store,
              label: STORES[s.store as StoreSlug] ? <span className="ad-sl"><StoreBadge store={s.store as StoreSlug} size={22} className="" />{s.name}</span> : s.name,
              value: s.clicks,
            }))}
          />
        </section>
      </div>

      <div className="ad-grid2">
        <section className="ad-card">
          <div className="ad-ch"><h2>Top products</h2></div>
          {st.topProducts.length ? (
            <table className="ad-q">
              <thead><tr><th>#</th><th>Product</th><th style={{ textAlign: "right" }}>Clicks</th></tr></thead>
              <tbody>
                {st.topProducts.map((p, i) => (
                  <tr key={p.id}>
                    <td className="ad-num">{i + 1}</td>
                    <td><div className="ad-pr"><img src={p.image || "/img/cat-earbuds.jpg"} alt="" referrerPolicy="no-referrer" /><div style={{ minWidth: 0 }}><b className="ad-clamp">{p.title}</b><small><Link className="ad-tlink" href={`/product/${p.slug}`} target="_blank">View on site</Link></small></div></div></td>
                    <td className="ad-price" style={{ textAlign: "right" }}>{p.clicks.toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="ad-empty">No product clicks in this range yet.</p>}
        </section>
        <section className="ad-card">
          <div className="ad-ch"><h2>By category</h2></div>
          <ShareBars empty="No category clicks yet." rows={st.byCategory.map((c) => ({ key: c.slug, label: c.name, value: c.clicks }))} />
        </section>
      </div>
    </AdminShell>
  );
}

function Kpi({ tile, Icon, label, value, note, good = true }: { tile: string; Icon: typeof BarsIcon; label: string; value: string; note?: string; good?: boolean }) {
  return (
    <div className="ad-card ad-kpi ad-kpi-s">
      <div className="ad-row">
        <div className={`ad-tile ${tile}`}><Icon size={28} style={{ color: "#fff" }} /></div>
        <div style={{ minWidth: 0 }}>
          <p className="ad-lb">{label}</p>
          <p className="ad-big ad-ell">{value}</p>
          {note && <p className={good ? "ad-delta" : "ad-delta ad-neg"}>{note}</p>}
        </div>
      </div>
    </div>
  );
}
