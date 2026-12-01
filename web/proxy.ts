import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { devAdminBypass } from "@/lib/dev-bypass";

type CookieList = { name: string; value: string; options: CookieOptions }[];

/**
 * Guards /admin: refreshes the Supabase session cookie and checks the user's email against ADMIN_EMAILS.
 * Mock mode (no Supabase env): /admin is open in `next dev` only; in production it redirects to /admin/login.
 */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/admin/login")) return NextResponse.next();
  // Local screenshots only: ADMIN_DEV_BYPASS=1 opens /admin in `next dev`. NODE_ENV is inlined at build time,
  // so in a production build this branch is dead code; VERCEL_ENV guards preview/production deploys too.
  if (devAdminBypass()) return NextResponse.next();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const toLogin = () => {
    const u = req.nextUrl.clone();
    u.pathname = "/admin/login";
    u.search = "";
    return NextResponse.redirect(u);
  };

  if (!url || !anon) return process.env.NODE_ENV === "production" ? toLogin() : NextResponse.next();

  let res = NextResponse.next({ request: req });
  const sb = createServerClient(url, anon, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list: CookieList) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await sb.auth.getUser();
  const email = data.user?.email?.toLowerCase();
  const allowed = (process.env.ADMIN_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!email || !allowed.includes(email)) return toLogin();
  return res;
}

export const config = { matcher: ["/admin/:path*"] };
