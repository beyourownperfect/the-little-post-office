import { STATUS_LABELS, type LetterStatus } from '../domain/letter';

const STATUS_STYLES: Record<LetterStatus, string> = {
  draft: 'bg-[var(--color-parchment)] text-[var(--color-ink-muted)] border-[var(--color-linen)]',
  sent: 'bg-[#f4ecdc] text-[#7a5821] border-[#e2cfa9]',
  opened: 'bg-[#ebf0e8] text-[var(--color-sage)] border-[#cdd8c8]',
  read: 'bg-[#e6efe2] text-[#455a41] border-[#bfd1b8]',
  revoked: 'bg-[#f6eae9] text-[var(--color-danger)] border-[#e3c5c3]',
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
