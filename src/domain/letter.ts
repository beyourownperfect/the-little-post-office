import { z } from 'zod';

export const LETTER_STATUSES = ['draft', 'sent', 'opened', 'read', 'revoked'] as const;
export type LetterStatus = (typeof LETTER_STATUSES)[number];

/** A sealed letter is in the recipient's hands: its pages and envelope can no longer change. */
export function isLetterSealed(status: LetterStatus): boolean {
  return status === 'sent' || status === 'opened' || status === 'read';
}

export const SEALED_LETTER_MESSAGE =
  'This letter is sealed. Revoke its link from Letter details before changing it.';

export const LETTER_EVENT_TYPES = [
  'created',
  'sent',
  'link_issued',
  'opened',
  'read',
  'revoked',
] as const;
export type LetterEventType = (typeof LETTER_EVENT_TYPES)[number];

export const LetterMetadataSchema = z.object({
  title: z.string().trim().max(120, 'Title must be 120 characters or fewer.').nullable().default(null),
  recipientName: z.string().trim().max(80, 'Recipient name must be 80 characters or fewer.').default(''),
  recipientEmail: z
    .string()
    .trim()
    .max(254)
    .email('Please enter a valid email address.')
    .or(z.literal(''))
    .nullable()
    .default(null),
  messageNote: z.string().trim().max(500, 'Delivery note must be 500 characters or fewer.').nullable().default(null),
  allowDownload: z.boolean().default(true),
});

export type LetterMetadata = z.infer<typeof LetterMetadataSchema>;

export interface LetterSummary {
  id: string;
  senderId: string;
  recipientName: string;
  recipientEmail: string | null;
  title: string | null;
  messageNote: string | null;
  status: LetterStatus;
  allowDownload: boolean;
  pageCount: number;
  coverThumbnailUrl: string | null;
  createdAt: string;
  updatedAt: string;
  sentAt: string | null;
  openedAt: string | null;
  revokedAt: string | null;
  scheduledDeliveryAt: string | null;
  recipientEcho?: string | null;
  recipientEchoAt?: string | null;
  eventTag?: string | null;
}

export interface LetterEvent {
  id: string;
  letterId: string;
  eventType: LetterEventType;
  createdAt: string;
}

export const STATUS_LABELS: Record<LetterStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  opened: 'Opened',
  read: 'Read',
  revoked: 'Revoked',
};

export function formatLetterTitle(letter: Pick<LetterSummary, 'title' | 'recipientName'>): string {
  if (letter.title && letter.title.trim().length > 0) {
    return letter.title.trim();
  }
  if (letter.recipientName && letter.recipientName.trim().length > 0) {
    return `For ${letter.recipientName.trim()}`;
  }
  return 'Untitled letter';
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}
