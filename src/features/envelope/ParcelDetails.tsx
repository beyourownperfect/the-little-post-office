import { useEffect, useRef, type ReactNode } from 'react';
import { IndianStamp } from '../../components/IndianStamp';
import {
  DESK_KEEPSAKES,
  DESK_KEEPSAKE_IDS,
  DESK_PAPERS,
  DESK_PAPER_IDS,
  LOCK_META,
  PUZZLE_IDS,
  STAMP_IDS,
  STAMP_LABELS,
  type DeskKeepsakeId,
  type DeskLayout,
  type EnvelopeConfig,
  type PuzzleId,
} from '../../domain/envelope';

export type DeliveryTiming = 'now' | 'evening' | 'custom';

export interface ParcelChoices {
  envelope: EnvelopeConfig;
  desk: DeskLayout;
  puzzle: PuzzleId | 'none';
  messageNote: string;
  allowDownload: boolean;
  timing: DeliveryTiming;
  customDateTime: string;
}

interface ParcelDetailsProps {
  choices: ParcelChoices;
  onChange: (patch: Partial<ParcelChoices>) => void;
  hasPhoto: boolean;
  /** Keepsakes can only move while the letter lies open. */
  keepsakesFixed: boolean;
  stampFixed: boolean;
  onPaper: (index: number) => void;
  onKeepsake: (id: DeskKeepsakeId, inside: boolean) => void;
  /** True once the packed letter has been pushed away: what is left is how it travels. */
  leaving: boolean;
}

const field =
  'w-full min-h-[44px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 text-base text-[#1c1b18]';

function Choice({
  type = 'radio',
  name,
  checked,
  disabled,
  onSelect,
  children,
}: {
  type?: 'radio' | 'checkbox';
  name: string;
  checked: boolean;
  disabled?: boolean;
  onSelect: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label
      className={`flex min-h-[44px] items-center gap-2.5 rounded-[8px] border px-3 py-2 text-sm transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#8e1b22] ${
        checked ? 'border-[#961e26] bg-[#fffdf8] ring-2 ring-[#961e26]/25' : 'border-[#d4b986] bg-[#fbf3e2]'
      } ${disabled ? 'opacity-60' : 'cursor-pointer'}`}
    >
      <input
        type={type}
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onSelect(e.target.checked)}
        className="h-4 w-4 shrink-0 accent-[#961e26]"
      />
      {children}
    </label>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-2.5 border-t border-[#d4b986] pt-5 first:border-t-0 first:pt-0">
      <legend className="float-left mb-2.5 w-full font-serif-display text-lg font-medium">{title}</legend>
      <div className="clear-both space-y-2.5">
        {note && <p className="text-sm text-[#5c4e3c]">{note}</p>}
        {children}
      </div>
    </fieldset>
  );
}

