import Link from "next/link";
import { signOut } from "@/app/admin/login/actions";
import {
  BarsIcon, BoxIcon, HomeIcon, LogoutIcon, PulseIcon, SettingsIcon, ShieldCheckIcon, SparkIcon, TagIcon, TreeIcon, UploadIcon, UsersIcon,
} from "@/components/icons";

export type AdminSection = "dashboard" | "approval" | "products" | "import" | "categories" | "coupons" | "analytics" | "runs" | "affiliate" | "settings";

const NAV: { key: AdminSection; href: string; label: string; Icon: typeof HomeIcon }[] = [
  { key: "dashboard", href: "/admin", label: "Dashboard", Icon: HomeIcon },
  { key: "approval", href: "/admin/approval", label: "Approval Queue", Icon: ShieldCheckIcon },
  { key: "products", href: "/admin/products", label: "Products", Icon: BoxIcon },
  { key: "import", href: "/admin/import", label: "CSV Import", Icon: UploadIcon },
  { key: "categories", href: "/admin/categories", label: "Categories", Icon: TreeIcon },
  { key: "coupons", href: "/admin/coupons", label: "Coupons & Offers", Icon: TagIcon },
  { key: "analytics", href: "/admin/analytics", label: "Clicks Analytics", Icon: BarsIcon },
  { key: "runs", href: "/admin/runs", label: "Scrape Runs", Icon: PulseIcon },
  { key: "affiliate", href: "/admin/affiliate", label: "Affiliate Links", Icon: SparkIcon },
  { key: "settings", href: "/admin/settings", label: "Settings", Icon: SettingsIcon },
];

export function AdminSidebar({ active, email, pending = 0 }: { active: AdminSection; email: string; pending?: number }) {
  return (
    <aside className="ad-side" id="ad-side">
      <div className="ad-logo ad-logo-img">
        <Link href="/admin" className="ad-logo-pill" aria-label="ApnaKart admin home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/logo.webp" alt="ApnaKart" width={411} height={160} />
        </Link>
        <label htmlFor="ad-navt" className="ad-close" aria-label="Close menu">×</label>
      </div>
      <p className="ad-panel-l">Admin Panel</p>
      <nav className="ad-nav" aria-label="Admin">
        {NAV.map(({ key, href, label, Icon }) => (
          <Link key={key} className={active === key ? "ad-on" : ""} href={href} aria-current={active === key ? "page" : undefined}>
            <Icon size={22} />{label}
            {key === "approval" && pending > 0 && <span className="ad-badge">{pending > 999 ? "999+" : pending}</span>}
          </Link>
        ))}
        <span className="ad-soon" aria-disabled="true" title="Coming soon">
          <SparkIcon size={22} /><span>AI Assistant<em>Coming soon</em></span>
        </span>
      </nav>
      <div className="ad-prof">
        <div className="ad-av"><UsersIcon size={22} style={{ color: "#5B2EE6" }} /></div>
        <div style={{ minWidth: 0 }}><b>Admin</b><small className="ad-ell">{email}</small></div>
      </div>
      <form action={signOut}>
        <button className="ad-out" type="submit" style={{ background: "none", border: 0, cursor: "pointer", font: "inherit" }}><LogoutIcon size={20} />Logout</button>
      </form>
    </aside>
  );
}
