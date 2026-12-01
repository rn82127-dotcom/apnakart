"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowIcon, XIcon } from "./icons";
import { ProductCard } from "./ProductCard";
import { onWishlistChange, readWishlist, writeWishlist } from "@/lib/wishlist";
import type { ProductCard as P } from "@/lib/types";

export function WishlistView() {
  const [ids, setIds] = useState<string[] | null>(null);
  const [items, setItems] = useState<P[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const sync = () => setIds(readWishlist());
    sync();
    return onWishlistChange(sync);
  }, []);

  useEffect(() => {
    if (ids == null) return;
    const missing = ids.filter((id) => !items.some((p) => p.id === id));
    if (!missing.length) {
      setItems((prev) => prev.filter((p) => ids.includes(p.id)));
      setLoading(false);
      return;
    }
    const ctl = new AbortController();
    setLoading(true);
    fetch(`/api/products?ids=${encodeURIComponent(ids.join(","))}`, { signal: ctl.signal })
      .then((r) => r.json())
      .then((r: { items: P[] }) => setItems(r.items))
      .catch((e) => e.name !== "AbortError" && console.error("[wishlist]", e))
      .finally(() => setLoading(false));
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);

  const remove = (id: string) => writeWishlist(readWishlist().filter((x) => x !== id));
  const unavailable = ids ? ids.length - items.length : 0;

  if (ids == null || (loading && !items.length && ids.length)) {
    return <section className="sec"><div className="empty">Loading your wishlist…</div></section>;
  }

  if (!ids.length) {
    return (
      <section className="sec">
        <div className="empty">
          Your wishlist is empty. Tap the heart on any product to save it here.
          <div><Link className="btn-saf" href="/under-999">Browse deals <ArrowIcon /></Link></div>
        </div>
      </section>
    );
  }

  return (
    <section className="sec">
      <div className="lbar">
        <span className="count"><b style={{ color: "var(--navy)" }}>{items.length}</b> saved {items.length === 1 ? "product" : "products"}</span>
        {unavailable > 0 && !loading && (
          <button type="button" className="wl-rm" onClick={() => writeWishlist(items.map((p) => p.id))}>
            Remove {unavailable} no longer available
          </button>
        )}
      </div>
      <div className="grid">
        {items.map((p) => (
          <div className="wl-item" key={p.id}>
            <ProductCard p={p} />
            <button type="button" className="wl-rm" onClick={() => remove(p.id)} aria-label={`Remove ${p.title} from wishlist`}>
              <XIcon size={14} />Remove
            </button>
          </div>
        ))}
        {!items.length && <div className="empty">The products you saved are no longer available under ₹999.</div>}
      </div>
    </section>
  );
}
