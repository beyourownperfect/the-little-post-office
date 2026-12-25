import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Feather, FileText, MessageSquareQuote, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { KeepsakeDish } from '../../components/KeepsakeDish';
import { StatusBadge } from '../../components/StatusBadge';
import type { KeepsakeId, SealThemeId } from '../../domain/envelope';
import { formatLetterTitle, formatShortDate, type LetterSummary } from '../../domain/letter';
import {
  formatRelativeTime,
  groupByEventTag,
  groupByPerson,
  groupBySeason,
} from '../../domain/volumes';
import { deleteLocalEnvelopeAndLinks, getEnvelope } from '../../services/deliveryService';
import { getLetterRepository } from '../../services/letterRepository';
import { useAuth } from '../auth/AuthContext';

type ViewMode = 'drawer' | 'season' | 'occasion' | 'person';

export function MyLettersPage() {
  const { user } = useAuth();
  const [letters, setLetters] = useState<LetterSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('drawer');
  const [expandedBundles, setExpandedBundles] = useState<Record<string, boolean>>({});
  const [deleteTarget, setDeleteTarget] = useState<LetterSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadLetters = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const list = await getLetterRepository().listLetters(user.id);
      // In local mode, envelope metadata lives separately from letter rows; enrich cleanly.
      const needsEnrich = list.some((l) => l.eventTag === undefined && l.keepsake === undefined);
      if (needsEnrich) {
        const enriched = await Promise.all(
          list.map(async (l) => {
            if (l.eventTag !== undefined || l.keepsake !== undefined) return l;
            try {
              const env = await getEnvelope(l.id);
              return {
                ...l,
                eventTag: env.eventTag,
                keepsake: env.keepsake,
                sealTheme: env.sealTheme,
              };
            } catch {
              return l;
            }
          }),
        );
        setLetters(enriched);
      } else {
        setLetters(list);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your letters.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadLetters();
  }, [loadLetters]);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteLocalEnvelopeAndLinks(deleteTarget.id);
      await getLetterRepository().deleteLetter(deleteTarget.id);
      setLetters((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete letter.');
    } finally {
      setDeleting(false);
    }
  }

  const drafts = letters.filter((l) => l.status === 'draft');
  const inTransit = letters.filter((l) => l.status === 'sent' || l.status === 'revoked');
  const keepsakes = letters.filter((l) => l.status === 'opened' || l.status === 'read');

  const seasonGroups = useMemo(
    () => groupBySeason(letters, (l) => l.sentAt || l.createdAt),
    [letters],
  );
  const occasionGroups = useMemo(() => groupByEventTag(letters, (l) => l.eventTag), [letters]);
  const personBundles = useMemo(() => groupByPerson(letters, (l) => l.recipientName), [letters]);

  const dishKeepsakes = useMemo(
    () => letters.map((l) => l.keepsake).filter((k): k is KeepsakeId => Boolean(k)),
    [letters],
  );
  const dishSeals = useMemo(
    () => letters.map((l) => l.sealTheme).filter((s): s is SealThemeId => Boolean(s)),
    [letters],
  );

  function renderEnvelopeCard(letter: LetterSummary, idx: number) {
    const tilt = idx % 2 === 0 ? '-rotate-1' : 'rotate-1';
    const isScheduled =
      letter.scheduledDeliveryAt && new Date(letter.scheduledDeliveryAt).getTime() > Date.now();
    const rel = formatRelativeTime(letter.sentAt || letter.updatedAt);

    return (
      <article
        key={letter.id}
        className={`paper-surface rounded-[10px] overflow-hidden transition-transform duration-200 hover:rotate-0 hover:-translate-y-1 ${tilt}`}
      >
        <div className="airmail-stripe w-full" aria-hidden="true" />
        <div className="p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <Link
              to={`/letters/${letter.id}`}
              className="font-serif-display text-lg font-medium text-[#1c1b18] hover:text-[#961e26] transition-colors line-clamp-1"
            >
              {formatLetterTitle(letter)}
            </Link>
            <StatusBadge status={letter.status} />
          </div>

          <p className="font-mono-meta text-xs text-[#5c4e3c]">
            {letter.pageCount} {letter.pageCount === 1 ? 'page' : 'pages'} · {formatShortDate(letter.updatedAt)}
            {rel ? ` · ${rel}` : ''}
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            {letter.eventTag && (
              <span className="rounded-[3px] border border-[#961e26]/45 bg-[#fffaf0] px-1.5 py-0.5 font-mono-meta text-[10px] uppercase tracking-[0.1em] text-[#961e26]">
                {letter.eventTag}
              </span>
            )}
            {isScheduled && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#c89a3f]/65 bg-[#fbf3e2] px-2 py-0.5 font-mono-meta text-[10px] text-[#78532c]">
                <Clock className="h-3 w-3 text-[#c96a29]" aria-hidden="true" />
                <span>Scheduled</span>
              </span>
            )}
            {letter.recipientEcho && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#1e5640]/45 bg-[#ecf4EF] px-2 py-0.5 font-mono-meta text-[10px] text-[#1e5640]">
                <MessageSquareQuote className="h-3 w-3" aria-hidden="true" />
                <span>Note back</span>
              </span>
            )}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[#d4b986]">
            <Link
              to={`/letters/${letter.id}`}
              className="inline-flex min-h-[38px] items-center rounded-[6px] border border-[#c89a3f]/75 bg-[#fbf3e2] px-3 text-xs font-medium text-[#1c1b18] hover:bg-[#eedfbe]"
            >
              Open drawer
            </Link>
            <button
              type="button"
              aria-label={`Delete ${formatLetterTitle(letter)}`}
              onClick={() => setDeleteTarget(letter)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] text-[#5c4e3c] hover:bg-[#f6dfdf] hover:text-[#961e26] cursor-pointer"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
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
            Correspondence Drawer
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-medium text-[#fbf3e2]">My Letters</h1>
            <KeepsakeDish keepsakes={dishKeepsakes} seals={dishSeals} />
          </div>
          <p className="mt-1 text-sm text-[#cfcfc1]">
            {letters.length === 0
              ? 'Drafts resting on your desk, mail in transit, and opened keepsakes.'
              : `${drafts.length} on the desk · ${inTransit.length} in transit · ${keepsakes.length} opened`}
          </p>
        </div>
        <Link
          to="/letters/new"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[8px] border border-[#c89a3f]/55 bg-[#961e26] px-4 py-2 text-sm font-medium text-[#fff7eb] shadow-sm hover:bg-[#75151c] transition-colors"
        >
          <Feather className="h-4 w-4" aria-hidden="true" />
          <span>Write a letter</span>
        </Link>
      </div>

      {letters.length > 0 && (
        <div role="tablist" aria-label="Organize your letters" className="flex flex-wrap gap-2">
          {(
            [
              ['drawer', 'Drawer'],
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

      {error && (
        <div role="alert" className="rounded-[10px] border border-[#d6989b] bg-[#f6dfdf] px-4 py-3 text-sm text-[#961e26]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="walnut-tray rounded-[16px] p-6">
          <div className="grid gap-4 sm:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="paper-card h-36 animate-pulse rounded-[10px]" />
            ))}
          </div>
        </div>
      ) : letters.length === 0 ? (
        <div className="walnut-tray rounded-[16px] p-5">
          <div className="baize-mat rounded-[12px] p-8 sm:p-12 text-center space-y-3">
            <FileText className="mx-auto h-9 w-9 text-[#c89a3f]/75" aria-hidden="true" />
            <h2 className="text-xl font-medium text-[#fbf3e2]">Nothing on the desk yet</h2>
            <p className="mx-auto max-w-md text-sm text-[#cfcfc1]">
              Photograph your handwritten pages, put them in an envelope, and share a private link.
            </p>
            <div className="pt-2">
              <Link
                to="/letters/new"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] border border-[#c89a3f]/55 bg-[#961e26] px-6 text-sm font-medium text-[#fff7eb] hover:bg-[#75151c]"
              >
                <Feather className="h-4 w-4" aria-hidden="true" />
                <span>Write your first letter</span>
              </Link>
            </div>
          </div>
        </div>
      ) : viewMode === 'drawer' ? (
        <div className="walnut-tray rounded-[16px] p-4 sm:p-6">
          <div className="baize-mat rounded-[12px] p-4 sm:p-6 grid gap-7 lg:grid-cols-3">
            <section className="space-y-3">
              <h2 className="font-mono-meta text-xs uppercase tracking-[0.16em] text-[#e5c378] border-b border-[#c89a3f]/30 pb-1.5">
                On the Desk · {drafts.length}
              </h2>
              {drafts.length === 0 ? (
                <p className="text-xs italic text-[#cfcfc1]/70">No drafts resting here.</p>
              ) : (
                <div className="space-y-4">{drafts.map(renderEnvelopeCard)}</div>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="font-mono-meta text-xs uppercase tracking-[0.16em] text-[#e5c378] border-b border-[#c89a3f]/30 pb-1.5">
                In Transit · {inTransit.length}
              </h2>
              {inTransit.length === 0 ? (
                <p className="text-xs italic text-[#cfcfc1]/70">Nothing waiting to be opened.</p>
              ) : (
                <div className="space-y-4">{inTransit.map(renderEnvelopeCard)}</div>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="font-mono-meta text-xs uppercase tracking-[0.16em] text-[#e5c378] border-b border-[#c89a3f]/30 pb-1.5">
                Keepsakes · {keepsakes.length}
              </h2>
              {keepsakes.length === 0 ? (
                <p className="text-xs italic text-[#cfcfc1]/70">Opened letters collect here.</p>
              ) : (
                <div className="space-y-4">{keepsakes.map(renderEnvelopeCard)}</div>
              )}
            </section>
          </div>
        </div>
      ) : viewMode === 'season' || viewMode === 'occasion' ? (
        <div className="walnut-tray rounded-[16px] p-4 sm:p-6">
          <div className="baize-mat rounded-[12px] p-4 sm:p-6 space-y-8">
            {(viewMode === 'season' ? seasonGroups : occasionGroups).map((group) => (
              <section key={group.key} className="space-y-3">
                <h2 className="font-mono-meta text-xs uppercase tracking-[0.16em] text-[#e5c378] border-b border-[#c89a3f]/30 pb-1.5">
                  {group.label} · {group.items.length}
                </h2>
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {group.items.map(renderEnvelopeCard)}
                </div>
              </section>
            ))}
          </div>
        </div>
      ) : (
        <div className="walnut-tray rounded-[16px] p-4 sm:p-6">
          <div className="baize-mat rounded-[12px] p-4 sm:p-6 space-y-6">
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
                      {bundle.items.map(renderEnvelopeCard)}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedBundles((prev) => ({ ...prev, [bundle.key]: true }))
                      }
                      className="relative w-full max-w-sm text-left cursor-pointer"
                    >
                      <div className="absolute inset-0 translate-x-2 translate-y-2 rounded-[10px] bg-[#cbb188] border border-[#9e7b4f]" aria-hidden="true" />
                      <div className="absolute inset-0 translate-x-1 translate-y-1 rounded-[10px] bg-[#e6d6b5] border border-[#b28f62]" aria-hidden="true" />
                      <div className="relative paper-surface rounded-[10px] p-4 overflow-hidden">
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
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete “${deleteTarget ? formatLetterTitle(deleteTarget) : ''}”?`}
        description="This permanently removes the letter, its envelope, delivery link, and all uploaded photographs."
        confirmLabel="Delete permanently"
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
