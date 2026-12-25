import { useState } from 'react';
import { Feather, RotateCcw, Scissors } from 'lucide-react';
import { KeepsakeEmblem } from '../../components/KeepsakeEmblem';
import { playPaperSlice, playPaperSlide, playSoftChime, playWaxCrack } from '../../domain/foley';

type DemoStep = 'sealed' | 'slit' | 'open';

/**
 * Live interactive sample letter on the Home screen so any visitor can feel
 * the tactile wax crack, brass opener slice, foley sound, and fluttering dried
 * orange keepsake within 3 seconds — zero sign-in required.
 */
export function SampleParcelDemo() {
  const [step, setStep] = useState<DemoStep>('sealed');
  const [shake, setShake] = useState(false);

  function crackAndSlit() {
    if (step !== 'sealed') return;
    playWaxCrack();
    setShake(true);
    window.setTimeout(() => setShake(false), 260);
    window.setTimeout(() => {
      playPaperSlice();
      setStep('slit');
    }, 180);
  }

  function pullLetter() {
    if (step !== 'slit') return;
    playPaperSlide();
    playSoftChime();
    setStep('open');
  }

  function reset() {
    playPaperSlide();
    setStep('sealed');
  }

  return (
    <div
      className={`walnut-tray mx-auto mt-10 max-w-lg rounded-[14px] p-3.5 sm:p-4 text-left ${
        shake ? 'animate-desk-shake' : ''
      }`}
    >
      <div className="baize-mat relative overflow-hidden rounded-[10px] p-5 sm:p-6 min-h-[268px] flex flex-col justify-center">
        <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-[#c89a3f]/25">
          <span className="font-mono-meta text-[11px] uppercase tracking-[0.16em] text-[#e5c378]">
            {step === 'sealed'
              ? 'Try it · Tap the wax seal'
              : step === 'slit'
                ? 'Flap unsealed · Pull out letter'
                : 'Sample keepsake · Dried orange tucked inside'}
          </span>
          {step !== 'sealed' && (
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1 rounded-full border border-[#c89a3f]/45 bg-[#0e261d]/75 px-2.5 py-0.5 text-[11px] text-[#f5ebd4] hover:bg-[#194234] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Replay</span>
            </button>
          )}
        </div>

        {step === 'open' ? (
          <div className="relative paper-surface rounded-[8px] p-4 sm:p-5">
            <div className="brass-filigree-frame p-3.5 sm:p-4">
              <p className="font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[#1e3e6e]">
                Sample Note · Written 25 Dec
              </p>
              <p className="mt-2 font-serif-display italic text-base sm:text-lg leading-relaxed text-[#1c1b18]">
                “Some notes deserve more than a notification. Break a seal, lift out a dried orange slice, and keep someone’s real handwriting forever.”
              </p>
              <div className="mt-3 flex items-center justify-end gap-2.5">
                <p className="font-mono-meta text-xs text-[#5c4e3c]">
                  — The Little Post Office
                </p>
                <div
                  className="pointer-events-none shrink-0 animate-keepsake-flutter"
                  style={{ ['--kx' as string]: '0px', ['--ky' as string]: '0px', ['--kr' as string]: '12deg' }}
                >
                  <KeepsakeEmblem id="dried_orange" size={44} />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative mx-auto w-full max-w-sm">
            {/* Rising paper sheet preview once flap opens */}
            {step === 'slit' && (
              <button
                type="button"
                onClick={pullLetter}
                className="paper-surface mx-auto mb-[-10px] block w-[88%] rounded-t-[6px] px-3 pt-3 pb-5 text-center transition-transform hover:-translate-y-1.5 cursor-pointer relative z-10 min-h-[44px]"
              >
                <span className="font-mono-meta text-xs font-medium text-[#961e26]">
                  ↑ Tap to pull out handwritten card
                </span>
              </button>
            )}

            {/* Sample envelope */}
            <div className="paper-surface relative rounded-[10px] overflow-hidden z-20">
              <div className="airmail-stripe w-full" aria-hidden="true" />
              <div className="relative p-4 sm:p-5 min-h-[168px] flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[#1e3e6e]">
                      By Air Mail · Sample
                    </p>
                    <p className="mt-1 font-serif-display text-xl font-medium text-[#1c1b18]">
                      For Someone Dear
                    </p>
                  </div>
                  <div className="stamp-frame flex h-12 w-10 shrink-0 flex-col items-center justify-center rounded-[2px] font-mono-meta text-[10px] font-bold">
                    <Feather className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>₹5</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#d4b986]">
                  <span className="font-mono-meta text-[11px] text-[#5c4e3c]">DESK NO. 01</span>
                  {step === 'sealed' ? (
                    <button
                      type="button"
                      onClick={crackAndSlit}
                      aria-label="Break sample wax seal"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#961e26] border border-[#c89a3f]/65 px-4 text-xs font-medium text-[#fff7eb] shadow-md hover:bg-[#75151c] active:scale-95 transition cursor-pointer"
                    >
                      <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Break wax seal</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={pullLetter}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#c89a3f] px-4 text-xs font-semibold text-[#1c1408] shadow-sm hover:bg-[#d8ac54] transition cursor-pointer"
                    >
                      <span>Pull out letter ↑</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="airmail-stripe w-full" aria-hidden="true" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
