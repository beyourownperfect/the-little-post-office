import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import {
  corsHeaders,
  decryptToken,
  deriveLockSecretHash,
  encryptToken,
  generateToken,
  jsonResponse,
  normalizeLockSecret,
  sha256Hex,
} from '../_shared/crypto.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'method_not_allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const encryptionKey = Deno.env.get('DELIVERY_LINK_ENCRYPTION_KEY') ?? '';

  if (!supabaseUrl || !serviceKey || !anonKey) {
    return jsonResponse({ error: 'server_misconfigured' }, 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: authError } = await userClient.auth.getUser();
  if (authError || !userData.user) {
    return jsonResponse({ error: 'unauthorized' }, 401);
  }

  let body: {
    action?: string;
    letterId?: string;
    lockType?: string;
    lockHint?: string;
    lockSecret?: string;
    scheduledDeliveryAt?: string | null;
  };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  const { action, letterId } = body;
  if (!letterId || typeof letterId !== 'string') {
    return jsonResponse({ error: 'letter_id_required' }, 400);
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const { data: letter, error: letterErr } = await admin
    .from('letters')
    .select('id, sender_id, status, sent_at')
    .eq('id', letterId)
    .eq('sender_id', userData.user.id)
    .maybeSingle();

  if (letterErr || !letter) {
    return jsonResponse({ error: 'not_found' }, 404);
  }

  if (action === 'get') {
    const { data: link } = await admin
      .from('delivery_links')
      .select(
        'id, encrypted_token, encrypted_token_iv, lock_type, lock_hint, expires_at, revoked_at, last_accessed_at, created_at',
      )
      .eq('letter_id', letterId)
      .is('revoked_at', null)
      .maybeSingle();

    if (!link) return jsonResponse({ link: null });

    let token: string | null = null;
    if (link.encrypted_token && link.encrypted_token_iv && encryptionKey) {
      token = await decryptToken(link.encrypted_token, link.encrypted_token_iv, encryptionKey);
    }

    return jsonResponse({
      link: {
        id: link.id,
        token,
        lockType: link.lock_type ?? 'none',
        lockHint: link.lock_hint ?? '',
        expiresAt: link.expires_at,
        revokedAt: link.revoked_at,
        lastAccessedAt: link.last_accessed_at,
        createdAt: link.created_at,
      },
    });
  }

  if (action === 'issue') {
    const now = new Date().toISOString();
    const { count: pageCount } = await admin
      .from('letter_pages')
      .select('id', { count: 'exact', head: true })
      .eq('letter_id', letterId);

    if (!pageCount || pageCount < 1) {
      return jsonResponse({ error: 'add_at_least_one_page' }, 400);
    }

    const allowedLocks = ['none', 'dial_code', 'word_cipher', 'seal_jigsaw'];
    const lockType = allowedLocks.includes(body.lockType ?? '') ? body.lockType! : 'none';
    const lockHint = typeof body.lockHint === 'string' ? body.lockHint.trim().slice(0, 140) : '';

    let lockHash: string | null = null;
    let lockSalt: string | null = null;
    if (lockType === 'dial_code' || lockType === 'word_cipher') {
      const normalized = normalizeLockSecret(lockType, body.lockSecret ?? '');
      if (
        (lockType === 'dial_code' && normalized.length !== 4) ||
        (lockType === 'word_cipher' && (normalized.length < 3 || normalized.length > 10))
      ) {
        return jsonResponse({ error: 'invalid_lock_secret' }, 400);
      }
      const derived = await deriveLockSecretHash(normalized);
      lockHash = derived.hash;
      lockSalt = derived.salt;
    }

    const token = generateToken();
    const tokenHash = await sha256Hex(token);
    const encrypted = encryptionKey
      ? await encryptToken(token, encryptionKey)
      : { ciphertext: null, iv: null };

    await admin
      .from('delivery_links')
      .update({ revoked_at: now })
      .eq('letter_id', letterId)
      .is('revoked_at', null);

    const { data: inserted, error: insErr } = await admin
      .from('delivery_links')
      .insert({
        letter_id: letterId,
        secure_token_hash: tokenHash,
        encrypted_token: encrypted.ciphertext,
        encrypted_token_iv: encrypted.iv,
        lock_type: lockType,
        lock_hint: lockHint || null,
        lock_secret_hash: lockHash,
        lock_secret_salt: lockSalt,
        failed_unlock_attempts: 0,
        locked_until: null,
        expires_at: null,
      })
      .select('id, lock_type, lock_hint, expires_at, revoked_at, last_accessed_at, created_at')
      .single();

    if (insErr || !inserted) {
      return jsonResponse({ error: 'could_not_issue_link' }, 500);
    }

    const isFirstSend = !letter.sent_at;
    const scheduled =
      typeof body.scheduledDeliveryAt === 'string' && body.scheduledDeliveryAt.trim().length > 0
        ? body.scheduledDeliveryAt
        : null;

    await admin
      .from('letters')
      .update({
        status: letter.status === 'draft' || letter.status === 'revoked' ? 'sent' : letter.status,
        sent_at: letter.sent_at ?? now,
        revoked_at: null,
        scheduled_delivery_at: scheduled,
      })
      .eq('id', letterId);

    const events = [{ letter_id: letterId, event_type: 'link_issued' }];
    if (isFirstSend) events.push({ letter_id: letterId, event_type: 'sent' });
    await admin.from('letter_events').insert(events);

    return jsonResponse({
      link: {
        id: inserted.id,
        token,
        lockType: inserted.lock_type ?? 'none',
        lockHint: inserted.lock_hint ?? '',
        expiresAt: inserted.expires_at,
        revokedAt: inserted.revoked_at,
        lastAccessedAt: inserted.last_accessed_at,
        createdAt: inserted.created_at,
      },
    });
  }

  if (action === 'revoke') {
    const now = new Date().toISOString();
    await admin
      .from('delivery_links')
      .update({ revoked_at: now })
      .eq('letter_id', letterId)
      .is('revoked_at', null);

    await admin
      .from('letters')
      .update({ status: 'revoked', revoked_at: now })
      .eq('id', letterId);

    await admin.from('letter_events').insert({ letter_id: letterId, event_type: 'revoked' });

    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: 'invalid_action' }, 400);
});
