/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { GridIcon } from "./icons";
import { SectionHead } from "./SectionHead";
import type { Category } from "@/lib/types";

export function Categories({ categories }: { categories: Category[] }) {
  return (
    <section className="sec" id="categories">
      <SectionHead icon={<GridIcon />} bg="var(--pur)" title="Categories" more={{ href: "/under-999", label: "See all" }} />
      <div className="cats">
        {categories.map((c) => (
          <Link key={c.slug} className="cat" href={`/category/${c.slug}`}>
            <div className="ring"><img src={c.image} alt="" loading="lazy" /></div>
            {c.name}
          </Link>
        ))}
      </div>
    </section>
  );
}
