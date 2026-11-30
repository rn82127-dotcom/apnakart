import { ProductCard } from "./ProductCard";
import { TrendIcon } from "./icons";
import { SectionHead } from "./SectionHead";
import type { ProductCard as P } from "@/lib/types";

export function PriceDrops({ items }: { items: P[] }) {
  return (
    <section className="sec" id="drops">
      <SectionHead icon={<TrendIcon />} bg="linear-gradient(135deg,#14a44d,#3ccf7a)" title="Today's Price Drops" more={{ href: "/under-999?sort=drop#listing", label: "Grab the deal" }} />
      <div className="hrow">
        {items.map((p) => (
          <ProductCard key={p.id} p={p} variant="drop" />
        ))}
      </div>
    </section>
  );
}
