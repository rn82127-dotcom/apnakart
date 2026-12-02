import type { Metadata, Viewport } from "next";
import { Inter, Poppins } from "next/font/google";
import "./globals.css";
import "@/styles/redesign.css";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { NavProgress } from "@/components/NavProgress";

const poppins = Poppins({ subsets: ["latin"], weight: ["500", "600", "700", "800"], variable: "--font-poppins", display: "swap" });
const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME}: Compare prices on deals under ₹999`, template: `%s | ${SITE_NAME}` },
  description:
    "Compare prices across Flipkart, Shopsy, JioMart, Snapdeal and Croma. Price history, coupons and price-drop alerts for products under ₹999.",
  openGraph: { siteName: SITE_NAME, type: "website", locale: "en_IN" },
  alternates: { canonical: "/" },
  other: { "mitgo-verification": "ce188562-490f-4084-9ee0-67422b8e5c8f" },
};

export const viewport: Viewport = { themeColor: "#1B1F5E", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${poppins.variable} ${inter.variable}`}>
      <body>
        <NavProgress />
        {children}
      </body>
    </html>
  );
}
