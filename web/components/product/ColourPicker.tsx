"use client";
import { useState } from "react";

/** TODO: when variants are separate products (variant_key + match_group_id), switch by navigating to the sibling slug. */
export function ColourPicker({ colours }: { colours: { name: string; hex: string }[] }) {
  const [i, setI] = useState(0);
  if (!colours.length) return null;
  return (
    <div className="pd-card">
      <div className="pd-ch"><h2>Colour</h2><small>{colours[i].name}</small></div>
      <div className="pd-sw">
        {colours.map((c, k) => (
          <button key={c.name} className={k === i ? "pd-on" : ""} aria-pressed={k === i} onClick={() => setI(k)}>
            <i style={{ background: c.hex }} />
            {c.name}
          </button>
        ))}
      </div>
    </div>
  );
}
