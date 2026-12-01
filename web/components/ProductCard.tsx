/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { CompareIcon, DownIcon, StarIcon } from "./icons";
import { StoreBadge } from "./StoreBadge";
import { WishlistHeart } from "./WishlistHeart";
import { compact, inr, pctOff } from "@/lib/format";
import type { ProductCard as P } from "@/lib/types";

export function ProductCard({ p, variant = "listing" }: { p: P; variant?: "listing" | "drop" }) {
  const off = pctOff(p.price, p.mrp);
  return (
    <article className="card">
      <div className="ph">
        {variant === "drop" ? (
          <span className="drop"><DownIcon />{inr(p.drop)} dropped</span>
        ) : off > 0 ? (
          <span className="rib">{off}% OFF</span>
        ) : null}
        <WishlistHeart id={p.id} />
        <StoreBadge store={p.store} />
        {p.storeCount > 1 && <span className="stc">{p.storeCount} stores</span>}
        <Link href={`/product/${p.slug}`} aria-label={p.title}>
          <img src={p.image} alt={p.title} loading="lazy" />
        </Link>
      </div>
      <h4><Link href={`/product/${p.slug}`}>{p.title}</Link></h4>
      <div className="rate">
        {p.ratingCount > 0 ? (
          <>
            <StarIcon />
            <b style={{ color: "var(--ink)" }}>{p.rating.toFixed(1)}</b> ({compact(p.ratingCount)})
          </>
        ) : (
          <span>New listing</span>
        )}
      </div>
      <div className="price">
        <b>{inr(p.price)}</b>
        {p.mrp > p.price && <s>{inr(p.mrp)}</s>}
        {off > 0 && <span className="off">{off}% off</span>}
      </div>
      <div className="cmp">
        <Link href={`/product/${p.slug}#compare`} className="cmp-link"><CompareIcon />{p.storeCount > 1 ? `Compare ${p.storeCount} prices` : "Compare prices"}</Link>
      </div>
    </article>
  );
}
