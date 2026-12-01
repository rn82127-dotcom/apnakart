/* eslint-disable @next/next/no-img-element */
import { TicketIcon } from "./icons";
import { CopyCode } from "./CopyCode";
import { SectionHead } from "./SectionHead";
import { StoreLogo } from "./StoreLogo";
import { Carousel } from "./Carousel";
import { STORE_HOME } from "@/lib/standing-offers";
import { inr } from "@/lib/format";
import { STORES } from "@/lib/stores";
import { bankInfo } from "@/lib/banks";
import type { Coupon } from "@/lib/types";

export const COUPONS_EMPTY = "No coupons or bank offers right now. Check back soon.";

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });


const cap = (w: string) => w.replace(/\b([a-z])([a-z]*)/g, (_m, a: string, b: string) => a.toUpperCase() + b);
const rupee = (t: string) => t.replace(/\bRs\.?\s?/gi, "₹");

/** Splits an offer title into a short bold headline ("10% Instant Discount") and one short line ("On SBI Credit Cards"). */
export function splitOffer(title: string): { head: string; line: string } {
  const t = rupee(title.replace(/\s+/g, " ").trim());
  const [main, ...rest] = t.split(/\s*·\s*/);
  const m = main.match(/^(.*?)\s+((?:with|on|via|using|for)\s+.*)$/i);
  let head = m ? m[1] : main;
  let line = m ? m[2] : rest.join(" · ");
  if (head.length > 30) {
    const cut = head.slice(0, 31);
    head = cut.slice(0, Math.max(cut.lastIndexOf(" "), 20)).replace(/[\s,.;-]+$/, "") + "…";
  }
  line = line.replace(/^with\s+/i, "On ").replace(/^(on|via|using|for)\b/i, (w) => cap(w.toLowerCase()));
  return { head: cap(head), line };
}

export function CouponCard({ c }: { c: Coupon }) {
  const bank = c.kind === "bank" || c.bank ? bankInfo(c.bank, c.title) : null;
  const storeName = STORES[c.store]?.name ?? c.store;
  const bankNote = c.bank && c.bank.includes("·") ? c.bank.split("·").slice(1).join("·").trim() : null;
  const meta = [
    `On ${storeName}`,
    c.minOrder > 0 ? `Min order ${inr(c.minOrder)}` : null,
    c.maxDiscount != null ? `Max ${inr(c.maxDiscount)} off` : null,
    bankNote,
    c.validUntil ? `Valid till ${fmtDate(c.validUntil)}` : null,
    c.verified ? "Verified" : null,
  ].filter(Boolean);
  const { head, line } = splitOffer(c.title);
  return (
    <div className="cp" title={c.title}>
      <div className="cp-top">
        <div className="cp-logo" style={bank && !bank.logo ? { background: bank.color } : undefined}>
          {bank ? (
            bank.logo ? <img src={bank.logo} alt={`${bank.name} logo`} width={44} height={44} loading="lazy" /> : <span className="cp-ini" aria-hidden="true">{bank.initial}</span>
          ) : (
            <StoreLogo store={c.store} size={40} className="cp-slogo" />
          )}
        </div>
        <div className="cp-who">
          <h4>{bank ? bank.name : storeName}</h4>
          {meta.length > 0 && <p className="cp-meta">{meta.slice(0, 2).join(" · ")}</p>}
        </div>
      </div>
      <div className="cp-body">
        <p className="cp-h">{head}</p>
        {line && <p className="cp-t">{line}</p>}
      </div>
      <div className="cp-foot">
        {c.code ? (
          <>
            <span className="cp-code">{c.code}</span>
            <CopyCode code={c.code} label="Copy Code" />
          </>
        ) : (
          <>
            <span className="cp-code cp-nocode">No code needed</span>
            <a className="copy-btn" href={c.termsUrl ?? STORE_HOME[c.store]} target="_blank" rel="nofollow noopener">
              {c.termsUrl ? "Offer details" : "Shop now"}
            </a>
          </>
        )}
      </div>
    </div>
  );
}

export function Coupons({ coupons }: { coupons: Coupon[] }) {
  return (
    <section className="sec" id="coupons">
      <SectionHead icon={<TicketIcon size={16} />} bg="linear-gradient(135deg,#0E1F5C,#1F4FE0)" title="Coupons & Bank Offers" more={coupons.length ? { href: "/coupons", label: "View All" } : undefined} />
      {coupons.length ? (
        <Carousel trackClass="cp-track" label="Coupons and bank offers">
          {coupons.map((c) => (
            <CouponCard key={c.id} c={c} />
          ))}
        </Carousel>
      ) : (
        <div className="empty">{COUPONS_EMPTY}</div>
      )}
    </section>
  );
}
