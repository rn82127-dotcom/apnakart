export const SITE_NAME = "ApnaKart";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const MAX_PRICE = 999;
export const BATCHES = [199, 299, 499, 999] as const;
export type Batch = (typeof BATCHES)[number];

export const BATCH_STYLE: Record<Batch, { gradient: string; solid: string; image: string }> = {
  199: { gradient: "linear-gradient(135deg,#FF7A1A,#ec2f4b)", solid: "#b8350f", image: "/img/p-white-earbuds.jpg" },
  299: { gradient: "linear-gradient(135deg,#5B2EE6,#8B3DFF)", solid: "#4a22c4", image: "/img/p-polo.jpg" },
  499: { gradient: "linear-gradient(135deg,#0d9488,#22c55e)", solid: "#0b6e5f", image: "/img/cat-smartwatches.jpg" },
  999: { gradient: "linear-gradient(135deg,#1B1F5E,#2f5bea)", solid: "#1B1F5E", image: "/img/p-gaming-tws.jpg" },
};
