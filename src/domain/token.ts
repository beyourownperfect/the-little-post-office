const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Generates a 256-bit CSPRNG delivery token formatted as URL-safe base64 (43 chars).
 */
export function generateDeliveryToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

/**
 * Computes lowercase SHA-256 hex digest for secure lookup without storing plaintext tokens.
 */
export async function hashDeliveryToken(token: string): Promise<string> {
  const encoded = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(digest));
}

export function isValidTokenFormat(token: string): boolean {
  return TOKEN_PATTERN.test(token);
}
