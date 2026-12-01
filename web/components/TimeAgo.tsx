"use client";
import { useEffect, useState } from "react";
import { timeAgo } from "@/lib/format";

/** Relative time computed in the browser, so cached (ISR) pages still say how fresh a price really is. */
export function TimeAgo({ iso, prefix = "" }: { iso: string; prefix?: string }) {
  const [text, setText] = useState(() => timeAgo(iso));
  useEffect(() => {
    const tick = () => setText(timeAgo(iso));
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, [iso]);
  return <time dateTime={iso} suppressHydrationWarning>{prefix}{text}</time>;
}
