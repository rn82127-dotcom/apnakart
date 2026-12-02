"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Thin top bar shown the moment an internal link is clicked, until the new page arrives.
 * Product links are not prefetched (that would render every product on screen), so a first
 * open can take a few seconds; this tells the shopper the click registered.
 */
export function NavProgress() {
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);

  useEffect(() => setBusy(false), [pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      setBusy(true);
    };
    document.addEventListener("click", onClick, true); // capture: next/link calls preventDefault
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => setBusy(false), 15000); // never stick if a navigation is cancelled
    return () => clearTimeout(t);
  }, [busy]);

  if (!busy) return null;
  return <div className="nav-progress" role="progressbar" aria-label="Loading page" />;
}
