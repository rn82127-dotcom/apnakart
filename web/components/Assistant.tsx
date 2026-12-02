"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SendIcon, SparkIcon, XIcon } from "./icons";
import { StoreBadge } from "./StoreBadge";
import { inr, pctOff } from "@/lib/format";
import type { ProductCard } from "@/lib/types";

const OPEN_EVENT = "ak-assistant";

/** Open the assistant from anywhere; with a question it is asked right away. */
export function openAssistant(question?: string) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: question ?? "" }));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ctx = any;
interface Msg {
  role: "user" | "bot";
  text: string;
  products?: ProductCard[];
  more?: string;
  error?: boolean;
}

const SUGGESTIONS = [
  "Best earbuds under ₹500",
  "Gold plated earrings under 300",
  "Cheapest smart watch",
  "Back cover under 199",
  "Lunch box for kids under 400",
  "Women kurti ke andar 499",
];

export function AssistantPanel() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const ctx = useRef<Ctx>(null);
  const body = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const ask = async (text: string) => {
    const v = text.trim();
    if (!v || busy) return;
    setQ("");
    setMsgs((m) => [...m, { role: "user", text: v }]);
    setBusy(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: v, context: ctx.current }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || "Something went wrong");
      ctx.current = j.context;
      setMsgs((m) => [...m, { role: "bot", text: j.answer, products: j.products, more: j.more }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "bot", text: (e as Error).message || "Something went wrong. Please try again.", error: true }]);
    } finally {
      setBusy(false);
    }
  };
  const askRef = useRef(ask);
  askRef.current = ask;

  useEffect(() => {
    const on = (e: Event) => {
      setOpen(true);
      const v = String((e as CustomEvent).detail ?? "");
      if (v) setTimeout(() => askRef.current(v), 0);
      else setTimeout(() => input.current?.focus(), 50);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener(OPEN_EVENT, on);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener(OPEN_EVENT, on);
      window.removeEventListener("keydown", esc);
    };
  }, []);

  useEffect(() => {
    body.current?.scrollTo({ top: body.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  if (!open) return null;
  return (
    <div className="asst-wrap" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
      <aside className="asst" role="dialog" aria-modal="true" aria-label="AI Shopping Assistant">
        <header>
          <span className="asst-ic"><SparkIcon size={20} /></span>
          <div>
            <h3>AI Shopping Assistant</h3>
            <p>Ask in your own words, English or Hinglish</p>
          </div>
          <button type="button" className="asst-x" aria-label="Close assistant" onClick={() => setOpen(false)}><XIcon /></button>
        </header>

        <div className="asst-body" ref={body}>
          {!msgs.length && (
            <div className="asst-hello">
              <p>Tell me what you need and your budget. I'll find the best deals under ₹999 across Flipkart, Shopsy, JioMart, Snapdeal and Croma.</p>
              <div className="asst-sugg">
                {SUGGESTIONS.map((s) => (
                  <button type="button" key={s} onClick={() => ask(s)}>{s}</button>
                ))}
              </div>
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={`asst-msg ${m.role}${m.error ? " err" : ""}`}>
              <p>{m.text}</p>
              {m.products && m.products.length > 0 && (
                <div className="asst-prods">
                  {m.products.map((p) => {
                    const off = pctOff(p.price, p.mrp);
                    return (
                      <Link key={p.id} href={`/product/${p.slug}`} className="asst-p" onClick={() => setOpen(false)}>
                        <img src={p.image} alt="" loading="lazy" />
                        <div>
                          <h4>{p.title}</h4>
                          <div className="asst-pr">
                            <b>{inr(p.price)}</b>
                            {p.mrp > p.price && <s>{inr(p.mrp)}</s>}
                            {off > 0 && <span>{off}% off</span>}
                          </div>
                          <small><StoreBadge store={p.store} className="sbi" size={16} />{p.storeCount > 1 ? `${p.storeCount} stores` : "1 store"}</small>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
              {m.more && m.products && m.products.length > 0 && (
                <Link className="asst-more" href={m.more} onClick={() => setOpen(false)}>See all results →</Link>
              )}
            </div>
          ))}
          {busy && <div className="asst-msg bot asst-typing" aria-live="polite"><i /><i /><i /></div>}
        </div>

        <form
          className="asst-in"
          onSubmit={(e) => {
            e.preventDefault();
            ask(q);
          }}
        >
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="e.g. best earbuds under ₹500 with long battery"
            aria-label="Ask the AI assistant"
            maxLength={300}
          />
          <button type="submit" disabled={busy || !q.trim()} aria-label="Send"><SendIcon /></button>
        </form>
      </aside>
    </div>
  );
}
