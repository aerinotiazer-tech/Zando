import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null | undefined;

export function isSupabaseConfigured(): boolean {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  const url = env?.VITE_SUPABASE_URL?.trim();
  const anonKey = env?.VITE_SUPABASE_ANON_KEY?.trim();
  return Boolean(
    url &&
      anonKey &&
      /^https?:\/\//i.test(url) &&
      !url.includes('YOUR_') &&
      !anonKey.includes('YOUR_')
  );
}

/**
 * Browser-safe Supabase client using the public anon key and RLS.
 * Returns null cleanly when Supabase env vars are not yet configured,
 * allowing seamless local multi-shop preview mode.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient !== undefined) return cachedClient;
  if (!isSupabaseConfigured()) {
    cachedClient = null;
    return null;
  }
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  const url = String(env?.VITE_SUPABASE_URL).trim();
  const anonKey = String(env?.VITE_SUPABASE_ANON_KEY).trim();
  cachedClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return cachedClient;
}
