import { STORES } from "@/lib/stores";
import type { StoreSlug } from "@/lib/types";

export function StoreBadge({ store, className = "sb", size = 24 }: { store: StoreSlug; className?: string; size?: number }) {
  const s = STORES[store];
  if (!s) return null;
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={s.name}>
      <rect width="24" height="24" rx="6" fill={s.color} />
      <text x="12" y="17" textAnchor="middle" fontFamily="var(--font-poppins),sans-serif" fontWeight="800" fontSize="14" fill={s.textColor}>
        {s.letter}
      </text>
    </svg>
  );
}
