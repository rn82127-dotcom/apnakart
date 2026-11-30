"use client";
import { useEffect, useState } from "react";

/** Fire a toast from any client component. */
export function toast(message: string) {
  window.dispatchEvent(new CustomEvent("ak-toast", { detail: message }));
}

export function Toaster({ className = "toast" }: { className?: string }) {
  const [msg, setMsg] = useState("");
  const [show, setShow] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const on = (e: Event) => {
      setMsg((e as CustomEvent<string>).detail);
      setShow(true);
      clearTimeout(t);
      t = setTimeout(() => setShow(false), 2200);
    };
    window.addEventListener("ak-toast", on);
    return () => window.removeEventListener("ak-toast", on);
  }, []);
  return (
    <div className={`${className}${show ? " show" : ""}`} role="status" aria-live="polite">
      {msg}
    </div>
  );
}
