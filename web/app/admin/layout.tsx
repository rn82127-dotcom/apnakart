import type { Metadata } from "next";
import "@/styles/admin.css";

// Admin actions wait for the product_cards_mv refresh (up to ~20 s).
export const maxDuration = 60;

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="ad-body">{children}</div>;
}
