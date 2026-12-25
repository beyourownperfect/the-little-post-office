import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import { corsHeaders, isValidToken, jsonResponse, sha256Hex } from '../_shared/crypto.ts';

/**
 * Unauthenticated one-shot recipient echo endpoint.
 * Lets a recipient holding a valid share link leave a single plain line back
 * (max 160 chars) ONLY when the sender enabled allow_echo and no echo exists yet.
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
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ error: 'server_misconfigured' }, 500);
  }

  let body: { token?: unknown; message?: unknown };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'invalid_request' }, 400);
  }

  if (!isValidToken(body.token)) {
    return jsonResponse({ error: 'letter_unavailable' }, 404);
  }

  const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';
  if (rawMessage.length < 1 || rawMessage.length > 160) {
    return jsonResponse({ error: 'invalid_message' }, 400);
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const tokenHash = await sha256Hex(body.token);

  const { data: link } = await admin
    .from('delivery_links')
    .select('letter_id, revoked_at, expires_at')
    .eq('secure_token_hash', tokenHash)
    .maybeSingle();

  if (!link || link.revoked_at) {
    return jsonResponse({ error: 'letter_unavailable' }, 404);
  }
  if (link.expires_at && new Date(link.expires_at).getTime() <= Date.now()) {
    return jsonResponse({ error: 'letter_unavailable' }, 404);
  }

  const { data: letter } = await admin
    .from('letters')
    .select('id, status, revoked_at, recipient_echo, scheduled_delivery_at')
    .eq('id', link.letter_id)
    .maybeSingle();

  if (!letter || letter.revoked_at || letter.status === 'draft' || letter.status === 'revoked') {
    return jsonResponse({ error: 'letter_unavailable' }, 404);
  }
  if (letter.scheduled_delivery_at && new Date(letter.scheduled_delivery_at).getTime() > Date.now()) {
    return jsonResponse({ error: 'letter_unavailable' }, 404);
  }

  const { data: envelope } = await admin
    .from('envelopes')
    .select('allow_echo')
    .eq('letter_id', letter.id)
    .maybeSingle();

  if (envelope && envelope.allow_echo === false) {
    return jsonResponse({ error: 'echo_disabled' }, 403);
  }

  if (letter.recipient_echo) {
    return jsonResponse({ error: 'echo_already_sent' }, 409);
  }

  const now = new Date().toISOString();
  const { data: updated, error: updateErr } = await admin
    .from('letters')
    .update({ recipient_echo: rawMessage, recipient_echo_at: now })
    .eq('id', letter.id)
    .is('recipient_echo', null)
    .select('id, recipient_echo_at')
    .maybeSingle();

  if (updateErr) {
    return jsonResponse({ error: 'could_not_save_echo' }, 500);
  }
  if (!updated) {
    return jsonResponse({ error: 'echo_already_sent' }, 409);
  }

  return jsonResponse({ ok: true, sentAt: updated.recipient_echo_at ?? now });
});
