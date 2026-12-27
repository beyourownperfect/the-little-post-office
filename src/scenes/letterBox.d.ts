import type { PuzzleEvents, PuzzleHandle } from './puzzle';

/** Drawn without 3D, so it works everywhere. Level 1 has a longer arm. */
export function createLetterBox(
  host: HTMLElement,
  options: { level?: number; to?: string },
  events: PuzzleEvents,
): PuzzleHandle;
