import { AdminSidebar, type AdminSection } from "./AdminSidebar";
import { MenuIcon } from "@/components/icons";

/** Admin page frame: sidebar (off-canvas on mobile via a CSS-only toggle), page title, flash messages. */
export function AdminShell({
  active, email, pending, title, subtitle, actions, flash, mock, children,
}: {
  active: AdminSection;
  email: string;
  pending?: number;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  flash?: { ok?: string; error?: string };
  mock?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="ad-app">
      <input type="checkbox" id="ad-navt" className="ad-navt" aria-hidden="true" tabIndex={-1} />
      <AdminSidebar active={active} email={email} pending={pending} />
      <label htmlFor="ad-navt" className="ad-scrim" aria-hidden="true" />
      <main className="ad-main">
        <div className="ad-top ad-top-m">
          <label htmlFor="ad-navt" className="ad-burger" aria-label="Open menu"><MenuIcon size={22} /></label>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="ad-top-logo" src="/img/logo.webp" alt="ApnaKart" width={411} height={160} />
          <span className="ad-top-t">Admin</span>
        </div>
        {mock && <p className="ad-mockbar">Mock mode: Supabase env is not set, showing sample data. Changes are not saved.</p>}
        <div className="ad-hello">
          <div>
            <h1>{title}</h1>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {actions && <div className="ad-hello-r">{actions}</div>}
        </div>
        {flash?.error && <p className="ad-err ad-flash" role="alert">{flash.error}</p>}
        {flash?.ok && <p className="ad-okbar" role="status">{flash.ok}</p>}
        {children}
      </main>
    </div>
  );
}
