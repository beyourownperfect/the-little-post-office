import { createStore, del, get, keys, set } from 'idb-keyval';
import { APP_CONFIG } from '../app/config';
import {
  EnvelopeConfigSchema,
  createDefaultEnvelopeConfig,
  type AtmosphereId,
  type EnvelopeConfig,
  type KeepsakeId,
  type LockType,
} from '../domain/envelope';
import {
  deriveLockSecretHash,
  normalizeLockSecret,
  validateLockSecret,
  verifyLockSecretHash,
} from '../domain/lock';
import { generateDeliveryToken, hashDeliveryToken, isValidTokenFormat } from '../domain/token';
import { getLetterRepository } from './letterRepository';
import { getSupabaseClient } from './supabase';

export interface IssueLinkOptions {
  lockType?: LockType;
  lockHint?: string;
  lockSecret?: string;
  scheduledDeliveryAt?: string | null;
}

export interface ActiveDeliveryLink {
  id: string;
  token: string | null;
  lockType: LockType;
  lockHint: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastAccessedAt: string | null;
  createdAt: string;
}

export interface PublicEnvelopeData {
  envelopeTheme: EnvelopeConfig['envelopeTheme'];
  stampTheme: EnvelopeConfig['stampTheme'];
  sealTheme: EnvelopeConfig['sealTheme'];
  atmosphere: AtmosphereId;
  keepsake: KeepsakeId;
  keepsakeNote: string | null;
  eventTag: string | null;
  allowEcho: boolean;
  psNote: string | null;
  senderDisplayName: string;
  recipientDisplayName: string;
  displayDate: string | null;
  messageNote: string | null;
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
  };
  expiresAt: string | null;
  isLocalPreview: boolean;
}

export interface ResolvedDeliveryLocked {
  state: 'locked';
  lockType: 'dial_code' | 'word_cipher';
  lockHint: string;
  retryAfterSeconds: number;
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

export type UnlockDeliveryResponse =
  | { ok: true; payload: ResolvedDeliveryReady }
  | { ok: false; error: 'wrong_secret' | 'too_many_attempts' | 'unavailable'; retryAfterSeconds?: number };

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
  lockType: LockType;
  lockHint: string;
  lockSecretHash: string | null;
  lockSecretSalt: string | null;
  failedUnlockAttempts: number;
  lockedUntil: string | null;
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

  const { data } = await supabase
    .from('envelopes')
    .select('*')
    .eq('letter_id', letterId)
    .maybeSingle();
  if (!data) return createDefaultEnvelopeConfig();

  const parsed = EnvelopeConfigSchema.safeParse({
    envelopeTheme: data.envelope_theme,
    stampTheme: data.stamp_theme,
    sealTheme: data.seal_theme,
    atmosphere: data.atmosphere ?? 'winter_hearth',
    keepsake: data.keepsake ?? 'dried_orange',
    keepsakeNote: data.keepsake_note ?? null,
    eventTag: data.event_tag ?? null,
    allowEcho: data.allow_echo !== false,
    psNote: data.ps_note ?? null,
    senderDisplayName: data.sender_display_name ?? '',
    recipientDisplayName: data.recipient_display_name ?? '',
    displayDate: data.display_date ?? null,
  });
  return parsed.success ? parsed.data : createDefaultEnvelopeConfig();
}