/** Every choice about a letter in plain form controls: names, puzzle, arrival, words and what is tucked in. */
export function ParcelDetails({
  choices,
  onChange,
  hasPhoto,
  keepsakesFixed,
  stampFixed,
  onPaper,
  onKeepsake,
  leaving,
}: ParcelDetailsProps) {
  const { envelope, desk, puzzle, timing } = choices;
  const setEnvelope = (patch: Partial<EnvelopeConfig>) => onChange({ envelope: { ...envelope, ...patch } });

  const names = (
    <Group key="names" title="On the envelope">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          To
          <input
            type="text"
            maxLength={80}
            value={envelope.recipientDisplayName}
            onChange={(e) => setEnvelope({ recipientDisplayName: e.target.value })}
            className={field}
          />
        </label>
        <label className="block text-sm font-medium">
          From
          <input
            type="text"
            maxLength={80}
            value={envelope.senderDisplayName}
            onChange={(e) => setEnvelope({ senderDisplayName: e.target.value })}
            className={field}
          />
        </label>
      </div>
      <label className="block text-sm font-medium">
        Date on the letter
        <input
          type="date"
          value={envelope.displayDate ?? ''}
          onChange={(e) => setEnvelope({ displayDate: e.target.value || null })}
          className={field}
        />
      </label>
    </Group>
  );

  const travel = (
    <div key="travel" className="space-y-6">
      <Group
        title="A puzzle to open first"
        note="They solve it before the letter comes out. Hints and the answer are always there, so nobody gets stuck."
      >
        <div className="grid gap-2">
          {(['none', ...PUZZLE_IDS] as const).map((id) => (
            <Choice key={id} name="puzzle" checked={puzzle === id} onSelect={() => onChange({ puzzle: id })}>
              <span>
                <span className="block font-semibold">{LOCK_META[id].label}</span>
                <span className="block text-[#5c4e3c]">{LOCK_META[id].subtitle}</span>
              </span>
            </Choice>
          ))}
        </div>
        {puzzle !== 'none' && (
          <Choice
            type="checkbox"
            name="harder"
            checked={desk.puzzleLevel === 1}
            onSelect={(on) => onChange({ desk: { ...desk, puzzleLevel: on ? 1 : 0 } })}
          >
            Make it the harder one
          </Choice>
        )}
      </Group>

      <Group title="When it arrives">
        <div className="grid gap-2">
          {(
            [
              ['now', 'Right away'],
              ['evening', 'This evening, at 8'],
              ['custom', 'Pick a date and time'],
            ] as const
          ).map(([id, label]) => (
            <Choice key={id} name="timing" checked={timing === id} onSelect={() => onChange({ timing: id })}>
              {label}
            </Choice>
          ))}
        </div>
        {timing === 'custom' && (
          <input
            type="datetime-local"
            aria-label="Date and time it arrives"
            value={choices.customDateTime}
            onChange={(e) => onChange({ customDateTime: e.target.value })}
            className={field}
          />
        )}
      </Group>
    </div>
  );

  const tucked = (
    <div key="tucked" className="space-y-6">
      <Group title="Paper">
        <div className="grid gap-2 sm:grid-cols-3">
          {DESK_PAPER_IDS.map((id, index) => (
            <Choice key={id} name="paper" checked={desk.paper === id} onSelect={() => onPaper(index)}>
              {DESK_PAPERS[id]}
            </Choice>
          ))}
        </div>
      </Group>

      <Group
        title="Tucked inside"
        note={
          keepsakesFixed
            ? 'The letter is folded now. Start again on the desk to change what is inside.'
            : undefined
        }
      >
        <div className="grid gap-2 sm:grid-cols-2">
          {DESK_KEEPSAKE_IDS.filter((id) => id !== 'photo').map((id) => (
            <Choice
              key={id}
              type="checkbox"
              name={`keepsake-${id}`}
              checked={desk.keepsakes.some((k) => k.id === id)}
              disabled={keepsakesFixed}
              onSelect={(on) => onKeepsake(id, on)}
            >
              {DESK_KEEPSAKES[id]}
            </Choice>
          ))}
        </div>
        {hasPhoto && <p className="text-sm text-[#5c4e3c]">Your photo is inside too.</p>}
      </Group>

      <Group title="Stamp" note={stampFixed ? 'The stamp is already on the envelope.' : undefined}>
        <div className="grid grid-cols-5 gap-2">
          {STAMP_IDS.map((id) => (
            <label
              key={id}
              className={`relative block rounded-[6px] p-1 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#8e1b22] ${
                envelope.stampTheme === id ? 'bg-[#961e26]' : ''
              } ${stampFixed ? 'opacity-60' : 'cursor-pointer'}`}
            >
              <input
                type="radio"
                name="stamp"
                className="sr-only"
                aria-label={STAMP_LABELS[id]}
                checked={envelope.stampTheme === id}
                disabled={stampFixed}
                onChange={() => setEnvelope({ stampTheme: id })}
              />
              <IndianStamp id={id} className="h-auto w-full" />
            </label>
          ))}
        </div>
      </Group>
    </div>
  );

  const words = (
    <div key="words" className="space-y-6">
      <Group title="A few more words">
        <label className="block text-sm font-medium">
          P.S. <span className="font-normal text-[#5c4e3c]">(after the last page)</span>
          <textarea
            rows={2}
            maxLength={240}
            value={envelope.psNote ?? ''}
            onChange={(e) => setEnvelope({ psNote: e.target.value || null })}
            className={`${field} py-2`}
          />
        </label>
        <label className="block text-sm font-medium">
          Short note beside the letter
          <textarea
            rows={2}
            maxLength={500}
            value={choices.messageNote}
            onChange={(e) => onChange({ messageNote: e.target.value })}
            className={`${field} py-2`}
          />
        </label>
        <label className="block text-sm font-medium">
          Occasion
          <input
            type="text"
            maxLength={40}
            value={envelope.eventTag ?? ''}
            onChange={(e) => setEnvelope({ eventTag: e.target.value || null })}
            className={field}
          />
        </label>
      </Group>

      <Group title="Afterwards">
        <Choice
          type="checkbox"
          name="echo"
          checked={envelope.allowEcho}
          onSelect={(on) => setEnvelope({ allowEcho: on })}
        >
          They can send one short line back
        </Choice>
        <Choice
          type="checkbox"
          name="download"
          checked={choices.allowDownload}
          onSelect={(on) => onChange({ allowDownload: on })}
        >
          They can save a copy to keep
        </Choice>
      </Group>
    </div>
  );

  // Once the packed letter has left the desk, only how it travels still matters
  return <div className="space-y-6">{leaving ? [travel, words, names] : [names, tucked, travel, words]}</div>;
}

/** The notepaper that slides over the desk with the details on it. */
export function DetailsDrawer({
  title,
  onClose,
  children,
  actions,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  actions: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    const before = document.activeElement;
    const panel = ref.current;
    panel?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        latest.current();
      } else if (e.key === 'Tab' && panel) {
        const stops = [...panel.querySelectorAll<HTMLElement>('a[href], button, input, textarea')].filter(
          (el) => !el.matches(':disabled'),
        );
        const edge = e.shiftKey ? stops[0] : stops.at(-1);
        if (document.activeElement !== edge && panel.contains(document.activeElement)) return;
        e.preventDefault();
        (e.shiftKey ? stops.at(-1) : stops[0])?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div ref={ref} className="desk-drawer" role="dialog" aria-modal="true" aria-label={title}>
      <div className="desk-drawer-body">
        <h1 tabIndex={-1} className="mb-5 text-2xl font-medium outline-none">
          {title}
        </h1>
        {children}
      </div>
      <div className="desk-drawer-foot">{actions}</div>
    </div>
  );
}
