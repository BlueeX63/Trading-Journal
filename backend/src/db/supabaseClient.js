import { createClient } from '@supabase/supabase-js';
import { config } from '../config/env.js';

let publicClientSingleton = null;

/**
 * Shared singleton Supabase client for stateless auth calls (signup/login/getUser/refresh).
 * Reusing the client preserves HTTP keep-alive connection pooling.
 */
export function getPublicSupabaseClient() {
  if (config.storageMode !== 'supabase') return null;
  if (!publicClientSingleton) {
    publicClientSingleton = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return publicClientSingleton;
}

/**
 * Create a per-request Supabase client carrying the authenticated user's JWT.
 * This ensures PostgreSQL Row Level Security (RLS) policies execute strictly as that user.
 */
export function getUserSupabaseClient(accessToken) {
  if (config.storageMode !== 'supabase') return null;
  return createClient(config.supabaseUrl, config.supabaseAnonKey, {
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
