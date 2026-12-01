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
  return (
    <div className="cp">
      <div className="cp-top">
        <div className="cp-logo" style={bank && !bank.logo ? { background: bank.color } : undefined}>
          {bank ? (
            bank.logo ? <img src={bank.logo} alt={`${bank.name} logo`} width={40} height={40} loading="lazy" /> : <span className="cp-ini" aria-hidden="true">{bank.initial}</span>
          ) : (
            <StoreLogo store={c.store} size={36} className="cp-slogo" />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <h4>{bank ? bank.name : storeName}</h4>
          <p className="cp-t">{c.title}</p>
        </div>
      </div>
      {meta.length > 0 && <p className="cp-meta">{meta.join(" · ")}</p>}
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
