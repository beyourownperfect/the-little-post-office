import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DeskEvents, DeskHandle, DeskStep } from '../../scenes/desk.js';
import { CloseView, type CloseSheet } from './CloseView';
import { useSceneInsets } from './useSceneInsets';
import type { LetterSource } from './letterSource';

interface LetterDeskProps {
  mode: 'pack' | 'open';
  source: LetterSource;
  startSound: () => void;
  /** Extra events for packing. Read when they happen, so they need not stay the same object. */
  events?: Partial<Pick<DeskEvents, 'change' | 'pickPhoto' | 'photoStays' | 'posted' | 'done'>>;
  onHandle?: (handle: DeskHandle | null) => void;
  /** This browser cannot draw 3D. */
  onUnsupported: () => void;
  onReadLetter?: () => void;
  paused?: boolean;
  onStep?: (step: DeskStep) => void;
  /** How much of the top of the screen to keep clear. */
  headroom?: number;
  /** A line that takes the place of the step's hint. */
  notice?: string | null;
  controls: (
    step: DeskStep,
    desk: { ready: boolean; doStep(): void; read(): void; viewPhotos(): void },
  ) => ReactNode;
}

const START: DeskStep = { key: null, index: 0, total: 1, done: false };

/** The 3D desk with a real letter on it, its hints and controls, and the close view over it. */
export function LetterDesk({
  mode,
  source,
  startSound,
  events,
  onHandle,
  onUnsupported,
  onReadLetter,
  paused = false,
  onStep,
  headroom,
  notice,
  controls,
}: LetterDeskProps) {
  const host = useRef<HTMLDivElement>(null);
  const footer = useRef<HTMLElement>(null);
  const handle = useRef<DeskHandle | null>(null);
  const extractInk = useRef<((p: HTMLImageElement | HTMLCanvasElement) => HTMLCanvasElement) | null>(null);
  const latest = useRef({ source, events, startSound, onHandle, onUnsupported, onStep });
  latest.current = { source, events, startSound, onHandle, onUnsupported, onStep };
  const insets = useRef<[number, number]>([64, 118]);

  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState<DeskStep>(START);
  const [said, setSaid] = useState({ text: '', visible: false });
  const [close, setClose] = useState<'letter' | 'photo' | null>(null);

  useSceneInsets(footer, (top, bottom) => {
    insets.current = [top, bottom];
    handle.current?.setInsets(top, bottom);
  }, headroom);

  useEffect(() => {
    let cancelled = false;
    let made: DeskHandle | null = null;
    setState('loading');
    async function begin() {
      const { source: letter } = latest.current;
      const [scene, page, photo] = await Promise.all([
        import('../../scenes/desk.js'),
        letter.loadPage(0),
        // A photo that will not load must not keep the letter shut
        letter.photos[0]?.load().catch(() => null) ?? null,
      ]);
      if (cancelled || !host.current) return;
      extractInk.current = scene.extractInk;
      const forward = (name: 'pickPhoto' | 'photoStays' | 'posted' | 'done') => () =>
        latest.current.events?.[name]?.();
      const options = {
        mode,
        ink: page.ink ?? scene.extractInk(page.picture),
        paper: letter.paper,
        to: letter.to,
        photo,
        photoBack: letter.photos[0]?.caption,
        items: letter.items.filter((item) => item.id !== 'photo' || photo),
        stamp: letter.stamp,
      };
      const on: DeskEvents = {
        ready: () => setState('ready'),
        error: () => setState('failed'),
        say: (text, visible) => setSaid({ text, visible }),
        step: (next) => {
          setStep(next);
          latest.current.onStep?.(next);
        },
        touch: () => latest.current.startSound(),
        change: (choice) => latest.current.events?.change?.(choice),
        pickPhoto: forward('pickPhoto'),
        photoStays: forward('photoStays'),
        posted: forward('posted'),
        done: forward('done'),
        openLetter: () => setClose('letter'),
        openPhoto: () => setClose('photo'),
      };
      try {
        made = scene.createDesk(host.current, options, on);
      } catch {
        latest.current.onUnsupported();
        return;
      }
      made.setInsets(...insets.current);
      handle.current = made;
      latest.current.onHandle?.(made);
    }
    begin().catch(() => !cancelled && setState('failed'));
    return () => {
      cancelled = true;
      made?.dispose();
      if (made) latest.current.onHandle?.(null);
      handle.current = null;
    };
  }, [mode, attempt]);

  useEffect(() => {
    handle.current?.pause(paused || close !== null);
  }, [paused, close, state]);

  const sheets = useMemo<CloseSheet[]>(() => {
    if (close === 'photo') {
      return source.photos.map((photo, i) => ({
        key: `photo-${i}`,
        label: source.photos.length > 1 ? `Photo ${i + 1} of ${source.photos.length}` : 'The photo',
        caption: photo.caption,
        load: async () => ({ picture: await photo.load() }),
      }));
    }
    const pages: CloseSheet[] = Array.from({ length: source.pageCount }, (_, i) => ({
      key: `page-${i}`,
      label: source.pageCount > 1 ? `Page ${i + 1} of ${source.pageCount}` : 'The letter',
      load: async () => {
        const { picture, ink } = await source.loadPage(i);
        // Lets "Fetching it…" appear before the half second of work on a big page
        await new Promise((resolve) => setTimeout(resolve, 30));
        const strokes = ink ?? extractInk.current?.(picture);
        const onPaper = strokes && handle.current?.paperPage(strokes);
        return ink ? { picture: onPaper ?? picture } : { picture, onPaper };
      },
    }));
    if (source.psNote) pages.push({ key: 'ps', label: 'And a P.S.', text: `P.S. ${source.psNote}` });
    return pages;
  }, [close, source]);

  const closeView = useCallback(() => setClose(null), []);
  const read = useCallback(() => setClose('letter'), []);
  const viewPhotos = useCallback(() => setClose('photo'), []);
  const doStep = useCallback(() => {
    latest.current.startSound();
    handle.current?.doStep();
  }, []);

  const wasRead = useRef(onReadLetter);
  wasRead.current = onReadLetter;
  useEffect(() => {
    if (close === 'letter') wasRead.current?.();
  }, [close]);

  return (
    <>
      <div
        ref={host}
        className="desk-host"
        role="img"
        aria-label="A writing desk with a letter, an envelope and small keepsakes"
      />
      <div className="desk-vignette" />
      <footer ref={footer} className="desk-bar bottom">
        <div className={`desk-say ${notice || said.visible ? 'on' : ''}`} role="status">
          {notice || said.text}
        </div>
        {state === 'ready' && controls(step, { ready: true, doStep, read, viewPhotos })}
      </footer>
      <div
        className={`desk-loading ${state === 'ready' ? 'off' : ''}`}
        role={state === 'failed' ? 'alert' : 'status'}
      >
        {state === 'loading' && 'Filling the inkwell…'}
        {state === 'failed' && (
          <>
            <p>Part of the letter didn’t load. Check your connection.</p>
            <button type="button" className="desk-btn light" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          </>
        )}
      </div>
      {close && (
        <CloseView
          key={close}
          label={close === 'photo' ? 'The photo, up close' : 'The letter, up close'}
          sheets={sheets}
          onClose={closeView}
        />
      )}
    </>
  );
}
