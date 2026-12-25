import { useEffect, useState } from 'react';
import { Delete, Lock, Unlock } from 'lucide-react';
import { Button } from '../../components/Button';
import { playLatchFail, playLatchOpen, playTypewriterClack } from '../../domain/foley';

const KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'] as const;

interface TypewriterWordLockProps {
  hint: string;
  initialRetryAfterSeconds?: number;
  onAttemptUnlock: (word: string) => Promise<{ ok: boolean; error?: string; retryAfterSeconds?: number }>;
}

/**
 * Assemble with Care–inspired brass typewriter key rack that stamps a secret
 * word onto an engraved brass clasp bar.
 */
export function TypewriterWordLock({
  hint,
  initialRetryAfterSeconds = 0,
  onAttemptUnlock,
}: TypewriterWordLockProps) {
  const [word, setWord] = useState('');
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

  function pressLetter(ch: string) {
    if (unlocked || checking || word.length >= 10) return;
    playTypewriterClack();
    setFeedback(null);
    setWord((w) => w + ch);
  }

  function backspace() {
    if (unlocked || checking || word.length === 0) return;
    playTypewriterClack();
    setWord((w) => w.slice(0, -1));
  }

  async function pullReturnLever() {
    if (unlocked || checking || cooldown > 0 || word.length < 3) return;
    setChecking(true);
    setFeedback(null);
    try {
      const result = await onAttemptUnlock(word);
      if (result.ok) {
        playLatchOpen();
        setUnlocked(true);
      } else {
        playLatchFail();
        setWobble(true);
        window.setTimeout(() => setWobble(false), 320);
        if (result.retryAfterSeconds && result.retryAfterSeconds > 0) {
          setCooldown(result.retryAfterSeconds);
          setFeedback(`Clasp resting — try again in ${result.retryAfterSeconds}s.`);
        } else {
          setFeedback('Not quite that word — try another guess.');
        }
      }
    } finally {
      setChecking(false);
    }
  }

  return (
    <div
      className={`walnut-tray mx-auto w-full max-w-lg rounded-[14px] p-4 sm:p-6 text-[#fbf3e2] ${
        wobble ? 'animate-desk-shake' : ''
      }`}
    >
      <div className="baize-mat rounded-[10px] p-4 sm:p-5 space-y-4">
        <div className="text-center space-y-1.5">
          <p className="font-mono-meta text-[11px] uppercase tracking-[0.2em] text-[#e5c378]">
            Typewriter Word Clasp
          </p>
          <h2 className="text-xl font-medium text-[#fbf3e2]">
            {unlocked ? 'Clasp released' : 'Stamp the secret word'}
          </h2>
          {hint && (
            <p className="mx-auto max-w-xs rounded-[6px] border border-[#c89a3f]/45 bg-[#0e261d]/70 px-3 py-1.5 text-xs italic text-[#f3e5c8]">
              Clue: “{hint}”
            </p>
          )}
        </div>

        {/* Engraved paper strip readout */}
        <div className="paper-surface flex min-h-[54px] items-center justify-center rounded-[6px] px-4 py-2">
          <span className="font-mono-meta text-2xl font-bold tracking-[0.28em] text-[#1c1b18] uppercase">
            {word || <span className="opacity-35 tracking-normal text-sm font-normal">Tap keys below…</span>}
          </span>
        </div>

        {/* Round brass-rimmed typewriter keys */}
        <div className="space-y-1.5 select-none">
          {KEY_ROWS.map((row) => (
            <div key={row} className="flex justify-center gap-1 sm:gap-1.5">
              {row.split('').map((ch) => (
                <button
                  key={ch}
                  type="button"
                  disabled={unlocked || checking}
                  onClick={() => pressLetter(ch)}
                  className="flex h-9 w-8 sm:h-10 sm:w-9 items-center justify-center rounded-full border-2 border-[#c89a3f] bg-[#1b1917] font-mono-meta text-xs sm:text-sm font-bold text-[#fbf3e2] shadow-[0_3px_0_#0a0908] hover:bg-[#2c2723] active:translate-y-[2px] active:shadow-none transition cursor-pointer disabled:opacity-45"
                >
                  {ch}
                </button>
              ))}
            </div>
          ))}
        </div>

        {feedback && (
          <p role="status" className="text-center text-xs font-mono-meta text-[#f0b95a]">
            {feedback}
          </p>
        )}

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="md"
            aria-label="Delete last letter"
            disabled={unlocked || word.length === 0}
            onClick={backspace}
          >
            <Delete className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            size="md"
            className="flex-1"
            disabled={unlocked || checking || cooldown > 0 || word.length < 3}
            onClick={() => void pullReturnLever()}
          >
            {unlocked ? <Unlock className="h-4 w-4" aria-hidden="true" /> : <Lock className="h-4 w-4" aria-hidden="true" />}
            <span>
              {unlocked
                ? 'Unlocked!'
                : cooldown > 0
                  ? `Wait ${cooldown}s`
                  : checking
                    ? 'Checking…'
                    : 'Pull return lever'}
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}
