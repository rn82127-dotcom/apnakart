"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BagIcon, FilterIcon, XIcon } from "./icons";
import { ProductCard } from "./ProductCard";
import { StoreLogo } from "./StoreLogo";
import { StarIcon } from "./icons";
import { inr } from "@/lib/format";
import { defaultFilters, filtersToParams, PAGE_SIZE, parseFilters, SORTS, type ListFilters, type ListResult, type SortKey } from "@/lib/listing";
import { BATCHES } from "@/lib/site";
import { STORE_LIST } from "@/lib/stores";

// Stores offered as filters: Myntra stays hidden until its products are scraped (it has none yet).
const FILTER_STORES = STORE_LIST.filter((s) => s.slug !== "myntra");
import type { Category, ProductCard as P, StoreSlug } from "@/lib/types";

interface Props {
  /** First page, rendered on the server with `base` filters. */
  initial: ListResult;
  /** All categories (roots and sub-categories). */
  categories: Category[];
  /** Price ceiling for this listing (₹199/299/499/999). */
  batch: number;
  /** Show ₹ tabs that switch the batch in place (homepage). */
  tabs?: boolean;
  title?: string;
  /** Fixed filters of this page (category scope, price-drops only, default sort). */
  base?: Partial<ListFilters>;
  /** Category filter: every root with its sub-categories, only the scope root's sub-categories, or none. */
  categoryFilter?: "all" | "children" | "none";
  pageSize?: number;
}

/** Same-page header searches (router.push to the current URL) arrive here as an event. */
export const SEARCH_EVENT = "ak-search";

/** Root categories shown in the filter sidebar before "See more". */
const SIDE_CATS = 10;

