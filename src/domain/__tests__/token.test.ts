import { describe, expect, it } from 'vitest';
import {
  buildMailtoShareUrl,
  buildShareMessage,
  buildShareUrl,
  buildTelegramShareUrl,
  buildWhatsAppShareUrl,
} from '../delivery';
import {
  generateDeliveryToken,
  hashDeliveryToken,
  isValidTokenFormat,
} from '../token';

describe('delivery token crypto helpers', () => {
  it('generates unique 256-bit URL-safe tokens', () => {
    const t1 = generateDeliveryToken();
    const t2 = generateDeliveryToken();
    expect(t1).not.toBe(t2);
    expect(t1.length).toBeGreaterThanOrEqual(42);
    expect(isValidTokenFormat(t1)).toBe(true);
    expect(isValidTokenFormat(t2)).toBe(true);
  });

  it('rejects short or unsafe token strings', () => {
    expect(isValidTokenFormat('short')).toBe(false);
    expect(isValidTokenFormat('../../etc/passwd')).toBe(false);
    expect(isValidTokenFormat('a'.repeat(30) + '!')).toBe(false);
  });

  it('produces deterministic 64-char lowercase SHA-256 hex digests', async () => {
    const token = 'test_token_value_1234567890_abcdefghijklmnop';
    const h1 = await hashDeliveryToken(token);
    const h2 = await hashDeliveryToken(token);
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('share link builders', () => {
  it('builds safe share URLs for web, WhatsApp, Telegram, and email', () => {
    const url = buildShareUrl('abc_123', 'https://post.example');
    expect(url).toBe('https://post.example/l/abc_123');

    const msg = buildShareMessage('Meera', url);
    expect(msg).toContain('Dear Meera');
    expect(buildWhatsAppShareUrl(msg)).toContain('https://wa.me/?text=');
    expect(buildTelegramShareUrl(url, msg)).toContain('https://t.me/share/url?');
    expect(buildMailtoShareUrl('A letter', msg)).toContain('mailto:?subject=');
  });
});
