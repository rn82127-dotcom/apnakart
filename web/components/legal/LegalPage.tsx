import { SiteShell } from "@/components/SiteShell";

export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "sanjeeb005@gmail.com";

export function LegalPage({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <SiteShell>
      <div className="wrap page-head" style={{ paddingBottom: 48 }}>
        <h1>{title}</h1>
        {updated && <p>Last updated: {updated}</p>}
        <div className="legal">{children}</div>
      </div>
    </SiteShell>
  );
}
