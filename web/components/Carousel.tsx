"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

/**
 * Horizontal strip with left / right arrow buttons.
 * `trackClass` keeps each section's own layout (.hrow, .cats, .pd-track, .cp-track ...);
 * the arrows scroll the strip by about one screen-width and hide at either end.
 */
export function Carousel({
  trackClass,
  label,
  children,
}: {
  trackClass: string;
  label: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [canL, setCanL] = useState(false);
  const [canR, setCanR] = useState(false);

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setCanL(el.scrollLeft > 4);
    setCanR(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [update]);

  const go = (dir: -1 | 1) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(200, el.clientWidth * 0.85), behavior: "smooth" });
  };

  return (
    <div className="car" role="region" aria-label={label}>
      <button type="button" className="car-btn car-l" aria-label={`Previous: ${label}`} onClick={() => go(-1)} disabled={!canL} data-hide={!canL || undefined}>
        <ChevronLeftIcon size={22} />
      </button>
      <div
        ref={ref}
        className={trackClass}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
          if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
        }}
      >
        {children}
      </div>
      <button type="button" className="car-btn car-r" aria-label={`Next: ${label}`} onClick={() => go(1)} disabled={!canR} data-hide={!canR || undefined}>
        <ChevronRightIcon size={22} />
      </button>
    </div>
  );
}
