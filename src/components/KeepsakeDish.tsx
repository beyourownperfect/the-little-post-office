import { SEAL_THEMES, type KeepsakeId, type SealThemeId } from '../domain/envelope';
import { KeepsakeEmblem } from './KeepsakeEmblem';

interface KeepsakeDishProps {
  keepsakes: KeepsakeId[];
  seals: SealThemeId[];
}

/**
 * Quiet environmental dish resting beside a letter drawer.
 * Displays real botanicals & wax colors from the user's actual letters —
 * empty when new, lived-in after a few letters. Zero text, zero counters.
 */
export function KeepsakeDish({ keepsakes, seals }: KeepsakeDishProps) {
  const uniqueKeepsakes = Array.from(new Set(keepsakes.filter((k) => k !== 'none'))).slice(0, 4);
  const uniqueSeals = Array.from(new Set(seals)).slice(0, 5);

  if (uniqueKeepsakes.length === 0 && uniqueSeals.length === 0) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="inline-flex items-center gap-2 rounded-full border border-[#c89a3f]/45 bg-[#0e261d]/75 px-3 py-1.5 shadow-inner"
    >
      <div className="flex items-center -space-x-1.5">
        {uniqueKeepsakes.map((ks) => (
          <KeepsakeEmblem key={ks} id={ks} size={22} />
        ))}
      </div>
      {uniqueKeepsakes.length > 0 && uniqueSeals.length > 0 && (
        <span className="h-3.5 w-px bg-[#c89a3f]/35" />
      )}
      <div className="flex items-center gap-1">
        {uniqueSeals.map((sealId) => {
          const s = SEAL_THEMES[sealId];
          return (
            <span
              key={sealId}
              className="h-3 w-3 rounded-full border shadow-sm"
              style={{ backgroundColor: s.waxHex, borderColor: s.rimHex }}
            />
          );
        })}
      </div>
    </div>
  );
}