export function Listing({ initial, categories, batch: initialBatch, tabs = false, title, base = {}, categoryFilter = "all", pageSize = PAGE_SIZE }: Props) {
  const [batch, setBatch] = useState(initialBatch);
  const pageBase = useMemo(() => ({ ...base, max: batch, pageSize }), [base, batch, pageSize]);
  const [f, setF] = useState<ListFilters>(() => defaultFilters({ ...base, max: initialBatch, pageSize }));
  const [maxDraft, setMaxDraft] = useState(f.max);
  const hasPopular = !!initial.hasPopular;
  const [items, setItems] = useState<P[]>(initial.items);
  const [total, setTotal] = useState(initial.total);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(initial.hasMore);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState<null | (() => void)>(null);
  const [drawer, setDrawer] = useState(false);
  const [allCats, setAllCats] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const abort = useRef<AbortController | null>(null);
  const initialKey = useRef(filtersToParams(defaultFilters({ ...base, max: initialBatch, pageSize })).toString());

  const load = useCallback(async (filters: ListFilters, p: number, append: boolean) => {
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setLoading(true);
    setFailed(null);
    try {
      const qs = filtersToParams({ ...filters, page: p }, {}, true).toString();
      const res = await fetch(`/api/products?${qs}`, { signal: ctl.signal });
      if (!res.ok) throw new Error(String(res.status));
      const r = (await res.json()) as ListResult;
      setItems((prev) => {
        if (!append) return r.items;
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...r.items.filter((x) => !seen.has(x.id))];
      });
      setTotal(r.total);
      setHasMore(r.hasMore);
      setPage(p);
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        console.error("[listing]", e);
        // Never leave the old products on screen as if the filter had applied: show a retry instead.
        if (!append) setItems([]);
        setHasMore(false);
        setFailed(() => () => load(filters, p, append));
      }
    } finally {
      if (abort.current === ctl) setLoading(false);
    }
  }, []);

  // Pick up filters from the URL (?q= from header search, ?sort=, shared links).
  useEffect(() => {
    const parsed = parseFilters(new URLSearchParams(window.location.search), { ...base, max: initialBatch, pageSize });
    setF({ ...parsed, page: 0 });
    setMaxDraft(parsed.max);
    const onSearch = (e: Event) => setF((x) => ({ ...x, q: String((e as CustomEvent).detail ?? "") }));
    window.addEventListener(SEARCH_EVENT, onSearch);
    return () => window.removeEventListener(SEARCH_EVENT, onSearch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refetch page 1 whenever a filter changes; keep the URL shareable.
  const key = filtersToParams({ ...f, page: 0 }).toString();
  useEffect(() => {
    const qs = filtersToParams(f, pageBase).toString();
    const url = window.location.pathname + (qs ? `?${qs}` : "") + window.location.hash;
    if (url !== window.location.pathname + window.location.search + window.location.hash) window.history.replaceState(null, "", url);
    if (key === initialKey.current) {
      // Back to the server-rendered state: no need to refetch unless we already moved away from it.
      if (page === 0 && items === initial.items) return;
    }
    load(f, 0, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Debounce the price slider.
  useEffect(() => {
    if (maxDraft === f.max) return;
    const t = setTimeout(() => setF((x) => ({ ...x, max: maxDraft })), 250);
    return () => clearTimeout(t);
  }, [maxDraft, f.max]);

  const set = (patch: Partial<ListFilters>) => setF((x) => ({ ...x, ...patch, page: 0 }));
  const toggleIn = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const pickBatch = (v: number) => {
    setBatch(v);
    setMaxDraft(v);
    set({ max: v });
  };
  const clearAll = () => {
    const d = defaultFilters({ ...pageBase, sort: f.sort });
    setMaxDraft(d.max);
    setF(d);
  };

  const roots = categories.filter((c) => c.parentId == null);
  const kids = (id: number) => categories.filter((c) => c.parentId === id);
  const scopeCat = categories.find((c) => c.slug === base.scope);
  const catName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? slug;
  const toggleCat = (slug: string) => set({ cats: toggleIn(f.cats, slug) });

  const applied: [string, () => void][] = [];
  if (f.q) applied.push([`"${f.q}"`, () => set({ q: "" })]);
  if (f.max < batch) applied.push([`Up to ${inr(f.max)}`, () => (setMaxDraft(batch), set({ max: batch }))]);
  f.stores.forEach((s) => applied.push([STORE_LIST.find((x) => x.slug === s)?.name ?? s, () => set({ stores: toggleIn(f.stores, s) })]));
  f.cats.forEach((c) => applied.push([catName(c), () => toggleCat(c)]));
  if (f.disc) applied.push([`${f.disc}%+ off`, () => set({ disc: 0 })]);
  if (f.rate) applied.push([`${f.rate}★ & above`, () => set({ rate: 0 })]);
  if (f.dropOnly && !base.dropOnly) applied.push(["Price drop only", () => set({ dropOnly: false })]);
  if (f.coupon) applied.push(["Has coupon", () => set({ coupon: false })]);

  const pct = (maxDraft / batch) * 100;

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
          <b style={{ color: "var(--navy)" }}>{total.toLocaleString("en-IN")}</b> products under {inr(f.max)}
          {loading && <span className="ldg"> · Updating…</span>}
        </span>
        <label style={{ fontSize: 13, color: "var(--muted)" }}>
          Sort by{" "}
          <select value={f.sort} onChange={(e) => set({ sort: e.target.value as SortKey })}>
            {SORTS.filter(([k]) => k !== "pop" || hasPopular || f.sort === "pop").map(([k, l]) => (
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
            <h3><FilterIcon size={16} />Filters</h3>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button className="clr" type="button" onClick={clearAll}>Clear All</button>
              <button className="close" type="button" aria-label="Close filters" onClick={() => setDrawer(false)}><XIcon /></button>
            </div>
          </div>

          <div className="side-body">
          <h5>Price Range</h5>
          <input
            type="range"
            className="range"
            min={0}
            max={batch}
            step={10}
            value={maxDraft}
            onChange={(e) => setMaxDraft(+e.target.value)}
            aria-label="Maximum price"
            style={{ ["--p" as string]: `${pct}%` }}
          />
          <div className="rv"><b>₹0 – {inr(maxDraft)}</b></div>

          <h5>Store</h5>
          {FILTER_STORES.map((s) => (
            <label key={s.slug}>
              <input type="checkbox" checked={f.stores.includes(s.slug)} onChange={() => set({ stores: toggleIn(f.stores, s.slug as StoreSlug) })} />
              <StoreLogo store={s.slug} className="sbg" size={18} />
              {s.name}
            </label>
          ))}

          {categoryFilter === "all" && roots.length > 0 && (
            <>
              <h5>Category</h5>
              {(allCats ? roots : roots.filter((r, i) => i < SIDE_CATS || f.cats.includes(r.slug) || kids(r.id).some((k) => f.cats.includes(k.slug)))).map((r) => {
                const subs = kids(r.id);
                const rootOn = f.cats.includes(r.slug);
                const isOpen = open.has(r.slug) || subs.some((s) => f.cats.includes(s.slug));
                return (
                  <div key={r.slug} className="fcat">
                    <div className="fcat-row">
                      <label>
                        <input type="checkbox" checked={rootOn} onChange={() => toggleCat(r.slug)} />
                        {r.name}
                      </label>
                      {subs.length > 0 && (
                        <button
                          type="button"
                          className="fcat-exp"
                          aria-expanded={isOpen}
                          aria-label={`${isOpen ? "Hide" : "Show"} ${r.name} sub-categories`}
                          onClick={() => setOpen((o) => { const n = new Set(o); n.has(r.slug) ? n.delete(r.slug) : n.add(r.slug); return n; })}
                        >
                          {isOpen ? "−" : "+"}
                        </button>
                      )}
                    </div>
                    {isOpen && subs.length > 0 && (
                      <div className="fcat-subs">
                        {subs.map((s) => (
                          <label key={s.slug}>
                            <input type="checkbox" checked={rootOn || f.cats.includes(s.slug)} disabled={rootOn} onChange={() => toggleCat(s.slug)} />
                            {s.name}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              {roots.length > SIDE_CATS && (
                <button type="button" className="fcat-more" aria-expanded={allCats} onClick={() => setAllCats((v) => !v)}>
                  {allCats ? "See less" : `See more (${roots.length - SIDE_CATS})`}
                </button>
              )}
            </>
          )}

          {categoryFilter === "children" && scopeCat && kids(scopeCat.id).length > 0 && (
            <>
              <h5>{scopeCat.name}</h5>
              {kids(scopeCat.id).map((s) => (
                <label key={s.slug}>
                  <input type="checkbox" checked={f.cats.includes(s.slug)} onChange={() => toggleCat(s.slug)} />
                  {s.name}
                </label>
              ))}
            </>
          )}

          <h5>Discount</h5>
          <div className="fchips" role="group" aria-label="Minimum discount">
            {[30, 50, 70].map((d) => (
              <button key={d} type="button" className={f.disc === d ? "on" : undefined} aria-pressed={f.disc === d} onClick={() => set({ disc: f.disc === d ? 0 : d })}>
                {d}%+
              </button>
            ))}
          </div>

          <h5>Rating</h5>
          <div className="fchips" role="group" aria-label="Minimum rating">
            {[4, 3].map((r) => (
              <button key={r} type="button" className={f.rate === r ? "on" : undefined} aria-pressed={f.rate === r} onClick={() => set({ rate: f.rate === r ? 0 : r })}>
                <StarIcon size={12} />{r} &amp; above
              </button>
            ))}
          </div>

          <h5>Other</h5>
          {!base.dropOnly && (
            <label><input type="checkbox" checked={f.dropOnly} onChange={(e) => set({ dropOnly: e.target.checked })} />Price drop only</label>
          )}
          <label><input type="checkbox" checked={f.coupon} onChange={(e) => set({ coupon: e.target.checked })} />Has coupon</label>
          <button
            type="button"
            className="apply-btn"
            onClick={() => {
              if (maxDraft !== f.max) set({ max: maxDraft });
              setDrawer(false);
              document.getElementById("listing-grid")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            <FilterIcon size={16} />Apply Filters
          </button>
          </div>
        </aside>

        <div>
          <div className="grid" id="listing-grid" aria-busy={loading}>
            {items.map((p) => (
              <ProductCard key={p.id} p={p} variant={f.dropOnly && p.drop > 0 ? "drop" : "listing"} />
            ))}
            {failed && !loading && (
              <div className="empty">
                Couldn&apos;t load products. <button type="button" className="btn-saf" onClick={() => failed()}>Try again</button>
              </div>
            )}
            {!items.length && !loading && !failed && <div className="empty">No products match these filters. Try clearing a few.</div>}
          </div>
          {hasMore && (
            <div className="lm">
              <button type="button" disabled={loading} onClick={() => load(f, page + 1, true)}>
                {loading ? "Loading…" : `Load more (${Math.max(0, total - items.length).toLocaleString("en-IN")} left)`}
              </button>
            </div>
          )}
        </div>
      </div>
      <div className={`scrim${drawer ? " open" : ""}`} onClick={() => setDrawer(false)} />
    </section>
  );
}
