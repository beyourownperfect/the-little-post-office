import { get, set, del } from 'idb-keyval';
import { APP_CONFIG } from '../app/config';
import { getSupabaseClient } from './supabase';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  isLocalSession: boolean;
}

const LOCAL_USER_KEY = 'lpo:local_user';

export interface AuthResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  if (APP_CONFIG.mode === 'local') {
    const stored = await get<AuthUser>(LOCAL_USER_KEY);
    return stored ?? null;
  }

  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name')
    .eq('id', data.user.id)
    .maybeSingle();

  return {
    id: data.user.id,
    email: data.user.email ?? '',
    displayName: (profile?.display_name as string | undefined) ?? '',
    isLocalSession: false,
  };
}

/**
 * Sends a passwordless magic link / OTP email via Supabase Auth.
 * In local-first mode (before Supabase is attached), signs in directly on this device.
 */
export async function requestPasswordlessSignIn(email: string): Promise<AuthResult<{ mode: 'otp_sent' | 'local_signed_in'; user?: AuthUser }>> {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || !trimmed.includes('@')) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  if (APP_CONFIG.mode === 'local') {
    const user: AuthUser = {
      id: 'local-sender',
      email: trimmed,
      displayName: trimmed.split('@')[0] ?? 'Sender',
      isLocalSession: true,
    };
    await set(LOCAL_USER_KEY, user);
    return { ok: true, data: { mode: 'local_signed_in', user } };
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ok: false, error: 'Authentication service is not configured.' };
  }

  const { error } = await supabase.auth.signInWithOtp({
    email: trimmed,
    options: {
      shouldCreateUser: false, // Invite-only: never auto-create unknown accounts
      emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}letters`,
    },
  });

  if (error) {
    return {
      ok: false,
      error:
        error.message.toLowerCase().includes('signups not allowed') ||
        error.message.toLowerCase().includes('user not found')
          ? 'This post office is invite-only. Please ask the owner to invite your email address.'
          : error.message,
    };
  }

  return { ok: true, data: { mode: 'otp_sent' } };
}

export async function verifyEmailOtp(email: string, token: string): Promise<AuthResult<AuthUser>> {
  if (APP_CONFIG.mode === 'local') {
    const existing = await getCurrentUser();
    if (existing) return { ok: true, data: existing };
    return { ok: false, error: 'No local session found.' };
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ok: false, error: 'Authentication service is not configured.' };
  }

  const { data, error } = await supabase.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: token.trim(),
    type: 'email',
  });

  if (error || !data.user) {
    return { ok: false, error: error?.message ?? 'Invalid or expired sign-in code.' };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: 'Could not load your profile after signing in.' };
  }
  return { ok: true, data: user };
}

export async function updateDisplayName(displayName: string): Promise<AuthResult<AuthUser>> {
  const cleaned = displayName.trim().slice(0, 80);

  if (APP_CONFIG.mode === 'local') {
    const current = await get<AuthUser>(LOCAL_USER_KEY);
    if (!current) return { ok: false, error: 'Not signed in.' };
    const updated: AuthUser = { ...current, displayName: cleaned };
    await set(LOCAL_USER_KEY, updated);
    return { ok: true, data: updated };
  }

  const supabase = getSupabaseClient();
  if (!supabase) return { ok: false, error: 'Authentication service is not configured.' };

  const current = await getCurrentUser();
  if (!current) return { ok: false, error: 'Not signed in.' };

  const { error } = await supabase
    .from('profiles')
    .update({ display_name: cleaned })
    .eq('id', current.id);

  if (error) return { ok: false, error: error.message };
  return { ok: true, data: { ...current, displayName: cleaned } };
}

export async function signOut(): Promise<void> {
  if (APP_CONFIG.mode === 'local') {
    await del(LOCAL_USER_KEY);
    return;
  }
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
}
