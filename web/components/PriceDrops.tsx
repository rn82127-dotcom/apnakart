import { ProductCard } from "./ProductCard";
import { PercentIcon, TrendIcon } from "./icons";
import { SectionHead } from "./SectionHead";
import { Carousel } from "./Carousel";
import type { ProductCard as P } from "@/lib/types";

/** Real price drops between scrapes; until there are any, an honestly labelled "Biggest discounts today". */
export function PriceDrops({ items, mode }: { items: P[]; mode: "drops" | "discounts" }) {
  if (!items.length) return null;
  const drops = mode === "drops";
  return (
    <section className="sec" id="drops">
      <SectionHead
        icon={drops ? <TrendIcon size={16} /> : <PercentIcon size={16} />}
        bg="linear-gradient(135deg,#12A150,#2FD06B)"
        title={drops ? "Today's Price Drops" : "Biggest discounts today"}
        more={{ href: "/price-drops", label: "View All" }}
      />
      <Carousel trackClass="hrow" label={drops ? "Today's price drops" : "Biggest discounts today"}>
        {items.map((p) => (
          <ProductCard key={p.id} p={p} variant={drops ? "drop" : "listing"} />
        ))}
      </Carousel>
    </section>
  );
}
