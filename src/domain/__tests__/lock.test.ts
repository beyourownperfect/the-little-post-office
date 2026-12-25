import { describe, expect, it } from 'vitest';
import {
  buildLockWhisperMessage,
  deriveLockSecretHash,
  normalizeLockSecret,
  validateLockSecret,
  verifyLockSecretHash,
} from '../lock';

describe('puzzle lock normalization & validation', () => {
  it('normalizes dial codes to 4 digits and words to uppercase letters', () => {
    expect(normalizeLockSecret('dial_code', '12-25ab99')).toBe('1225');
    expect(normalizeLockSecret('word_cipher', 'chai! 2026')).toBe('CHAI');
  });

  it('validates dial code and word length rules', () => {
    expect(validateLockSecret('dial_code', '123').ok).toBe(false);
    expect(validateLockSecret('dial_code', '1225').ok).toBe(true);
    expect(validateLockSecret('word_cipher', 'hi').ok).toBe(false);
    expect(validateLockSecret('word_cipher', 'monsoon').ok).toBe(true);
  });

  it('formats a clean separate whisper note for WhatsApp', () => {
    const msg = buildLockWhisperMessage('dial_code', 'Christmas morning', '1225');
    expect(msg).toContain('Christmas morning');
    expect(msg).toContain('1225');
  });
});

describe('PBKDF2 lock secret hashing', () => {
  it('hashes with salt and verifies matching vs wrong secrets', async () => {
    const { hash, salt } = await deriveLockSecretHash('1225');
    expect(await verifyLockSecretHash('1225', hash, salt)).toBe(true);
    expect(await verifyLockSecretHash('0000', hash, salt)).toBe(false);
  });
});
