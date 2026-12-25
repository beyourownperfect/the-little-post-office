import { useEffect, useRef, useState } from 'react';
import { Feather } from 'lucide-react';
import { SEAL_THEMES, type SealThemeId } from '../../domain/envelope';

interface HoldToSealButtonProps {
  sealTheme: SealThemeId;
  disabled?: boolean;
  onSealed: () => void;
  durationMs?: number;
}

const RING_RADIUS = 44;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * Physical press-and-hold wax stamp (~1.2s) with a brass ring fill.
 * Supports pointer hold, plus accessible keyboard/reduced-motion activation.
 */
export function HoldToSealButton({
  sealTheme,
  disabled = false,
  onSealed,
  durationMs = 1200,
}: HoldToSealButtonProps) {
  const seal = SEAL_THEMES[sealTheme];
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [sealed, setSealed] = useState(false);

  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  function cancelHold() {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHolding(false);
    if (!sealed) setProgress(0);
  }

  function startHold() {
    if (disabled || sealed) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      setProgress(1);
      setSealed(true);
      onSealed();
      return;
    }
    setHolding(true);
    startRef.current = performance.now();

    const tick = (now: number) => {
      const ratio = Math.min(1, (now - startRef.current) / durationMs);
      setProgress(ratio);
      if (ratio >= 1) {
        rafRef.current = null;
        setHolding(false);
        setSealed(true);
        onSealed();
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }

  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progress);

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="relative flex h-28 w-28 items-center justify-center">
        <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
          <circle
            cx="50"
            cy="50"
            r={RING_RADIUS}
            fill="none"
            stroke="rgba(200,154,63,0.28)"
            strokeWidth="4"
          />
          <circle
            cx="50"
            cy="50"
            r={RING_RADIUS}
            fill="none"
            stroke="#f0b95a"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={strokeDashoffset}
          />
        </svg>

        <button
          type="button"
          disabled={disabled || sealed}
          aria-label="Hold to seal envelope"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture?.(e.pointerId);
            startHold();
          }}
          onPointerUp={cancelHold}
          onPointerCancel={cancelHold}
          onPointerLeave={cancelHold}
          onKeyDown={(e) => {
            if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
              e.preventDefault();
              startHold();
            }
          }}
          onKeyUp={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              cancelHold();
            }
          }}
          style={{
            background: `radial-gradient(circle at 32% 28%, ${seal.highlightHex} 0%, ${seal.waxHex} 52%, ${seal.rimHex} 100%)`,
            borderColor: seal.rimHex,
            transform: holding ? 'scale(0.92)' : sealed ? 'scale(0.96)' : 'scale(1)',
          }}
          className="flex h-20 w-20 items-center justify-center rounded-full border-2 shadow-[0_10px_22px_rgba(0,0,0,0.4),inset_0_2px_5px_rgba(255,255,255,0.25),inset_0_-3px_6px_rgba(0,0,0,0.35)] transition-transform duration-150 select-none touch-none cursor-pointer disabled:opacity-75"
        >
          <Feather className="h-7 w-7" style={{ color: seal.emblemHex }} aria-hidden="true" />
        </button>
      </div>

      <p className="font-mono-meta text-xs text-[#e5c378]" aria-live="polite">
        {sealed
          ? 'Sealed.'
          : holding
            ? 'Keep holding…'
            : 'Hold to seal'}
      </p>
      {!sealed && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setProgress(1);
            setSealed(true);
            onSealed();
          }}
          className="text-[11px] text-[#cfcfc1]/80 underline underline-offset-2 hover:text-[#fbf3e2] cursor-pointer"
        >
          Tap instead to seal
        </button>
      )}
    </div>
  );
}
