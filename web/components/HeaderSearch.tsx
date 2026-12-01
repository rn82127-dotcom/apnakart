"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SearchIcon, SparkIcon } from "./icons";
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
      <button className="s-go" type="submit" aria-label="Search"><SearchIcon size={17} /></button>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search for products..." aria-label="Search products" />
      <button className="ai-btn" type="button" onClick={() => openAssistant(q.trim() && !/^https?:/i.test(q.trim()) ? q.trim() : undefined)}>
        <SparkIcon size={15} />
        <span>Ask AI</span>
      </button>
    </form>
  );
}
