import { createStore, del, get, keys, set } from 'idb-keyval';
import { APP_CONFIG } from '../app/config';
import type { EnvelopeThemeId, KeepsakeId, SealThemeId } from '../domain/envelope';
import { getSupabaseClient } from './supabase';

export interface SavedKeepsakeRecord {
  shareToken: string;
  senderDisplayName: string;
  title: string | null;
  envelopeTheme: EnvelopeThemeId;
  sealTheme: SealThemeId;
  keepsake: KeepsakeId;
  keepsakeNote?: string | null;
  eventTag?: string | null;
  personalNote?: string | null;
  displayDate: string | null;
  savedAt: string;
}

const keepsakeStore = createStore('lpo-keepsake-box-db', 'items');

export async function listSavedKeepsakes(): Promise<SavedKeepsakeRecord[]> {
  const localKeys = await keys<string>(keepsakeStore);
  const localItems: SavedKeepsakeRecord[] = [];
  for (const k of localKeys) {
    const item = await get<SavedKeepsakeRecord>(k, keepsakeStore);
    if (item) localItems.push(item);
  }

  if (APP_CONFIG.mode === 'supabase') {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data: userData } = await supabase.auth.getUser();
      if (userData.user) {
        const { data } = await supabase
          .from('saved_keepsakes')
          .select('*')
          .order('saved_at', { ascending: false });
        if (data) {
          const map = new Map<string, SavedKeepsakeRecord>();
          for (const item of localItems) map.set(item.shareToken, item);
          for (const row of data) {
            const localMatch = map.get(row.share_token as string);
            map.set(row.share_token as string, {
              shareToken: row.share_token as string,
              senderDisplayName: (row.sender_display_name as string) ?? '',
              title: (row.title as string | null) ?? null,
              envelopeTheme: (row.envelope_theme as EnvelopeThemeId) ?? 'par_avion_airmail',
              sealTheme: (row.seal_theme as SealThemeId) ?? 'oxblood_quill',
              keepsake: (row.keepsake as KeepsakeId) ?? 'dried_orange',
              keepsakeNote: (row.keepsake_note as string | null) ?? localMatch?.keepsakeNote ?? null,
              eventTag: (row.event_tag as string | null) ?? localMatch?.eventTag ?? null,
              personalNote: (row.personal_note as string | null) ?? localMatch?.personalNote ?? null,
              displayDate: (row.display_date as string | null) ?? null,
              savedAt: row.saved_at as string,
            });
          }
          return Array.from(map.values()).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
        }
      }
    }
  }

  return localItems.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export async function isKeepsakeSaved(shareToken: string): Promise<boolean> {
  const existing = await get<SavedKeepsakeRecord>(shareToken, keepsakeStore);
  return Boolean(existing);
}

export async function saveToKeepsakeBox(record: Omit<SavedKeepsakeRecord, 'savedAt'>): Promise<void> {
  const savedAt = new Date().toISOString();
  const full: SavedKeepsakeRecord = { ...record, savedAt };
  await set(record.shareToken, full, keepsakeStore);

  if (APP_CONFIG.mode === 'supabase') {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data: userData } = await supabase.auth.getUser();
      if (userData.user) {
        await supabase.from('saved_keepsakes').upsert(
          {
            user_id: userData.user.id,
            share_token: record.shareToken,
            sender_display_name: record.senderDisplayName,
            title: record.title,
            envelope_theme: record.envelopeTheme,
            seal_theme: record.sealTheme,
            keepsake: record.keepsake,
            keepsake_note: record.keepsakeNote || null,
            event_tag: record.eventTag || null,
            personal_note: record.personalNote || null,
            display_date: record.displayDate || null,
            saved_at: savedAt,
          },
          { onConflict: 'user_id,share_token' },
        );
      }
    }
  }
}

export async function updateKeepsakeNotes(
  shareToken: string,
  patch: { personalNote?: string | null; eventTag?: string | null },
): Promise<SavedKeepsakeRecord | null> {
  const existing = await get<SavedKeepsakeRecord>(shareToken, keepsakeStore);
  const next: SavedKeepsakeRecord | null = existing
    ? {
        ...existing,
        personalNote:
          patch.personalNote !== undefined
            ? patch.personalNote?.trim().slice(0, 200) || null
            : existing.personalNote ?? null,
        eventTag:
          patch.eventTag !== undefined
            ? patch.eventTag?.trim().slice(0, 40) || null
            : existing.eventTag ?? null,
      }
    : null;
  if (next) {
    await set(shareToken, next, keepsakeStore);
  }

  if (APP_CONFIG.mode === 'supabase') {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data: userData } = await supabase.auth.getUser();
      if (userData.user) {
        const dbPatch: Record<string, string | null> = {};
        if (patch.personalNote !== undefined) {
          dbPatch.personal_note = patch.personalNote?.trim().slice(0, 200) || null;
        }
        if (patch.eventTag !== undefined) {
          dbPatch.event_tag = patch.eventTag?.trim().slice(0, 40) || null;
        }
        await supabase
          .from('saved_keepsakes')
          .update(dbPatch)
          .eq('user_id', userData.user.id)
          .eq('share_token', shareToken);
      }
    }
  }
  return next;
}

export async function removeFromKeepsakeBox(shareToken: string): Promise<void> {
  await del(shareToken, keepsakeStore);
  if (APP_CONFIG.mode === 'supabase') {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data: userData } = await supabase.auth.getUser();
      if (userData.user) {
        await supabase
          .from('saved_keepsakes')
          .delete()
          .eq('user_id', userData.user.id)
          .eq('share_token', shareToken);
      }
    }
  }
}
