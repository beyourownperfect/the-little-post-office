export function buildShareUrl(token: string, origin?: string): string {
  const base =
    origin ??
    (typeof window !== 'undefined' ? window.location.origin : 'https://the-little-post-office.app');
  const appBase =
    typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
      ? import.meta.env.BASE_URL.replace(/\/$/, '')
      : '';
  return `${base.replace(/\/$/, '')}${appBase}/l/${encodeURIComponent(token)}`;
}

export function buildShareMessage(recipientName: string, shareUrl: string): string {
  const greeting = recipientName.trim() ? `Dear ${recipientName.trim()}, ` : '';
  return `${greeting}I wrote you a handwritten letter. Open it here: ${shareUrl}`;
}

export function buildWhatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildTelegramShareUrl(shareUrl: string, text: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(text)}`;
}

export function buildMailtoShareUrl(subject: string, body: string): string {
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function canUseNativeShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}
