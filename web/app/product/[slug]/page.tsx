import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import "@/styles/product.css";
import { SiteShell } from "@/components/SiteShell";
import { StoreBadge } from "@/components/StoreBadge";
import { ArrowIcon, BellIcon, CheckIcon, CrownIcon, HomeIcon, TagIcon } from "@/components/icons";
import { Gallery } from "@/components/product/Gallery";
import { ColourPicker } from "@/components/product/ColourPicker";
import { PriceHistoryChart } from "@/components/product/PriceHistoryChart";
import { AlertCard } from "@/components/product/AlertCard";
import { ShareButtons } from "@/components/product/ShareButtons";
import { SimilarProducts } from "@/components/product/SimilarProducts";
import { RecentlyViewed, TrackView } from "@/components/RecentlyViewed";
import { getAllProductSlugs, getProductDetail, getSimilar } from "@/lib/data";
import { compact, inr, pctOff, timeAgo } from "@/lib/format";
import { effectivePrice } from "@/lib/pricing";
import { SITE_URL } from "@/lib/site";
import { STORES } from "@/lib/stores";

export const revalidate = 3600;

export async function generateStaticParams() {
  // Pre-render the top products; the rest render on first request (ISR).
  return (await getAllProductSlugs()).slice(0, 200).map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const d = await getProductDetail(params.slug);
  if (!d) return { title: "Product not found" };
  const { card } = d;
  const title = `${card.title} at ${inr(card.price)}: compare prices`;
  const description = `Lowest price ${inr(card.price)} on ${STORES[card.store].name} (MRP ${inr(card.mrp)}). Compare ${d.offers.length} stores, see 90-day price history and set a price-drop alert.`;
  return {
    title,
    description,
    alternates: { canonical: `/product/${card.slug}` },
    openGraph: { title, description, images: [card.image], url: `/product/${card.slug}` },
  };
}

