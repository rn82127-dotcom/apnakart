"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { ArrowIcon, MailIcon, SearchIcon, WhatsAppIcon } from "./icons";
import { toast } from "./Toast";
import { openAssistant } from "./Assistant";

export function PromoCards() {
  const [ask, setAsk] = useState("");
  const channel = (label: string) => toast(`Open any product and tap Set Alert to get ${label} price-drop alerts`);
  return (
    <section className="sec row promo" id="alert">
      <div className="pb ai">
        <h3>AI Shopping Assistant</h3>
        <p>Ask anything, get instant help!</p>
        <form
          className="ask"
          onSubmit={(e) => {
            e.preventDefault();
            openAssistant(ask.trim() || undefined);
          }}
        >
          <SearchIcon size={16} className="i ask-ic" />
          <input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="e.g. Best earbuds under ₹500" aria-label="Ask the AI shopping assistant" />
          <button type="submit">Ask Now <ArrowIcon size={14} /></button>
        </form>
        <img className="art art-robot" src="/img/robot3d-v2.webp" alt="Friendly AI shopping assistant robot" width={326} height={440} loading="lazy" />
      </div>
      <div className="pb al">
        <h3>Price drops, you know instantly</h3>
        <p>Set price alerts. Get notified on WhatsApp &amp; Email.</p>
        <div className="al-btns">
          <button type="button" className="al-wa" onClick={() => channel("WhatsApp")}><WhatsAppIcon size={16} />WhatsApp</button>
          <button type="button" className="al-em" onClick={() => channel("email")}><MailIcon size={16} />Email</button>
        </div>
        <img className="art art-bell" src="/img/bell3d-v2.webp" alt="Price alert bell" width={318} height={400} loading="lazy" />
      </div>
    </section>
  );
}
