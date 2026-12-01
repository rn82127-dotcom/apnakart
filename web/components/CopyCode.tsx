"use client";
import { CopyIcon } from "./icons";
import { toast } from "./Toast";

export function CopyCode({ code, label }: { code: string; label?: string }) {
  return (
    <button
      type="button"
      className={label ? "copy-btn" : undefined}
      aria-label={`Copy code ${code}`}
      onClick={() => {
        navigator.clipboard?.writeText(code).catch(() => {});
        toast(`Copied ${code}`);
      }}
    >
      {label ?? <CopyIcon />}
    </button>
  );
}
