export type AmbienceName = 'fire' | 'river' | 'ocean' | 'rain';

/** Recorded sounds. `touch` is everything your hands do, `air` is the background. */
export const Sound: {
  prepare(notes?: boolean): void;
  /** Must be called from a tap, click or key press: browsers keep sound off until then. */
  wake(): void;
  play(name: string, volume?: number, rate?: number, pan?: number, delay?: number): void;
  ambient(name: AmbienceName | null): void;
  mute(muted: boolean): void;
  volume(kind: 'touch' | 'air', level?: number): number;
  readonly amb: AmbienceName | null;
  readonly on: boolean;
};
