import Link from "next/link";
import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { WishlistView } from "@/components/WishlistView";

export const metadata: Metadata = {
  title: "Your wishlist",
  robots: { index: false, follow: true },
  alternates: { canonical: "/wishlist" },
};

export default function WishlistPage() {
  return (
    <SiteShell>
      <div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link><span>›</span><span>Wishlist</span>
        </nav>
        <div className="page-head">
          <h1>Your wishlist</h1>
          <p>Saved on this device. Prices shown are the lowest across stores right now.</p>
        </div>
        <WishlistView />
      </div>
    </SiteShell>
  );
}
