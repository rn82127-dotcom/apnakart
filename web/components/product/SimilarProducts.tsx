import Link from "next/link";
import { ArrowIcon } from "../icons";
import { Carousel } from "../Carousel";
import { ProductCard } from "../ProductCard";
import { inr } from "@/lib/format";
import type { ProductCard as P } from "@/lib/types";

/** Same card as the homepage, in an arrow carousel. */
export function SimilarProducts({ items, under, slug }: { items: P[]; under: number; slug: string }) {
  if (!items.length) return null;
  return (
    <section className="pd-sim sec">
      <div className="sh">
        <h2>
          <span className="ic" style={{ background: "linear-gradient(135deg,#FF9F2E,#FF7A1A)" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M12 3.5l2.4 5 5.4.6-4 3.7 1.1 5.4L12 15.5l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z" /></svg>
          </span>
          Similar products under {inr(under)}
        </h2>
        <Link className="more" href={`/similar/${slug}`}>View all <ArrowIcon size={14} /></Link>
      </div>
      <Carousel trackClass="hrow" label={`Similar products under ${inr(under)}`}>
        {items.map((p) => (
          <ProductCard key={p.id} p={p} />
        ))}
      </Carousel>
    </section>
  );
}
