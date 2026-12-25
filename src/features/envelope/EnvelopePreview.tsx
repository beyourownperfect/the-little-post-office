import {
  Anchor,
  Bird,
  Compass,
  Crown,
  Feather,
  Heart,
  Leaf,
  Mountain,
  Star,
  Sun,
  TowerControl,
} from 'lucide-react';
import {
  ENVELOPE_THEMES,
  SEAL_THEMES,
  STAMP_THEMES,
  type EnvelopeConfig,
  type SealThemeId,
  type StampThemeId,
} from '../../domain/envelope';

function StampIcon({ id, className }: { id: StampThemeId; className?: string }) {
  switch (id) {
    case 'post_quill':
      return <Feather className={className} aria-hidden="true" />;
    case 'banyan_bird':
      return <Bird className={className} aria-hidden="true" />;
    case 'mountain_pass':
      return <Mountain className={className} aria-hidden="true" />;
    case 'sunburst_lotus':
      return <Sun className={className} aria-hidden="true" />;
    case 'lighthouse_post':
      return <TowerControl className={className} aria-hidden="true" />;
    case 'vintage_compass':
      return <Compass className={className} aria-hidden="true" />;
  }
}

function SealEmblem({ id, color }: { id: SealThemeId; color: string }) {
  const props = { className: 'h-4 w-4 sm:h-5 sm:w-5', style: { color }, 'aria-hidden': true as const };
  switch (id) {
    case 'oxblood_quill':
      return <Feather {...props} />;
    case 'emerald_leaf':
      return <Leaf {...props} />;
    case 'brass_crown':
      return <Crown {...props} />;
    case 'cobalt_anchor':
      return <Anchor {...props} />;
    case 'plum_heart':
      return <Heart {...props} />;
    case 'amber_star':
      return <Star {...props} />;
  }
}

function formatPostmarkDate(dateStr: string | null): string {
  if (!dateStr) return 'POSTED';
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return 'POSTED';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
    .format(d)
    .toUpperCase();
}

interface EnvelopePreviewProps {
  envelope: EnvelopeConfig;
  messageNote?: string | null;
  compact?: boolean;
}

