"use client";
import { useEffect, useMemo, useState } from "react";
import { BagIcon, FilterIcon, XIcon } from "./icons";
import { ProductCard } from "./ProductCard";
import { StoreBadge } from "./StoreBadge";
import { inr, pctOff } from "@/lib/format";
import { BATCHES } from "@/lib/site";
import { STORE_LIST } from "@/lib/stores";
import type { Category, ProductCard as P, StoreSlug } from "@/lib/types";

type SortKey = "low" | "disc" | "drop" | "pop" | "rate" | "new";
const SORTS: [SortKey, string][] = [
  ["low", "Lowest price"],
  ["disc", "Highest discount"],
  ["drop", "Biggest drop"],
  ["pop", "Popular"],
  ["rate", "Rating"],
  ["new", "Newest"],
];
const SORT_FN: Record<SortKey, (a: P, b: P) => number> = {
  low: (a, b) => a.price - b.price,
  disc: (a, b) => pctOff(b.price, b.mrp) - pctOff(a.price, a.mrp),
  drop: (a, b) => b.drop - a.drop,
  pop: (a, b) => b.popularity - a.popularity,
  rate: (a, b) => b.rating - a.rating,
  new: (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt),
};
const PAGE = 8;

interface Props {
  products: P[];
  categories: Category[];
  /** Price ceiling for this listing (₹199/299/499/999). */
  batch: number;
  /** Show ₹ tabs that switch the batch in place (homepage). */
  tabs?: boolean;
  title?: string;
  /** Hide the category filter (category pages). */
  lockCategory?: boolean;
}