export default async function ProductPage({ params }: { params: { slug: string } }) {
  const d = await getProductDetail(params.slug);
  if (!d) notFound();
  const { card, offers } = d;
  const similar = await getSimilar(card);

  const best = offers.find((o) => o.inStock) ?? offers[0];
  const bestPrice = best?.price ?? card.price;
  const bestStore = best?.store ?? card.store;
  const eff = effectivePrice(bestPrice, d.coupons.filter((c) => c.store === bestStore));
  const highest = offers.reduce((m, o) => (o.inStock && o.price > m.price ? o : m), best ?? offers[0]);
  const off = pctOff(bestPrice, card.mrp);
  const url = `${SITE_URL}/product/${card.slug}`;
  const specs = Object.entries(d.specs).slice(0, 6);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: card.title,
    image: [card.image.startsWith("http") ? card.image : `${SITE_URL}${card.image}`],
    brand: card.brand ? { "@type": "Brand", name: card.brand } : undefined,
    aggregateRating: card.ratingCount ? { "@type": "AggregateRating", ratingValue: card.rating, reviewCount: card.ratingCount } : undefined,
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "INR",
      lowPrice: Math.min(...offers.map((o) => o.price)),
      highPrice: Math.max(...offers.map((o) => o.price)),
      offerCount: offers.length,
    },
  };

  return (
    <SiteShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <TrackView item={{ slug: card.slug, title: card.title, image: card.image, price: bestPrice, store: bestStore }} />
      <div className="pd-body">
        <div className="pd-wrap">
          <nav className="pd-crumb" aria-label="Breadcrumb">
            <HomeIcon size={14} style={{ color: "#5B2EE6" }} />
            <Link href="/">Home</Link><span>›</span>
            <Link href={`/category/${card.categorySlug}`}>{card.categoryName}</Link><span>›</span>
            <span>{card.brand ?? card.title.slice(0, 30)}</span>
          </nav>

          <div className="pd-grid">
            <div className="pd-col">
              <Gallery id={card.id} images={d.images} title={card.title} off={off} />
              <ColourPicker colours={d.colours} />
              <PriceHistoryChart history={d.history} />
            </div>

            <div className="pd-col">
              <div className="pd-card pd-top">
                {off >= 30 && <div className="pd-sticker">Best<br />Deal!</div>}
                <h1>{card.title}</h1>
                <div className="pd-rate">
                  <span className="pd-star">{card.rating.toFixed(1)} ★</span>
                  {compact(card.ratingCount)} ratings · {offers.length} {offers.length === 1 ? "store" : "stores"}
                </div>
                <div className="pd-price">
                  <b>{inr(bestPrice)}</b>
                  {card.mrp > bestPrice && <s>{inr(card.mrp)}</s>}
                  {off > 0 && <span>{off}% off</span>}
                </div>
                <div className="pd-boxes">
                  <div className="pd-box pd-pe">
                    <i><TagIcon style={{ color: "#FF7A1A" }} /></i>
                    {eff.coupon ? (
                      <div>Effective price after coupon<br /><b>{inr(eff.price)}</b>{eff.coupon.code && <> with code <b style={{ fontSize: 13 }}>{eff.coupon.code}</b></>}</div>
                    ) : (
                      <div>Effective price<br /><b>{inr(bestPrice)}</b> no coupon applies</div>
                    )}
                  </div>
                  <div className="pd-box pd-la">
                    <i><CrownIcon style={{ color: "#5B2EE6" }} /></i>
                    <div>You save vs highest store<br /><b>{inr(Math.max(0, (highest?.price ?? bestPrice) - bestPrice))}</b>{highest && highest.id !== best?.id && <> ({STORES[highest.store].name} {inr(highest.price)})</>}</div>
                  </div>
                </div>
                <div className="pd-cta">
                  {best && (
                    <a className="pd-bigb pd-buy" href={`/go/${best.id}`} rel="nofollow sponsored noopener" target="_blank">
                      Buy on {STORES[bestStore].name} at {inr(bestPrice)} <ArrowIcon />
                    </a>
                  )}
                  <a className="pd-bigb pd-alertb" href="#alert"><BellIcon />Set Price Alert</a>
                </div>
              </div>

              <div className="pd-card" id="compare">
                <div className="pd-ch"><h2>Compare Prices</h2><small>{offers.length} stores · sorted by price</small></div>
                {offers.map((o) => (
                  <div key={o.id} className={`pd-st${o.id === best?.id ? " pd-best" : ""}`}>
                    <StoreBadge store={o.store} className="pd-badge" size={40} />
                    <div>
                      <h3>{STORES[o.store].name}{o.id === best?.id && <span className="pd-tag">BEST PRICE</span>}</h3>
                      <p>{o.inStock ? "In stock" : <span className="pd-out">Out of stock</span>}</p>
                    </div>
                    <div className="pd-sp"><b>{inr(o.price)}</b><small>updated {timeAgo(o.lastCheckedAt)}</small></div>
                    <a className="pd-go" href={`/go/${o.id}`} rel="nofollow sponsored noopener" target="_blank">Go to store →</a>
                  </div>
                ))}
              </div>

              <AlertCard productId={card.id} price={bestPrice} effective={eff.price} />

              {specs.length > 0 && (
                <div className="pd-card">
                  <div className="pd-ch"><h2>Key Specs</h2></div>
                  {specs.map(([k, v]) => (
                    <div className="pd-spec" key={k}>
                      <i><CheckIcon size={16} /></i><span>{k}</span><b>{v}</b>
                    </div>
                  ))}
                </div>
              )}

              <ShareButtons url={url} text={`${card.title} at ${inr(bestPrice)} on ApnaKart`} />
            </div>
          </div>

          <SimilarProducts items={similar} under={Math.max(199, Math.ceil(bestPrice * 1.6 / 100) * 100 - 1)} />
          <RecentlyViewed exclude={card.slug} variant="pdp" />
        </div>
      </div>
    </SiteShell>
  );
}
