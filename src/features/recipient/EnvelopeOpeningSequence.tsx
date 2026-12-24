import { useEffect, useState } from 'react';
import { Feather } from 'lucide-react';
import { ENVELOPE_THEMES, SEAL_THEMES, STAMP_THEMES, type EnvelopeConfig } from '../../domain/envelope';
import { Button } from '../../components/Button';

type OpenStage = 'sealed' | 'cracking' | 'opening' | 'unfolding';

interface EnvelopeOpeningSequenceProps {
  envelope: EnvelopeConfig;
  messageNote?: string | null;
  reducedMotion: boolean;
  onComplete: () => void;
}

export function EnvelopeOpeningSequence({
  envelope,
  messageNote,
  reducedMotion,
  onComplete,
}: EnvelopeOpeningSequenceProps) {
  const [stage, setStage] = useState<OpenStage>('sealed');

  const theme = ENVELOPE_THEMES[envelope.envelopeTheme];
  const seal = SEAL_THEMES[envelope.sealTheme];
  const stamp = STAMP_THEMES[envelope.stampTheme];

  useEffect(() => {
    if (reducedMotion && stage === 'cracking') {
      const t = window.setTimeout(onComplete, 180);
      return () => window.clearTimeout(t);
    }
    if (stage === 'cracking') {
      const t = window.setTimeout(() => setStage('opening'), 450);
      return () => window.clearTimeout(t);
    }
    if (stage === 'opening') {
      const t = window.setTimeout(() => setStage('unfolding'), 650);
      return () => window.clearTimeout(t);
    }
    if (stage === 'unfolding') {
      const t = window.setTimeout(onComplete, 800);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [stage, reducedMotion, onComplete]);

  function startOpening() {
    if (stage !== 'sealed') return;
    setStage('cracking');
  }

  return (
    <div className="mx-auto max-w-lg py-6 sm:py-12 space-y-6 text-center">
      <div>
        <p className="font-mono-meta text-xs uppercase tracking-[0.18em] text-[#e5c378]">
          {stage === 'sealed' ? 'Break the wax seal' : stage === 'unfolding' ? 'Unfolding your letter…' : 'Opening envelope…'}
        </p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-medium text-[#fbf4e4]">
          {envelope.recipientDisplayName
            ? `For ${envelope.recipientDisplayName}`
            : 'A handwritten letter for you'}
        </h1>
      </div>

      {/* 3D animated envelope container */}
      <div
        className="relative mx-auto w-full max-w-md pt-16"
        style={{ perspective: '1000px' }}
      >
        {/* Sliding letter sheet rising out when opening/unfolding */}
        <div
          className="paper-surface mx-auto w-[88%] rounded-[6px] p-4 transition-all duration-700 ease-out"
          style={{
            position: 'absolute',
            left: '6%',
            top: stage === 'unfolding' ? '0px' : stage === 'opening' ? '34px' : '82px',
            height: '185px',
            opacity: stage === 'sealed' ? 0 : 1,
            transform: stage === 'unfolding' ? 'scale(1.03)' : 'scale(0.96)',
            zIndex: stage === 'unfolding' ? 30 : 10,
          }}
          aria-hidden="true"
        >
          <div className="brass-filigree-frame h-full p-3 flex flex-col justify-between">
            <div className="space-y-2 opacity-45">
              <div className="h-2 w-2/3 rounded-full bg-[#5c4e3c]" />
              <div className="h-2 w-full rounded-full bg-[#5c4e3c]" />
              <div className="h-2 w-5/6 rounded-full bg-[#5c4e3c]" />
              <div className="h-2 w-3/4 rounded-full bg-[#5c4e3c]" />
            </div>
            <p className="font-mono-meta text-[11px] text-[#8e1b22] text-right">
              {envelope.senderDisplayName ? `— ${envelope.senderDisplayName}` : 'With care'}
            </p>
          </div>
        </div>

        {/* Envelope Body */}
        <div
          className="relative h-[230px] sm:h-[250px] w-full rounded-[10px] shadow-[0_20px_42px_rgba(4,14,10,0.48)] overflow-visible"
          style={{
            backgroundColor: theme.bgHex,
            border: `1.5px solid ${theme.paperEdgeHex}`,
            zIndex: 20,
          }}
        >
          {theme.hasAirmailStripe && (
            <div className="airmail-stripe w-full rounded-t-[9px]" aria-hidden="true" />
          )}

          {/* Stamp badge */}
          <div
            className="absolute right-4 top-4 z-10 flex h-12 w-10 flex-col items-center justify-center rounded-[2px] border-2 border-dashed font-mono-meta text-[10px] font-bold"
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

          {/* Bottom fold shading */}
          <svg
            viewBox="0 0 400 220"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full rounded-[9px]"
            aria-hidden="true"
          >
            <polygon
              points="0,220 200,110 400,220"
              fill={theme.isDark ? 'rgba(255,244,218,0.06)' : 'rgba(120,83,44,0.08)'}
            />
            <path
              d="M0 220 L200 110 L400 220"
              fill="none"
              stroke={theme.flapLineHex}
              strokeWidth="1.5"
            />
          </svg>

          {/* Animated Top Triangular Flap */}
          <div
            className="absolute inset-x-0 top-0 h-[132px] origin-top transition-transform duration-600 ease-in-out"
            style={{
              transformStyle: 'preserve-3d',
              transform:
                stage === 'opening' || stage === 'unfolding'
                  ? 'rotateX(165deg)'
                  : 'rotateX(0deg)',
              zIndex: stage === 'opening' || stage === 'unfolding' ? 5 : 25,
            }}
            aria-hidden="true"
          >
            <svg viewBox="0 0 400 132" preserveAspectRatio="none" className="h-full w-full drop-shadow-sm">
              <polygon
                points="0,0 400,0 200,128"
                fill={theme.bgHex}
                stroke={theme.flapLineHex}
                strokeWidth="2"
              />
            </svg>
          </div>

          {/* Interactive Wax Seal button */}
          <button
            type="button"
            onClick={startOpening}
            disabled={stage !== 'sealed'}
            aria-label="Break wax seal and open letter"
            className={`absolute left-1/2 top-[112px] z-30 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full transition-all duration-300 cursor-pointer focus-visible:ring-4 focus-visible:ring-[#c49a48] ${
              stage === 'sealed'
                ? 'hover:scale-105 active:scale-95 animate-pulse'
                : 'scale-125 opacity-0 pointer-events-none'
            }`}
            style={{
              background: `radial-gradient(circle at 32% 28%, ${seal.highlightHex} 0%, ${seal.waxHex} 52%, ${seal.rimHex} 100%)`,
              border: `2px solid ${seal.rimHex}`,
              boxShadow:
                '0 8px 18px rgba(0,0,0,0.34), inset 0 2px 5px rgba(255,255,255,0.28), inset 0 -3px 6px rgba(0,0,0,0.35)',
            }}
          >
            <Feather className="h-6 w-6" style={{ color: seal.emblemHex }} aria-hidden="true" />
          </button>

          {/* Addressed note */}
          <div className="absolute inset-x-0 bottom-5 z-10 px-6 text-center">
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

      <div className="flex items-center justify-center gap-3 pt-2">
        {stage === 'sealed' && (
          <Button size="lg" onClick={startOpening}>
            Tap to break wax seal
          </Button>
        )}
        <Button variant="ghost" size="sm" className="!text-[#e5c378] hover:!bg-[#194234]" onClick={onComplete}>
          Skip animation
        </Button>
      </div>
    </div>
  );
}
