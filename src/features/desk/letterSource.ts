import type { DeskKeepsake, DeskLayout, StampId } from '../../domain/envelope';
import { DESK_PAPER_IDS, stampIndex } from '../../domain/envelope';
import type { DeskPicture } from '../../scenes/desk.js';
import type { ResolvedDeliveryReady } from '../../services/deliveryService';

export interface LoadedPage {
  /** The page exactly as the sender sent it. */
  picture: DeskPicture;
  /** Set only by the sample letter, which has no photo to take the writing from. */
  ink?: HTMLCanvasElement;
}

/** Everything the desk needs to show a letter, wherever it comes from. */
export interface LetterSource {
  to: string;
  paper: number;
  stamp: { n: number; x?: number; y?: number; r?: number };
  items: DeskKeepsake[];
  psNote: string | null;
  pageCount: number;
  loadPage(index: number): Promise<LoadedPage>;
  photos: Array<{ caption: string; load(): Promise<DeskPicture> }>;
}

export function loadPicture(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    // Letters live on another address, and only pictures loaded this way may be drawn on the desk
    if (/^https?:/.test(url)) image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('This picture could not be loaded.'));
    image.src = url;
  });
}

const PHOTO_PLACE: DeskKeepsake = { id: 'photo', x: -0.35, y: 0, r: 0.1 };

/** The photo lies in the letter exactly when there is one, whatever an older draft says. */
export function itemsWithPhoto(keepsakes: DeskKeepsake[], hasPhoto: boolean): DeskKeepsake[] {
  const others = keepsakes.filter((k) => k.id !== 'photo');
  if (!hasPhoto) return others;
  return [keepsakes.find((k) => k.id === 'photo') ?? PHOTO_PLACE, ...others];
}

export const photoBack = (photo: { caption?: string | null; photoDate?: string | null }) =>
  [photo.caption, photo.photoDate].filter(Boolean).join('\n');

export function deskPlace(desk: DeskLayout | null | undefined, stampTheme: StampId) {
  return {
    paper: Math.max(0, DESK_PAPER_IDS.indexOf(desk?.paper ?? 'parchment')),
    stamp: { n: Math.max(0, stampIndex(stampTheme)), ...(desk?.stamp ?? {}) },
  };
}

/** A delivered letter. `current` always gives the newest image links, and `renew` fetches fresh ones. */
export function deliveredLetter(
  current: () => ResolvedDeliveryReady,
  renew: () => Promise<ResolvedDeliveryReady | null>,
): LetterSource {
  const { envelope, letter } = current();
  const photos = letter.photos ?? [];
  async function load(url: (l: ResolvedDeliveryReady['letter']) => string | undefined) {
    try {
      return await loadPicture(url(current().letter) ?? '');
    } catch {
      // Image links last half an hour. One fresh link tells an expired one from a lost connection.
      const fresh = await renew();
      return loadPicture((fresh && url(fresh.letter)) ?? '');
    }
  }
  return {
    to: envelope.recipientDisplayName,
    ...deskPlace(envelope.desk, envelope.stampTheme),
    items: itemsWithPhoto(envelope.desk?.keepsakes ?? [], photos.length > 0),
    psNote: envelope.psNote,
    pageCount: letter.pages.length,
    loadPage: async (index) => ({ picture: await load((l) => l.pages[index]?.url) }),
    photos: photos.map((photo, index) => ({
      caption: photoBack(photo),
      load: () => load((l) => l.photos?.[index]?.url),
    })),
  };
}
