import { createStore, del, get, keys, set } from 'idb-keyval';
import { APP_CONFIG } from '../app/config';
import {
  DeskLayoutSchema,
  EnvelopeConfigSchema,
  createDefaultEnvelopeConfig,
  isPuzzle,
  type DeskLayout,
  type EnvelopeConfig,
  type LockType,
} from '../domain/envelope';
import { SEALED_LETTER_MESSAGE, isLetterSealed } from '../domain/letter';
import { generateDeliveryToken, hashDeliveryToken, isValidTokenFormat } from '../domain/token';
import { getLetterRepository, type LetterDetail } from './letterRepository';
import { getSupabaseClient } from './supabase';

export interface IssueLinkOptions {
  lockType?: LockType;
  scheduledDeliveryAt?: string | null;
}

export interface ActiveDeliveryLink {
  id: string;
  token: string | null;
  lockType: LockType;
  expiresAt: string | null;
  revokedAt: string | null;
  lastAccessedAt: string | null;
  createdAt: string;
}

/** Skip open tracking: for the sender's own preview and for renewing expired image links. */
export interface ResolveOptions {
  record?: boolean;
}

/**
 * The post office could not be reached or had a fault. This says nothing about the letter itself,
 * so callers should offer a retry and never tell the recipient that their letter is gone.
 */
export class DeliveryUnreachableError extends Error {
  constructor() {
    super('The post office could not be reached.');
    this.name = 'DeliveryUnreachableError';
  }
}

const RECIPIENT_TIMEOUT_MS = 20_000;

