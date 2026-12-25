import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, Feather, PencilLine, Trash2 } from 'lucide-react';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { KeepsakeDish } from '../../components/KeepsakeDish';
import { KeepsakeEmblem } from '../../components/KeepsakeEmblem';
import { ENVELOPE_THEMES, SEAL_THEMES } from '../../domain/envelope';
import {
  formatRelativeTime,
  groupByEventTag,
  groupByPerson,
  groupBySeason,
} from '../../domain/volumes';
import {
  listSavedKeepsakes,
  removeFromKeepsakeBox,
  updateKeepsakeNotes,
  type SavedKeepsakeRecord,
} from '../../services/keepsakeService';

type ViewMode = 'season' | 'occasion' | 'person';

export function KeepsakeBoxPage() {
  const [items, setItems] = useState<SavedKeepsakeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('season');
  const [expandedBundles, setExpandedBundles] = useState<Record<string, boolean>>({});
  const [removeTarget, setRemoveTarget] = useState<SavedKeepsakeRecord | null>(null);
  const [editing, setEditing] = useState<SavedKeepsakeRecord | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const [draftTag, setDraftTag] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await listSavedKeepsakes());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const seasonGroups = useMemo(
    () => groupBySeason(items, (i) => i.displayDate || i.savedAt),
    [items],
  );
  const occasionGroups = useMemo(() => groupByEventTag(items, (i) => i.eventTag), [items]);
  const personBundles = useMemo(() => groupByPerson(items, (i) => i.senderDisplayName), [items]);

  async function confirmRemove() {
    if (!removeTarget) return;
    await removeFromKeepsakeBox(removeTarget.shareToken);
    setItems((prev) => prev.filter((item) => item.shareToken !== removeTarget.shareToken));
    setRemoveTarget(null);
  }

  function openNoteEditor(item: SavedKeepsakeRecord) {
    setEditing(item);
    setDraftNote(item.personalNote ?? '');
    setDraftTag(item.eventTag ?? '');
  }

  async function saveNote() {
    if (!editing) return;
    setSavingNote(true);
    try {
      const updated = await updateKeepsakeNotes(editing.shareToken, {
        personalNote: draftNote,
        eventTag: draftTag,
      });
      setItems((prev) =>
        prev.map((it) =>
          it.shareToken === editing.shareToken
            ? updated ?? {
                ...it,
                personalNote: draftNote.trim() || null,
                eventTag: draftTag.trim() || null,
              }
            : it,
        ),
      );
      setEditing(null);
    } finally {
      setSavingNote(false);
    }
  }

  function renderCard(item: SavedKeepsakeRecord, idx: number) {
    const envTheme = ENVELOPE_THEMES[item.envelopeTheme];
    const seal = SEAL_THEMES[item.sealTheme];
    const tilt = idx % 2 === 0 ? '-rotate-1' : 'rotate-1';
    const rel = formatRelativeTime(item.displayDate || item.savedAt);

    return (
      <article
        key={item.shareToken}
        className={`relative rounded-[10px] overflow-hidden shadow-[0_14px_28px_rgba(0,0,0,0.35)] transition-transform hover:rotate-0 hover:-translate-y-1 ${tilt}`}
        style={{
          backgroundColor: envTheme.bgHex,
          border: `1.5px solid ${envTheme.paperEdgeHex}`,
          color: envTheme.textHex,
        }}
      >
        {envTheme.hasAirmailStripe && <div className="airmail-stripe w-full" aria-hidden="true" />}
        <div className="p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono-meta text-[10px] uppercase tracking-[0.14em]" style={{ color: envTheme.mutedTextHex }}>
                {item.displayDate || 'KEEPSAKE'}
                {rel ? ` · ${rel}` : ''}
              </p>
              <h3 className="mt-0.5 font-serif-display text-lg font-medium leading-snug break-words">
                {item.title || (item.senderDisplayName ? `From ${item.senderDisplayName}` : 'Saved letter')}
              </h3>
              {item.senderDisplayName && (
                <p className="text-xs" style={{ color: envTheme.mutedTextHex }}>
                  From {item.senderDisplayName}
                </p>
              )}
              {item.eventTag && (
                <span
                  className="mt-1 inline-block rounded-[3px] border px-1.5 py-0.5 font-mono-meta text-[9px] uppercase tracking-[0.12em]"
                  style={{
                    borderColor: envTheme.isDark ? 'rgba(229,195,120,0.65)' : 'rgba(150,30,38,0.55)',
                    color: envTheme.isDark ? '#e5c378' : '#961e26',
                  }}
                >
                  {item.eventTag}
                </span>
              )}
            </div>
            <span
              className="h-7 w-7 shrink-0 rounded-full border shadow-sm"
              style={{ backgroundColor: seal.waxHex, borderColor: seal.rimHex }}
              aria-hidden="true"
            />
          </div>

          {item.keepsakeNote && (
            <p className="text-[11px] italic" style={{ color: envTheme.mutedTextHex }}>
              “{item.keepsakeNote}”
            </p>
          )}

          {item.personalNote && (
            <div
              className="rounded-[6px] border border-dashed px-2.5 py-1.5 text-xs"
              style={{
                borderColor: `${envTheme.paperEdgeHex}`,
                backgroundColor: envTheme.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.55)',
              }}
            >
              {item.personalNote}
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t gap-1" style={{ borderColor: `${envTheme.paperEdgeHex}88` }}>
            <Link
              to={`/l/${encodeURIComponent(item.shareToken)}`}
              className="inline-flex min-h-[36px] items-center rounded-[6px] bg-[#961e26] px-3 text-xs font-medium text-[#fff7eb] hover:bg-[#75151c]"
            >
              Open again
            </Link>
            <div className="flex items-center gap-1">
              <KeepsakeEmblem id={item.keepsake} size={26} />
              <button
                type="button"
                aria-label={`Edit note or tag for ${item.title || 'letter'}`}
                title="Private note or occasion tag"
                onClick={() => openNoteEditor(item)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] hover:bg-black/10 cursor-pointer"
              >
                <PencilLine className="h-4 w-4 opacity-80" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Remove ${item.title || 'letter'} from Keepsake Box`}
                onClick={() => setRemoveTarget(item)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] hover:bg-black/10 cursor-pointer"
              >
                <Trash2 className="h-4 w-4 opacity-70" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono-meta text-xs uppercase tracking-[0.18em] text-[#e5c378]">
            Keepsake Box
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-medium text-[#fbf3e2]">Saved letters</h1>
            <KeepsakeDish
              keepsakes={items.map((i) => i.keepsake)}
              seals={items.map((i) => i.sealTheme)}
            />
          </div>
          <p className="mt-1 text-sm text-[#cfcfc1]">
            Sorted by season, occasion, or person. Notes you add here stay private to you.
          </p>
        </div>
        <Link
          to="/letters/new"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[8px] border border-[#c89a3f]/55 bg-[#961e26] px-4 text-sm font-medium text-[#fff7eb] hover:bg-[#75151c]"
        >
          <Feather className="h-4 w-4" aria-hidden="true" />
          <span>Write a letter</span>
        </Link>
      </div>

      {items.length > 0 && (
        <div role="tablist" aria-label="Organize saved letters" className="flex flex-wrap gap-2">
          {(
            [
              ['season', 'By season'],
              ['occasion', 'By occasion'],
              ['person', 'By person'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={viewMode === mode}
              onClick={() => setViewMode(mode)}
              className={`min-h-[40px] rounded-full border px-4 text-xs font-medium transition cursor-pointer ${
                viewMode === mode
                  ? 'border-[#c89a3f] bg-[#fbf3e2] text-[#1c1b18]'
                  : 'border-[#c89a3f]/45 bg-[#0e261d]/75 text-[#e9dec6] hover:bg-[#1d4737]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="walnut-tray rounded-[16px] p-4 sm:p-6">
        <div className="baize-mat rounded-[12px] p-4 sm:p-6 min-h-[260px]">
          {loading ? (
            <p className="py-12 text-center text-sm text-[#cfcfc1]">Opening the drawer…</p>
          ) : items.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <Archive className="mx-auto h-9 w-9 text-[#c89a3f]/75" aria-hidden="true" />
              <h2 className="text-xl font-medium text-[#fbf3e2]">Nothing tucked in here yet</h2>
              <p className="mx-auto max-w-md text-sm text-[#cfcfc1]">
                While reading a letter, tap <strong>“Keep in my Keepsake Box”</strong> to save it here.
              </p>
            </div>
          ) : viewMode === 'season' ? (
            <div className="space-y-8">
              {seasonGroups.map((group) => (
                <section key={group.key} className="space-y-3">
                  <h2 className="font-mono-meta text-xs uppercase tracking-[0.16em] text-[#e5c378] border-b border-[#c89a3f]/30 pb-1.5">
                    {group.label} · {group.items.length}
                  </h2>
                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {group.items.map((item, idx) => renderCard(item, idx))}
                  </div>
                </section>
              ))}
            </div>
          ) : viewMode === 'occasion' ? (
            <div className="space-y-8">
              {occasionGroups.map((group) => (
                <section key={group.key} className="space-y-3">
                  <h2 className="font-mono-meta text-xs uppercase tracking-[0.16em] text-[#e5c378] border-b border-[#c89a3f]/30 pb-1.5">
                    {group.label} · {group.items.length}
                  </h2>
                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {group.items.map((item, idx) => renderCard(item, idx))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="space-y-6">
              {personBundles.map((bundle) => {
                const isBundle = bundle.items.length >= 2;
                const open = !isBundle || Boolean(expandedBundles[bundle.key]);
                return (
                  <section key={bundle.key} className="space-y-3">
                    <button
                      type="button"
                      onClick={() =>
                        isBundle &&
                        setExpandedBundles((prev) => ({
                          ...prev,
                          [bundle.key]: !prev[bundle.key],
                        }))
                      }
                      className={`w-full flex items-center justify-between border-b border-[#c89a3f]/30 pb-1.5 text-left ${
                        isBundle ? 'cursor-pointer hover:border-[#f0b95a]' : 'cursor-default'
                      }`}
                    >
                      <span className="font-mono-meta text-xs uppercase tracking-[0.16em] text-[#e5c378]">
                        {bundle.label} · {bundle.items.length}{' '}
                        {bundle.items.length === 1 ? 'letter' : 'letters'}
                      </span>
                      {isBundle && (
                        <span className="font-mono-meta text-[10px] uppercase tracking-[0.12em] text-[#d6cbb3]">
                          {open ? 'Tie bundle' : 'Untie twine ↓'}
                        </span>
                      )}
                    </button>

                    {open ? (
                      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {bundle.items.map((item, idx) => renderCard(item, idx))}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBundles((prev) => ({ ...prev, [bundle.key]: true }))
                        }
                        className="relative w-full max-w-sm text-left cursor-pointer group"
                      >
                        {/* Stacked envelopes underneath */}
                        <div className="absolute inset-0 translate-x-2 translate-y-2 rounded-[10px] bg-[#cbb188] border border-[#9e7b4f]" aria-hidden="true" />
                        <div className="absolute inset-0 translate-x-1 translate-y-1 rounded-[10px] bg-[#e6d6b5] border border-[#b28f62]" aria-hidden="true" />
                        <div className="relative paper-surface rounded-[10px] p-4 overflow-hidden">
                          {/* Cotton twine band */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-2 border-x border-[#b89a6a]/75 bg-[#f0dfc0]/80"
                          />
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-2 border-y border-[#b89a6a]/75 bg-[#f0dfc0]/80"
                          />
                          <div className="relative z-10 flex items-center justify-between gap-2 bg-[#fbf3e2]/92 rounded-[6px] px-3 py-2">
                            <div>
                              <p className="font-serif-display text-lg font-medium text-[#1c1b18]">
                                {bundle.label}
                              </p>
                              <p className="font-mono-meta text-[11px] text-[#5c4e3c]">
                                {bundle.items.length} letters tied together
                              </p>
                            </div>
                            <span className="font-mono-meta text-[10px] text-[#961e26] uppercase">
                              Open
                            </span>
                          </div>
                        </div>
                      </button>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Private Pencil Note & Occasion Tag Dialog */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="keepsake-note-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#06150f]/75 p-4 backdrop-blur-[2px]"
        >
          <div className="paper-surface w-full max-w-md rounded-[12px] overflow-hidden">
            <div className="airmail-stripe w-full" aria-hidden="true" />
            <div className="p-6 space-y-4">
              <h2 id="keepsake-note-title" className="text-xl font-medium text-[#1c1b18]">
                Private note &amp; occasion
              </h2>
              <p className="text-xs text-[#5c4e3c]">
                Only you see this. It never changes the original letter or notifies the sender.
              </p>

              <div>
                <label htmlFor="kb-tag" className="block text-xs font-medium text-[#1c1b18] mb-1">
                  Occasion tag <span className="font-normal text-[#5c4e3c]">(optional)</span>
                </label>
                <input
                  id="kb-tag"
                  type="text"
                  maxLength={40}
                  value={draftTag}
                  onChange={(e) => setDraftTag(e.target.value)}
                  placeholder="e.g., Durga Puja, Christmas, Annual Fest"
                  className="w-full min-h-[42px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 text-sm text-[#1c1b18]"
                />
              </div>

              <div>
                <label htmlFor="kb-note" className="block text-xs font-medium text-[#1c1b18] mb-1">
                  Pencil note <span className="font-normal text-[#5c4e3c]">(optional)</span>
                </label>
                <textarea
                  id="kb-note"
                  rows={3}
                  maxLength={200}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Why you saved it, or when you read it"
                  className="w-full rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 py-2 text-sm text-[#1c1b18]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" size="sm" disabled={savingNote} onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button size="sm" disabled={savingNote} onClick={() => void saveNote()}>
                  {savingNote ? 'Saving…' : 'Save note'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove from Keepsake Box?"
        description="This only removes the bookmark from your drawer. If you downloaded an offline backup file, that file stays safe."
        confirmLabel="Remove"
        onConfirm={() => void confirmRemove()}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
}
