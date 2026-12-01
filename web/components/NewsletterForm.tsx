"use client";
import { useTransition } from "react";
import { toast } from "./Toast";
import { subscribe } from "@/app/newsletter-actions";

export function NewsletterForm() {
  const [pending, start] = useTransition();
  return (
    <form
      className="nl"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          const res = await subscribe(String(fd.get("email") ?? ""), String(fd.get("company") ?? ""));
          if (res.ok) {
            toast("Saved. We'll email you when the newsletter starts.");
            form.reset();
          } else toast(res.error ?? "Could not subscribe");
        });
      }}
    >
      <input type="email" name="email" required placeholder="Enter your email address" aria-label="Email" />
      <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999, width: 1, height: 1, opacity: 0 }} />
      <button className="nl-btn" disabled={pending}>Subscribe</button>
    </form>
  );
}
