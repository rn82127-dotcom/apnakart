const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Bar chart of counts per day (7 or 30 bars), in the admin preview's purple/saffron bar style. */
export function DayBars({ data }: { data: { date: string; count: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const step = max <= 4 ? 1 : Math.ceil(max / 4 / 5) * 5;
  const top = step * 4;
  const peak = data.reduce((m, d, i) => (d.count > data[m].count ? i : m), 0);
  const dense = data.length > 10;
  const label = (iso: string, i: number) => {
    const d = new Date(iso + "T00:00:00Z");
    if (!dense) return DAYS[d.getUTCDay()];
    return i % 5 === 0 || i === data.length - 1 ? `${d.getUTCDate()}/${d.getUTCMonth() + 1}` : "";
  };
  return (
    <div className={dense ? "ad-dense" : ""}>
      <div className="ad-bars">
        <div className="ad-yax">{[0, 1, 2, 3, 4].map((k) => <span key={k}>{(step * k).toLocaleString("en-IN")}</span>)}</div>
        <div className="ad-plot">
          {data.map((d, i) => (
            <div key={d.date} className={`ad-bar${i === peak && d.count > 0 ? " ad-hi" : ""}`} title={`${d.date}: ${d.count} clicks`}>
              {!dense && <span>{d.count.toLocaleString("en-IN")}</span>}
              <i style={{ height: `${d.count ? Math.max(4, (d.count / top) * 180) : 2}px` }} />
            </div>
          ))}
        </div>
      </div>
      <div className="ad-xl">{data.map((d, i) => <span key={d.date}>{label(d.date, i)}</span>)}</div>
    </div>
  );
}

const GRADS = [
  "linear-gradient(90deg,#8B3DFF,#5B2EE6)", "linear-gradient(90deg,#FF9F2E,#FF7A1A)", "linear-gradient(90deg,#38bdf8,#1f5bff)",
  "linear-gradient(90deg,#34d399,#0f9f6e)", "linear-gradient(90deg,#f472b6,#db2777)",
];

/** Horizontal share bars (label · bar · value). */
export function ShareBars({ rows, empty }: { rows: { key: string; label: React.ReactNode; value: number; color?: string }[]; empty: string }) {
  if (!rows.length) return <p className="ad-empty">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div>
      {rows.map((r, i) => (
        <div className="ad-bt ad-bt-w" key={r.key}>
          <b>{r.label}</b>
          <div className="ad-trk"><i style={{ width: `${Math.max(2, Math.round((r.value / max) * 100))}%`, background: r.color ?? GRADS[i % GRADS.length] }} /></div>
          <em>{r.value.toLocaleString("en-IN")}</em>
        </div>
      ))}
    </div>
  );
}
