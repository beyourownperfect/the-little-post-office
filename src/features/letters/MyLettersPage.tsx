import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Feather, FileText, Trash2 } from 'lucide-react';
import { Button } from '../../components/Button';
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
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadLetters = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const repo = getLetterRepository();
      const list = await repo.listLetters(user.id);
      setLetters(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your letters.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadLetters();
  }, [loadLetters]);

  async function handleDelete(letter: LetterSummary) {
    const title = formatLetterTitle(letter);
    if (!window.confirm(`Permanently delete "${title}" and all its photographs?`)) {
      return;
    }
    setDeletingId(letter.id);
    try {
      await deleteLocalEnvelopeAndLinks(letter.id);
      await getLetterRepository().deleteLetter(letter.id);
      setLetters((prev) => prev.filter((item) => item.id !== letter.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete letter.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-medium text-[#fbf4e4]">My Letters</h1>
          <p className="mt-1 text-sm text-[#d6cbb3]">
            Your private correspondence desk — drafts and saved pages.
          </p>
        </div>
        <Link
          to="/letters/new"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[8px] border border-[#c49a48]/55 bg-[#8e1b22] px-4 py-2 text-sm font-medium text-[#fff7eb] shadow-sm hover:bg-[#6f1218] transition-colors"
        >
          <Feather className="h-4 w-4" aria-hidden="true" />
          <span>Write a letter</span>
        </Link>
      </div>

      {error && (
        <div role="alert" className="rounded-[10px] border border-[#e3c3c1] bg-[#fbefee] px-4 py-3 text-sm text-[var(--color-danger)]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="paper-card h-56 animate-pulse rounded-[12px] p-4" />
          ))}
        </div>
      ) : letters.length === 0 ? (
        <div className="paper-surface rounded-[14px] p-8 sm:p-12 text-center">
          <FileText className="mx-auto h-9 w-9 text-[#8b6d52]/70" aria-hidden="true" />
          <h2 className="mt-4 text-xl font-medium text-[var(--color-ink)]">
            Your desk is quiet for now
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--color-ink-muted)]">
            Start by photographing a handwritten page. We will keep the original safely intact while you crop and gently warm the paper.
          </p>
          <div className="mt-6">
            <Link
              to="/letters/new"
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[10px] bg-[var(--color-terracotta)] px-6 text-sm font-medium text-[#fffdf9] hover:bg-[var(--color-terracotta-dark)] transition-colors"
            >
              <Feather className="h-4 w-4" aria-hidden="true" />
              <span>Write your first letter</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {letters.map((letter) => (
            <article
              key={letter.id}
              className="paper-card flex flex-col overflow-hidden rounded-[12px] transition-shadow hover:shadow-md"
            >
              <Link
                to={`/letters/${letter.id}`}
                className="relative flex aspect-[4/3] items-center justify-center bg-[#e7d7b8] overflow-hidden border-b border-[#d8c299]"
              >
                {letter.coverThumbnailUrl ? (
                  <img
                    src={letter.coverThumbnailUrl}
                    alt={`Preview of ${formatLetterTitle(letter)}`}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1.5 text-[#8b6d52]/70">
                    <FileText className="h-8 w-8" aria-hidden="true" />
                    <span className="text-xs font-mono-meta">No pages yet</span>
                  </div>
                )}
              </Link>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    to={`/letters/${letter.id}`}
                    className="font-serif-display text-lg font-medium text-[var(--color-ink)] hover:text-[var(--color-terracotta)] transition-colors line-clamp-1"
                  >
                    {formatLetterTitle(letter)}
                  </Link>
                  <StatusBadge status={letter.status} />
                </div>

                <p className="mt-1.5 font-mono-meta text-xs text-[var(--color-ink-muted)]">
                  {letter.pageCount} {letter.pageCount === 1 ? 'page' : 'pages'} · Updated {formatShortDate(letter.updatedAt)}
                </p>

                <div className="mt-auto pt-4 flex items-center justify-between gap-2">
                  <Link
                    to={`/letters/${letter.id}`}
                    className="inline-flex min-h-[40px] items-center rounded-[8px] border border-[#c49a48]/70 bg-[#fbf4e4] px-3 text-sm font-medium text-[#1c1b18] hover:bg-[#eedfbe] transition-colors"
                  >
                    View details
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete ${formatLetterTitle(letter)}`}
                    disabled={deletingId === letter.id}
                    onClick={() => void handleDelete(letter)}
                  >
                    <Trash2 className="h-4 w-4 text-[var(--color-ink-muted)] hover:text-[var(--color-danger)]" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
