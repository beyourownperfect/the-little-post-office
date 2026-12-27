import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Sound } from '../../scenes/sound.js';
import type { DeskPicture } from '../../scenes/desk.js';

export interface CloseSheet {
  key: string;
  /** Said to screen readers and shown when there is more than one sheet. */
  label: string;
  caption?: string;
  load?(): Promise<{ picture: DeskPicture; onPaper?: DeskPicture }>;
  /** Words instead of a picture, for the P.S. */
  text?: string;
}

interface CloseViewProps {
  label: string;
  sheets: CloseSheet[];
  onClose: () => void;
}

/** A page, large, over the still and blurred desk. Tap to come closer, then drag to look around. */
export function CloseView({ label, sheets, onClose }: CloseViewProps) {
  const dialog = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [big, setBig] = useState(false);
  const [asSent, setAsSent] = useState(false);
  const [loaded, setLoaded] = useState<{ key: string; picture: DeskPicture; onPaper?: DeskPicture } | null>(
    null,
  );
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const openedAt = useRef(performance.now());
  const dragged = useRef(false);
  const focusPoint = useRef<[number, number] | null>(null);
  const cache = useRef(new Map<string, { picture: DeskPicture; onPaper?: DeskPicture }>());

  const sheet = sheets[index]!;
  const shown = loaded?.key === sheet.key ? loaded : null;
  const picture = shown && (asSent || !shown.onPaper ? shown.picture : shown.onPaper);

  // Focus moves into the view, and back to where it was afterwards
  useEffect(() => {
    const before = document.activeElement;
    dialog.current?.querySelector<HTMLButtonElement>('[data-close]')?.focus({ preventScroll: true });
    Sound.play('unfold', 0.6);
    return () => {
      Sound.play('photoflip', 0.5);
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (!sheet.load) return;
    let cancelled = false;
    setFailed(false);
    const kept = cache.current;
    const known = kept.get(sheet.key);
    if (known) {
      setLoaded({ key: sheet.key, ...known });
      return;
    }
    sheet.load().then(
      (result) => {
        if (cancelled) return;
        // Full pages are large, so only the last few are kept
        if (kept.size >= 4) kept.delete(kept.keys().next().value!);
        kept.set(sheet.key, result);
        setLoaded({ key: sheet.key, ...result });
      },
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
    // A sheet is known by its key; the object itself is made anew on each render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet.key, attempt]);

  const fit = useCallback(() => {
    const box = scroller.current;
    const el = holder.current?.firstElementChild;
    if (!box || !(el instanceof HTMLImageElement || el instanceof HTMLCanvasElement)) return;
    const width = el instanceof HTMLImageElement ? el.naturalWidth : el.width;
    const height = el instanceof HTMLImageElement ? el.naturalHeight : el.height;
    const at = focusPoint.current;
    focusPoint.current = null;
    const was = el.getBoundingClientRect();
    const whole = Math.min((box.clientWidth * 0.96) / width, (box.clientHeight * 0.97) / height);
    const scale = big ? Math.max(whole * 2.1, Math.min(1, (box.clientWidth * 0.96) / width)) : whole;
    const fx = at ? (at[0] - was.left) / was.width : 0.5;
    const fy = at ? (at[1] - was.top) / was.height : 0;
    el.style.width = `${width * scale}px`;
    el.style.height = `${height * scale}px`;
    if (!big) return;
    const now = el.getBoundingClientRect();
    const frame = box.getBoundingClientRect();
    box.scrollLeft += now.left + fx * now.width - (at ? at[0] : frame.left + frame.width / 2);
    box.scrollTop += now.top + fy * now.height - (at ? at[1] : frame.top);
  }, [big]);

  useLayoutEffect(() => {
    if (!holder.current || sheet.text !== undefined) return;
    holder.current.replaceChildren(...(picture ? [picture] : []));
    if (picture instanceof HTMLImageElement) picture.alt = sheet.label;
    else if (picture) {
      picture.setAttribute('role', 'img');
      picture.setAttribute('aria-label', sheet.label);
    }
    fit();
  }, [picture, fit, sheet.text, sheet.label]);

  useEffect(() => {
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [fit]);

  const turn = useCallback(
    (by: number) => {
      setIndex((i) => Math.max(0, Math.min(sheets.length - 1, i + by)));
      setBig(false);
      Sound.play('photo', 0.5);
      Sound.play('fold2', 0.4);
    },
    [sheets.length],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key.startsWith('Arrow')) {
        const left = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        const down = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
        e.preventDefault();
        if (big) scroller.current?.scrollBy(left * 90, down * 90);
        else if (left && sheets.length > 1) turn(left);
      } else if (e.key === 'Tab') {
        const buttons = [
          ...(dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []),
        ];
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
        e.preventDefault();
        buttons[(at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [big, onClose, sheets.length, turn]);

  // A finger scrolls the page by itself. A mouse has to drag it.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    let from: [number, number, number, number] | null = null;
    const down = (e: PointerEvent) => {
      dragged.current = false;
      if (!big || e.pointerType !== 'mouse' || e.button !== 0) return;
      from = [e.clientX, e.clientY, box.scrollLeft, box.scrollTop];
      e.preventDefault();
    };
    const move = (e: PointerEvent) => {
      if (!from) return;
      const x = e.clientX - from[0];
      const y = e.clientY - from[1];
      if (Math.hypot(x, y) > 4) {
        dragged.current = true;
        box.classList.add('drag');
      }
      if (dragged.current) {
        box.scrollLeft = from[2] - x;
        box.scrollTop = from[3] - y;
      }
    };
    const up = () => {
      from = null;
      box.classList.remove('drag');
    };
    box.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      box.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [big]);

  /** The second tap of the double-tap that opened this must not close or zoom it. */
  const tooSoon = () => performance.now() - openedAt.current < 450;

  return (
    <div
      ref={dialog}
      className={`desk-close ${big ? 'big' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <div
        ref={scroller}
        className="desk-sheet"
        onClick={(e) => {
          if (e.target === e.currentTarget && !tooSoon() && !dragged.current) onClose();
        }}
      >
        {sheet.text !== undefined ? (
          <div key={sheet.key} className="desk-page" style={{ cursor: 'default' }}>
            <p className="desk-slip">{sheet.text}</p>
          </div>
        ) : (
          <div
            key={sheet.key}
            ref={holder}
            className="desk-page"
            onClick={(e) => {
              if (tooSoon() || dragged.current) return;
              focusPoint.current = [e.clientX, e.clientY];
              setBig(!big);
            }}
          />
        )}
      </div>
      <div className="desk-tools">
        {(failed || !!(sheet.load && !shown) || sheet.caption || sheets.length > 1) && (
          <p className="desk-caption" role="status">
            {failed
              ? 'This page didn’t load. Check your connection.'
              : sheet.load && !shown
                ? 'Fetching it…'
                : sheet.caption || sheet.label}
          </p>
        )}
        {failed && (
          <button type="button" className="desk-btn light" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        )}
        {sheets.length > 1 && (
          <button type="button" className="desk-btn" disabled={index === 0} onClick={() => turn(-1)}>
            Back
          </button>
        )}
        {sheets.length > 1 && (
          <button
            type="button"
            className="desk-btn"
            disabled={index === sheets.length - 1}
            onClick={() => turn(1)}
          >
            Next
          </button>
        )}
        {shown && (
          <button type="button" className="desk-btn" onClick={() => setBig(!big)}>
            {big ? 'Whole page' : 'Closer'}
          </button>
        )}
        {shown?.onPaper && (
          <button
            type="button"
            className="desk-btn"
            onClick={() => {
              setAsSent(!asSent);
              setBig(false);
              Sound.play('photo', 0.5);
            }}
          >
            {asSent ? 'On old paper' : 'Original photo'}
          </button>
        )}
        <button type="button" data-close className="desk-btn light" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
