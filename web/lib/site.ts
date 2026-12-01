export const SITE_NAME = "ApnaKart";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const MAX_PRICE = 999;
export const BATCHES = [199, 299, 499, 999] as const;
export type Batch = (typeof BATCHES)[number];

export const BATCH_STYLE: Record<Batch, { gradient: string; solid: string; image: string }> = {
  199: { gradient: "radial-gradient(120% 90% at 85% 15%,rgba(255,214,120,.55),transparent 55%),linear-gradient(135deg,#FFA215 0%,#FF7A0F 40%,#FF4D1C 75%,#E8361A 100%)", solid: "#E8590C", image: "/img/ps-earbuds.webp" },
  299: { gradient: "radial-gradient(120% 90% at 85% 15%,rgba(240,170,255,.5),transparent 55%),linear-gradient(135deg,#A23BF0 0%,#8E2DE2 40%,#6A1FD0 75%,#5417B8 100%)", solid: "#7B2CD9", image: "/img/ps-hairdryer.webp" },
  499: { gradient: "radial-gradient(120% 90% at 85% 15%,rgba(190,255,170,.5),transparent 55%),linear-gradient(135deg,#3DDC6E 0%,#18C056 40%,#0E9A43 75%,#08803A 100%)", solid: "#0E9A43", image: "/img/ps-smartwatch.webp" },
  999: { gradient: "radial-gradient(120% 90% at 85% 15%,rgba(150,200,255,.55),transparent 55%),linear-gradient(135deg,#3B82F6 0%,#2563EB 40%,#1F4FE0 70%,#1434B8 100%)", solid: "#1F4FE0", image: "/img/ps-sneakers.webp" },
};
