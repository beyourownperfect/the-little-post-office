import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '../../components/Button';
import { LetterMetadataSchema } from '../../domain/letter';
import { getLetterRepository } from '../../services/letterRepository';
import { useAuth } from '../auth/AuthContext';

export function NewLetterPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [recipientName, setRecipientName] = useState('');
  const [title, setTitle] = useState('');
  const [allowDownload, setAllowDownload] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError(null);

    const parsed = LetterMetadataSchema.safeParse({
      recipientName,
      title: title || null,
      allowDownload,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check the fields above.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await getLetterRepository().createLetter(user.id, parsed.data);
      navigate(`/letters/${created.id}/pages`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your letter.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <Link
        to="/letters"
        className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-[#e7dcc5] hover:text-[#fffdf7] transition-colors"
      >
        <ArrowLeft className="h-4 w-4 text-[#c49a48]" aria-hidden="true" />
        <span>My letters</span>
      </Link>

      <div className="paper-surface rounded-[14px] overflow-hidden">
        <div className="airmail-stripe w-full" aria-hidden="true" />
        <div className="p-6 sm:p-8">
        <h1 className="text-3xl font-medium text-[var(--color-ink)]">Start a new letter</h1>
        <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
          Everything here is optional — you can go straight to photographing your handwritten pages.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label htmlFor="new-recipient" className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
              Who is it for? <span className="font-normal text-[var(--color-ink-muted)]">(optional)</span>
            </label>
            <input
              id="new-recipient"
              type="text"
              maxLength={80}
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="e.g., Amma, Aarav, Meera"
              className="w-full min-h-[46px] rounded-[8px] border border-[var(--color-linen)] bg-[#fffdf9] px-3.5 text-base text-[var(--color-ink)]"
            />
          </div>

          <div>
            <label htmlFor="new-title" className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
              A quiet label for your desk <span className="font-normal text-[var(--color-ink-muted)]">(optional)</span>
            </label>
            <input
              id="new-title"
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., December letter"
              className="w-full min-h-[46px] rounded-[8px] border border-[var(--color-linen)] bg-[#fffdf9] px-3.5 text-base text-[var(--color-ink)]"
            />
          </div>

          <label className="flex items-start gap-3 cursor-pointer select-none min-h-[44px] pt-1">
            <input
              type="checkbox"
              checked={allowDownload}
              onChange={(e) => setAllowDownload(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[var(--color-terracotta)]"
            />
            <span className="text-sm text-[var(--color-ink)]">
              Allow the recipient to download the letter pages
              <span className="block text-xs text-[var(--color-ink-muted)]">
                Only processed pages are shared — your uncropped originals always stay private.
              </span>
            </span>
          </label>

          {error && (
            <p role="alert" className="rounded-[8px] border border-[#e3c3c1] bg-[#fbefee] px-3 py-2 text-sm text-[var(--color-danger)]">
              {error}
            </p>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            <span>{submitting ? 'Preparing desk…' : 'Continue to pages'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>
      </div>
      </div>
    </div>
  );
}
