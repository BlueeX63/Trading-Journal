import { createClient } from '@supabase/supabase-js';
import { config } from '../config/env.js';

export function getPublicSupabaseClient() {
  if (config.storageMode !== 'supabase') return null;
  return createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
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