export async function saveEnvelope(
  letterId: string,
  config: EnvelopeConfig,
): Promise<EnvelopeConfig> {
  const validated = EnvelopeConfigSchema.parse(config);

  if (APP_CONFIG.mode === 'local') {
    await set(letterId, validated, envelopeStore);
    return validated;
  }

  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client is not configured.');

  const { error } = await supabase.from('envelopes').upsert(
    {
      letter_id: letterId,
      envelope_theme: validated.envelopeTheme,
      stamp_theme: validated.stampTheme,
      seal_theme: validated.sealTheme,
      atmosphere: validated.atmosphere,
      keepsake: validated.keepsake,
      keepsake_note: validated.keepsakeNote || null,
      event_tag: validated.eventTag || null,
      allow_echo: validated.allowEcho,
      ps_note: validated.psNote || null,
      sender_display_name: validated.senderDisplayName,
      recipient_display_name: validated.recipientDisplayName,
      display_date: validated.displayDate || null,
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
          lockType: row.lockType ?? 'none',
          lockHint: row.lockHint ?? '',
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

export async function issueDeliveryLink(
  letterId: string,
  options?: IssueLinkOptions,
): Promise<ActiveDeliveryLink> {
  const lockType: LockType = options?.lockType ?? 'none';
  const lockHint = (options?.lockHint ?? '').trim().slice(0, 140);
  const scheduledDeliveryAt = options?.scheduledDeliveryAt || null;

  if (lockType === 'dial_code' || lockType === 'word_cipher') {
    const check = validateLockSecret(lockType, options?.lockSecret ?? '');
    if (!check.ok) throw new Error(check.error ?? 'Invalid lock secret.');
  }

  if (APP_CONFIG.mode === 'local') {
    const repo = getLetterRepository();
    const detail = await repo.getLetter(letterId);
    if (!detail) throw new Error('Letter not found.');
    if (detail.pages.length < 1) {
      throw new Error('Add at least one handwritten page before creating a share link.');
    }

    const now = new Date().toISOString();
    const allKeys = await keys<string>(linkStore);
    for (const k of allKeys) {
      const row = await get<LocalLinkRow>(k, linkStore);
      if (row && row.letterId === letterId && !row.revokedAt) {
        await set(k, { ...row, revokedAt: now }, linkStore);
      }
    }

    let lockHash: string | null = null;
    let lockSalt: string | null = null;
    if (lockType === 'dial_code' || lockType === 'word_cipher') {
      const derived = await deriveLockSecretHash(
        normalizeLockSecret(lockType, options?.lockSecret ?? ''),
      );
      lockHash = derived.hash;
      lockSalt = derived.salt;
    }

    const token = generateDeliveryToken();
    const secureTokenHash = await hashDeliveryToken(token);
    const { ciphertext, iv } = await encryptLocalToken(token);

    const newLink: LocalLinkRow = {
      id: crypto.randomUUID(),
      letterId,
      secureTokenHash,
      encryptedToken: ciphertext,
      encryptedTokenIv: iv,
      lockType,
      lockHint,
      lockSecretHash: lockHash,
      lockSecretSalt: lockSalt,
      failedUnlockAttempts: 0,
      lockedUntil: null,
      expiresAt: null,
      revokedAt: null,
      lastAccessedAt: null,
      createdAt: now,
    };
    await set(newLink.id, newLink, linkStore);

    const isFirstSend = !detail.letter.sentAt;
    await repo.updateLetterStatus(
      letterId,
      detail.letter.status === 'draft' || detail.letter.status === 'revoked'
        ? 'sent'
        : detail.letter.status,
      { sentAt: detail.letter.sentAt ?? now, revokedAt: null },
    );
    if (isFirstSend) await repo.recordLocalEvent(letterId, 'sent');
    await repo.recordLocalEvent(letterId, 'link_issued');

    return {
      id: newLink.id,
      token,
      lockType,
      lockHint,
      expiresAt: null,
      revokedAt: null,
      lastAccessedAt: null,
      createdAt: now,
    };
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
        lockHint,
        lockSecret: options?.lockSecret ?? '',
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

export async function resolveDelivery(token: string): Promise<ResolvedDeliveryResult | null> {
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
      envelopeTheme: envelope.envelopeTheme,
      stampTheme: envelope.stampTheme,
      sealTheme: envelope.sealTheme,
      atmosphere: envelope.atmosphere,
      keepsake: envelope.keepsake,
      keepsakeNote: null,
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
      const lockedUntilMs = matched.lockedUntil ? new Date(matched.lockedUntil).getTime() : 0;
      const retryAfterSeconds = lockedUntilMs > Date.now() ? Math.ceil((lockedUntilMs - Date.now()) / 1000) : 0;
      return {
        state: 'locked',
        lockType: matched.lockType,
        lockHint: matched.lockHint ?? '',
        retryAfterSeconds,
        envelope: publicEnvelope,
        isLocalPreview: true,
      };
    }

    const now = new Date().toISOString();
    await set(matched.id, { ...matched, lastAccessedAt: now }, linkStore);
    if (detail.letter.status === 'sent') {
      await repo.updateLetterStatus(detail.letter.id, 'opened', { openedAt: detail.letter.openedAt ?? now });
      await repo.recordLocalEvent(detail.letter.id, 'opened');
    }

    return {
      state: 'ready',
      lockType: matched.lockType ?? 'none',
      envelope: {
        ...publicEnvelope,
        keepsakeNote: envelope.keepsakeNote ?? null,
        psNote: envelope.psNote,
        messageNote: detail.letter.messageNote,
      },
      letter: {
        title: detail.letter.title,
        allowDownload: detail.letter.allowDownload,
        hasEcho: Boolean(detail.letter.recipientEcho),
        pageCount: detail.pages.length,
        pages: detail.pages.map((p) => ({
          order: p.pageOrder,
          url: p.processedUrl,
          width: p.imageMetadata.processedWidth,
          height: p.imageMetadata.processedHeight,
        })),
      },
      expiresAt: null,
      isLocalPreview: true,
    };
  }

  const res = await fetch(`${APP_CONFIG.supabaseUrl}/functions/v1/resolve-delivery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: APP_CONFIG.supabaseAnonKey },
    body: JSON.stringify({ token }),
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  });
  if (!res.ok) return null;

  const json = (await res.json()) as Omit<ResolvedDeliveryResult, 'isLocalPreview'>;
  return { ...json, isLocalPreview: false } as ResolvedDeliveryResult;
}

export async function unlockDelivery(token: string, secret: string): Promise<UnlockDeliveryResponse> {
  if (!isValidTokenFormat(token)) return { ok: false, error: 'unavailable' };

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
    if (!matched || matched.revokedAt) return { ok: false, error: 'unavailable' };

    const lockedUntilMs = matched.lockedUntil ? new Date(matched.lockedUntil).getTime() : 0;
    if (lockedUntilMs > Date.now()) {
      return {
        ok: false,
        error: 'too_many_attempts',
        retryAfterSeconds: Math.ceil((lockedUntilMs - Date.now()) / 1000),
      };
    }

    const normalized = normalizeLockSecret(matched.lockType, secret);
    const valid =
      matched.lockSecretHash && matched.lockSecretSalt
        ? await verifyLockSecretHash(normalized, matched.lockSecretHash, matched.lockSecretSalt)
        : false;

    if (!valid) {
      const nextAttempts = (matched.failedUnlockAttempts ?? 0) + 1;
      const retryAfterSeconds = nextAttempts >= 10 ? 300 : nextAttempts >= 5 ? 60 : 0;
      const nextLockedUntil =
        retryAfterSeconds > 0 ? new Date(Date.now() + retryAfterSeconds * 1000).toISOString() : null;
      await set(matched.id, { ...matched, failedUnlockAttempts: nextAttempts, lockedUntil: nextLockedUntil }, linkStore);
      return { ok: false, error: 'wrong_secret', retryAfterSeconds };
    }

    const now = new Date().toISOString();
    await set(matched.id, { ...matched, failedUnlockAttempts: 0, lockedUntil: null, lastAccessedAt: now }, linkStore);

    const repo = getLetterRepository();
    const detail = await repo.getLetter(matched.letterId);
    if (!detail) return { ok: false, error: 'unavailable' };
    const envelope = await getEnvelope(detail.letter.id);
    if (detail.letter.status === 'sent') {
      await repo.updateLetterStatus(detail.letter.id, 'opened', { openedAt: detail.letter.openedAt ?? now });
      await repo.recordLocalEvent(detail.letter.id, 'opened');
    }

    return {
      ok: true,
      payload: {
        state: 'ready',
        lockType: matched.lockType,
        envelope: {
          envelopeTheme: envelope.envelopeTheme,
          stampTheme: envelope.stampTheme,
          sealTheme: envelope.sealTheme,
          atmosphere: envelope.atmosphere,
          keepsake: envelope.keepsake,
          keepsakeNote: envelope.keepsakeNote ?? null,
          eventTag: envelope.eventTag ?? null,
          allowEcho: envelope.allowEcho !== false,
          psNote: envelope.psNote,
          senderDisplayName: envelope.senderDisplayName,
          recipientDisplayName: envelope.recipientDisplayName || detail.letter.recipientName,
          displayDate: envelope.displayDate,
          messageNote: detail.letter.messageNote,
        },
        letter: {
          title: detail.letter.title,
          allowDownload: detail.letter.allowDownload,
          hasEcho: Boolean(detail.letter.recipientEcho),
          pageCount: detail.pages.length,
          pages: detail.pages.map((p) => ({
            order: p.pageOrder,
            url: p.processedUrl,
            width: p.imageMetadata.processedWidth,
            height: p.imageMetadata.processedHeight,
          })),
        },
        expiresAt: null,
        isLocalPreview: true,
      },
    };
  }

  const res = await fetch(`${APP_CONFIG.supabaseUrl}/functions/v1/unlock-delivery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: APP_CONFIG.supabaseAnonKey },
    body: JSON.stringify({ token, secret }),
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  });

  if (res.ok) {
    const json = (await res.json()) as Omit<ResolvedDeliveryReady, 'isLocalPreview'>;
    return { ok: true, payload: { ...json, isLocalPreview: false } };
  }
  if (res.status === 429) {
    const body = (await res.json().catch(() => ({}))) as { retryAfterSeconds?: number };
    return { ok: false, error: 'too_many_attempts', retryAfterSeconds: body.retryAfterSeconds ?? 60 };
  }
  if (res.status === 403) {
    const body = (await res.json().catch(() => ({}))) as { retryAfterSeconds?: number };
    return { ok: false, error: 'wrong_secret', retryAfterSeconds: body.retryAfterSeconds ?? 0 };
  }
  return { ok: false, error: 'unavailable' };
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

  await fetch(`${APP_CONFIG.supabaseUrl}/functions/v1/record-letter-event`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: APP_CONFIG.supabaseAnonKey },
    body: JSON.stringify({ token, eventType: 'read' }),
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  }).catch(() => {});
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

  const res = await fetch(`${APP_CONFIG.supabaseUrl}/functions/v1/send-letter-echo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: APP_CONFIG.supabaseAnonKey },
    body: JSON.stringify({ token, message: trimmed }),
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  });

  if (res.ok) {
    const json = (await res.json()) as { sentAt?: string };
    return { ok: true, sentAt: json.sentAt ?? new Date().toISOString() };
  }
  if (res.status === 409) return { ok: false, error: 'A note back has already been sent.' };
  if (res.status === 403) return { ok: false, error: 'Notes back are turned off for this letter.' };
  return { ok: false, error: 'Could not send note back.' };
}