export function EnvelopePreview({
  envelope,
  messageNote,
  compact = false,
}: EnvelopePreviewProps) {
  const theme = ENVELOPE_THEMES[envelope.envelopeTheme];
  const stamp = STAMP_THEMES[envelope.stampTheme];
  const seal = SEAL_THEMES[envelope.sealTheme];
  const postmark = formatPostmarkDate(envelope.displayDate);

  return (
    <div
      className="relative w-full overflow-hidden rounded-[10px] shadow-[0_18px_38px_rgba(4,14,10,0.42)] transition-colors duration-200"
      style={{
        backgroundColor: theme.bgHex,
        border: `1.5px solid ${theme.paperEdgeHex}`,
        color: theme.textHex,
      }}
      data-testid="envelope-preview"
    >
      {/* Top airmail / registered ribbon */}
      {theme.hasAirmailStripe && <div className="airmail-stripe w-full" aria-hidden="true" />}
      {theme.isRegistered && (
        <div
          className="h-1.5 w-full"
          style={{
            background: 'repeating-linear-gradient(90deg, #8e1b22 0 18px, #f3e7cc 18px 26px)',
          }}
          aria-hidden="true"
        />
      )}

      {/* Subtle envelope triangular flap & crease geometry */}
      <div className={`relative ${compact ? 'p-4' : 'p-5 sm:p-7'}`}>
        <svg
          viewBox="0 0 600 220"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 top-0 h-[56%] w-full opacity-55"
          aria-hidden="true"
        >
          <polygon
            points="0,0 600,0 300,195"
            fill={theme.isDark ? 'rgba(255,244,218,0.06)' : 'rgba(120,83,44,0.065)'}
          />
          <path
            d="M0 0 L300 195 L600 0"
            fill="none"
            stroke={theme.flapLineHex}
            strokeWidth="2"
          />
        </svg>

        {/* Inner antique brass filigree border */}
        <div
          className={`relative z-10 brass-filigree-frame ${compact ? 'p-3.5 min-h-[170px]' : 'p-4 sm:p-6 min-h-[225px] sm:min-h-[260px]'} flex flex-col justify-between`}
          style={{ borderColor: theme.isDark ? 'rgba(196,154,72,0.68)' : 'rgba(192,146,62,0.68)' }}
        >
          {/* Top row: Postal header + Stamp & Postmark */}
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              {theme.isRegistered ? (
                <div className="inline-flex items-center gap-1.5 border border-[#8e1b22] bg-[#fffaf0] px-2 py-0.5 text-[11px] font-mono-meta font-bold tracking-widest text-[#8e1b22]">
                  <span>R</span>
                  <span className="border-l border-[#8e1b22] pl-1.5">REGISTERED</span>
                </div>
              ) : (
                <p
                  className="font-mono-meta text-[11px] uppercase tracking-[0.16em]"
                  style={{ color: theme.isDark ? '#e4c173' : '#1b4b84' }}
                >
                  {theme.hasAirmailStripe ? 'Par Avion · Air Mail' : 'Private Post'}
                </p>
              )}

              {envelope.senderDisplayName && (
                <p
                  className="text-xs font-mono-meta"
                  style={{ color: theme.mutedTextHex }}
                >
                  FROM: {envelope.senderDisplayName}
                </p>
              )}
              {envelope.eventTag && (
                <span
                  className="inline-block rounded-[3px] border px-1.5 py-0.5 font-mono-meta text-[9px] uppercase tracking-[0.12em]"
                  style={{
                    borderColor: theme.isDark ? 'rgba(229,195,120,0.65)' : 'rgba(150,30,38,0.55)',
                    color: theme.isDark ? '#e5c378' : '#961e26',
                    backgroundColor: theme.isDark ? 'rgba(14,38,29,0.45)' : 'rgba(255,250,240,0.85)',
                  }}
                >
                  {envelope.eventTag}
                </span>
              )}
            </div>

            {/* Stamp + circular postmark cancellation */}
            <div className="relative flex items-start shrink-0">
              {!compact && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none mr-[-18px] mt-3 flex h-12 w-12 -rotate-12 flex-col items-center justify-center rounded-full border border-dashed text-center font-mono-meta text-[7px] font-bold leading-tight opacity-55"
                  style={{
                    borderColor: theme.isDark ? '#e5c378' : '#2b231d',
                    color: theme.isDark ? '#e5c378' : '#2b231d',
                  }}
                >
                  <span>LITTLE</span>
                  <span>POST</span>
                  <span>{postmark.slice(-4)}</span>
                </div>
              )}

              <div
                className="relative z-10 flex h-14 w-12 sm:h-16 sm:w-14 flex-col items-center justify-between rounded-[2px] border-2 border-dashed p-1.5 shadow-sm"
                style={{
                  backgroundColor: stamp.bgHex,
                  borderColor: stamp.borderHex,
                  color: stamp.inkHex,
                }}
                aria-label={`Postage stamp: ${stamp.label}`}
              >
                <span className="font-mono-meta text-[8px] font-bold tracking-wider">
                  {stamp.caption}
                </span>
                <StampIcon id={stamp.id} className="h-5 w-5 sm:h-6 sm:w-6" />
                <span className="font-mono-meta text-[10px] font-bold leading-none">
                  {stamp.valueText}
                </span>
              </div>
            </div>
          </div>

          {/* Center: Glossy Wax Seal */}
          <div className="my-3 flex items-center justify-center">
            <div
              className="flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full shadow-lg"
              style={{
                background: `radial-gradient(circle at 32% 28%, ${seal.highlightHex} 0%, ${seal.waxHex} 52%, ${seal.rimHex} 100%)`,
                border: `2px solid ${seal.rimHex}`,
                boxShadow:
                  '0 6px 14px rgba(0,0,0,0.28), inset 0 2px 4px rgba(255,255,255,0.24), inset 0 -3px 6px rgba(0,0,0,0.3)',
              }}
              aria-label={`Wax seal: ${seal.label}`}
            >
              <div
                className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border"
                style={{ borderColor: `${seal.emblemHex}55` }}
              >
                <SealEmblem id={seal.id} color={seal.emblemHex} />
              </div>
            </div>
          </div>

          {/* Bottom: Addressed To + Date + Optional Delivery Note */}
          <div className="space-y-1.5 text-center">
            <p
              className="font-mono-meta text-[10px] uppercase tracking-[0.18em]"
              style={{ color: theme.mutedTextHex }}
            >
              {envelope.recipientDisplayName ? 'Addressed To' : 'Handwritten Correspondence'}
            </p>
            <p
              className={`font-serif-display font-medium leading-tight ${compact ? 'text-lg' : 'text-2xl sm:text-3xl'}`}
              style={{ color: theme.textHex }}
            >
              {envelope.recipientDisplayName || 'Someone Dear'}
            </p>
            {messageNote && !compact && (
              <p
                className="mx-auto max-w-xs pt-1 text-xs sm:text-sm italic leading-snug"
                style={{ color: theme.mutedTextHex }}
              >
                “{messageNote}”
              </p>
            )}
            <p
              className="pt-1 font-mono-meta text-[10px] tracking-[0.14em]"
              style={{ color: theme.mutedTextHex }}
            >
              {postmark}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom airmail stripe */}
      {theme.hasAirmailStripe && <div className="airmail-stripe w-full" aria-hidden="true" />}
    </div>
  );
}
