/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { ArrowIcon } from "./icons";
import type { ProductCard } from "@/lib/types";

/** Props kept for the page contract; the banner itself is static. */
export function Hero(_props: { productCount: number; dropsToday: number; featured: ProductCard[] }) {
  return (
    <div className="wrap">
      <section className="hero" aria-labelledby="hero-h">
        <div className="hero-copy">
          <h1 id="hero-h">
            Right price, <em>right</em><br />store, <em>every time</em>
          </h1>
          <p className="sub">Compare prices across Flipkart, Shopsy and Snapdeal. Save more, shop smarter!</p>
          <Link className="btn-shop" href="#store">Shop Now <ArrowIcon /></Link>
        </div>
        <div className="hero-stores" aria-label="Stores we compare">
          <span className="hs hs-fk"><img src="/img/stores/flipkart.webp" alt="Flipkart" width={150} height={40} /></span>
          <span className="hs hs-sy"><b className="sy-mark" aria-hidden="true">S</b>Shopsy</span>
          <span className="hs hs-sd"><img src="/img/stores/snapdeal.webp" alt="Snapdeal" width={150} height={32} /></span>
        </div>
        <img className="hero-art" src="/img/hero-woman.webp" alt="Smiling shopper holding colourful shopping bags" width={667} height={560} fetchPriority="high" />
        <div className="hero-dots" aria-hidden="true"><i className="on" /><i /><i /></div>
      </section>
    </div>
  );
}
