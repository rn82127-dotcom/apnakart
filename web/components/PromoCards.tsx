"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { BellIcon, ChatIcon, MailIcon } from "./icons";
import { toast } from "./Toast";
import { openAssistant } from "./Assistant";

const CHANNELS = [
  { key: "push", label: "Notification", Icon: BellIcon },
  { key: "whatsapp", label: "WhatsApp", Icon: ChatIcon },
  { key: "email", label: "Email", Icon: MailIcon },
] as const;

export function PromoCards() {
  const [on, setOn] = useState<string[]>(["push"]);
  const [target, setTarget] = useState(249);
  const [ask, setAsk] = useState("");
  return (
    <section className="sec row promo" id="alert">
      <div className="pb ai">
        <span className="soon">New</span>
        <h3>AI Shopping Assistant</h3>
        <p>Ask in your own words, get the best products</p>
        <form
          className="ask"
          onSubmit={(e) => {
            e.preventDefault();
            openAssistant(ask.trim() || undefined);
          }}
        >
          <input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="e.g. best earbuds under ₹500 with long battery" aria-label="Ask the AI assistant" />
          <button>Ask Now →</button>
        </form>
        <img className="art" src="/img/robot3d.png" alt="" />
      </div>
      <div className="pb al">
        <h3>Price drops, you know instantly</h3>
        <p>Set a target price. Get back-in-stock alerts too.</p>
        <div className="chips">
          {CHANNELS.map(({ key, label, Icon }) => (
            <button
              type="button"
              key={key}
              className={`chip${on.includes(key) ? " on" : ""}`}
              aria-pressed={on.includes(key)}
              onClick={() => setOn((v) => (v.includes(key) ? v.filter((x) => x !== key) : [...v, key]))}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
        <form
          className="tgt"
          onSubmit={(e) => {
            e.preventDefault();
            toast(`Open any product to set an alert at ₹${target}`);
          }}
        >
          <label>
            ₹<input type="number" min={1} max={999} value={target} onChange={(e) => setTarget(+e.target.value)} aria-label="Target price" />
          </label>
          <button className="btn-saf">Set Alert</button>
        </form>
        <img className="art" src="/img/bell3d.png" alt="" />
      </div>
    </section>
  );
}
