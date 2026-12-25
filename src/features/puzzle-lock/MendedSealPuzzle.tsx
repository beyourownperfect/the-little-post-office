import { useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { playCeramicSnap, playLatchOpen } from '../../domain/foley';

interface MendedSealPuzzleProps {
  hint?: string;
  onComplete: () => void;
}

const PIECES = [
  { id: 0, label: 'Top Left', path: 'M60,60 L60,6 A54,54 0 0,0 13,33 Z' },
  { id: 1, label: 'Top Right', path: 'M60,60 L107,33 A54,54 0 0,0 60,6 Z' },
  { id: 2, label: 'Right', path: 'M60,60 L107,87 A54,54 0 0,0 107,33 Z' },
  { id: 3, label: 'Bottom Right', path: 'M60,60 L60,114 A54,54 0 0,0 107,87 Z' },
  { id: 4, label: 'Bottom Left', path: 'M60,60 L13,87 A54,54 0 0,0 60,114 Z' },
  { id: 5, label: 'Left', path: 'M60,60 L13,33 A54,54 0 0,0 13,87 Z' },
] as const;

/**
 * Assemble with Care–inspired 6-piece ceramic/wax seal mending puzzle.
 * Tap each numbered/shaped shard in the walnut tray to magnetically snap it back
 * into the medallion frame.
 */
export function MendedSealPuzzle({ hint, onComplete }: MendedSealPuzzleProps) {
  const [placed, setPlaced] = useState<number[]>([]);
  const [trayOrder] = useState<number[]>([3, 0, 5, 2, 4, 1]);
  const done = placed.length === PIECES.length;

  function placePiece(id: number) {
    if (placed.includes(id)) return;
    playCeramicSnap();
    const next = [...placed, id];
    setPlaced(next);
    if (next.length === PIECES.length) {
      playLatchOpen();
      window.setTimeout(onComplete, 650);
    }
  }

  return (
    <div className="walnut-tray mx-auto w-full max-w-md rounded-[14px] p-5 text-[#fbf3e2]">
      <div className="baize-mat rounded-[10px] p-5 space-y-5 text-center">
        <div className="space-y-1">
          <p className="font-mono-meta text-[11px] uppercase tracking-[0.2em] text-[#e5c378]">
            Mended Seal Medallion
          </p>
          <h2 className="text-xl font-medium text-[#fbf3e2]">
            {done ? 'Seal mended!' : 'Piece the wax seal back together'}
          </h2>
          {hint && <p className="text-xs italic text-[#f3e5c8]">“{hint}”</p>}
        </div>

        {/* Medallion recess on baize mat */}
        <div className="mx-auto flex h-36 w-36 items-center justify-center rounded-full border-2 border-dashed border-[#c89a3f]/65 bg-[#0e261d]/65 shadow-inner">
          <svg viewBox="0 0 120 120" className="h-32 w-32" aria-label={`Wax seal puzzle: ${placed.length} of 6 pieces placed`}>
            {PIECES.map((p) => {
              const isIn = placed.includes(p.id);
              return (
                <path
                  key={p.id}
                  d={p.path}
                  fill={isIn ? (done ? '#c89a3f' : '#961e26') : 'rgba(200,154,63,0.08)'}
                  stroke={isIn ? '#5e0e13' : 'rgba(200,154,63,0.35)'}
                  strokeWidth={isIn ? '2' : '1'}
                  className="transition-all duration-300"
                />
              );
            })}
            {done && (
              <circle cx="60" cy="60" r="14" fill="#fbf3e2" stroke="#5e0e13" strokeWidth="2" />
            )}
          </svg>
        </div>

        {/* Tray of loose fragments */}
        {!done ? (
          <div className="grid grid-cols-3 gap-2 pt-1">
            {trayOrder.map((id) => {
              const piece = PIECES[id]!;
              const isIn = placed.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  disabled={isIn}
                  aria-label={`Place ${piece.label} seal piece`}
                  onClick={() => placePiece(id)}
                  className={`flex h-16 flex-col items-center justify-center rounded-[8px] border transition cursor-pointer ${
                    isIn
                      ? 'border-[#c89a3f]/20 bg-[#0e261d]/30 opacity-35 cursor-default'
                      : 'border-[#c89a3f]/70 bg-[#2b1a10] hover:bg-[#3d2517] active:scale-95'
                  }`}
                >
                  {isIn ? (
                    <Check className="h-4 w-4 text-[#e5c378]" aria-hidden="true" />
                  ) : (
                    <svg viewBox="0 0 120 120" className="h-10 w-10" aria-hidden="true">
                      <path d={piece.path} fill="#961e26" stroke="#f0b95a" strokeWidth="3" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 font-mono-meta text-xs text-[#f0b95a]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Opening your envelope…</span>
          </div>
        )}
      </div>
    </div>
  );
}
