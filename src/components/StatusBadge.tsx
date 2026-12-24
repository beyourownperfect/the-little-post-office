import { STATUS_LABELS, type LetterStatus } from '../domain/letter';

const STATUS_STYLES: Record<LetterStatus, string> = {
  draft: 'bg-[#ebe0c8] text-[#4c3e2d] border-[#c4a772]',
  sent: 'bg-[#dde7f6] text-[#17427a] border-[#8aa8d3]',
  opened: 'bg-[#dceee4] text-[#174d36] border-[#7fb098]',
  read: 'bg-[#d4e8dc] text-[#123d2b] border-[#5f977c]',
  revoked: 'bg-[#f6dfdf] text-[#8e1b22] border-[#d6989b]',
};

export function StatusBadge({ status }: { status: LetterStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide font-mono-meta ${STATUS_STYLES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
