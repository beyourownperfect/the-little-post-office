import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import {
  corsHeaders,
  decryptToken,
  encryptToken,
  generateToken,
  jsonResponse,
  sha256Hex,
} from '../_shared/crypto.ts';

/**
 * Authenticated sender-only Edge Function for managing private share links.
 * Actions:
 *   - { action: "issue", letterId } -> revokes prior active link, generates new 256-bit token,
 *     stores SHA-256 hash + AES-256-GCM encrypted copy (never plaintext), sets status="sent".
 *   - { action: "get", letterId }   -> returns active link metadata + decrypted token for re-copy.
 *   - { action: "revoke", letterId } -> revokes active link and marks letter revoked.
 */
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

  let body: { action?: string; letterId?: string };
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
      .select('id, encrypted_token, encrypted_token_iv, expires_at, revoked_at, last_accessed_at, created_at')
      .eq('letter_id', letterId)
      .is('revoked_at', null)
      .maybeSingle();

    if (!link) {
      return jsonResponse({ link: null });
    }

    let token: string | null = null;
    if (link.encrypted_token && link.encrypted_token_iv && encryptionKey) {
      token = await decryptToken(link.encrypted_token, link.encrypted_token_iv, encryptionKey);
    }

    return jsonResponse({
      link: {
        id: link.id,
        token,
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

    const token = generateToken();
    const tokenHash = await sha256Hex(token);
    const encrypted = encryptionKey
      ? await encryptToken(token, encryptionKey)
      : { ciphertext: null, iv: null };

    // Revoke any previous active link first (satisfies partial unique index)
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
        expires_at: null, // Keepsake link: never expires automatically
      })
      .select('id, expires_at, revoked_at, last_accessed_at, created_at')
      .single();

    if (insErr || !inserted) {
      return jsonResponse({ error: 'could_not_issue_link' }, 500);
    }

    const isFirstSend = !letter.sent_at;
    await admin
      .from('letters')
      .update({
        status: letter.status === 'draft' || letter.status === 'revoked' ? 'sent' : letter.status,
        sent_at: letter.sent_at ?? now,
        revoked_at: null,
      })
      .eq('id', letterId);

    const events = [{ letter_id: letterId, event_type: 'link_issued' }];
    if (isFirstSend) events.push({ letter_id: letterId, event_type: 'sent' });
    await admin.from('letter_events').insert(events);

    return jsonResponse({
      link: {
        id: inserted.id,
        token,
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
