"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useState } from "react";
import { ClockIcon } from "./icons";
import { Carousel } from "./Carousel";
import { inr } from "@/lib/format";
import type { StoreSlug } from "@/lib/types";

export interface RecentItem {
  slug: string;
  title: string;
  image: string;
  price: number;
  store: StoreSlug;
}

const KEY = "ak_recent";
export function readRecent(): RecentItem[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}
export function pushRecent(item: RecentItem) {
  const list = [item, ...readRecent().filter((x) => x.slug !== item.slug)].slice(0, 12);
  localStorage.setItem(KEY, JSON.stringify(list));
}

/** Records a product view in localStorage. Render on the product page. */
export function TrackView({ item, productId }: { item: RecentItem; productId?: string }) {
  useEffect(() => pushRecent(item), [item]);
  // One view per page load for the Popular sort (server skips bots; SQL dedupes per IP per hour).
  useEffect(() => {
    if (!productId) return;
    const body = JSON.stringify({ productId });
    if (!navigator.sendBeacon?.("/api/view", new Blob([body], { type: "application/json" })))
      fetch("/api/view", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
  }, [productId]);
  return null;
}

export function RecentlyViewed({ exclude, variant = "home" }: { exclude?: string; variant?: "home" | "pdp" }) {
  const [items, setItems] = useState<RecentItem[]>([]);
  useEffect(() => setItems(readRecent().filter((x) => x.slug !== exclude)), [exclude]);

  if (variant === "pdp") {
    if (!items.length) return null;
    return (
      <section className="pd-recent">
        <div className="pd-ch"><h2>Recently Viewed</h2></div>
        <div className="pd-rv">
          {items.map((p) => (
            <Link key={p.slug} href={`/product/${p.slug}`}>
              <img src={p.image} alt="" width={34} height={34} style={{ borderRadius: 10, objectFit: "cover" }} />
              <span>{p.title.slice(0, 26)}<b>{inr(p.price)}</b></span>
            </Link>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="sec rv-sec" aria-labelledby="rv-h">
      <div className="sh">
        <h2 id="rv-h">
          <span className="ic" style={{ background: "linear-gradient(135deg,#6D3BF5,#9B5CFF)" }}><ClockIcon size={16} /></span>Recently Viewed
        </h2>
      </div>
      {items.length ? (
        <Carousel trackClass="rv-strip" label="Recently viewed products">
          {items.map((p) => (
            <Link className="rvi" key={p.slug} href={`/product/${p.slug}`} title={`${p.title} · ${inr(p.price)}`}>
              <img src={p.image} alt={p.title} loading="lazy" />
              <span className="rvi-p">{inr(p.price)}</span>
            </Link>
          ))}
        </Carousel>
      ) : (
        <p className="rv-empty">Products you open will show up here.</p>
      )}
    </section>
  );
}
