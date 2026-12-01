/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { ArrowIcon } from "./icons";
import { inr, pctOff } from "@/lib/format";
import type { ProductCard } from "@/lib/types";

export function Hero({ productCount, dropsToday, featured }: { productCount: number; dropsToday: number; featured: ProductCard[] }) {
  const [a, b] = featured;
  return (
    <div className="wrap" style={{ padding: 0 }}>
      <section className="hero" style={{ marginLeft: 20, marginRight: 20 }}>
        <div className="glow" />
        <img src="/img/hero.jpg" alt="Smiling shopper holding shopping bags" />
        <div className="hero-copy">
          <span className="pill"><span className="live" />Prices updated several times a day · 4 stores</span>
          <h1>Right price, <em>right store,</em> every time</h1>
          <p className="sub">
            Compare prices across Flipkart, Shopsy, JioMart and Snapdeal. See price history, apply coupons and get alerts when prices drop.
          </p>
          <Link className="btn-saf" href="#store">Shop Deals <ArrowIcon /></Link>
          <div className="stats">
            <div className="glass"><b>{productCount.toLocaleString("en-IN")}+</b><small>Products</small></div>
            <div className="glass"><b>{dropsToday}</b><small>Price drops today</small></div>
            <div className="glass"><b>₹999</b><small>Max price, always</small></div>
          </div>
        </div>
        <div className="tag80"><small>UP TO</small>80% OFF</div>
        <div className="sticker">BEST<br />DEALS</div>
        {a && (
          <Link href={`/product/${a.slug}`} className="glass float f1">
            <img src={a.image} alt={a.title} />
            <div><b>{inr(a.price)} · {pctOff(a.price, a.mrp)}% off</b><small>{a.brand ?? a.title}</small></div>
          </Link>
        )}
        {b && (
          <Link href={`/product/${b.slug}`} className="glass float f2">
            <img src={b.image} alt={b.title} />
            <div><b>{b.drop > 0 ? `${inr(b.drop)} cheaper` : `${inr(b.price)} · ${pctOff(b.price, b.mrp)}% off`}</b><small>{b.title.slice(0, 28)}</small></div>
          </Link>
        )}
      </section>
    </div>
  );
}
