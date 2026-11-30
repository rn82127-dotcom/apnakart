import type { AdminDashboard } from "@/lib/types";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Bar chart of affiliate clicks, last 7 days (data has 14; second week used for the trend pill). */
export function ClicksChart({ data }: { data: AdminDashboard["clicksByDay"] }) {
  const week = data.slice(-7);
  const prev = data.slice(-14, -7);
  const sum = (a: { count: number }[]) => a.reduce((s, d) => s + d.count, 0);
  const trend = sum(prev) ? Math.round(((sum(week) - sum(prev)) / sum(prev)) * 100) : 0;
  const max = Math.max(1, ...week.map((d) => d.count));
  const top = Math.ceil(max / 4 / 10) * 10 * 4 || 4;
  const peak = week.reduce((m, d, i) => (d.count > week[m].count ? i : m), 0);
  return (
    <section className="ad-card" id="clicks">
      <div className="ad-ch">
        <h2>Affiliate Clicks <small>(Last 7 days)</small></h2>
        <div className="ad-r"><span className={`ad-pill ${trend >= 0 ? "ad-p-g" : "ad-p-a"}`}>{trend >= 0 ? "↑ +" : "↓ "}{trend}%</span></div>
      </div>
      <div className="ad-bars">
        <div className="ad-yax">{[0, 1, 2, 3, 4].map((k) => <span key={k}>{Math.round((top * k) / 4).toLocaleString("en-IN")}</span>)}</div>
        <div className="ad-plot">
          {week.map((d, i) => (
            <div key={d.date} className={`ad-bar${i === peak ? " ad-hi" : ""}`}>
              <span>{d.count.toLocaleString("en-IN")}</span>
              <i style={{ height: `${Math.max(2, (d.count / top) * 180)}px` }} />
            </div>
          ))}
        </div>
      </div>
      <div className="ad-xl">{week.map((d) => <span key={d.date}>{DAYS[new Date(d.date + "T00:00:00Z").getUTCDay()]}</span>)}</div>
    </section>
  );
}
