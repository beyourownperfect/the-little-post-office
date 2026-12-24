import { z } from 'zod';

const RawEnvSchema = z.object({
  VITE_SUPABASE_URL: z.string().optional().default(''),
  VITE_SUPABASE_ANON_KEY: z.string().optional().default(''),
  VITE_APP_NAME: z.string().optional().default('The Little Post Office'),
  VITE_STORAGE_MODE: z.enum(['auto', 'local', 'supabase']).optional().default('auto'),
});

const parsed = RawEnvSchema.parse({
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
  VITE_APP_NAME: import.meta.env.VITE_APP_NAME,
  VITE_STORAGE_MODE: import.meta.env.VITE_STORAGE_MODE,
});

const hasSupabaseCredentials =
  parsed.VITE_SUPABASE_URL.trim().length > 0 &&
  parsed.VITE_SUPABASE_ANON_KEY.trim().length > 0;

export const APP_CONFIG = {
  appName: parsed.VITE_APP_NAME,
  supabaseUrl: parsed.VITE_SUPABASE_URL.trim(),
  supabaseAnonKey: parsed.VITE_SUPABASE_ANON_KEY.trim(),
  mode: (parsed.VITE_STORAGE_MODE === 'supabase' ||
    (parsed.VITE_STORAGE_MODE === 'auto' && hasSupabaseCredentials)
    ? 'supabase'
    : 'local') as 'supabase' | 'local',
} as const;

export const isLocalMode = APP_CONFIG.mode === 'local';
