/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { CompareIcon, DownIcon, StarIcon } from "./icons";
import { StoreLogo } from "./StoreLogo";
import { WishlistHeart } from "./WishlistHeart";
import { compact, inr, pctOff, shortTitle } from "@/lib/format";
import type { ProductCard as P } from "@/lib/types";

export function ProductCard({ p, variant = "listing" }: { p: P; variant?: "listing" | "drop" }) {
  const off = pctOff(p.price, p.mrp);
  return (
    <article className="card">
      <div className="ph">
        {off > 0 && <span className="rib">{off}% OFF</span>}
        <WishlistHeart id={p.id} />
        <span className="sb-wrap"><StoreLogo store={p.store} size={20} className="sb" /></span>
        {p.storeCount > 1 && <span className="stc">{p.storeCount} stores</span>}
        <Link prefetch={false} href={`/product/${p.slug}`} aria-label={p.title} tabIndex={-1}>
          <img src={p.image} alt={p.title} loading="lazy" />
        </Link>
      </div>
      <h4 title={p.title}><Link prefetch={false} href={`/product/${p.slug}`}>{shortTitle(p.title)}</Link></h4>
      {p.ratingCount > 0 ? (
        <div className="rate">
          <StarIcon />
          <b>{p.rating.toFixed(1)}</b> ({compact(p.ratingCount)})
        </div>
      ) : (
        <div className="rate rate-none" aria-hidden="true" />
      )}
      <div className="price">
        <b>{inr(p.price)}</b>
        {p.mrp > p.price && <s>{inr(p.mrp)}</s>}
        {off > 0 && <span className="off">{off}% off</span>}
      </div>
      {variant === "drop" && p.drop > 0 && (
        <div className="dropln"><DownIcon size={12} />{inr(p.drop)} lower than before</div>
      )}
      <div className="cmp">
        <Link prefetch={false} href={`/product/${p.slug}#compare`} className="cmp-link"><CompareIcon size={15} />{p.storeCount > 1 ? `Compare ${p.storeCount} prices` : "Compare prices"}</Link>
      </div>
    </article>
  );
}
