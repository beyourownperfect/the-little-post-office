import type { KeepsakeId } from '../domain/envelope';

interface KeepsakeEmblemProps {
  id: KeepsakeId;
  size?: number;
  className?: string;
}

/**
 * Hand-crafted inline SVG botanical keepsake illustrations inspired by
 * Assemble with Care's clean gouache/vector craft.
 */
export function KeepsakeEmblem({ id, size = 48, className = '' }: KeepsakeEmblemProps) {
  if (id === 'none') return null;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {id === 'dried_orange' && (
        <g>
          <circle cx="32" cy="32" r="24" fill="#A64B18" stroke="#6E2E0C" strokeWidth="2.5" />
          <circle cx="32" cy="32" r="19" fill="#E38A35" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <path
              key={deg}
              d="M32 32 L32 14"
              stroke="#FBF3E2"
              strokeWidth="2.2"
              strokeLinecap="round"
              transform={`rotate(${deg} 32 32)`}
            />
          ))}
          <circle cx="32" cy="32" r="4" fill="#FBF3E2" />
        </g>
      )}
      {id === 'pine_sprig' && (
        <g strokeLinecap="round">
          <path d="M16 50 Q30 34 48 14" stroke="#5A3720" strokeWidth="3" />
          {[
            [24, 42, 14, 34], [24, 42, 32, 48],
            [30, 35, 18, 26], [30, 35, 42, 39],
            [36, 28, 24, 18], [36, 28, 48, 32],
            [42, 21, 32, 11], [42, 21, 52, 22],
          ].map(([x1, y1, x2, y2], idx) => (
            <line
              key={idx}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={idx % 2 === 0 ? '#2D5D48' : '#4E755B'}
              strokeWidth="3.2"
            />
          ))}
          <circle cx="28" cy="37" r="3" fill="#961E26" />
          <circle cx="33" cy="39" r="2.5" fill="#B52D35" />
        </g>
      )}
      {id === 'pressed_marigold' && (
        <g>
          {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((deg) => (
            <ellipse
              key={deg}
              cx="32"
              cy="17"
              rx="6.5"
              ry="11"
              fill={deg % 72 === 0 ? '#E09520' : '#F2B83B'}
              stroke="#9E5E10"
              strokeWidth="1"
              transform={`rotate(${deg} 32 32)`}
            />
          ))}
          <circle cx="32" cy="32" r="9" fill="#B85D19" />
          <circle cx="32" cy="32" r="4.5" fill="#F6C85A" />
        </g>
      )}
      {id === 'pressed_rose' && (
        <g>
          <path d="M32 36 Q32 50 28 56" stroke="#3C6E52" strokeWidth="3" strokeLinecap="round" />
          <path d="M31 46 Q21 44 19 38 Q26 39 31 46Z" fill="#4E755B" />
          <circle cx="32" cy="26" r="15" fill="#8E1B22" />
          <circle cx="30" cy="25" r="11" fill="#B52D35" />
          <path d="M26 24 C26 18 38 18 38 25 C38 30 28 31 28 26 C28 22 34 22 34 26" stroke="#F6D4D6" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
      {id === 'lavender_sprig' && (
        <g strokeLinecap="round">
          <path d="M32 56 L32 16" stroke="#4E755B" strokeWidth="2.8" />
          {[16, 22, 28, 34].map((y, i) => (
            <g key={y}>
              <ellipse cx={i % 2 === 0 ? 27 : 26} cy={y} rx="4" ry="2.8" fill="#7A639E" transform={`rotate(-20 27 ${y})`} />
              <ellipse cx={i % 2 === 0 ? 37 : 38} cy={y} rx="4" ry="2.8" fill="#957BB8" transform={`rotate(20 37 ${y})`} />
            </g>
          ))}
          <ellipse cx="32" cy="11" rx="3.2" ry="5" fill="#957BB8" />
        </g>
      )}
      {id === 'ps_slip' && (
        <g>
          <rect x="10" y="16" width="44" height="32" rx="3" fill="#FBF3E2" stroke="#C89A3F" strokeWidth="2" transform="rotate(-5 32 32)" />
          <path d="M18 28 L44 26 M19 35 L40 33" stroke="#78532C" strokeWidth="2" strokeLinecap="round" />
          <circle cx="44" cy="40" r="4" fill="#961E26" />
        </g>
      )}
    </svg>
  );
}
