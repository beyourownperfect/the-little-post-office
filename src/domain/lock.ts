import { z } from 'zod';
import { LOCK_TYPES, type LockType } from './envelope';

export const LockConfigSchema = z.object({
  lockType: z.enum(LOCK_TYPES).default('none'),
  lockHint: z.string().trim().max(140, 'Hint must be 140 characters or fewer.').default(''),
  lockSecret: z.string().trim().max(24).default(''),
});

export type LockConfig = z.infer<typeof LockConfigSchema>;

export const LOCK_META: Record<
  LockType,
  { label: string; subtitle: string; requiresSecret: boolean }
> = {
  none: {
    label: 'Just a wax seal',
    subtitle: 'Opens right into the brass letter opener ritual.',
    requiresSecret: false,
  },
  dial_code: {
    label: 'Brass 4-Dial Lock',
    subtitle: 'Share a 4-digit date or code on WhatsApp (e.g., 1225).',
    requiresSecret: true,
  },
  word_cipher: {
    label: 'Typewriter Word Clasp',
    subtitle: 'Share a short secret word (3–10 letters, e.g., CHAI).',
    requiresSecret: true,
  },
  seal_jigsaw: {
    label: 'Mended Seal Puzzle',
    subtitle: 'Snap 6 ceramic seal pieces together — no code needed.',
    requiresSecret: false,
  },
};

export function normalizeLockSecret(lockType: LockType, raw: string): string {
  if (lockType === 'dial_code') {
    return raw.replace(/\D/g, '').slice(0, 4);
  }
  if (lockType === 'word_cipher') {
    return raw.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 10);
  }
  return '';
}

export function validateLockSecret(lockType: LockType, raw: string): { ok: boolean; error?: string; normalized: string } {
  const normalized = normalizeLockSecret(lockType, raw);
  if (lockType === 'dial_code') {
    if (normalized.length !== 4) {
      return { ok: false, error: 'Please enter exactly 4 digits for the brass dial lock.', normalized };
    }
  } else if (lockType === 'word_cipher') {
    if (normalized.length < 3 || normalized.length > 10) {
      return { ok: false, error: 'Please enter a word between 3 and 10 letters.', normalized };
    }
  }
  return { ok: true, normalized };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

const PBKDF2_ITERATIONS = 100_000;

export async function deriveLockSecretHash(
  normalizedSecret: string,
  saltBase64?: string,
): Promise<{ hash: string; salt: string }> {
  const saltBytes: Uint8Array<ArrayBuffer> = saltBase64
    ? base64ToBytes(saltBase64)
    : (() => {
        const buf = new ArrayBuffer(16);
        const arr = new Uint8Array(buf);
        crypto.getRandomValues(arr);
        return arr;
      })();

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(normalizedSecret),
    'PBKDF2',
    false,
    ['deriveBits'],
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );

  return {
    hash: bytesToBase64(new Uint8Array(bits)),
    salt: bytesToBase64(saltBytes),
  };
}

export async function verifyLockSecretHash(
  normalizedSecret: string,
  expectedHashBase64: string,
  saltBase64: string,
): Promise<boolean> {
  const { hash } = await deriveLockSecretHash(normalizedSecret, saltBase64);
  if (hash.length !== expectedHashBase64.length) return false;
  let diff = 0;
  for (let i = 0; i < hash.length; i++) {
    diff |= hash.charCodeAt(i) ^ expectedHashBase64.charCodeAt(i);
  }
  return diff === 0;
}

export function buildLockWhisperMessage(
  lockType: LockType,
  hint: string,
  secret: string,
): string {
  const hintLine = hint.trim() ? `Clue: "${hint.trim()}"` : '';
  if (lockType === 'dial_code') {
    return `${hintLine}${hintLine ? '\n' : ''}Brass dial code: ${secret}`.trim();
  }
  if (lockType === 'word_cipher') {
    return `${hintLine}${hintLine ? '\n' : ''}Secret word: ${secret}`.trim();
  }
  return hintLine;
}
