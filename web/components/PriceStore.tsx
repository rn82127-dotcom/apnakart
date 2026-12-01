/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { ArrowIcon, TagIcon } from "./icons";
import { SectionHead } from "./SectionHead";
import { BATCHES, BATCH_STYLE } from "@/lib/site";
import type { BatchCount } from "@/lib/types";

export function PriceStore({ counts }: { counts: BatchCount[] }) {
  return (
    <section className="sec" id="store">
      <SectionHead icon={<TagIcon size={16} />} bg="linear-gradient(135deg,#FF8A00,#FF5A1F)" title="Price Store" more={{ href: "/under-999", label: "View All" }} />
      <div className="row ps">
        {BATCHES.map((v) => {
          const s = BATCH_STYLE[v];
          const n = counts.find((c) => c.limit === v)?.count ?? 0;
          return (
            <Link key={v} href={`/under-${v}`} className="pcard" style={{ background: s.gradient, backgroundColor: s.solid }} aria-label={`Under ₹${v}: ${n.toLocaleString("en-IN")} products`}>
              <small>Under</small>
              <b>₹{v}</b>
              <span className="go">Shop Now <ArrowIcon size={14} /></span>
              <span className="pc-art" aria-hidden="true"><img src={s.image} alt="" loading="lazy" /><i className="pc-shadow" /></span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
