/**
 * Local-only admin bypass for screenshots/dev: `ADMIN_DEV_BYPASS=1 next dev`.
 * Never active in production: `process.env.NODE_ENV` is replaced with "production" at build time by Next.js
 * (`next build` / `next start`), and any Vercel deployment (VERCEL_ENV set) is refused as well.
 */
export function devAdminBypass(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (process.env.VERCEL_ENV || process.env.VERCEL) return false;
  return process.env.ADMIN_DEV_BYPASS === "1";
}
