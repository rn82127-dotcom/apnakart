import { BankIcon, CheckCircleIcon, PercentIcon, PhoneIcon, TicketIcon } from "./icons";
import { CopyCode } from "./CopyCode";
import { SectionHead } from "./SectionHead";
import { StoreBadge } from "./StoreBadge";
import { STORES } from "@/lib/stores";
import type { Coupon } from "@/lib/types";

const LOOK: Record<Coupon["kind"], { icon: React.ReactNode; bg: string }> = {
  flat: { icon: <TicketIcon />, bg: "var(--saf)" },
  bank: { icon: <BankIcon />, bg: "linear-gradient(135deg,#1B1F5E,#2f5bea)" },
  cashback: { icon: <PhoneIcon />, bg: "var(--pur)" },
  percent: { icon: <PercentIcon />, bg: "linear-gradient(135deg,#0B5BD3,#38bdf8)" },
};

export function Coupons({ coupons }: { coupons: Coupon[] }) {
  return (
    <section className="sec" id="coupons">
      <SectionHead icon={<TicketIcon />} bg="var(--navy)" title="Coupons & Bank Offers" />
      <div className="row cps">
        {coupons.slice(0, 4).map((c) => (
          <div className="cp" key={c.id}>
            <div className="ib" style={{ background: LOOK[c.kind].bg }}>{LOOK[c.kind].icon}</div>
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
              {c.verified && <span className="ver"><CheckCircleIcon />Verified today</span>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
