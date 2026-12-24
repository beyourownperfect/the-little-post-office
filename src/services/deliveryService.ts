import { createStore, del, get, keys, set } from 'idb-keyval';
import { APP_CONFIG } from '../app/config';
import {
  EnvelopeConfigSchema,
  createDefaultEnvelopeConfig,
  type EnvelopeConfig,
} from '../domain/envelope';
import { generateDeliveryToken, hashDeliveryToken, isValidTokenFormat } from '../domain/token';
import { getLetterRepository } from './letterRepository';
import { getSupabaseClient } from './supabase';

export interface ActiveDeliveryLink {
  id: string;
  token: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  lastAccessedAt: string | null;
  createdAt: string;
}

export interface ResolvedDeliveryPayload {
  envelope: {
    envelopeTheme: EnvelopeConfig['envelopeTheme'];
    stampTheme: EnvelopeConfig['stampTheme'];
    sealTheme: EnvelopeConfig['sealTheme'];
    senderDisplayName: string;
    recipientDisplayName: string;
    displayDate: string | null;
    messageNote: string | null;
  };
  letter: {
    title: string | null;
    allowDownload: boolean;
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

// Local-mode IndexedDB stores (mirrors Supabase schema cleanly)
const envelopeStore = createStore('lpo-envelopes-db', 'envelopes');
const linkStore = createStore('lpo-links-db', 'links');
const keyStore = createStore('lpo-keys-db', 'keys');

interface LocalLinkRow {
  id: string;
  letterId: string;
  secureTokenHash: string;
  encryptedToken: string;
  encryptedTokenIv: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastAccessedAt: string | null;
  createdAt: string;
}

const LOCAL_AES_KEY_ID = 'lpo:local_aes_gcm_key';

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
  return {
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
    iv: bytesToBase64(iv),
  };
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

// ---------------------------------------------------------------------------
// Envelope CRUD
// ---------------------------------------------------------------------------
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
    if (row && row.letterId === letterId) {
      await del(k, linkStore);
    }
  }
}

// ---------------------------------------------------------------------------
// Delivery Link Management (Sender)
// ---------------------------------------------------------------------------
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

export async function issueDeliveryLink(letterId: string): Promise<ActiveDeliveryLink> {
  if (APP_CONFIG.mode === 'local') {
    const repo = getLetterRepository();
    const detail = await repo.getLetter(letterId);
    if (!detail) throw new Error('Letter not found.');
    if (detail.pages.length < 1) {
      throw new Error('Add at least one handwritten page before creating a share link.');
    }

    const now = new Date().toISOString();
    // Revoke any prior active links
    const allKeys = await keys<string>(linkStore);
    for (const k of allKeys) {
      const row = await get<LocalLinkRow>(k, linkStore);
      if (row && row.letterId === letterId && !row.revokedAt) {
        await set(k, { ...row, revokedAt: now }, linkStore);
      }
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
      expiresAt: null, // Keepsake link: never expires automatically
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
    if (isFirstSend) {
      await repo.recordLocalEvent(letterId, 'sent');
    }
    await repo.recordLocalEvent(letterId, 'link_issued');

    return {
      id: newLink.id,
      token,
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
    { body: { action: 'issue', letterId } },
  );
  if (error || !data?.link) {
    throw new Error(error?.message ?? 'Could not create share link.');
  }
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

// ---------------------------------------------------------------------------
// Recipient Resolver (No Account Required)
// ---------------------------------------------------------------------------
export async function resolveDelivery(token: string): Promise<ResolvedDeliveryPayload | null> {
  if (!isValidTokenFormat(token)) {
    return null;
  }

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
    if (matched.expiresAt && new Date(matched.expiresAt).getTime() <= Date.now()) return null;

    const repo = getLetterRepository();
    const detail = await repo.getLetter(matched.letterId);
    if (
      !detail ||
      detail.letter.revokedAt ||
      detail.letter.status === 'draft' ||
      detail.letter.status === 'revoked'
    ) {
      return null;
    }

    const envelope = await getEnvelope(detail.letter.id);
    const now = new Date().toISOString();
    await set(matched.id, { ...matched, lastAccessedAt: now }, linkStore);

    if (detail.letter.status === 'sent') {
      await repo.updateLetterStatus(detail.letter.id, 'opened', {
        openedAt: detail.letter.openedAt ?? now,
      });
      await repo.recordLocalEvent(detail.letter.id, 'opened');
    }

    return {
      envelope: {
        envelopeTheme: envelope.envelopeTheme,
        stampTheme: envelope.stampTheme,
        sealTheme: envelope.sealTheme,
        senderDisplayName: envelope.senderDisplayName,
        recipientDisplayName: envelope.recipientDisplayName || detail.letter.recipientName,
        displayDate: envelope.displayDate,
        messageNote: detail.letter.messageNote,
      },
      letter: {
        title: detail.letter.title,
        allowDownload: detail.letter.allowDownload,
        pageCount: detail.pages.length,
        pages: detail.pages.map((p) => ({
          order: p.pageOrder,
          url: p.processedUrl, // Processed only — never originalUrl!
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
    headers: {
      'Content-Type': 'application/json',
      apikey: APP_CONFIG.supabaseAnonKey,
    },
    body: JSON.stringify({ token }),
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  });

  if (!res.ok) {
    return null;
  }

  const json = (await res.json()) as Omit<ResolvedDeliveryPayload, 'isLocalPreview'>;
  return { ...json, isLocalPreview: false };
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
    headers: {
      'Content-Type': 'application/json',
      apikey: APP_CONFIG.supabaseAnonKey,
    },
    body: JSON.stringify({ token, eventType: 'read' }),
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  }).catch(() => {
    // Non-critical telemetry; never interrupt reading the letter.
  });
}
