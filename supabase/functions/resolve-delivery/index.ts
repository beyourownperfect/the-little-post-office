import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import { corsHeaders, isValidToken, jsonResponse, sha256Hex } from '../_shared/crypto.ts';

const SIGNED_URL_TTL_SECONDS = 1800;
const OPEN_DEDUPE_WINDOW_MS = 5 * 60 * 1000;

/**
 * Unauthenticated recipient resolver.
 * - If scheduled_delivery_at is in the future -> returns { state: 'in_transit', unlocksAt, envelope } (NO images).
 * - If locked with dial_code/word_cipher -> returns { state: 'locked', lockType, lockHint, envelope } (NO images, NO note, NO title).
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

  let body: { token?: unknown };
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

  const { data: link } = await admin
    .from('delivery_links')
    .select('id, letter_id, lock_type, lock_hint, locked_until, expires_at, revoked_at, last_accessed_at')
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
    .select('id, title, message_note, status, allow_download, opened_at, revoked_at, scheduled_delivery_at, recipient_echo')
    .eq('id', link.letter_id)
    .maybeSingle();

  if (!letter || letter.revoked_at || letter.status === 'draft' || letter.status === 'revoked') {
    return jsonResponse({ error: 'letter_unavailable' }, 404);
  }

  const { data: envelope } = await admin
    .from('envelopes')
    .select(
      'envelope_theme, stamp_theme, seal_theme, atmosphere, keepsake, keepsake_note, event_tag, allow_echo, ps_note, sender_display_name, recipient_display_name, display_date',
    )
    .eq('letter_id', letter.id)
    .maybeSingle();

  const publicEnvelope = {
    envelopeTheme: envelope?.envelope_theme ?? 'par_avion_airmail',
    stampTheme: envelope?.stamp_theme ?? 'post_quill',
    sealTheme: envelope?.seal_theme ?? 'oxblood_quill',
    atmosphere: envelope?.atmosphere ?? 'winter_hearth',
    keepsake: envelope?.keepsake ?? 'dried_orange',
    keepsakeNote: null as string | null,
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

  // Gate 2: Server-verified puzzle lock (dial_code / word_cipher)
  const lockType = link.lock_type ?? 'none';
  if (lockType === 'dial_code' || lockType === 'word_cipher') {
    const lockedUntilMs = link.locked_until ? new Date(link.locked_until).getTime() : 0;
    const retryAfterSeconds = lockedUntilMs > Date.now() ? Math.ceil((lockedUntilMs - Date.now()) / 1000) : 0;
    return jsonResponse({
      state: 'locked',
      lockType,
      lockHint: link.lock_hint ?? '',
      retryAfterSeconds,
      envelope: publicEnvelope,
    });
  }

  // Gate 3: Ready (none or client-side seal_jigsaw)
  const { data: pages } = await admin
    .from('letter_pages')
    .select('page_order, processed_image_path, image_metadata')
    .eq('letter_id', letter.id)
    .order('page_order', { ascending: true });

  const signedPages = [];
  for (const p of pages ?? []) {
    const { data: signed } = await admin.storage
      .from('letter-pages')
      .createSignedUrl(p.processed_image_path, SIGNED_URL_TTL_SECONDS);
    if (!signed?.signedUrl) continue;
    const meta = (p.image_metadata ?? {}) as { processedWidth?: number; processedHeight?: number };
    signedPages.push({
      order: p.page_order,
      url: signed.signedUrl,
      width: meta.processedWidth ?? 1200,
      height: meta.processedHeight ?? 1600,
    });
  }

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

  return jsonResponse({
    state: 'ready',
    lockType,
    envelope: {
      ...publicEnvelope,
      keepsakeNote: envelope?.keepsake_note ?? null,
      psNote: envelope?.ps_note ?? null,
      messageNote: letter.message_note ?? null,
    },
    letter: {
      title: letter.title ?? null,
      allowDownload: Boolean(letter.allow_download),
      hasEcho: Boolean(letter.recipient_echo),
      pageCount: signedPages.length,
      pages: signedPages,
    },
    expiresAt: new Date(Date.now() + SIGNED_URL_TTL_SECONDS * 1000).toISOString(),
  });
});
