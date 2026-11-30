import { signIn } from "./actions";
import { CartIcon } from "@/components/icons";
import { isSupabaseConfigured } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export default function AdminLogin({ searchParams }: { searchParams: { error?: string } }) {
  return (
    <div className="ad-login">
      <form action={signIn} className="ad-card ad-login-card">
        <div className="ad-logo" style={{ color: "var(--navy)" }}>
          <div className="ad-sq"><CartIcon size={24} style={{ color: "#fff" }} /></div>
          <div><b>Apna<i>Kart</i></b><small style={{ color: "var(--mut)" }}>Admin Panel</small></div>
        </div>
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
