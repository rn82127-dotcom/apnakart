"use client";
/* eslint-disable @next/next/no-img-element */
import { useState, useTransition } from "react";
import { BellIcon, BoxIcon } from "../icons";
import { toast } from "../Toast";
import { inr } from "@/lib/format";
import { createAlert } from "@/app/product/[slug]/actions";

type Channel = "push" | "whatsapp" | "email";
/** Only email sends today. Notification and WhatsApp are not built yet, so they are shown disabled. */
const CH: [Channel, string, boolean][] = [["push", "Notification", false], ["whatsapp", "WhatsApp", false], ["email", "Email", true]];

export function AlertCard({ productId, price, effective }: { productId: string; price: number; effective: number }) {
  // Every suggestion is below today's price, so a new alert never fires straight away.
  const below = (f: number) => Math.max(1, Math.floor((price * f) / 10) * 10 - 1);
  const suggestions = Array.from(new Set([effective < price ? effective : below(0.95), below(0.9), below(0.8)])).filter((v) => v > 0 && v < price);
  const [target, setTarget] = useState<number | "custom">(suggestions[1] ?? suggestions[0] ?? "custom");
  const [custom, setCustom] = useState("");
  const channels: Channel[] = ["email"];
  const [email, setEmail] = useState("");
  const [bis, setBis] = useState(true);
  const [hp, setHp] = useState("");
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);

  const submit = () => {
    const value = target === "custom" ? Number(custom) : target;
    if (!value || value <= 0) return toast("Enter a target price");
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast("Enter your email. Alerts start by email.");
    start(async () => {
      // Email is the only channel that sends today.
      const res = await createAlert({ productId, targetPrice: value, channels, email: email || null, backInStock: bis, website: hp });
      if (!res.ok) return toast(res.error ?? "Could not save alert");
      setDone(true);
      toast(
        res.status === "active"
          ? `Alert set at ${inr(value)}. We'll email you when it drops.`
          : res.status === "confirm"
            ? `Alert set at ${inr(value)}. Tap the link we emailed you to confirm.`
            : `Alert set at ${inr(value)}. We'll email you a confirm link shortly.`,
      );
    });
  };

  return (
    <div className="pd-card pd-pa" id="alert">
      <svg className="pd-spk" viewBox="0 0 170 130" fill="none" stroke="#FFD58A" strokeWidth="4" strokeLinecap="round" aria-hidden="true">
        <path d="M28 30l12 10M20 66h14M150 20l-8 12M160 64h-10" />
      </svg>
      <img className="pd-b3" src="/img/bell3d.png" alt="" />
      <h2>Price Alert</h2>
      <p>We&apos;ll notify you when the price drops</p>
      <div className="pd-tc">
        {suggestions.map((v) => (
          <button key={v} type="button" className={target === v ? "pd-on" : ""} onClick={() => setTarget(v)}>{inr(v)}</button>
        ))}
        <button type="button" className={target === "custom" ? "pd-on" : ""} onClick={() => setTarget("custom")}>Custom</button>
      </div>
      {target === "custom" && (
        <input className="pd-input" type="number" min={1} max={999} placeholder="Target price in ₹" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Custom target price" />
      )}
      <div className="pd-ck">
        {CH.map(([k, l, live]) => (
          <label key={k} className={live ? undefined : "pd-soon"}>
            <input type="checkbox" checked={live} disabled readOnly aria-describedby={live ? undefined : `soon-${k}`} />
            {l}
            {live ? null : <small id={`soon-${k}`}>Soon</small>}
          </label>
        ))}
      </div>
      <input type="text" name="website" value={hp} onChange={(e) => setHp(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999, width: 1, height: 1, opacity: 0 }} />
      <input className="pd-input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email for alerts" />
      <div className="pd-bis">
        <span><BoxIcon />Back-in-stock alert</span>
        <button type="button" className={`pd-sw2${bis ? " pd-on" : ""}`} role="switch" aria-checked={bis} aria-label="Back-in-stock alert" onClick={() => setBis((v) => !v)} />
      </div>
      <button type="button" className="pd-bigb pd-buy" style={{ width: "100%", marginTop: 14, position: "relative" }} disabled={pending} onClick={submit}>
        <BellIcon size={17} />{pending ? "Saving…" : done ? "Alert set ✓" : "Set Alert"}
      </button>
    </div>
  );
}
