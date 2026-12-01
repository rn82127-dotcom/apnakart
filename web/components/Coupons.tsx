import { BankIcon, CheckCircleIcon, PercentIcon, PhoneIcon, TicketIcon } from "./icons";
import { CopyCode } from "./CopyCode";
import { SectionHead } from "./SectionHead";
import { StoreBadge } from "./StoreBadge";
import { Carousel } from "./Carousel";
import { STORE_HOME } from "@/lib/standing-offers";
import { inr } from "@/lib/format";
import { STORES } from "@/lib/stores";
import type { Coupon } from "@/lib/types";

const LOOK: Record<Coupon["kind"], { icon: React.ReactNode; bg: string }> = {
  flat: { icon: <TicketIcon />, bg: "var(--saf)" },
  bank: { icon: <BankIcon />, bg: "linear-gradient(135deg,#1B1F5E,#2f5bea)" },
  cashback: { icon: <PhoneIcon />, bg: "var(--pur)" },
  percent: { icon: <PercentIcon />, bg: "linear-gradient(135deg,#0B5BD3,#38bdf8)" },
};

export const COUPONS_EMPTY = "No coupons or bank offers right now. Check back soon.";

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export function CouponCard({ c }: { c: Coupon }) {
  const look = LOOK[c.kind] ?? LOOK.flat;
  const meta = [
    c.minOrder > 0 ? `Min order ${inr(c.minOrder)}` : null,
    c.maxDiscount != null ? `Max ${inr(c.maxDiscount)} off` : null,
    c.bank ? c.bank : null,
    c.validUntil ? `Valid till ${fmtDate(c.validUntil)}` : null,
  ].filter(Boolean);
  return (
    <div className="cp">
      <div className="ib" style={{ background: look.bg }}>{look.icon}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <h4>{c.title}</h4>
        <p style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <StoreBadge store={c.store} className="sbi" size={18} />
          {STORES[c.store]?.name}
        </p>
        <div className="code">
          {c.code ? (
            <>Code: {c.code}<CopyCode code={c.code} /></>
          ) : (
            <>No code needed</>
          )}
        </div>
        {meta.length > 0 && <p className="cp-meta">{meta.join(" · ")}</p>}
        <div className="cp-foot">
          {c.verified && <span className="ver"><CheckCircleIcon />Verified</span>}
          <a className="cp-go" href={c.termsUrl ?? STORE_HOME[c.store]} target="_blank" rel="nofollow noopener">
            {c.termsUrl ? "Offer details" : `Shop on ${STORES[c.store]?.name}`} →
          </a>
        </div>
      </div>
    </div>
  );
}

export function Coupons({ coupons }: { coupons: Coupon[] }) {
  return (
    <section className="sec" id="coupons">
      <SectionHead icon={<TicketIcon />} bg="var(--navy)" title="Coupons & Bank Offers" more={coupons.length ? { href: "/coupons", label: "View all" } : undefined} />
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
