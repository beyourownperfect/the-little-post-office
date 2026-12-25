import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Feather, FileText, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { StatusBadge } from '../../components/StatusBadge';
import { formatLetterTitle, formatShortDate, type LetterSummary } from '../../domain/letter';
import { deleteLocalEnvelopeAndLinks } from '../../services/deliveryService';
import { getLetterRepository } from '../../services/letterRepository';
import { useAuth } from '../auth/AuthContext';

export function MyLettersPage() {
  const { user } = useAuth();
  const [letters, setLetters] = useState<LetterSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LetterSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadLetters = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      setLetters(await getLetterRepository().listLetters(user.id));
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

  function renderEnvelopeCard(letter: LetterSummary, idx: number) {
    const tilt = idx % 2 === 0 ? '-rotate-1' : 'rotate-1';
    const isScheduled =
      letter.scheduledDeliveryAt && new Date(letter.scheduledDeliveryAt).getTime() > Date.now();

    return (
      <article
        key={letter.id}
        className={`paper-surface rounded-[10px] overflow-hidden transition-transform duration-200 hover:rotate-0 hover:-translate-y-1 ${tilt}`}
      >
        <div className="airmail-stripe w-full" aria-hidden="true" />
        <div className="p-4 space-y-3">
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
          </p>

          {isScheduled && (
            <p className="inline-flex items-center gap-1 rounded-full border border-[#c89a3f]/65 bg-[#fbf3e2] px-2.5 py-0.5 font-mono-meta text-[11px] text-[#78532c]">
              <Clock className="h-3 w-3 text-[#c96a29]" aria-hidden="true" />
              <span>Evening post scheduled</span>
            </p>
          )}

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
          <h1 className="mt-1 text-3xl font-medium text-[#fbf3e2]">My Letters</h1>
          <p className="mt-1 text-sm text-[#cfcfc1]">
            Drafts resting on your desk, mail in transit, and opened keepsakes.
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
            <h2 className="text-xl font-medium text-[#fbf3e2]">Your workbench is quiet for now</h2>
            <p className="mx-auto max-w-md text-sm text-[#cfcfc1]">
              Start by photographing a handwritten page. Fold it, lock it with a brass dial clue, and tuck a dried orange slice inside.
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
      ) : (
        <div className="walnut-tray rounded-[16px] p-4 sm:p-6">
          <div className="baize-mat rounded-[12px] p-4 sm:p-6 grid gap-7 lg:grid-cols-3">
            {/* Compartment 1: On the Desk */}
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

            {/* Compartment 2: In Transit */}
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

            {/* Compartment 3: Sent Keepsakes */}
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
