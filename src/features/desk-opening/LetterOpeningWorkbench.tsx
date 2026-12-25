import { useRef, useState } from 'react';
import { Feather, Scissors, Sparkles } from 'lucide-react';
import { Button } from '../../components/Button';
import { KeepsakeEmblem } from '../../components/KeepsakeEmblem';
import {
  ENVELOPE_THEMES,
  KEEPSAKES,
  SEAL_THEMES,
  STAMP_THEMES,
  type EnvelopeConfig,
} from '../../domain/envelope';
import {
  playCeramicSnap,
  playPaperSlice,
  playPaperSlide,
  playSoftChime,
  playWaxCrack,
} from '../../domain/foley';

type BenchStep = 'sealed' | 'slit' | 'keepsake' | 'pull' | 'done';

interface LetterOpeningWorkbenchProps {
  envelope: EnvelopeConfig;
  messageNote?: string | null;
  reducedMotion: boolean;
  onComplete: () => void;
}

/**
 * Assemble with Care tabletop opening workbench with a walnut tool tray:
 *   1. Brass letter opener / wax seal break
 *   2. Tweezers lift tucked winter/botanical keepsake into the tray
 *   3. Drag upward (or tap) to pull the folded letter out into the Reader
 */
export function LetterOpeningWorkbench({
  envelope,
  messageNote,
  reducedMotion,
  onComplete,
}: LetterOpeningWorkbenchProps) {
  const [step, setStep] = useState<BenchStep>('sealed');
  const [shake, setShake] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const dragStartRef = useRef<number | null>(null);

  const theme = ENVELOPE_THEMES[envelope.envelopeTheme];
  const seal = SEAL_THEMES[envelope.sealTheme];
  const stamp = STAMP_THEMES[envelope.stampTheme];
  const hasKeepsake = envelope.keepsake !== 'none';
  const keepsakeMeta = KEEPSAKES[envelope.keepsake];

  function triggerShake() {
    if (reducedMotion) return;
    setShake(true);
    window.setTimeout(() => setShake(false), 260);
  }

  function handleSlitEnvelope() {
    if (step !== 'sealed') return;
    playWaxCrack();
    triggerShake();
    if (reducedMotion) {
      onComplete();
      return;
    }
    window.setTimeout(() => {
      playPaperSlice();
      setStep(hasKeepsake ? 'keepsake' : 'pull');
    }, 220);
  }

  function handleLiftKeepsake() {
    if (step !== 'keepsake') return;
    playCeramicSnap();
    playSoftChime();
    setStep('pull');
  }

  function handleFinishPull() {
    if (step !== 'pull') return;
    playPaperSlide();
    setStep('done');
    window.setTimeout(onComplete, reducedMotion ? 80 : 480);
  }

  return (
    <div className="mx-auto max-w-2xl py-4 sm:py-8 space-y-5">
      <div className="text-center space-y-1">
        <p className="font-mono-meta text-xs uppercase tracking-[0.18em] text-[#e5c378]">
          {step === 'sealed'
            ? 'Step 1 · Break seal & slit seam'
            : step === 'keepsake'
              ? `Step 2 · Lift out the ${keepsakeMeta.label}`
              : 'Step 3 · Pull out your letter'}
        </p>
        <h1 className="text-2xl sm:text-3xl font-medium text-[#fbf3e2]">
          {envelope.recipientDisplayName
            ? `For ${envelope.recipientDisplayName}`
            : 'A handwritten letter awaits'}
        </h1>
        {(envelope.eventTag || (step === 'keepsake' && envelope.keepsakeNote)) && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {envelope.eventTag && (
              <span className="rounded-[4px] border border-[#c89a3f]/65 bg-[#0e261d]/75 px-2.5 py-0.5 font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#f0b95a]">
                {envelope.eventTag}
              </span>
            )}
            {step === 'keepsake' && envelope.keepsakeNote && (
              <span className="text-xs italic text-[#e5d9c3]">“{envelope.keepsakeNote}”</span>
            )}
          </div>
        )}
      </div>

      {/* Walnut Workbench + Side Tool Tray */}
      <div
        className={`walnut-tray rounded-[16px] p-3 sm:p-5 grid gap-3 sm:gap-4 sm:grid-cols-[120px_minmax(0,1fr)] ${
          shake ? 'animate-desk-shake' : ''
        }`}
      >
        {/* Wooden Tool Tray */}
        <aside
          aria-label="Opening tools"
          className="flex sm:flex-col items-center justify-around sm:justify-start gap-3 rounded-[10px] border border-[#8c5c36] bg-[#3d2415]/80 p-3 shadow-inner"
        >
          <button
            type="button"
            disabled={step !== 'sealed'}
            onClick={handleSlitEnvelope}
            className={`flex flex-col items-center gap-1 rounded-[8px] border px-2.5 py-2 text-[11px] font-mono-meta transition cursor-pointer ${
              step === 'sealed'
                ? 'border-[#f0b95a] bg-[#5a3720] text-[#fbf3e2] shadow-md hover:bg-[#6e4528]'
                : 'border-[#7c4f30]/40 bg-transparent text-[#c8b9a6]/45 cursor-default'
            }`}
          >
            <Scissors className="h-5 w-5 text-[#f0b95a]" aria-hidden="true" />
            <span>Opener</span>
          </button>

          {hasKeepsake && (
            <button
              type="button"
              disabled={step !== 'keepsake'}
              onClick={handleLiftKeepsake}
              className={`flex flex-col items-center gap-1 rounded-[8px] border px-2.5 py-2 text-[11px] font-mono-meta transition cursor-pointer ${
                step === 'keepsake'
                  ? 'border-[#f0b95a] bg-[#5a3720] text-[#fbf3e2] shadow-md hover:bg-[#6e4528]'
                  : 'border-[#7c4f30]/40 bg-transparent text-[#c8b9a6]/55 cursor-default'
              }`}
            >
              {step === 'pull' || step === 'done' ? (
                <KeepsakeEmblem id={envelope.keepsake} size={34} />
              ) : (
                <Sparkles className="h-5 w-5 text-[#f0b95a]" aria-hidden="true" />
              )}
              <span>{step === 'pull' || step === 'done' ? 'Kept' : 'Tweezers'}</span>
            </button>
          )}
        </aside>

        {/* Evergreen Baize Mat */}
        <div
          className="baize-mat relative flex min-h-[300px] sm:min-h-[330px] flex-col items-center justify-center rounded-[10px] p-4 sm:p-6 overflow-hidden"
          style={{ perspective: '1000px' }}
        >
          {/* Rising letter sheet during pull stage */}
          <div
            onPointerDown={(e) => {
              if (step !== 'pull') return;
              dragStartRef.current = e.clientY;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (dragStartRef.current === null || step !== 'pull') return;
              const delta = Math.min(0, e.clientY - dragStartRef.current);
              setDragOffset(Math.max(-90, delta));
            }}
            onPointerUp={(e) => {
              if (dragStartRef.current === null) return;
              const delta = e.clientY - dragStartRef.current;
              dragStartRef.current = null;
              if (delta < -28) {
                handleFinishPull();
              } else {
                setDragOffset(0);
              }
            }}
            className={`paper-surface absolute left-1/2 w-[82%] max-w-[330px] -translate-x-1/2 rounded-[6px] p-4 text-center transition-all duration-300 ${
              step === 'pull' || step === 'done'
                ? 'opacity-100 cursor-grab active:cursor-grabbing z-30'
                : 'opacity-0 pointer-events-none z-10'
            }`}
            style={{
              top: step === 'done' ? '8px' : `${36 + dragOffset * 0.55}px`,
              touchAction: 'none',
            }}
          >
            <div className="brass-filigree-frame p-3 space-y-2">
              <p className="font-mono-meta text-[11px] uppercase tracking-widest text-[#961e26]">
                ↑ Drag up or tap to unfold
              </p>
              <div className="space-y-1.5 opacity-35" aria-hidden="true">
                <div className="h-2 w-2/3 rounded-full bg-[#5c4e3c]" />
                <div className="h-2 w-full rounded-full bg-[#5c4e3c]" />
                <div className="h-2 w-4/5 rounded-full bg-[#5c4e3c]" />
              </div>
            </div>
          </div>

          {/* Keepsake sitting visibly inside opened envelope mouth */}
          {step === 'keepsake' && hasKeepsake && (
            <button
              type="button"
              onClick={handleLiftKeepsake}
              aria-label={`Lift out tucked ${keepsakeMeta.label}`}
              className="relative z-40 mb-[-18px] flex flex-col items-center gap-1 rounded-full bg-[#fbf3e2]/95 border border-[#c89a3f] p-2.5 shadow-xl hover:-translate-y-2 transition cursor-pointer"
            >
              <KeepsakeEmblem id={envelope.keepsake} size={46} />
              <span className="font-mono-meta text-[10px] text-[#78532c]">
                Lift {keepsakeMeta.label}
              </span>
            </button>
          )}

          {/* Envelope Body */}
          <div
            className={`relative z-20 h-[215px] w-full max-w-[380px] rounded-[10px] shadow-[0_18px_36px_rgba(4,12,8,0.45)] transition-all duration-500 ${
              step === 'done' ? 'translate-y-12 opacity-25 scale-95' : ''
            }`}
            style={{
              backgroundColor: theme.bgHex,
              border: `1.5px solid ${theme.paperEdgeHex}`,
            }}
          >
            {theme.hasAirmailStripe && (
              <div className="airmail-stripe w-full rounded-t-[9px]" aria-hidden="true" />
            )}

            <div
              className="absolute right-3.5 top-3.5 z-10 flex h-12 w-10 flex-col items-center justify-center rounded-[2px] border-2 border-dashed font-mono-meta text-[10px] font-bold"
              style={{
                backgroundColor: stamp.bgHex,
                borderColor: stamp.borderHex,
                color: stamp.inkHex,
              }}
              aria-hidden="true"
            >
              <Feather className="h-3.5 w-3.5" />
              <span>{stamp.valueText}</span>
            </div>

            {/* Animated 3D Flap */}
            <div
              className="absolute inset-x-0 top-0 h-[120px] origin-top transition-transform duration-500"
              style={{
                transformStyle: 'preserve-3d',
                transform: step === 'sealed' ? 'rotateX(0deg)' : 'rotateX(165deg)',
                zIndex: step === 'sealed' ? 25 : 5,
              }}
              aria-hidden="true"
            >
              <svg viewBox="0 0 380 120" preserveAspectRatio="none" className="h-full w-full">
                <polygon
                  points="0,0 380,0 190,116"
                  fill={theme.bgHex}
                  stroke={theme.flapLineHex}
                  strokeWidth="2"
                />
              </svg>
            </div>

            {/* Wax Seal button */}
            {step === 'sealed' && (
              <button
                type="button"
                onClick={handleSlitEnvelope}
                aria-label="Break wax seal and slit envelope"
                className="absolute left-1/2 top-[108px] z-30 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full shadow-lg hover:scale-105 active:scale-95 transition cursor-pointer"
                style={{
                  background: `radial-gradient(circle at 32% 28%, ${seal.highlightHex} 0%, ${seal.waxHex} 52%, ${seal.rimHex} 100%)`,
                  border: `2px solid ${seal.rimHex}`,
                  boxShadow:
                    '0 8px 18px rgba(0,0,0,0.34), inset 0 2px 5px rgba(255,255,255,0.28), inset 0 -3px 6px rgba(0,0,0,0.35)',
                }}
              >
                <Feather className="h-6 w-6" style={{ color: seal.emblemHex }} aria-hidden="true" />
              </button>
            )}

            <div className="absolute inset-x-0 bottom-5 px-5 text-center">
              <p className="font-serif-display text-xl font-medium" style={{ color: theme.textHex }}>
                {envelope.recipientDisplayName || 'Someone Dear'}
              </p>
              {messageNote && (
                <p className="mt-0.5 text-xs italic truncate" style={{ color: theme.mutedTextHex }}>
                  “{messageNote}”
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Primary accessible action fallback */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {step === 'sealed' && (
          <Button size="lg" onClick={handleSlitEnvelope}>
            <Scissors className="h-4 w-4" aria-hidden="true" />
            <span>Break seal &amp; slit envelope</span>
          </Button>
        )}
        {step === 'keepsake' && (
          <Button size="lg" onClick={handleLiftKeepsake}>
            <span>Lift out {keepsakeMeta.label}</span>
          </Button>
        )}
        {step === 'pull' && (
          <Button size="lg" onClick={handleFinishPull}>
            <span>Unfold letter</span>
          </Button>
        )}
        <Button variant="ghost" size="sm" className="!text-[#e5c378] hover:!bg-[#1d4737]" onClick={onComplete}>
          Skip to letter
        </Button>
      </div>
    </div>
  );
}
