export interface PuzzleEvents {
  ready(): void;
  error(reason: unknown): void;
  say(text: string, visible?: boolean): void;
  /** The last move is made: hints are no longer needed. */
  solved(solved?: boolean): void;
  /** The box is open, or the tune has played. */
  finished(): void;
}

export interface PuzzleHandle {
  hint(): void;
  solve(): void;
  /** Only the music box has a tune to try. */
  play?(): void;
  setInsets?(top: number, bottom: number): void;
  dispose(): void;
}
