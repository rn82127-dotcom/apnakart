"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MicIcon, SparkIcon } from "./icons";
import { toast } from "./Toast";
import { openAssistant } from "./Assistant";

export function HeaderSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form
      className="search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const v = q.trim();
        if (!v) return;
        // TODO: product-link paste should resolve the product via the scraper's matcher.
        if (window.location.pathname === "/under-999") window.dispatchEvent(new CustomEvent("ak-search", { detail: v }));
        else router.push(`/under-999?q=${encodeURIComponent(v)}#listing`);
      }}
    >
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products or paste a product link" aria-label="Search" />
      <button className="mic" type="button" aria-label="Voice search" onClick={() => toast("Voice search is coming soon")}>
        <MicIcon />
      </button>
      <button className="ai-btn" type="button" onClick={() => openAssistant(q.trim() && !/^https?:/i.test(q.trim()) ? q.trim() : undefined)}>
        <SparkIcon />
        <span>Ask AI</span>
      </button>
    </form>
  );
}
