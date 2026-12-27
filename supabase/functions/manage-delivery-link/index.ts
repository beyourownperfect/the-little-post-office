import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import {
  corsHeaders,
  decryptToken,
  encryptToken,
  generateToken,
  jsonResponse,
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
  const sealed = ['sent', 'opened', 'read'].includes(letter.status);

  /**
   * Replaces the active link, then marks the letter as sent. If either step fails, the link the
   * recipient already has is put back, so a failed attempt never leaves the letter unreachable.
   */
  async function replaceLink(
    lock: { lock_type: string; lock_secret_hash?: string | null; lock_secret_salt?: string | null },
    letterPatch: Record<string, unknown>,
  ): Promise<Response> {
    const now = new Date().toISOString();
    const { count: pageCount } = await admin
      .from('letter_pages')
      .select('id', { count: 'exact', head: true })
      .eq('letter_id', letterId);
    if (!pageCount || pageCount < 1) {
      return jsonResponse({ error: 'add_at_least_one_page' }, 400);
    }

    const token = generateToken();
    const tokenHash = await sha256Hex(token);
    const encrypted = encryptionKey
      ? await encryptToken(token, encryptionKey)
      : { ciphertext: null, iv: null };

    const { data: previous, error: previousErr } = await admin
      .from('delivery_links')
      .select('id')
      .eq('letter_id', letterId)
      .is('revoked_at', null)
      .maybeSingle();
    if (previousErr) return jsonResponse({ error: 'could_not_issue_link' }, 500);

    const restorePrevious = async () => {
      if (previous) {
        await admin.from('delivery_links').update({ revoked_at: null }).eq('id', previous.id);
      }
    };

    if (previous) {
      const { error: retireErr } = await admin
        .from('delivery_links')
        .update({ revoked_at: now })
        .eq('id', previous.id);
      if (retireErr) return jsonResponse({ error: 'could_not_issue_link' }, 500);
    }

    const { data: inserted, error: insErr } = await admin
      .from('delivery_links')
      .insert({
        letter_id: letterId,
        secure_token_hash: tokenHash,
        encrypted_token: encrypted.ciphertext,
        encrypted_token_iv: encrypted.iv,
        ...lock,
        expires_at: null,
      })
      .select('id, lock_type, expires_at, revoked_at, last_accessed_at, created_at')
      .single();
    if (insErr || !inserted) {
      await restorePrevious();
      return jsonResponse({ error: 'could_not_issue_link' }, 500);
    }

    const { error: sealErr } = await admin
      .from('letters')
      .update({
        ...letterPatch,
        status: sealed ? letter.status : 'sent',
        sent_at: letter.sent_at ?? now,
        revoked_at: null,
      })
      .eq('id', letterId);
    if (sealErr) {
      await admin.from('delivery_links').delete().eq('id', inserted.id);
      await restorePrevious();
      return jsonResponse({ error: 'could_not_issue_link' }, 500);
    }

    const events = [{ letter_id: letterId, event_type: 'link_issued' }];
    if (!letter.sent_at) events.push({ letter_id: letterId, event_type: 'sent' });
    await admin.from('letter_events').insert(events);

    return jsonResponse({
      link: {
        id: inserted.id,
        token,
        lockType: inserted.lock_type ?? 'none',
        expiresAt: inserted.expires_at,
        revokedAt: inserted.revoked_at,
        lastAccessedAt: inserted.last_accessed_at,
        createdAt: inserted.created_at,
      },
    });
  }

  /** The newest link, active or not. Its lock is what the sender last chose. */
  function latestLink() {
    return admin
      .from('delivery_links')
      .select(
        'id, encrypted_token, encrypted_token_iv, lock_type, lock_secret_hash, lock_secret_salt, expires_at, revoked_at, last_accessed_at, created_at',
      )
      .eq('letter_id', letterId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
  }

  if (action === 'get') {
    const { data: link, error: linkErr } = await latestLink();
    if (linkErr) return jsonResponse({ error: 'could_not_load_link' }, 500);
    if (!link) return jsonResponse({ link: null, lastLock: null });

    const lastLock = { lockType: link.lock_type ?? 'none' };
    if (link.revoked_at) return jsonResponse({ link: null, lastLock });

    let token: string | null = null;
    if (link.encrypted_token && link.encrypted_token_iv && encryptionKey) {
      try {
        token = await decryptToken(link.encrypted_token, link.encrypted_token_iv, encryptionKey);
      } catch {
        token = null; // The encryption key changed. The link still works, it just cannot be shown.
      }
    }

    return jsonResponse({
      link: {
        id: link.id,
        token,
        ...lastLock,
        expiresAt: link.expires_at,
        revokedAt: link.revoked_at,
        lastAccessedAt: link.last_accessed_at,
        createdAt: link.created_at,
      },
      lastLock,
    });
  }

  if (action === 'issue') {
    // A sealed letter already has a link in someone's hands. Replacing it must be asked for.
    if (sealed) return jsonResponse({ error: 'already_sealed' }, 409);

    const puzzles = ['letter_box', 'music_box'];
    const lockType = puzzles.includes(body.lockType ?? '') ? body.lockType! : 'none';

    const scheduled =
      typeof body.scheduledDeliveryAt === 'string' && body.scheduledDeliveryAt.trim().length > 0
        ? body.scheduledDeliveryAt
        : null;

    return replaceLink({ lock_type: lockType }, { scheduled_delivery_at: scheduled });
  }

  if (action === 'rotate') {
    // A fresh link for the same letter: the puzzle and the delivery time stay as they were.
    const { data: link, error: linkErr } = await latestLink();
    if (linkErr) return jsonResponse({ error: 'could_not_load_link' }, 500);
    if (!link) return jsonResponse({ error: 'not_sent_yet' }, 409);

    return replaceLink(
      {
        lock_type: link.lock_type ?? 'none',
        lock_secret_hash: link.lock_secret_hash,
        lock_secret_salt: link.lock_secret_salt,
      },
      {},
    );
  }

  if (action === 'revoke') {
    const now = new Date().toISOString();
    const { error: linkErr } = await admin
      .from('delivery_links')
      .update({ revoked_at: now })
      .eq('letter_id', letterId)
      .is('revoked_at', null);
    const { error: statusErr } = await admin
      .from('letters')
      .update({ status: 'revoked', revoked_at: now })
      .eq('id', letterId);
    if (linkErr || statusErr) return jsonResponse({ error: 'could_not_revoke' }, 500);

    await admin.from('letter_events').insert({ letter_id: letterId, event_type: 'revoked' });

    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: 'invalid_action' }, 400);
});
