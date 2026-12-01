import Link from "next/link";
import { ArrowIcon } from "./icons";

export function SectionHead({ icon, title, bg, more, children }: { icon: React.ReactNode; title: React.ReactNode; bg?: string; more?: { href: string; label: string }; children?: React.ReactNode }) {
  return (
    <div className="sh">
      <h2>
        <span className="ic" style={bg ? { background: bg } : undefined}>{icon}</span>
        {title}
      </h2>
      {children}
      {more && (
        <Link className="more" href={more.href}>
          {more.label} <ArrowIcon size={14} />
        </Link>
      )}
    </div>
  );
}
