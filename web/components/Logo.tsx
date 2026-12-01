import Link from "next/link";

export function Logo({ variant = "header" }: { variant?: "header" | "footer" }) {
  return (
    <Link className={`logo logo-img logo-${variant}`} href="/" aria-label="ApnaKart home">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/img/logo.webp" alt="ApnaKart" width={411} height={160} />
    </Link>
  );
}
