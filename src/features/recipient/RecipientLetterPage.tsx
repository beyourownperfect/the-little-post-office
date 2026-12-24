import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, MailOpen, ShieldAlert } from 'lucide-react';
import { Button } from '../../components/Button';
import {
  recordLetterReadEvent,
  resolveDelivery,
  type ResolvedDeliveryPayload,
} from '../../services/deliveryService';
import { EnvelopePreview } from '../envelope/EnvelopePreview';

/**
 * Phase 2 Recipient Arrival & Reading View (no account required).
 * Phase 3 adds the vibrant interactive pixel-art village & wax-seal opening animation
 * directly in front of this reliable reading experience.
 */
export function RecipientLetterPage() {
  const { token } = useParams<{ token: string }>();

  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<ResolvedDeliveryPayload | null>(null);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    // Defense-in-depth: prevent indexing of private recipient pages
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const result = await resolveDelivery(token!);
        if (!cancelled) {
          setPayload(result);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleOpenLetter() {
    setOpened(true);
    if (token) {
      void recordLetterReadEvent(token);
    }
  }

  async function handleDownloadPage(url: string, pageOrder: number) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error('Download failed');
      const blob = await response.blob();
      const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/png' ? 'png' : 'webp';
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = `letter-page-${pageOrder + 1}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-md py-20 text-center text-sm text-[#d6cbb3]">
        Checking the mailbox…
      </div>
    );
  }

  if (!payload) {
    return (
      <div className="mx-auto max-w-md py-12">
        <div className="paper-surface rounded-[14px] overflow-hidden text-center">
          <div className="airmail-stripe w-full" aria-hidden="true" />
          <div className="p-8 space-y-3">
            <ShieldAlert className="mx-auto h-9 w-9 text-[#8e1b22]" aria-hidden="true" />
            <h1 className="text-2xl font-medium text-[#1c1b18]">This letter is unavailable</h1>
            <p className="text-sm text-[#5c4e3c]">
              The link may have been revoked or mistyped. Please check with the sender if you believe this is a mistake.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!opened) {
    return (
      <div className="mx-auto max-w-lg py-6 sm:py-12 space-y-6">
        <div className="text-center">
          <p className="font-mono-meta text-xs uppercase tracking-[0.18em] text-[#e5c378]">
            You have mail
          </p>
          <h1 className="mt-2 text-3xl font-medium text-[#fbf4e4]">
            {payload.envelope.recipientDisplayName
              ? `A letter for ${payload.envelope.recipientDisplayName}`
              : 'A handwritten letter awaits you'}
          </h1>
          {payload.envelope.senderDisplayName && (
            <p className="mt-1 text-sm text-[#d6cbb3]">
              Sent by {payload.envelope.senderDisplayName}
            </p>
          )}
        </div>

        <EnvelopePreview
          envelope={{
            envelopeTheme: payload.envelope.envelopeTheme,
            stampTheme: payload.envelope.stampTheme,
            sealTheme: payload.envelope.sealTheme,
            senderDisplayName: payload.envelope.senderDisplayName,
            recipientDisplayName: payload.envelope.recipientDisplayName,
            displayDate: payload.envelope.displayDate,
          }}
          messageNote={payload.envelope.messageNote}
        />

        <div className="text-center space-y-2.5">
          <Button size="lg" className="w-full sm:w-auto px-8" onClick={() => void handleOpenLetter()}>
            <MailOpen className="h-4 w-4" aria-hidden="true" />
            <span>Open letter directly</span>
          </Button>
          <p className="text-xs text-[#d6cbb3]">
            Interactive pixel-art post office village arrives in Phase 3.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-medium text-[#fbf4e4]">
            {payload.letter.title || 'Handwritten letter'}
          </h1>
          {payload.envelope.senderDisplayName && (
            <p className="text-xs font-mono-meta text-[#e5c378]">
              From {payload.envelope.senderDisplayName}
            </p>
          )}
        </div>
        <Button variant="secondary" size="sm" onClick={() => setOpened(false)}>
          Fold back into envelope
        </Button>
      </div>

      {payload.envelope.messageNote && (
        <p className="paper-card rounded-[10px] px-4 py-3 text-sm italic text-[#5c4e3c]">
          “{payload.envelope.messageNote}”
        </p>
      )}

      <div className="space-y-6">
        {payload.letter.pages.map((page) => (
          <figure key={page.order} className="paper-surface rounded-[10px] p-3 sm:p-5 space-y-3">
            <img
              src={page.url}
              alt={`Handwritten letter page ${page.order + 1}`}
              className="mx-auto block h-auto w-full rounded-[2px] shadow-sm"
            />
            <figcaption className="flex items-center justify-between font-mono-meta text-xs text-[#5c4e3c]">
              <span>
                Page {page.order + 1} of {payload.letter.pageCount}
              </span>
              {payload.letter.allowDownload && (
                <button
                  type="button"
                  onClick={() => void handleDownloadPage(page.url, page.order)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[#1b4b84] hover:underline cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download</span>
                </button>
              )}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
