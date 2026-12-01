"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon, MenuIcon } from "./icons";

type Cat = { slug: string; name: string; image: string };

export function CategoryMenu({ categories }: { categories: Cat[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className="allcats-dd" ref={ref}>
      <button type="button" className="allcats-btn" aria-expanded={open} aria-controls="allcats-menu" onClick={() => setOpen((v) => !v)}>
        <MenuIcon size={16} />
        <span>All Categories</span>
        <ChevronDownIcon size={14} />
      </button>
      {open && (
        <div className="allcats-menu" id="allcats-menu">
          <ul>
            {categories.map((c) => (
              <li key={c.slug}>
                <Link href={`/category/${c.slug}`} onClick={() => setOpen(false)}>
                  <img src={c.image} alt="" width={32} height={32} loading="lazy" />
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
          <Link className="allcats-all" href="/categories" onClick={() => setOpen(false)}>See all categories →</Link>
        </div>
      )}
    </div>
  );
}

/** Tabs map to existing pages and listing sorts (no new backend). */
const TABS: { label: string; href: string; match: (p: string, q: string) => boolean }[] = [
  { label: "Home", href: "/", match: (p) => p === "/" },
  { label: "Deals", href: "/price-drops", match: (p, q) => p === "/price-drops" && !q.includes("sort=disc") },
  { label: "Best Sellers", href: "/under-999?sort=pop#listing", match: (p, q) => p === "/under-999" && q.includes("sort=pop") },
  { label: "New Arrivals", href: "/under-999?sort=new#listing", match: (p, q) => p === "/under-999" && q.includes("sort=new") },
  { label: "Offers", href: "/coupons", match: (p) => p === "/coupons" },
  { label: "Flash Sale", href: "/price-drops?sort=disc#listing", match: (p, q) => p === "/price-drops" && q.includes("sort=disc") },
];

export function NavTabs() {
  const pathname = usePathname() || "/";
  const [q, setQ] = useState("");
  useEffect(() => setQ(window.location.search), [pathname]);
  return (
    <nav className="ntabs" aria-label="Main">
      {TABS.map((t) => {
        const on = t.match(pathname, q);
        return (
          <Link key={t.label} href={t.href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
