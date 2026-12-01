/**
 * Standing store and bank-card offers that run all year, taken from the banks' and stores' own pages.
 * Shown next to the coupons added in /admin/coupons, so "Coupons & Bank Offers" is never empty.
 * They are card benefits (only for holders of that card), so they are NOT used for the
 * "effective price" on product pages. Re-check these lines every few months.
 *
 * Sources (checked 30 Nov 2026):
 *  - Flipkart Axis Bank Credit Card: axisbank.com/retail/cards/credit-card/flipkart-axisbank-credit-card
 *  - Flipkart SBI Credit Card (Flipkart incl. Shopsy): SBI Card press release Aug 2025, sbicard.com T&C booklet
 *  - SBI Credit Card 10% off on Flipkart, 15 Nov - 31 Dec 2026: sbicard.com/en/personal/offer/flipkart-nov26.page
 *  - Snapdeal Bank of Baroda Credit Card: snapdeal.com/offers/sd-bob-cc-tnc
 *  - Reliance SBI Card on JioMart: jiomart.com/c/offers
 */
import type { Coupon, StoreSlug } from "./types";

export interface StandingOffer extends Coupon {
  /** Where the shopper reads the full terms. */
  termsUrl: string;
}

export const STORE_HOME: Record<StoreSlug, string> = {
  flipkart: "https://www.flipkart.com/",
  shopsy: "https://www.shopsy.in/",
  jiomart: "https://www.jiomart.com/",
  snapdeal: "https://www.snapdeal.com/",
  myntra: "https://www.myntra.com/",
  croma: "https://www.croma.com/",
};

const OFFERS: StandingOffer[] = [
  {
    id: "std-fk-axis",
    store: "flipkart",
    code: null,
    title: "5% cashback with Flipkart Axis Bank Credit Card",
    kind: "bank",
    value: 5,
    minOrder: 0,
    maxDiscount: 4000,
    verified: true,
    bank: "Axis Bank · cap ₹4,000 per statement quarter",
    validUntil: null,
    termsUrl: "https://www.axisbank.com/retail/cards/credit-card/flipkart-axisbank-credit-card",
  },
  {
    id: "std-fk-sbi",
    store: "flipkart",
    code: null,
    title: "5% cashback with Flipkart SBI Credit Card",
    kind: "bank",
    value: 5,
    minOrder: 0,
    maxDiscount: 4000,
    verified: true,
    bank: "SBI Card · cap ₹4,000 per quarter",
    validUntil: null,
    termsUrl: "https://www.sbicard.com/sbi-card-en/assets/docs/pdf/personal/cards/Flipkart-SBI-CreditCard-TandC-Booklet.pdf",
  },
  {
    id: "std-fk-sbi-sale",
    store: "flipkart",
    code: null,
    title: "10% instant discount with SBI Credit Cards",
    kind: "bank",
    value: 10,
    minOrder: 4990,
    maxDiscount: 1000,
    verified: true,
    bank: "SBI Card · not on grocery",
    validUntil: "2026-12-31T18:29:59Z",
    termsUrl: "https://www.sbicard.com/en/personal/offer/flipkart-nov26.page",
  },
  {
    id: "std-shopsy-sbi",
    store: "shopsy",
    code: null,
    title: "5% cashback with Flipkart SBI Credit Card",
    kind: "bank",
    value: 5,
    minOrder: 0,
    maxDiscount: 4000,
    verified: true,
    bank: "SBI Card · shared ₹4,000 quarterly cap with Flipkart",
    validUntil: null,
    termsUrl: "https://www.sbicard.com/sbi-card-en/assets/docs/pdf/personal/cards/Flipkart-SBI-CreditCard-TandC-Booklet.pdf",
  },
  {
    id: "std-sd-bob",
    store: "snapdeal",
    code: null,
    title: "5% unlimited cashback with Snapdeal Bank of Baroda Credit Card",
    kind: "bank",
    value: 5,
    minOrder: 0,
    maxDiscount: null,
    verified: true,
    bank: "Bank of Baroda · on top of promo codes",
    validUntil: null,
    termsUrl: "https://www.snapdeal.com/offers/sd-bob-cc-tnc",
  },
  {
    id: "std-jm-rsbi",
    store: "jiomart",
    code: null,
    title: "5% cashback with Reliance SBI Card",
    kind: "bank",
    value: 5,
    minOrder: 0,
    maxDiscount: 250,
    verified: true,
    bank: "SBI Card · T&C apply",
    validUntil: null,
    termsUrl: "https://www.jiomart.com/c/offers",
  },
];

/** Standing offers still valid right now. */
export function getStandingOffers(store?: StoreSlug): StandingOffer[] {
  const now = Date.now();
  return OFFERS.filter((o) => (!o.validUntil || new Date(o.validUntil).getTime() > now) && (!store || o.store === store));
}
