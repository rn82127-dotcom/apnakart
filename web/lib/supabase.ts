import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True when public Supabase env is present. Otherwise the app runs on lib/mock.ts. */
export const isSupabaseConfigured = Boolean(url && anon);

let publicClient: SupabaseClient | null = null;
/** Anonymous client: reads only what RLS exposes (approved products, offers, history, coupons...). */
export function getPublicClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  publicClient ??= createClient(url!, anon!, { auth: { persistSession: false } });
  return publicClient;
}

/** Service-role client. Server only (route handlers, server actions). Bypasses RLS. */
export function getServiceClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
