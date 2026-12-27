import type { DeskKeepsake, DeskStampPlace } from '../domain/envelope';

export type DeskPicture = HTMLImageElement | HTMLCanvasElement;

export interface DeskOptions {
  mode: 'pack' | 'open';
  /** The page's strokes, from extractInk(). */
  ink: HTMLCanvasElement;
  /** 0 parchment, 1 crinkled, 2 burnt edges. */
  paper?: number;
  /** The name written on the envelope. */
  to?: string;
  photo?: DeskPicture | null;
  photoBack?: string;
  items?: DeskKeepsake[];
  /** `n` counts through INDIAN_STAMP_IDS. */
  stamp?: Partial<DeskStampPlace> & { n: number };
}

export interface DeskStep {
  key: string | null;
  index: number;
  total: number;
  done: boolean;
}

export interface DeskEvents {
  ready(): void;
  error(reason: unknown): void;
  /** Words to show under the desk. When not visible, they should fade out. */
  say(text: string, visible: boolean): void;
  step(step: DeskStep): void;
  /** The first touch of any kind, for starting the background sound. */
  touch?(): void;
  change?(choice: { items: DeskKeepsake[]; stamp: (DeskStampPlace & { n: number }) | null }): void;
  pickPhoto?(): void;
  /** The sender tried to take the photo out of the letter. */
  photoStays?(): void;
  posted?(): void;
  done?(): void;
  openLetter?(): void;
  openPhoto?(): void;
}

export interface DeskHandle {
  doStep(): void;
  restart(): void;
  setPaper(paper: number): Promise<void>;
  setPhoto(photo: DeskPicture | null, back?: string): void;
  setAddress(name: string): void;
  preferStamp(n: number): void;
  toggleItem(id: string, inside: boolean): void;
  paperPage(ink?: HTMLCanvasElement): HTMLCanvasElement;
  pause(paused: boolean): void;
  setInsets(top: number, bottom: number): void;
  dispose(): void;
}

/** Throws when the browser cannot draw 3D. */
export function createDesk(host: HTMLElement, options: DeskOptions, events: DeskEvents): DeskHandle;
export function extractInk(picture: DeskPicture): HTMLCanvasElement;
