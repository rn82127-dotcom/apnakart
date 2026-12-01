"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useState } from "react";
import { GridIcon } from "./icons";
import { SectionHead } from "./SectionHead";
import type { Category } from "@/lib/types";

/** Shown before "More": one row of 10 on desktop, a 5 x 2 grid on mobile. */
const VISIBLE = 9;

export function Categories({ categories }: { categories: Category[] }) {
  const [open, setOpen] = useState(false);
  const roots = categories.filter((c) => c.parentId == null);
  const hasMore = roots.length > VISIBLE;
  const shown = open || !hasMore ? roots : roots.slice(0, VISIBLE);
  return (
    <section className="sec" id="categories">
      <SectionHead icon={<GridIcon size={16} />} bg="linear-gradient(135deg,#6D3BF5,#9B5CFF)" title="Categories" more={{ href: "/categories", label: "See All" }} />
      <div className={`cat-grid${open ? " open" : ""}`} id="cat-grid" role="list" aria-label="Categories">
        {shown.map((c) => (
          <Link key={c.slug} role="listitem" className="cat" href={`/category/${c.slug}`} title={c.name}>
            <span className="ring"><img src={c.image} alt="" loading="lazy" /></span>
            <span className="cat-l">{c.name}</span>
          </Link>
        ))}
        {hasMore ? (
          <button type="button" className="cat cat-more" data-cat-more="" aria-expanded={open} aria-controls="cat-grid" onClick={() => setOpen((o) => !o)}>
            <span className="ring"><span className="dots" aria-hidden="true"><i /><i /><i /></span></span>
            <span className="cat-l">{open ? "Less" : "More"}</span>
          </button>
        ) : (
          <Link className="cat cat-more" data-cat-more="" href="/categories" aria-label="All categories">
            <span className="ring"><span className="dots" aria-hidden="true"><i /><i /><i /></span></span>
            <span className="cat-l">More</span>
          </Link>
        )}
      </div>
    </section>
  );
}