export function Listing({ products, categories, batch: initialBatch, tabs = false, title, lockCategory = false }: Props) {
  const [batch, setBatch] = useState(initialBatch);
  const [max, setMax] = useState(initialBatch);
  const [stores, setStores] = useState<Set<StoreSlug>>(new Set());
  const [cats, setCats] = useState<Set<string>>(new Set());
  const [disc, setDisc] = useState(0);
  const [rate, setRate] = useState(0);
  const [dropOnly, setDropOnly] = useState(false);
  const [coupon, setCoupon] = useState(false);
  const [sort, setSort] = useState<SortKey>("low");
  const [shown, setShown] = useState(PAGE);
  const [q, setQ] = useState("");
  const [drawer, setDrawer] = useState(false);

  // Read ?q= and ?sort= from the URL (header search, "Grab the deal" link).
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const s = sp.get("sort") as SortKey | null;
    if (s && SORT_FN[s]) setSort(s);
    setQ(sp.get("q") ?? "");
  }, []);

  useEffect(() => setShown(PAGE), [batch, max, stores, cats, disc, rate, dropOnly, coupon, sort, q]);

  const minPrice = 0;
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return products
      .filter(
        (p) =>
          p.price <= max &&
          (!stores.size || stores.has(p.store)) &&
          (!cats.size || cats.has(p.categorySlug)) &&
          pctOff(p.price, p.mrp) >= disc &&
          p.rating >= rate &&
          (!dropOnly || p.drop > 0) &&
          (!coupon || p.hasCoupon) &&
          (!needle || `${p.title} ${p.brand ?? ""} ${p.categoryName}`.toLowerCase().includes(needle)),
      )
      .sort(SORT_FN[sort]);
  }, [products, max, stores, cats, disc, rate, dropOnly, coupon, sort, q]);

  const pickBatch = (v: number) => {
    setBatch(v);
    setMax(v);
  };
  const toggle = <T,>(set: Set<T>, v: T, fn: (s: Set<T>) => void) => {
    const n = new Set(set);
    n.has(v) ? n.delete(v) : n.add(v);
    fn(n);
  };
  const clearAll = () => {
    setStores(new Set());
    setCats(new Set());
    setDisc(0);
    setRate(0);
    setDropOnly(false);
    setCoupon(false);
    setMax(batch);
    setQ("");
  };

  const catName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? slug;
  const applied: [string, () => void][] = [];
  if (q) applied.push([`"${q}"`, () => setQ("")]);
  if (max < batch) applied.push([`Up to ${inr(max)}`, () => setMax(batch)]);
  stores.forEach((s) => applied.push([STORE_LIST.find((x) => x.slug === s)!.name, () => toggle(stores, s, setStores)]));
  cats.forEach((c) => applied.push([catName(c), () => toggle(cats, c, setCats)]));
  if (disc) applied.push([`${disc}%+ off`, () => setDisc(0)]);
  if (rate) applied.push([`${rate}★ & above`, () => setRate(0)]);
  if (dropOnly) applied.push(["Price drop only", () => setDropOnly(false)]);
  if (coupon) applied.push(["Has coupon", () => setCoupon(false)]);

  const pct = ((max - minPrice) / (batch - minPrice)) * 100;
  const presentCats = categories.filter((c) => products.some((p) => p.categorySlug === c.slug));

  return (
    <section className="sec" id="listing">
      <div className="sh">
        <h2>
          <span className="ic"><BagIcon /></span>
          <span>{title ?? `₹${batch} Store`}</span>
        </h2>
        {tabs && (
          <div className="tabs" role="tablist">
            {BATCHES.map((v) => (
              <button key={v} role="tab" aria-selected={v === batch} className={v === batch ? "on" : ""} onClick={() => pickBatch(v)}>
                ₹{v}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="lbar">
        <button className="fbtn" type="button" onClick={() => setDrawer(true)}>
          <FilterIcon />Filters
        </button>
        <span className="count">
          <b style={{ color: "var(--navy)" }}>{list.length}</b> products under {inr(batch)}
        </span>
        <label style={{ fontSize: 13, color: "var(--muted)" }}>
          Sort by{" "}
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            {SORTS.map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </select>
        </label>
      </div>

      {applied.length > 0 && (
        <div className="applied">
          {applied.map(([t, fn]) => (
            <span key={t}>
              {t}
              <button type="button" aria-label={`Remove ${t}`} onClick={fn}><XIcon /></button>
            </span>
          ))}
        </div>
      )}

      <div className="list">
        <aside className={`side${drawer ? " open" : ""}`} aria-label="Filters">
          <div className="top">
            <h3>Filters</h3>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button className="clr" type="button" onClick={clearAll}>Clear all</button>
              <button className="close" type="button" aria-label="Close filters" onClick={() => setDrawer(false)}><XIcon /></button>
            </div>
          </div>

          <h5>Price</h5>
          <input
            type="range"
            className="range"
            min={minPrice}
            max={batch}
            step={10}
            value={max}
            onChange={(e) => setMax(+e.target.value)}
            aria-label="Maximum price"
            style={{ ["--p" as string]: `${pct}%` }}
          />
          <div className="rv"><span>₹{minPrice}</span><b>Up to {inr(max)}</b></div>

          <h5>Store</h5>
          {STORE_LIST.map((s) => (
            <label key={s.slug}>
              <input type="checkbox" checked={stores.has(s.slug)} onChange={() => toggle(stores, s.slug, setStores)} />
              <StoreBadge store={s.slug} className="sbg" size={18} />
              {s.name}
            </label>
          ))}

          {!lockCategory && (
            <>
              <h5>Category</h5>
              {presentCats.map((c) => (
                <label key={c.slug}>
                  <input type="checkbox" checked={cats.has(c.slug)} onChange={() => toggle(cats, c.slug, setCats)} />
                  {c.name}
                </label>
              ))}
            </>
          )}

          <h5>Discount</h5>
          {[30, 50, 70].map((d) => (
            <label key={d}>
              <input type="checkbox" checked={disc === d} onChange={(e) => setDisc(e.target.checked ? d : 0)} />
              {d}% or more
            </label>
          ))}

          <h5>Rating</h5>
          {[4, 3].map((r) => (
            <label key={r}>
              <input type="checkbox" checked={rate === r} onChange={(e) => setRate(e.target.checked ? r : 0)} />
              {r}★ &amp; above
            </label>
          ))}

          <h5>Other</h5>
          <label><input type="checkbox" checked={dropOnly} onChange={(e) => setDropOnly(e.target.checked)} />Price drop only</label>
          <label><input type="checkbox" checked={coupon} onChange={(e) => setCoupon(e.target.checked)} />Has coupon</label>
        </aside>

        <div>
          <div className="grid">
            {list.slice(0, shown).map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
            {!list.length && <div className="empty">No products match these filters. Try clearing a few.</div>}
          </div>
          {list.length > shown && (
            <div className="lm">
              <button type="button" onClick={() => setShown((n) => n + PAGE)}>Load more</button>
            </div>
          )}
        </div>
      </div>
      <div className={`scrim${drawer ? " open" : ""}`} onClick={() => setDrawer(false)} />
    </section>
  );
}
