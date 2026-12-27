import { z } from 'zod';

/** The stamps on the letter desk, in the order src/scenes/stamps.js draws them. */
export const STAMP_IDS = [
  'peacock_mitrata',
  'elephant_aadar',
  'lotus_prem',
  'fish_sneh',
  'parrot_chitthi',
] as const;
export type StampId = (typeof STAMP_IDS)[number];

/** Puzzles hold no secret: they are for play, and the server never treats them as a lock. */
export const PUZZLE_IDS = ['letter_box', 'music_box'] as const;
export type PuzzleId = (typeof PUZZLE_IDS)[number];

/** What the reader plays before the letter comes out, chosen by the sender. */
export type LockType = 'none' | PuzzleId;

export const isPuzzle = (lockType: string): lockType is PuzzleId =>
  (PUZZLE_IDS as readonly string[]).includes(lockType);

export const LOCK_META: Record<LockType, { label: string; subtitle: string }> = {
  none: { label: 'No puzzle', subtitle: 'The letter is waiting on the desk.' },
  letter_box: { label: 'Letter box', subtitle: 'Three brass arms hold the lid. Swing them clear.' },
  music_box: {
    label: 'Music box',
    subtitle: 'Join a torn strip of paper so the bird can reach the letter.',
  },
};

export const DESK_PAPER_IDS = ['parchment', 'crinkled', 'burnt'] as const;
export type DeskPaperId = (typeof DESK_PAPER_IDS)[number];

export const DESK_KEEPSAKE_IDS = ['photo', 'flower', 'band', 'feather', 'monkey', 'tape'] as const;
export type DeskKeepsakeId = (typeof DESK_KEEPSAKE_IDS)[number];

const DeskKeepsakeSchema = z.object({
  id: z.enum(DESK_KEEPSAKE_IDS),
  x: z.number().min(-1).max(1),
  y: z.number().min(-1).max(1),
  r: z.number().min(-4).max(4),
});
export type DeskKeepsake = z.infer<typeof DeskKeepsakeSchema>;

const DeskStampPlaceSchema = z.object({
  x: z.number().min(-1.5).max(1.5),
  y: z.number().min(-1).max(1),
  r: z.number().min(-1).max(1),
});
export type DeskStampPlace = z.infer<typeof DeskStampPlaceSchema>;

/** How a letter was packed by hand on the desk, so that it opens the way it was closed. */
export const DeskLayoutSchema = z.object({
  paper: z.enum(DESK_PAPER_IDS).default('parchment'),
  keepsakes: z.array(DeskKeepsakeSchema).max(DESK_KEEPSAKE_IDS.length).default([]),
  stamp: DeskStampPlaceSchema.nullable().default(null),
  puzzleLevel: z.union([z.literal(0), z.literal(1)]).default(0),
});
export type DeskLayout = z.infer<typeof DeskLayoutSchema>;

export const EnvelopeConfigSchema = z.object({
  stampTheme: z.enum(STAMP_IDS).default('peacock_mitrata').catch('peacock_mitrata'),
  eventTag: z.string().trim().max(40, 'Occasion tag must be 40 characters or fewer.').nullable().default(null),
  allowEcho: z.boolean().default(true),
  psNote: z.string().trim().max(240, 'P.S. note must be 240 characters or fewer.').nullable().default(null),
  senderDisplayName: z.string().trim().max(80, 'Sender name must be 80 characters or fewer.').default(''),
  recipientDisplayName: z.string().trim().max(80, 'Recipient name must be 80 characters or fewer.').default(''),
  displayDate: z.string().trim().max(32).nullable().default(null),
  /** A layout this version does not understand becomes a plain one instead of losing the letter. */
  desk: DeskLayoutSchema.default(() => DeskLayoutSchema.parse({})).catch(() => DeskLayoutSchema.parse({})),
});

export type EnvelopeConfig = z.infer<typeof EnvelopeConfigSchema>;

export const STAMP_LABELS: Record<StampId, string> = {
  peacock_mitrata: 'Peacock, friendship',
  elephant_aadar: 'Elephant, respect',
  lotus_prem: 'Lotus, love',
  fish_sneh: 'Two fish, affection',
  parrot_chitthi: 'Parrot, a letter',
};

export function createDefaultEnvelopeConfig(overrides?: Partial<EnvelopeConfig>): EnvelopeConfig {
  const today = new Date().toISOString().slice(0, 10);
  return { ...EnvelopeConfigSchema.parse({ displayDate: today }), ...overrides };
}

export const DESK_PAPERS: Record<DeskPaperId, string> = {
  parchment: 'Old parchment',
  crinkled: 'Crinkled',
  burnt: 'Burnt edges',
};

export const DESK_KEEPSAKES: Record<DeskKeepsakeId, string> = {
  photo: 'Your photo',
  flower: 'Pressed forget-me-nots',
  band: 'Woven friendship band',
  feather: 'Peacock feather',
  monkey: 'Paper monkey',
  tape: 'Mixtape',
};

export function stampIndex(id: StampId): number {
  return STAMP_IDS.indexOf(id);
}