async function postAsRecipient(functionName: string, body: unknown): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RECIPIENT_TIMEOUT_MS);
  try {
    return await fetch(`${APP_CONFIG.supabaseUrl}/functions/v1/${functionName}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: APP_CONFIG.supabaseAnonKey },
      body: JSON.stringify(body),
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: controller.signal,
    });
  } catch {
    throw new DeliveryUnreachableError();
  } finally {
    clearTimeout(timer);
  }
}

export interface PublicEnvelopeData {
  stampTheme: EnvelopeConfig['stampTheme'];
  eventTag: string | null;
  allowEcho: boolean;
  psNote: string | null;
  senderDisplayName: string;
  recipientDisplayName: string;
  displayDate: string | null;
  messageNote: string | null;
  /** How it was packed on the desk. Missing until the letter may be opened, and for older letters. */
  desk?: DeskLayout | null;
}

export interface EnclosedPhotoPayload {
  order: number;
  url: string;
  width: number;
  height: number;
  caption: string | null;
  photoDate: string | null;
}

export interface ResolvedDeliveryReady {
  state: 'ready';
  lockType: LockType;
  envelope: PublicEnvelopeData;
  letter: {
    title: string | null;
    allowDownload: boolean;
    hasEcho?: boolean;
    pageCount: number;
    pages: Array<{
      order: number;
      url: string;
      width: number;
      height: number;
    }>;
    photos?: EnclosedPhotoPayload[];
  };
  expiresAt: string | null;
  isLocalPreview: boolean;
}

/** Sent with one of the retired secret locks. Only the sender can help, by packing it again. */
export interface ResolvedDeliveryLocked {
  state: 'locked';
  envelope: PublicEnvelopeData;
  isLocalPreview: boolean;
}

export interface ResolvedDeliveryInTransit {
  state: 'in_transit';
  unlocksAt: string;
  envelope: PublicEnvelopeData;
  isLocalPreview: boolean;
}

export type ResolvedDeliveryResult =
  | ResolvedDeliveryReady
  | ResolvedDeliveryLocked
  | ResolvedDeliveryInTransit;

// Keep backward-compatible alias used across reader components
export type ResolvedDeliveryPayload = ResolvedDeliveryReady;

// Local-mode IndexedDB stores
const envelopeStore = createStore('lpo-envelopes-db', 'envelopes');
const linkStore = createStore('lpo-links-db', 'links');
const keyStore = createStore('lpo-keys-db', 'keys');

interface LocalLinkRow {
  id: string;
  letterId: string;
  secureTokenHash: string;
  encryptedToken: string;
  encryptedTokenIv: string;
  lockType: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastAccessedAt: string | null;
  createdAt: string;
}

const LOCAL_AES_KEY_ID = 'lpo:local_aes_gcm_key';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function getLocalAesKey(): Promise<CryptoKey> {
  const existing = await get<CryptoKey>(LOCAL_AES_KEY_ID, keyStore);
  if (existing) return existing;
  const generated = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  await set(LOCAL_AES_KEY_ID, generated, keyStore);
  return generated;
}

async function encryptLocalToken(token: string): Promise<{ ciphertext: string; iv: string }> {
  const key = await getLocalAesKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(token),
  );
  return { ciphertext: bytesToBase64(new Uint8Array(encrypted)), iv: bytesToBase64(iv) };
}

async function decryptLocalToken(ciphertext: string, iv: string): Promise<string | null> {
  try {
    const key = await getLocalAesKey();
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(iv) },
      key,
      base64ToBytes(ciphertext),
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    return null;
  }
}

export async function getEnvelope(letterId: string): Promise<EnvelopeConfig> {
  if (APP_CONFIG.mode === 'local') {
    const stored = await get<EnvelopeConfig>(letterId, envelopeStore);
    const parsed = EnvelopeConfigSchema.safeParse(stored);
    return parsed.success ? parsed.data : createDefaultEnvelopeConfig();
  }

  const supabase = getSupabaseClient();
  if (!supabase) return createDefaultEnvelopeConfig();

  const { data, error } = await supabase
    .from('envelopes')
    .select('*')
    .eq('letter_id', letterId)
    .maybeSingle();
  // Falling back to a blank envelope here would save over the real one
  if (error) throw new Error(error.message);
  if (!data) return createDefaultEnvelopeConfig();

  const parsed = EnvelopeConfigSchema.safeParse({
    stampTheme: data.stamp_theme,
    eventTag: data.event_tag ?? null,
    allowEcho: data.allow_echo !== false,
    psNote: data.ps_note ?? null,
    senderDisplayName: data.sender_display_name ?? '',
    recipientDisplayName: data.recipient_display_name ?? '',
    displayDate: data.display_date ?? null,
    desk: data.desk ?? undefined,
  });
  return parsed.success ? parsed.data : createDefaultEnvelopeConfig();
}

export async function saveEnvelope(
  letterId: string,
  config: EnvelopeConfig,
): Promise<EnvelopeConfig> {
  const validated = EnvelopeConfigSchema.parse(config);

  if (APP_CONFIG.mode === 'local') {
    const detail = await getLetterRepository().getLetter(letterId);
    if (detail && isLetterSealed(detail.letter.status)) throw new Error(SEALED_LETTER_MESSAGE);
    await set(letterId, validated, envelopeStore);
    return validated;
  }

  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { error } = await supabase.from('envelopes').upsert(
    {
      letter_id: letterId,
      stamp_theme: validated.stampTheme,
      event_tag: validated.eventTag || null,
      allow_echo: validated.allowEcho,
      ps_note: validated.psNote || null,
      sender_display_name: validated.senderDisplayName,
      recipient_display_name: validated.recipientDisplayName,
      display_date: validated.displayDate || null,
      desk: validated.desk,
    },
    { onConflict: 'letter_id' },
  );
  if (error) throw new Error(error.message);
  return validated;
}

export async function deleteLocalEnvelopeAndLinks(letterId: string): Promise<void> {
  if (APP_CONFIG.mode !== 'local') return;
  await del(letterId, envelopeStore);
  const allLinkKeys = await keys<string>(linkStore);
  for (const k of allLinkKeys) {
    const row = await get<LocalLinkRow>(k, linkStore);
    if (row && row.letterId === letterId) await del(k, linkStore);
  }
}

export async function getActiveDeliveryLink(letterId: string): Promise<ActiveDeliveryLink | null> {
  if (APP_CONFIG.mode === 'local') {
    const allKeys = await keys<string>(linkStore);
    for (const k of allKeys) {
      const row = await get<LocalLinkRow>(k, linkStore);
      if (row && row.letterId === letterId && !row.revokedAt) {
        const token = await decryptLocalToken(row.encryptedToken, row.encryptedTokenIv);
        return {
          id: row.id,
          token,
          lockType: knownLock(row.lockType),
          expiresAt: row.expiresAt,
          revokedAt: row.revokedAt,
          lastAccessedAt: row.lastAccessedAt,
          createdAt: row.createdAt,
        };
      }
    }
    return null;
  }

  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data, error } = await supabase.functions.invoke<{ link: ActiveDeliveryLink | null }>(
    'manage-delivery-link',
    { body: { action: 'get', letterId } },
  );
  if (error) throw new Error(error.message);
  return data?.link ?? null;
}

/** Links made before the letter desk may name a lock that no longer exists. */
const knownLock = (lockType: string | undefined): LockType =>
  lockType && isPuzzle(lockType) ? lockType : 'none';

async function latestLocalLink(letterId: string): Promise<LocalLinkRow | null> {
  const rows: LocalLinkRow[] = [];
  for (const k of await keys<string>(linkStore)) {
    const row = await get<LocalLinkRow>(k, linkStore);
    if (row && row.letterId === letterId) rows.push(row);
  }
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return rows.find((row) => !row.revokedAt) ?? rows[0] ?? null;
}

/** The puzzle or older lock on the newest link, even a revoked one, so re-sealing never drops it unnoticed. */
export async function getLastLock(letterId: string): Promise<string | null> {
  if (APP_CONFIG.mode === 'local') {
    const row = await latestLocalLink(letterId);
    return row ? (row.lockType ?? 'none') : null;
  }
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client is not configured.');
  const { data, error } = await supabase.functions.invoke<{ lastLock?: { lockType: string } | null }>(
    'manage-delivery-link',
    { body: { action: 'get', letterId } },
  );
  if (error) throw new Error(error.message);
  return data?.lastLock?.lockType ?? null;
}

/** Replaces the link of a letter that was already sent, keeping its puzzle and delivery time. */
export async function rotateDeliveryLink(letterId: string): Promise<ActiveDeliveryLink> {
  if (APP_CONFIG.mode === 'local') {
    const previous = await latestLocalLink(letterId);
    if (!previous) throw new Error('This letter has not been sent yet.');
    return createLocalLink(letterId, previous.lockType ?? 'none');
  }
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client is not configured.');
  const { data, error } = await supabase.functions.invoke<{ link: ActiveDeliveryLink }>(
    'manage-delivery-link',
    { body: { action: 'rotate', letterId } },
  );
  if (error || !data?.link) throw new Error('Could not create a new link. The old one still works.');
  return data.link;
}

async function createLocalLink(
  letterId: string,
  lockType: string,
  schedule?: { scheduledDeliveryAt: string | null },
): Promise<ActiveDeliveryLink> {
  const repo = getLetterRepository();
  const detail = await repo.getLetter(letterId);
  if (!detail) throw new Error('Letter not found.');
  if (detail.pages.length < 1) {
    throw new Error('Add at least one handwritten page before creating a share link.');
  }

  const now = new Date().toISOString();
  for (const k of await keys<string>(linkStore)) {
    const row = await get<LocalLinkRow>(k, linkStore);
    if (row && row.letterId === letterId && !row.revokedAt) {
      await set(k, { ...row, revokedAt: now }, linkStore);
    }
  }

  const token = generateDeliveryToken();
  const { ciphertext, iv } = await encryptLocalToken(token);
  const newLink: LocalLinkRow = {
    id: crypto.randomUUID(),
    letterId,
    secureTokenHash: await hashDeliveryToken(token),
    encryptedToken: ciphertext,
    encryptedTokenIv: iv,
    lockType,
    expiresAt: null,
    revokedAt: null,
    lastAccessedAt: null,
    createdAt: now,
  };
  await set(newLink.id, newLink, linkStore);

  await repo.updateLetterStatus(
    letterId,
    isLetterSealed(detail.letter.status) ? detail.letter.status : 'sent',
    { sentAt: detail.letter.sentAt ?? now, revokedAt: null, ...schedule },
  );
  if (!detail.letter.sentAt) await repo.recordLocalEvent(letterId, 'sent');
  await repo.recordLocalEvent(letterId, 'link_issued');

  return {
    id: newLink.id,
    token,
    lockType: knownLock(newLink.lockType),
    expiresAt: null,
    revokedAt: null,
    lastAccessedAt: null,
    createdAt: now,
  };
}

export async function issueDeliveryLink(
  letterId: string,
  options?: IssueLinkOptions,
): Promise<ActiveDeliveryLink> {
  const lockType: LockType = options?.lockType ?? 'none';
  const scheduledDeliveryAt = options?.scheduledDeliveryAt || null;

  if (APP_CONFIG.mode === 'local') {
    const detail = await getLetterRepository().getLetter(letterId);
    if (detail && isLetterSealed(detail.letter.status)) throw new Error(SEALED_LETTER_MESSAGE);

    return createLocalLink(letterId, lockType, { scheduledDeliveryAt });
  }

  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { data, error } = await supabase.functions.invoke<{ link: ActiveDeliveryLink }>(
    'manage-delivery-link',
    {
      body: {
        action: 'issue',
        letterId,
        lockType,
        scheduledDeliveryAt,
      },
    },
  );
  if (error || !data?.link) throw new Error(error?.message ?? 'Could not create share link.');
  return data.link;
}

export async function revokeDeliveryLink(letterId: string): Promise<void> {
  if (APP_CONFIG.mode === 'local') {
    const now = new Date().toISOString();
    const allKeys = await keys<string>(linkStore);
    for (const k of allKeys) {
      const row = await get<LocalLinkRow>(k, linkStore);
      if (row && row.letterId === letterId && !row.revokedAt) {
        await set(k, { ...row, revokedAt: now }, linkStore);
      }
    }
    const repo = getLetterRepository();
    await repo.updateLetterStatus(letterId, 'revoked', { revokedAt: now });
    await repo.recordLocalEvent(letterId, 'revoked');
    return;
  }

  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { error } = await supabase.functions.invoke('manage-delivery-link', {
    body: { action: 'revoke', letterId },
  });
  if (error) throw new Error(error.message);
}

async function recordLocalOpen(detail: LetterDetail, link: LocalLinkRow): Promise<void> {
  const now = new Date().toISOString();
  await set(link.id, { ...link, lastAccessedAt: now }, linkStore);
  if (detail.letter.status === 'sent') {
    const repo = getLetterRepository();
    await repo.updateLetterStatus(detail.letter.id, 'opened', { openedAt: detail.letter.openedAt ?? now });
    await repo.recordLocalEvent(detail.letter.id, 'opened');
  }
}

/** What the server sent, made safe to show: older stamps, locks and layouts become plain ones. */
function checked(result: ResolvedDeliveryResult): ResolvedDeliveryResult {
  const envelope = {
    ...result.envelope,
    stampTheme: EnvelopeConfigSchema.shape.stampTheme.parse(result.envelope.stampTheme),
  };
  if (result.state !== 'ready') return { ...result, envelope, isLocalPreview: false };
  const desk = DeskLayoutSchema.safeParse(envelope.desk ?? {});
  return {
    ...result,
    lockType: knownLock(result.lockType),
    envelope: { ...envelope, desk: desk.success ? desk.data : DeskLayoutSchema.parse({}) },
    isLocalPreview: false,
  };
}

export async function resolveDelivery(
  token: string,
  { record = true }: ResolveOptions = {},
): Promise<ResolvedDeliveryResult | null> {
  if (!isValidTokenFormat(token)) return null;

  if (APP_CONFIG.mode === 'local') {
    const tokenHash = await hashDeliveryToken(token);
    const allKeys = await keys<string>(linkStore);
    let matched: LocalLinkRow | null = null;
    for (const k of allKeys) {
      const row = await get<LocalLinkRow>(k, linkStore);
      if (row && row.secureTokenHash === tokenHash) {
        matched = row;
        break;
      }
    }
    if (!matched || matched.revokedAt) return null;

    const repo = getLetterRepository();
    const detail = await repo.getLetter(matched.letterId);
    if (!detail || detail.letter.revokedAt || detail.letter.status === 'draft' || detail.letter.status === 'revoked') {
      return null;
    }

    const envelope = await getEnvelope(detail.letter.id);
    const publicEnvelope: PublicEnvelopeData = {
      stampTheme: envelope.stampTheme,
      eventTag: envelope.eventTag ?? null,
      allowEcho: envelope.allowEcho !== false,
      psNote: null,
      senderDisplayName: envelope.senderDisplayName,
      recipientDisplayName: envelope.recipientDisplayName || detail.letter.recipientName,
      displayDate: envelope.displayDate,
      messageNote: null,
    };

    if (detail.letter.scheduledDeliveryAt && new Date(detail.letter.scheduledDeliveryAt).getTime() > Date.now()) {
      return {
        state: 'in_transit',
        unlocksAt: detail.letter.scheduledDeliveryAt,
        envelope: publicEnvelope,
        isLocalPreview: true,
      };
    }

    if (matched.lockType === 'dial_code' || matched.lockType === 'word_cipher') {
      return { state: 'locked', envelope: publicEnvelope, isLocalPreview: true };
    }

    if (record) await recordLocalOpen(detail, matched);

    const letterPages = detail.pages.filter((p) => (p.kind ?? 'letter_page') === 'letter_page');
    const enclosedPhotos = detail.pages.filter((p) => p.kind === 'photo');

    return {
      state: 'ready',
      lockType: knownLock(matched.lockType),
      envelope: {
        ...publicEnvelope,
        psNote: envelope.psNote,
        messageNote: detail.letter.messageNote,
        desk: envelope.desk,
      },
      letter: {
        title: detail.letter.title,
        allowDownload: detail.letter.allowDownload,
        hasEcho: Boolean(detail.letter.recipientEcho),
        pageCount: letterPages.length,
        pages: letterPages.map((p) => ({
          order: p.pageOrder,
          url: p.processedUrl,
          width: p.imageMetadata.processedWidth,
          height: p.imageMetadata.processedHeight,
        })),
        photos: enclosedPhotos.map((p) => ({
          order: p.pageOrder,
          url: p.processedUrl,
          width: p.imageMetadata.processedWidth,
          height: p.imageMetadata.processedHeight,
          caption: p.caption ?? null,
          photoDate: p.photoDate ?? null,
        })),
      },
      expiresAt: null,
      isLocalPreview: true,
    };
  }

  const res = await postAsRecipient('resolve-delivery', { token, record });
  const json = (await res.json().catch(() => null)) as
    | (ResolvedDeliveryResult & { error?: string })
    | null;
  if (res.status === 404 && json?.error === 'letter_unavailable') return null;
  if (!res.ok || !json) throw new DeliveryUnreachableError();
  return checked(json);
}

export async function recordLetterReadEvent(token: string): Promise<void> {
  if (!isValidTokenFormat(token)) return;

  if (APP_CONFIG.mode === 'local') {
    const tokenHash = await hashDeliveryToken(token);
    const allKeys = await keys<string>(linkStore);
    for (const k of allKeys) {
      const row = await get<LocalLinkRow>(k, linkStore);
      if (row && row.secureTokenHash === tokenHash && !row.revokedAt) {
        const repo = getLetterRepository();
        const detail = await repo.getLetter(row.letterId);
        if (detail && (detail.letter.status === 'opened' || detail.letter.status === 'sent')) {
          await repo.updateLetterStatus(row.letterId, 'read');
          await repo.recordLocalEvent(row.letterId, 'read');
        }
        return;
      }
    }
    return;
  }

  await postAsRecipient('record-letter-event', { token, eventType: 'read' }).catch(() => {});
}

export async function sendLetterEcho(
  token: string,
  message: string,
): Promise<{ ok: true; sentAt: string } | { ok: false; error: string }> {
  const trimmed = message.trim();
  if (!trimmed || trimmed.length > 160) {
    return { ok: false, error: 'Write a short note (up to 160 characters).' };
  }
  if (!isValidTokenFormat(token)) {
    return { ok: false, error: 'This letter link is unavailable.' };
  }

  if (APP_CONFIG.mode === 'local') {
    const tokenHash = await hashDeliveryToken(token);
    const allKeys = await keys<string>(linkStore);
    for (const k of allKeys) {
      const row = await get<LocalLinkRow>(k, linkStore);
      if (row && row.secureTokenHash === tokenHash && !row.revokedAt) {
        const repo = getLetterRepository();
        const detail = await repo.getLetter(row.letterId);
        if (!detail || detail.letter.revokedAt) {
          return { ok: false, error: 'This letter is unavailable.' };
        }
        const env = await getEnvelope(row.letterId);
        if (env.allowEcho === false) {
          return { ok: false, error: 'Notes back are turned off for this letter.' };
        }
        if (detail.letter.recipientEcho) {
          return { ok: false, error: 'A note back has already been sent.' };
        }
        const sentAt = new Date().toISOString();
        await repo.saveLocalRecipientEcho(row.letterId, trimmed, sentAt);
        return { ok: true, sentAt };
      }
    }
    return { ok: false, error: 'This letter is unavailable.' };
  }

  let res: Response;
  try {
    res = await postAsRecipient('send-letter-echo', { token, message: trimmed });
  } catch {
    return { ok: false, error: 'We could not reach the post office. Your note was not lost: try again.' };
  }

  if (res.ok) {
    const json = (await res.json()) as { sentAt?: string };
    return { ok: true, sentAt: json.sentAt ?? new Date().toISOString() };
  }
  if (res.status === 409) return { ok: false, error: 'A note back has already been sent.' };
  if (res.status === 403) return { ok: false, error: 'Notes back are turned off for this letter.' };
  return { ok: false, error: 'Could not send note back.' };
}
