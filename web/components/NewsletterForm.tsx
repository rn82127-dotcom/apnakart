"use client";
import { toast } from "./Toast";

export function NewsletterForm() {
  return (
    <form
      className="nl"
      onSubmit={(e) => {
        e.preventDefault();
        // TODO: store newsletter signups (e.g. a `subscribers` table) once email provider is chosen.
        toast("Subscribed");
        e.currentTarget.reset();
      }}
    >
      <input type="email" required placeholder="Enter your email" aria-label="Email" />
      <button className="btn-saf">Subscribe</button>
    </form>
  );
}
