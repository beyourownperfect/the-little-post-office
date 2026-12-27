import type { PuzzleEvents, PuzzleHandle } from './puzzle';

/** Throws when the browser cannot draw 3D. Level 0 has five pieces of paper, level 1 has seven. */
export function createMusicBox(host: HTMLElement, options: { level?: number }, events: PuzzleEvents): PuzzleHandle;
