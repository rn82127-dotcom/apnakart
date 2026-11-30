"use client";
import { CopyIcon } from "./icons";
import { toast } from "./Toast";

export function CopyCode({ code }: { code: string }) {
  return (
    <button
      type="button"
      aria-label={`Copy code ${code}`}
      onClick={() => {
        navigator.clipboard?.writeText(code).catch(() => {});
        toast(`Copied ${code}`);
      }}
    >
      <CopyIcon />
    </button>
  );
}
