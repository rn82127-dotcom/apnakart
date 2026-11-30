/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { ArrowIcon, TagIcon } from "./icons";
import { SectionHead } from "./SectionHead";
import { BATCHES, BATCH_STYLE } from "@/lib/site";
import type { BatchCount } from "@/lib/types";

export function PriceStore({ counts }: { counts: BatchCount[] }) {
  return (
    <section className="sec" id="store">
      <SectionHead icon={<TagIcon />} title="Price Store" more={{ href: "/under-999", label: "View all" }} />
      <div className="row ps">
        {BATCHES.map((v) => {
          const s = BATCH_STYLE[v];
          const n = counts.find((c) => c.limit === v)?.count ?? 0;
          return (
            <Link key={v} href={`/under-${v}`} className="pcard" style={{ background: s.gradient, backgroundColor: s.solid }}>
              <small>Under</small>
              <b>₹{v}</b>
              <div className="cnt">{n.toLocaleString("en-IN")} products</div>
              <span className="go">Shop Now <ArrowIcon /></span>
              <span className="url">/under-{v}</span>
              <img src={s.image} alt="" loading="lazy" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
