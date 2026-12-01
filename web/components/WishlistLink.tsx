"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { HeartIcon } from "./icons";
import { onWishlistChange, readWishlist } from "@/lib/wishlist";

/** Header wishlist link with a live count badge. */
export function WishlistLink() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const sync = () => setN(readWishlist().length);
    sync();
    return onWishlistChange(sync);
  }, []);
  return (
    <Link href="/wishlist" className="wl" aria-label={n ? `Wishlist, ${n} saved` : "Wishlist"}>
      <HeartIcon />
      {n > 0 && <i aria-hidden="true">{n > 99 ? "99+" : n}</i>}
      <span>Wishlist</span>
    </Link>
  );
}
