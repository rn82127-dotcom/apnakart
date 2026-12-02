import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import "@/styles/product.css";
import { SiteShell } from "@/components/SiteShell";
import { StoreLogo } from "@/components/StoreLogo";
import { ArrowIcon, BellIcon, CheckIcon, CrownIcon, HomeIcon, PercentIcon, StarIcon, TagIcon } from "@/components/icons";
import { bankInfo } from "@/lib/banks";
import { Gallery } from "@/components/product/Gallery";
import { ColourPicker } from "@/components/product/ColourPicker";
import { PriceHistoryChart } from "@/components/product/PriceHistoryChart";
import { AlertCard } from "@/components/product/AlertCard";
import { ShareButtons } from "@/components/product/ShareButtons";
import { SimilarProducts } from "@/components/product/SimilarProducts";
import { RecentlyViewed, TrackView } from "@/components/RecentlyViewed";
import { TimeAgo } from "@/components/TimeAgo";
import { getAllProductSlugs, getProductDetail, getSimilar, similarCeiling } from "@/lib/data";
import { buildKeySpecs } from "@/lib/specs";
import { getStandingOffers, STORE_HOME } from "@/lib/standing-offers";
import { compact, inr, pctOff } from "@/lib/format";
import { effectivePrice } from "@/lib/pricing";
import { SITE_URL } from "@/lib/site";
import { STORES } from "@/lib/stores";

export const revalidate = 3600;

export async function generateStaticParams() {
  // Pre-render the top products; the rest render on first request (ISR).
  return (await getAllProductSlugs(60)).map(({ slug }) => ({ slug }));
}

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const params = await props.params;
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

