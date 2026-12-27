import { useEffect, useRef, useState } from 'react';
import type { PuzzleId } from '../../domain/envelope';
import type { PuzzleEvents, PuzzleHandle } from '../../scenes/puzzle';
import { useSceneInsets } from './useSceneInsets';

interface PuzzleStageProps {
  puzzle: PuzzleId;
  level: number;
  to: string;
  startSound: () => void;
  onSolved: () => void;
}

/** One puzzle, played before the envelope is opened. It holds no secret, so the answer is always on offer. */
export function PuzzleStage({ puzzle, level, to, startSound, onSolved }: PuzzleStageProps) {
  const host = useRef<HTMLDivElement>(null);
  const footer = useRef<HTMLElement>(null);
  const handle = useRef<PuzzleHandle | null>(null);
  const insets = useRef<[number, number]>([64, 150]);
  const latest = useRef(onSolved);
  latest.current = onSolved;
  const [ready, setReady] = useState(false);
  const [said, setSaid] = useState({ text: '', visible: true });
  const [progress, setProgress] = useState<'playing' | 'solved' | 'finished'>('playing');
  const music = puzzle === 'music_box';

  useSceneInsets(footer, (top, bottom) => {
    insets.current = [top, bottom];
    host.current?.style.setProperty('--desk-foot', `${bottom}px`);
    handle.current?.setInsets?.(top, bottom);
  });

  useEffect(() => {
    let cancelled = false;
    let made: PuzzleHandle | null = null;
    const on: PuzzleEvents = {
      ready: () => setReady(true),
      // A puzzle that cannot be shown must never stand between someone and their letter
      error: () => latest.current(),
      say: (text, visible = true) => setSaid({ text, visible }),
      solved: (solved = true) => setProgress(solved ? 'solved' : 'playing'),
      finished: () => setProgress('finished'),
    };
    async function begin() {
      const create = music
        ? (await import('../../scenes/musicBox.js')).createMusicBox
        : (await import('../../scenes/letterBox.js')).createLetterBox;
      if (cancelled || !host.current) return;
      made = create(host.current, { level, to }, on);
      made.setInsets?.(...insets.current);
      handle.current = made;
    }
    begin().catch(() => !cancelled && latest.current());
    return () => {
      cancelled = true;
      made?.dispose();
      handle.current = null;
    };
  }, [music, level, to]);

  return (
    <>
      <div ref={host} className={`desk-host ${music ? '' : 'walnut'}`} onPointerDownCapture={startSound} />
      {music && <div className="desk-vignette" />}
      <footer ref={footer} className="desk-bar bottom">
        <div className={`desk-say ${said.visible ? 'on' : ''}`} role="status">
          {said.text}
        </div>
        {music && progress === 'playing' && ready && (
          <p className="basis-full text-center text-[15px]">
            Drag a piece to move it. Tap a piece to turn it around.
          </p>
        )}
        {ready && progress === 'playing' && (
          <>
            {music && (
              <button type="button" className="desk-btn" onClick={() => handle.current?.play?.()}>
                Play the tune
              </button>
            )}
            <button type="button" className="desk-btn light" onClick={() => handle.current?.hint()}>
              Give me a hint
            </button>
            <button type="button" className="desk-btn" onClick={() => handle.current?.solve()}>
              {music ? 'Show me the answer' : 'Just open it'}
            </button>
          </>
        )}
        {progress === 'solved' && (
          <button
            type="button"
            className="desk-btn"
            onClick={() => (music ? onSolved() : handle.current?.solve())}
          >
            {music ? 'Go on to your letter' : 'Slide the lid off'}
          </button>
        )}
        {progress === 'finished' && (
          <button type="button" className="desk-btn light" onClick={onSolved}>
            Take out your letter
          </button>
        )}
      </footer>
      <div className={`desk-loading ${ready ? 'off' : ''}`} role="status">
        {!ready && (music ? 'Winding the spring…' : 'Fetching the box…')}
      </div>
    </>
  );
}
