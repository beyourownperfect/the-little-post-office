import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { getActiveDeliveryLink } from '../../services/deliveryService';
import { RecipientLetterPage } from './RecipientLetterPage';

/**
 * The sender's look at what the recipient will see. Nothing here is recorded: the letter is not
 * marked as opened or read, and a note back cannot be used up by accident.
 */
export function SenderPreviewPage() {
  const { id } = useParams<{ id: string }>();
  const [token, setToken] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    getActiveDeliveryLink(id).then(
      (link) => {
        if (cancelled) return;
        if (link?.token) setToken(link.token);
        else setProblem('This letter has no share link to preview yet.');
      },
      () => {
        if (!cancelled) setProblem('Could not load the preview. Please try again.');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <div style={{ ['--desk-top' as string]: '51px' }}>
      <div className="flex h-11 items-center justify-between gap-x-4 whitespace-nowrap bg-[#1c0f07] px-4 text-sm text-[#e7dcc5]">
        <Link
          to={`/letters/${id ?? ''}`}
          className="inline-flex min-h-[44px] items-center gap-1.5 hover:text-[#fffdf7]"
        >
          <ArrowLeft className="h-4 w-4 text-[#c89a3f]" aria-hidden="true" />
          <span>Letter details</span>
        </Link>
        <span className="text-xs">Preview, not counted as opened</span>
      </div>
      {token ? (
        <RecipientLetterPage previewToken={token} />
      ) : (
        <p className="py-24 text-center text-sm text-[#cfcfc1]">{problem ?? 'Preparing the preview…'}</p>
      )}
    </div>
  );
}
