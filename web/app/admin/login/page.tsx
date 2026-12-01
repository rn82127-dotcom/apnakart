import { signIn } from "./actions";
import { isSupabaseConfigured } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export default async function AdminLogin(props: { searchParams: Promise<{ error?: string }> }) {
  const searchParams = await props.searchParams;
  return (
    <div className="ad-login">
      <form action={signIn} className="ad-card ad-login-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="ad-login-logo" src="/img/logo-full.webp" alt="ApnaKart: Shop Smart, Save More" width={440} height={220} />
        <p className="ad-login-sub">Admin Panel</p>
        <h1>Sign in</h1>
        {!isSupabaseConfigured && <p className="ad-err">Supabase is not configured. Set the env vars to enable admin sign-in.</p>}
        {searchParams.error && <p className="ad-err">{searchParams.error}</p>}
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
        <button className="ad-cta" type="submit">Sign in</button>
      </form>
    </div>
  );
}
