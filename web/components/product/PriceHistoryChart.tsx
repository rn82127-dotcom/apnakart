"use client";
import { useId, useMemo, useState } from "react";
import { inr } from "@/lib/format";
import type { PricePoint } from "@/lib/types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const label = (d: string) => `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}`;

/** 30/90-day price history as a pure SVG chart (no chart library). */
export function PriceHistoryChart({ history }: { history: PricePoint[] }) {
  const [range, setRange] = useState<30 | 90>(90);
  const gid = useId().replace(/:/g, "");
  const data = useMemo(() => history.slice(-range), [history, range]);

  if (data.length < 2) {
    return (
      <div className="pd-card">
        <div className="pd-ch"><h2>Price History</h2></div>
        <p style={{ color: "var(--mut)", fontSize: 13 }}>Price history will appear after a few price checks.</p>
      </div>
    );
  }

  const prices = data.map((d) => d.price);
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  const avg = Math.round(prices.reduce((a, b) => a + b, 0) / prices.length);
  const cur = prices[prices.length - 1];

  const W = 400, H = 230, L = 8, R = 46, T = 14, B = 28;
  const pw = W - L - R, ph = H - T - B;
  const span = Math.max(10, hi - lo);
  const top = hi + span * 0.15, bot = Math.max(0, lo - span * 0.25);
  const xs = (i: number) => L + (i * pw) / (data.length - 1);
  const ys = (v: number) => T + ((top - v) / (top - bot)) * ph;

  // Step line: history is stored on change, so steps are the honest shape.
  let path = `M${xs(0)},${ys(prices[0])}`;
  for (let i = 1; i < prices.length; i++) path += ` H${xs(i)} V${ys(prices[i])}`;
  const lastX = xs(prices.length - 1), lastY = ys(cur);
  const grid = [0, 1, 2, 3].map((k) => Math.round(bot + ((top - bot) * (k + 0.5)) / 4));
  const ticks = [0, 1, 2, 3, 4, 5, 6].map((k) => Math.round((k * (data.length - 1)) / 6));
  const verdict = cur <= lo ? "Lowest price in this period · Good time to buy →" : cur <= avg ? "Below average · Fair time to buy" : "Above average · Consider an alert";

  return (
    <div className="pd-card">
      <div className="pd-ch">
        <h2>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="7" fill="#5B2EE6" /><path d="M5 15l4-4 3 3 6-6" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          Price History
        </h2>
        <div className="pd-tog" role="group" aria-label="History range">
          {([30, 90] as const).map((r) => (
            <button key={r} className={range === r ? "pd-on" : ""} aria-pressed={range === r} onClick={() => setRange(r)}>
              {r} days
            </button>
          ))}
        </div>
      </div>
      <div className="pd-sc">
        <div className="pd-lo">Lowest<b>{inr(lo)}</b></div>
        <div className="pd-hi">Highest<b>{inr(hi)}</b></div>
        <div>Average<b>{inr(avg)}</b></div>
        <div className="pd-dr">{verdict}</div>
      </div>
      <div className="pd-chart" role="img" aria-label={`Price over the last ${range} days, from ${inr(prices[0])} to ${inr(cur)}`}>
        <svg viewBox={`0 0 ${W} ${H}`}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#8B3DFF" stopOpacity=".35" />
              <stop offset="1" stopColor="#8B3DFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          {grid.map((v) => (
            <g key={v}>
              <line x1={L} x2={L + pw} y1={ys(v)} y2={ys(v)} stroke="#EEEBF8" strokeDasharray="3 4" />
              <text x={W - 4} y={ys(v) + 4} textAnchor="end">₹{v}</text>
            </g>
          ))}
          {ticks.map((i, k) => (
            <text key={k} x={xs(i)} y={H - 6} textAnchor={k === 0 ? "start" : k === 6 ? "end" : "middle"}>
              {label(data[i].date)}
            </text>
          ))}
          <path d={`${path} L${lastX},${T + ph} L${L},${T + ph}Z`} fill={`url(#${gid})`} />
          <path d={path} fill="none" stroke="#5B2EE6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <g transform={`translate(${lastX - 60},${Math.max(0, lastY - 44)})`}>
            <rect width="54" height="28" rx="9" fill="#1B1F5E" />
            <path d="M40 28l6 6 2-6z" fill="#1B1F5E" />
            <text x="27" y="19" textAnchor="middle" style={{ fill: "#fff", font: "700 13px var(--font-poppins)" }}>{inr(cur)}</text>
          </g>
          <circle cx={lastX} cy={lastY} r="6" fill="#E5303B" stroke="#fff" strokeWidth="2.5" />
        </svg>
      </div>
    </div>
  );
}
