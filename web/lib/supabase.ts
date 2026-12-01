import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True when public Supabase env is present. Otherwise the app runs on lib/mock.ts. */
export const isSupabaseConfigured = Boolean(url && anon);

let publicClient: SupabaseClient | null = null;
/** Anonymous client: reads only what RLS exposes (approved products, offers, history, coupons...). */
export function getPublicClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  publicClient ??= createClient(url!, anon!, {
    auth: { persistSession: false },
    // Next.js caches fetch() by default; keep Supabase reads fresh for at most 5 minutes
    // so an empty result (e.g. before the first scrape) never sticks in the cache.
    global: { fetch: (input, init) => fetch(input, { ...init, next: { revalidate: 300 } } as RequestInit) },
  });
  return publicClient;
}

/** Service-role client. Server only (route handlers, server actions). Bypasses RLS. */
export function getServiceClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

let serviceReadClient: SupabaseClient | null = null;
/**
 * Server-only read client with the service role (8 s statement timeout instead of anon's 3 s) and the same
 * 5-minute fetch revalidation as the public client. Used only for the heavy `product_cards` view until
 * migration 0003 (product_cards_mv) is applied; the view itself only exposes approved products.
 */
export function getServiceReadClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  serviceReadClient ??= createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, next: { revalidate: 300 } } as RequestInit) },
  });
  return serviceReadClient;
}