export default async function ProductPage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const d = await getProductDetail(params.slug);
  if (!d) notFound();
  const { card, offers } = d;
  const under = similarCeiling(card.price);

  const live = offers.filter((o) => o.inStock && !o.stale);
  const best = live[0] ?? offers[0];
  const bestPrice = best?.price ?? card.price;
  const bestStore = best?.store ?? card.store;
  const eff = effectivePrice(bestPrice, d.coupons.filter((c) => c.store === bestStore));
  const highest = live.reduce((m, o) => (o.price > m.price ? o : m), best ?? offers[0]);
  const off = pctOff(bestPrice, card.mrp);
  const url = `${SITE_URL}/product/${card.slug}`;
  const specs = buildKeySpecs(card, d.specs, offers, d.history).slice(0, 12);
  // "Best Deal!" only when today's price is the lowest seen in the history window, or the discount is strong.
  const histLow = d.history.length ? Math.min(...d.history.map((h) => h.price)) : null;
  const bestDeal = (histLow != null && d.history.length >= 2 && bestPrice <= histLow) || off >= 50;
  const crumbTitle = card.title.length > 40 ? card.title.slice(0, 38).trimEnd() + "…" : card.title;
  const storeOffers = [...d.coupons.filter((c) => c.store === bestStore), ...getStandingOffers(bestStore)];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: card.title,
    image: [card.image.startsWith("http") ? card.image : `${SITE_URL}${card.image}`],
    brand: card.brand ? { "@type": "Brand", name: card.brand } : undefined,
    aggregateRating: card.ratingCount ? { "@type": "AggregateRating", ratingValue: card.rating, reviewCount: card.ratingCount } : undefined,
    // Prices only from fresh, in-stock offers; with none, the product is reported out of stock.
    offers: live.length
      ? {
          "@type": "AggregateOffer",
          priceCurrency: "INR",
          lowPrice: Math.min(...live.map((o) => o.price)),
          highPrice: Math.max(...live.map((o) => o.price)),
          offerCount: live.length,
          availability: "https://schema.org/InStock",
        }
      : { "@type": "Offer", priceCurrency: "INR", price: bestPrice, availability: "https://schema.org/OutOfStock", url },
  };

  return (
    <SiteShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <TrackView productId={card.id} item={{ slug: card.slug, title: card.title, image: card.image, price: bestPrice, store: bestStore }} />
      <div className="pd-body">
        <div className="pd-wrap">
          <nav className="pd-crumb" aria-label="Breadcrumb">
            <HomeIcon size={14} style={{ color: "#5B2EE6" }} />
            <Link href="/">Home</Link><span>›</span>
            {card.rootCategorySlug && card.rootCategorySlug !== card.categorySlug && (
              <><Link href={`/category/${card.rootCategorySlug}`}>{card.rootCategoryName}</Link><span>›</span></>
            )}
            <Link href={`/category/${card.categorySlug}`}>{card.categoryName}</Link><span>›</span>
            <span title={card.title}>{crumbTitle}</span>
          </nav>

          <div className="pd-grid">
            <div className="pd-col pd-col-l">
              <Gallery id={card.id} images={d.images} title={card.title} off={off} />
              <ColourPicker colours={d.colours} />
              <div className="pd-o-hist"><PriceHistoryChart history={d.history} /></div>
            </div>

            <div className="pd-col pd-col-r">
              <div className="pd-card pd-top">
                {bestDeal && <div className="pd-sticker">Best<br />Deal!</div>}
                <h1>{card.title}</h1>
                <div className="pd-rate">
                  {card.ratingCount > 0 ? (
                    <><span className="pd-star">{card.rating.toFixed(1)}<StarIcon size={12} /></span>{compact(card.ratingCount)} ratings</>
                  ) : (
                    <span className="pd-new">New listing</span>
                  )}
                  <span aria-hidden="true">|</span> {offers.length} {offers.length === 1 ? "store" : "stores"}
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
                      <div>Effective price<br /><b>{inr(eff.price)}</b> {eff.coupon.code ? <>with code <b className="pd-code">{eff.coupon.code}</b></> : "after coupon"}</div>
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

              <div className="pd-card pd-o-cmp" id="compare">
                <div className="pd-ch"><h2>Compare Prices</h2><small>{offers.length} {offers.length === 1 ? "store" : "stores"} · sorted by price</small></div>
                {offers.map((o) => {
                  const oOff = pctOff(o.price, o.mrp);
                  return (
                    <div key={o.id} className={`pd-st${o.id === best?.id ? " pd-best" : ""}`}>
                      <span className="pd-slogo"><StoreLogo store={o.store} size={36} className="pd-badge" /></span>
                      <div>
                        <h3>{STORES[o.store]?.name ?? o.store}{o.id === best?.id && <span className="pd-tag">BEST PRICE</span>}</h3>
                        <p>{!o.inStock ? <span className="pd-out">Out of stock</span> : o.stale ? <span className="pd-out">Price may have changed</span> : "In stock"}</p>
                      </div>
                      <div className="pd-sp">
                        <b>{inr(o.price)}</b>
                        {o.mrp > o.price && <small className="pd-mrp"><s>{inr(o.mrp)}</s> · {oOff}% off</small>}
                        {o.inStock && o.deliveryFee != null && (
                          <small>Est. final {inr(o.price + o.deliveryFee)} {o.deliveryFee === 0 ? "(free delivery, estimated)" : `(incl. ${inr(o.deliveryFee)} delivery, estimated)`}</small>
                        )}
                        <small>updated <TimeAgo iso={o.lastCheckedAt} /></small>
                      </div>
                      <a className="pd-go" href={`/go/${o.id}`} rel="nofollow sponsored noopener" target="_blank">Buy →</a>
                    </div>
                  );
                })}
              </div>

              <div className="pd-o-alert"><AlertCard productId={card.id} price={bestPrice} effective={eff.price} /></div>

              {storeOffers.length > 0 && (
                <div className="pd-card pd-o-offers" id="offers">
                  <div className="pd-ch"><h2>Coupons &amp; Bank Offers on {STORES[bestStore].name}</h2><Link className="pd-lnk" href="/coupons">All offers →</Link></div>
                  {storeOffers.slice(0, 6).map((c) => {
                    const bk = c.kind === "bank" || c.bank ? bankInfo(c.bank, c.title) : null;
                    return (
                    <div className="pd-offer" key={c.id}>
                      {bk?.logo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <i className="pd-bank"><img src={bk.logo} alt={`${bk.name} logo`} width={22} height={22} loading="lazy" /></i>
                      ) : (
                        <i><PercentIcon size={16} /></i>
                      )}
                      <div>
                        <b>{c.title}</b>
                        <small>{[c.code ? `Code ${c.code}` : "No code needed", c.minOrder > 0 ? `min order ${inr(c.minOrder)}` : null, c.bank].filter(Boolean).join(" · ")}</small>
                      </div>
                      <a href={c.termsUrl ?? STORE_HOME[c.store]} target="_blank" rel="nofollow noopener">Details</a>
                    </div>
                    );
                  })}
                </div>
              )}

              {specs.length > 0 && (
                <div className="pd-card pd-o-specs">
                  <div className="pd-ch"><h2>Key Specs</h2></div>
                  {specs.map(([k, v]) => (
                    <div className="pd-spec" key={k}>
                      <i><CheckIcon size={16} /></i><span>{k}</span><b>{v}</b>
                    </div>
                  ))}
                </div>
              )}

              <div className="pd-o-share"><ShareButtons url={url} text={`${card.title} at ${inr(bestPrice)} on ApnaKart`} /></div>
            </div>
          </div>

          <Suspense fallback={null}>
            {/* Streams in after the main product block, so the page shows without waiting for it. */}
            <SimilarAsync card={card} under={under} />
          </Suspense>
          <RecentlyViewed exclude={card.slug} variant="pdp" />
        </div>
        {best && (
          <div className="pd-mbar" role="region" aria-label="Buy">
            <div><b>{inr(bestPrice)}</b>{card.mrp > bestPrice && <s>{inr(card.mrp)}</s>}<small>on {STORES[bestStore].name}</small></div>
            <a href={`/go/${best.id}`} rel="nofollow sponsored noopener" target="_blank">Buy on {STORES[bestStore].name} <ArrowIcon size={16} /></a>
          </div>
        )}
      </div>
    </SiteShell>
  );
}

async function SimilarAsync({ card, under }: { card: Parameters<typeof getSimilar>[0]; under: number }) {
  const similar = await getSimilar(card, 24, under);
  return <SimilarProducts items={similar} under={under} slug={card.slug} />;
}
