import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import { corsHeaders, isValidToken, jsonResponse, sha256Hex } from '../_shared/crypto.ts';
import { SIGNED_URL_TTL_SECONDS, signLetterPages } from '../_shared/pages.ts';

const OPEN_DEDUPE_WINDOW_MS = 5 * 60 * 1000;

/**
 * Unauthenticated recipient resolver.
 * - If scheduled_delivery_at is in the future -> returns { state: 'in_transit', unlocksAt, envelope } (NO images).
 * - If the link has one of the retired secret locks -> returns { state: 'locked', envelope } (NO images, NO note, NO title).
 * - Send { record: false } to skip open tracking (sender preview, image renewal). It never skips a gate.
 * - A server fault returns 503 try_again, never the 404 that means the letter is gone.
 * - Otherwise -> returns { state: 'ready', envelope, letter (with 30-min signed processed image URLs) }.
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

  let body: { token?: unknown; record?: unknown };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'letter_unavailable' }, 404);
  }

  if (!isValidToken(body.token)) {
    return jsonResponse({ error: 'letter_unavailable' }, 404);
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const tokenHash = await sha256Hex(body.token);

  const { data: link, error: linkErr } = await admin
    .from('delivery_links')
    .select('id, letter_id, lock_type, expires_at, revoked_at, last_accessed_at')
    .eq('secure_token_hash', tokenHash)
    .maybeSingle();

  if (linkErr) return jsonResponse({ error: 'try_again' }, 503);
  if (!link || link.revoked_at) {
    return jsonResponse({ error: 'letter_unavailable' }, 404);
  }
  if (link.expires_at && new Date(link.expires_at).getTime() <= Date.now()) {
    return jsonResponse({ error: 'letter_unavailable' }, 404);
  }

  const { data: letter, error: letterErr } = await admin
    .from('letters')
    .select('id, sender_id, title, message_note, status, allow_download, opened_at, revoked_at, scheduled_delivery_at, recipient_echo')
    .eq('id', link.letter_id)
    .maybeSingle();

  if (letterErr) return jsonResponse({ error: 'try_again' }, 503);
  if (!letter || letter.revoked_at || letter.status === 'draft' || letter.status === 'revoked') {
    return jsonResponse({ error: 'letter_unavailable' }, 404);
  }

  const { data: envelope, error: envelopeErr } = await admin
    .from('envelopes')
    .select(
      'stamp_theme, event_tag, allow_echo, ps_note, sender_display_name, recipient_display_name, display_date, desk',
    )
    .eq('letter_id', letter.id)
    .maybeSingle();

  if (envelopeErr) return jsonResponse({ error: 'try_again' }, 503);

  const publicEnvelope = {
    stampTheme: envelope?.stamp_theme ?? 'peacock_mitrata',
    eventTag: envelope?.event_tag ?? null,
    allowEcho: envelope?.allow_echo !== false,
    psNote: null as string | null,
    senderDisplayName: envelope?.sender_display_name ?? '',
    recipientDisplayName: envelope?.recipient_display_name ?? '',
    displayDate: envelope?.display_date ?? null,
    messageNote: null as string | null,
  };

  // Gate 1: Scheduled "Evening Post" delivery
  if (letter.scheduled_delivery_at && new Date(letter.scheduled_delivery_at).getTime() > Date.now()) {
    return jsonResponse({
      state: 'in_transit',
      unlocksAt: letter.scheduled_delivery_at,
      envelope: publicEnvelope,
    });
  }

  // Gate 2: a code or word lock, which can no longer be made or solved. Nothing inside is sent.
  const lockType = link.lock_type ?? 'none';
  if (lockType === 'dial_code' || lockType === 'word_cipher') {
    return jsonResponse({ state: 'locked', envelope: publicEnvelope });
  }

  // Gate 3: Ready (none, or a puzzle that is played in the browser and holds no secret)
  let signed;
  try {
    signed = await signLetterPages(admin, letter);
  } catch {
    return jsonResponse({ error: 'try_again' }, 503);
  }

  if (body.record !== false) {
    const now = new Date().toISOString();
    await admin.from('delivery_links').update({ last_accessed_at: now }).eq('id', link.id);
    if (letter.status === 'sent') {
      await admin
        .from('letters')
        .update({ status: 'opened', opened_at: letter.opened_at ?? now })
        .eq('id', letter.id);
    }
    const shouldLogOpen =
      !link.last_accessed_at ||
      Date.now() - new Date(link.last_accessed_at).getTime() > OPEN_DEDUPE_WINDOW_MS;
    if (shouldLogOpen) {
      await admin.from('letter_events').insert({ letter_id: letter.id, event_type: 'opened' });
    }
  }

  return jsonResponse({
    state: 'ready',
    lockType,
    envelope: {
      ...publicEnvelope,
        psNote: envelope?.ps_note ?? null,
      desk: envelope?.desk ?? null,
      messageNote: letter.message_note ?? null,
    },
    letter: {
      title: letter.title ?? null,
      allowDownload: Boolean(letter.allow_download),
      hasEcho: Boolean(letter.recipient_echo),
      pageCount: signed.pages.length,
      pages: signed.pages,
      photos: signed.photos,
    },
    expiresAt: new Date(Date.now() + SIGNED_URL_TTL_SECONDS * 1000).toISOString(),
  });
});
