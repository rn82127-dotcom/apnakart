/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { GridIcon } from "./icons";
import { SectionHead } from "./SectionHead";
import { Carousel } from "./Carousel";
import type { Category } from "@/lib/types";

export function Categories({ categories }: { categories: Category[] }) {
  return (
    <section className="sec" id="categories">
      <SectionHead icon={<GridIcon size={16} />} bg="linear-gradient(135deg,#6D3BF5,#9B5CFF)" title="Categories" more={{ href: "/categories", label: "See All" }} />
      <Carousel trackClass="cats" label="Categories">
        {categories.filter((c) => c.parentId == null).map((c) => (
          <Link key={c.slug} className="cat" href={`/category/${c.slug}`}>
            <span className="ring"><img src={c.image} alt="" loading="lazy" /></span>
            <span className="cat-l">{c.name}</span>
          </Link>
        ))}
        <Link className="cat cat-more" href="/categories" aria-label="More categories">
          <span className="ring"><span className="dots" aria-hidden="true"><i /><i /><i /></span></span>
          <span className="cat-l">More</span>
        </Link>
      </Carousel>
    </section>
  );
}
