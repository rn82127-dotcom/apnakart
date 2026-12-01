/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { CompareIcon, StarIcon } from "../icons";
import { WishlistHeart } from "../WishlistHeart";
import { Carousel } from "../Carousel";
import { compact, inr, pctOff } from "@/lib/format";
import type { ProductCard } from "@/lib/types";

export function SimilarProducts({ items, under, slug }: { items: ProductCard[]; under: number; slug: string }) {
  if (!items.length) return null;
  return (
    <section className="pd-sim">
      <div className="pd-ch">
        <h2>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#FF9F2E" /><path fill="#fff" d="M12 5.5l1.9 4 4.4.5-3.3 3 .9 4.3L12 15.1l-3.9 2.2.9-4.3-3.3-3 4.4-.5z" /></svg>
          Similar products under {inr(under)}
        </h2>
        <Link className="pd-lnk" href={`/similar/${slug}`}>View all →</Link>
      </div>
      <div className="pd-car">
        <Carousel trackClass="pd-track" label={`Similar products under ${inr(under)}`}>
          {items.map((p) => (
            <article className="pd-pc" key={p.id}>
              <Link href={`/product/${p.slug}`}>
                <div className="pd-ph"><img src={p.image} alt={p.title} loading="lazy" /></div>
                <h3>{p.title}</h3>
              </Link>
              <WishlistHeart id={p.id} className="pd-ib" />
              <div className="pd-pr"><b>{inr(p.price)}</b>{p.mrp > p.price && <><s>{inr(p.mrp)}</s><span>{pctOff(p.price, p.mrp)}% off</span></>}</div>
              <div className="pd-rt">{p.ratingCount > 0 ? <><StarIcon size={14} />{p.rating.toFixed(1)} ({compact(p.ratingCount)})</> : "New listing"}</div>
              <Link className="pd-cmp" href={`/product/${p.slug}#compare`}><CompareIcon size={12} />Compare stores</Link>
            </article>
          ))}
        </Carousel>
      </div>
    </section>
  );
}
