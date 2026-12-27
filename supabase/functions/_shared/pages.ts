export const SIGNED_URL_TTL_SECONDS = 1800;

interface PageRow {
  page_order: number;
  kind: string | null;
  caption: string | null;
  photo_date: string | null;
  processed_image_path: string;
  image_metadata: unknown;
}

/** Image paths are always "<sender id>/<letter id>/<page id>/<file>". */
export function isLetterImagePath(path: string, senderId: string, letterId: string): boolean {
  const parts = path.split('/');
  return (
    parts.length >= 3 &&
    parts[0] === senderId &&
    parts[1] === letterId &&
    !parts.some((part) => part === '.' || part === '..')
  );
}

/**
 * Signs every page and photograph of a letter. Never signs a file that belongs to another letter,
 * and throws when a page cannot be signed so a recipient is asked to retry instead of being
 * shown a letter with a page silently missing.
 */
// deno-lint-ignore no-explicit-any
export async function signLetterPages(admin: any, letter: { id: string; sender_id: string }) {
  const { data, error } = await admin
    .from('letter_pages')
    .select('page_order, kind, caption, photo_date, processed_image_path, image_metadata')
    .eq('letter_id', letter.id)
    .order('page_order', { ascending: true });
  if (error) throw new Error('could_not_load_pages');

  const pages = [];
  const photos = [];
  for (const p of (data ?? []) as PageRow[]) {
    if (!isLetterImagePath(p.processed_image_path, letter.sender_id, letter.id)) continue;
    const { data: signed } = await admin.storage
      .from('letter-pages')
      .createSignedUrl(p.processed_image_path, SIGNED_URL_TTL_SECONDS);
    if (!signed?.signedUrl) throw new Error('could_not_sign_page');

    const meta = (p.image_metadata ?? {}) as { processedWidth?: number; processedHeight?: number };
    const item = {
      order: p.page_order,
      url: signed.signedUrl as string,
      width: meta.processedWidth ?? 1200,
      height: meta.processedHeight ?? 1600,
    };
    if (p.kind === 'photo') {
      photos.push({ ...item, caption: p.caption ?? null, photoDate: p.photo_date ?? null });
    } else {
      pages.push(item);
    }
  }
  return { pages, photos };
}
