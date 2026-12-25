import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Lock, Unlock } from 'lucide-react';
import { Button } from '../../components/Button';
import { playDialTick, playLatchFail, playLatchOpen } from '../../domain/foley';

interface BrassDialLockProps {
  hint: string;
  initialRetryAfterSeconds?: number;
  onAttemptUnlock: (code: string) => Promise<{ ok: boolean; error?: string; retryAfterSeconds?: number }>;
}

/**
 * Assemble with Care–inspired 4-dial antique brass combination tumbler mounted
 * on a cranberry ribbon clasp. Supports tap, keyboard arrows, and tactile ratchet foley.
 */
export function BrassDialLock({
  hint,
  initialRetryAfterSeconds = 0,
  onAttemptUnlock,
}: BrassDialLockProps) {
  const [digits, setDigits] = useState<[number, number, number, number]>([0, 0, 0, 0]);
  const [checking, setChecking] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [wobble, setWobble] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(initialRetryAfterSeconds);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  function spinDial(index: number, delta: 1 | -1) {
    if (unlocked || checking) return;
    playDialTick();
    setFeedback(null);
    setDigits((prev) => {
      const next: [number, number, number, number] = [...prev] as [number, number, number, number];
      next[index] = (next[index]! + delta + 10) % 10;
      return next;
    });
  }

  async function pullLatch() {
    if (unlocked || checking || cooldown > 0) return;
    setChecking(true);
    setFeedback(null);
    try {
      const result = await onAttemptUnlock(digits.join(''));
      if (result.ok) {
        playLatchOpen();
        setUnlocked(true);
      } else {
        playLatchFail();
        setWobble(true);
        window.setTimeout(() => setWobble(false), 320);
        if (result.retryAfterSeconds && result.retryAfterSeconds > 0) {
          setCooldown(result.retryAfterSeconds);
          setFeedback(`Latch resting — try again in ${result.retryAfterSeconds}s.`);
        } else {
          setFeedback('The brass latch didn’t give. Try adjusting a dial.');
        }
      }
    } finally {
      setChecking(false);
    }
  }

  return (
    <div
      className={`walnut-tray mx-auto w-full max-w-md rounded-[14px] p-5 sm:p-6 text-[#fbf3e2] ${
        wobble ? 'animate-desk-shake' : ''
      }`}
    >
      <div className="baize-mat rounded-[10px] p-5 space-y-5">
        <div className="text-center space-y-1.5">
          <p className="font-mono-meta text-[11px] uppercase tracking-[0.2em] text-[#e5c378]">
            Brass Combination Clasp
          </p>
          <h2 className="text-xl font-medium text-[#fbf3e2]">
            {unlocked ? 'Clasp opened' : 'Align the four dials'}
          </h2>
          {hint && (
            <p className="mx-auto max-w-xs rounded-[6px] border border-[#c89a3f]/45 bg-[#0e261d]/70 px-3 py-1.5 text-xs italic text-[#f3e5c8]">
              Clue: “{hint}”
            </p>
          )}
        </div>

        {/* Cranberry ribbon holding the 4 brass tumbler wheels */}
        <div className="relative flex items-center justify-center gap-2.5 sm:gap-3 py-3">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-[-20px] top-1/2 h-8 -translate-y-1/2 bg-[#961e26] border-y border-[#c89a3f]/45 shadow-inner"
          />

          {digits.map((digit, i) => (
            <div
              key={i}
              className="relative z-10 flex flex-col items-center gap-1"
            >
              <button
                type="button"
                aria-label={`Increase dial ${i + 1}`}
                disabled={unlocked || checking}
                onClick={() => spinDial(i, 1)}
                className="flex h-9 w-12 items-center justify-center rounded-t-[6px] border border-[#7a5413] bg-[#b6842d] text-[#1c1408] hover:bg-[#d1a149] active:scale-95 transition cursor-pointer disabled:opacity-50"
              >
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              </button>

              <div
                role="spinbutton"
                tabIndex={0}
                aria-label={`Dial ${i + 1}`}
                aria-valuemin={0}
                aria-valuemax={9}
                aria-valuenow={digit}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    spinDial(i, 1);
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    spinDial(i, -1);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    void pullLatch();
                  }
                }}
                className="flex h-16 w-12 sm:h-20 sm:w-14 items-center justify-center rounded-[4px] border-2 border-[#7a5413] font-mono-meta text-3xl font-bold text-[#1c1408] shadow-[inset_0_4px_10px_rgba(255,244,210,0.45),inset_0_-6px_12px_rgba(60,38,8,0.5),0_8px_14px_rgba(0,0,0,0.35)]"
                style={{
                  background:
                    'linear-gradient(180deg, #b88830 0%, #f0cf7b 35%, #e3be68 62%, #9a6c1d 100%)',
                }}
              >
                {digit}
              </div>

              <button
                type="button"
                aria-label={`Decrease dial ${i + 1}`}
                disabled={unlocked || checking}
                onClick={() => spinDial(i, -1)}
                className="flex h-9 w-12 items-center justify-center rounded-b-[6px] border border-[#7a5413] bg-[#b6842d] text-[#1c1408] hover:bg-[#d1a149] active:scale-95 transition cursor-pointer disabled:opacity-50"
              >
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        {feedback && (
          <p role="status" className="text-center text-xs font-mono-meta text-[#f0b95a]">
            {feedback}
          </p>
        )}

        <Button
          size="lg"
          className="w-full"
          disabled={unlocked || checking || cooldown > 0}
          onClick={() => void pullLatch()}
        >
          {unlocked ? (
            <Unlock className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Lock className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {unlocked
              ? 'Opened!'
              : cooldown > 0
                ? `Wait ${cooldown}s`
                : checking
                  ? 'Checking latch…'
                  : 'Pull brass latch'}
          </span>
        </Button>
      </div>
    </div>
  );
}
