"use client";
import { useEffect, useState } from "react";
import { HeartIcon } from "./icons";
import { toast } from "./Toast";
import { onWishlistChange, readWishlist, writeWishlist } from "@/lib/wishlist";

export function WishlistHeart({ id, className = "heart" }: { id: string; className?: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(readWishlist().includes(id));
    sync();
    return onWishlistChange(sync);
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
        const list = readWishlist();
        writeWishlist(on ? list.filter((x) => x !== id) : [...list, id]);
        toast(on ? "Removed from wishlist" : "Added to wishlist");
      }}
    >
      <HeartIcon />
    </button>
  );
}
