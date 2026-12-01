export const SITE_NAME = "ApnaKart";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const MAX_PRICE = 999;
export const BATCHES = [199, 299, 499, 999] as const;
export type Batch = (typeof BATCHES)[number];

export const BATCH_STYLE: Record<Batch, { gradient: string; solid: string; image: string }> = {
  199: { gradient: "linear-gradient(135deg,#FF8A00,#FF4D1C)", solid: "#E8590C", image: "/img/ps-earbuds.webp" },
  299: { gradient: "linear-gradient(135deg,#8E2DE2,#C039E8)", solid: "#7B2CD9", image: "/img/ps-hairdryer.webp" },
  499: { gradient: "linear-gradient(135deg,#0FAF4B,#3DDC6E)", solid: "#0E9A43", image: "/img/ps-smartwatch.webp" },
  999: { gradient: "linear-gradient(135deg,#1F4FE0,#3B82F6)", solid: "#1F4FE0", image: "/img/ps-sneakers.webp" },
};
