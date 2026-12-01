"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CartIcon, HeartIcon } from "./icons";
import { onWishlistChange, readWishlist } from "@/lib/wishlist";

/** Header wishlist / cart link with a live count badge (no cart or accounts yet: both open the wishlist). */
export function WishlistLink({ variant = "wishlist" }: { variant?: "wishlist" | "cart" }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const sync = () => setN(readWishlist().length);
    sync();
    return onWishlistChange(sync);
  }, []);
  const label = variant === "cart" ? "Cart" : "Wishlist";
  return (
    <Link href="/wishlist" className={`hic wl hic-${variant}`} aria-label={n ? `${label}, ${n} saved` : label}>
      <span className="hic-ic">
        {variant === "cart" ? <CartIcon size={20} /> : <HeartIcon size={20} />}
        {n > 0 && <i aria-hidden="true">{n > 99 ? "99+" : n}</i>}
      </span>
      <span>{label}</span>
    </Link>
  );
}
