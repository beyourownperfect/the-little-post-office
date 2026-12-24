import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { APP_CONFIG } from '../app/config';

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (APP_CONFIG.mode !== 'supabase') {
    return null;
  }
  if (!APP_CONFIG.supabaseUrl || !APP_CONFIG.supabaseAnonKey) {
    return null;
  }
  if (!client) {
    client = createClient(APP_CONFIG.supabaseUrl, APP_CONFIG.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
}
