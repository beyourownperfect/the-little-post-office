import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import { corsHeaders, isValidToken, jsonResponse, sha256Hex } from '../_shared/crypto.ts';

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

  let body: { token?: unknown; eventType?: unknown };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'invalid_request' }, 400);
  }

  if (!isValidToken(body.token) || body.eventType !== 'read') {
    return jsonResponse({ error: 'invalid_request' }, 400);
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
    .select('id, status, revoked_at')
    .eq('id', link.letter_id)
    .maybeSingle();

  if (!letter || letter.revoked_at || letter.status === 'draft' || letter.status === 'revoked') {
    return jsonResponse({ error: 'letter_unavailable' }, 404);
  }

  if (letter.status === 'opened' || letter.status === 'sent') {
    await admin.from('letters').update({ status: 'read' }).eq('id', letter.id);
    await admin.from('letter_events').insert({ letter_id: letter.id, event_type: 'read' });
  }

  return new Response(null, { status: 204, headers: corsHeaders });
});
