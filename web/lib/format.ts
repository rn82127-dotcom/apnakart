export const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
export const pctOff = (price: number, mrp: number) => (mrp > price ? Math.round((1 - price / mrp) * 100) : 0);
export const compact = (n: number) =>
  n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k" : String(n);
export function timeAgo(iso: string, now = Date.now()) {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

/** "30 Nov, 02:29 pm" in India time. */
export const istDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

/** "4m 12s" between two ISO times (or until now). */
export function duration(fromIso: string, toIso?: string | null) {
  const s = Math.max(0, Math.round(((toIso ? new Date(toIso).getTime() : Date.now()) - new Date(fromIso).getTime()) / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

/**
 * Short card title: drops spec tails after the first comma, pipe, bracket or " - " / " with ",
 * then trims to `max` characters on a word boundary. The full title goes in a title attribute.
 */
export function shortTitle(title: string, max = 42): string {
  const clean = title.replace(/\s+/g, " ").trim();
  let t = clean.split(/\s*[,|(\[{]\s*|\s+[-–—:]\s+|\s+with\s+|\s+for\s+(?=\w+\s+\w+)/i)[0].trim();
  if (t.length < 12) t = clean;
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  const sp = cut.lastIndexOf(" ");
  return (sp > max * 0.6 ? cut.slice(0, sp) : t.slice(0, max)).replace(/[\s,.;:/&+-]+$/, "") + "…";
}
