"use client";
import { useEffect, useState } from "react";
import { HeartIcon } from "./icons";
import { toast } from "./Toast";

const KEY = "ak_wishlist";
const read = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
};

/** Wishlist is local-only for now. TODO: sync to a `wishlists` table once user accounts exist. */
export function WishlistHeart({ id, className = "heart" }: { id: string; className?: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(read().includes(id));
    const sync = () => setOn(read().includes(id));
    window.addEventListener("ak-wishlist", sync);
    return () => window.removeEventListener("ak-wishlist", sync);
  }, [id]);
  return (
    <button
      type="button"
      className={`${className}${on ? " on" : ""}`}
      aria-label={on ? "Remove from wishlist" : "Add to wishlist"}
      aria-pressed={on}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const list = read();
        const next = on ? list.filter((x) => x !== id) : [...list, id];
        localStorage.setItem(KEY, JSON.stringify(next));
        window.dispatchEvent(new Event("ak-wishlist"));
        toast(on ? "Removed from wishlist" : "Added to wishlist");
      }}
    >
      <HeartIcon />
    </button>
  );
}
