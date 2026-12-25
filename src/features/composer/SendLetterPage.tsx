import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Mail,
  MessageCircle,
  Send,
  Share2,
} from 'lucide-react';
import { isLocalMode } from '../../app/config';
import { Button } from '../../components/Button';
import {
  buildMailtoShareUrl,
  buildShareMessage,
  buildShareUrl,
  buildTelegramShareUrl,
  buildWhatsAppShareUrl,
  canUseNativeShare,
} from '../../domain/delivery';
import { createDefaultEnvelopeConfig, type EnvelopeConfig } from '../../domain/envelope';
import { formatLetterTitle } from '../../domain/letter';
import { buildLockWhisperMessage } from '../../domain/lock';
import {
  getActiveDeliveryLink,
  getEnvelope,
  issueDeliveryLink,
} from '../../services/deliveryService';
import { getLetterRepository } from '../../services/letterRepository';
import { EnvelopePreview } from '../envelope/EnvelopePreview';
import type { PendingSendOptions } from '../envelope/EnvelopePackagingPage';

const SEALING_DRAFT_KEY = 'lpo:pending_send_options:';

export function SendLetterPage() {
  const { id } = useParams<{ id: string }>();

  const [loading, setLoading] = useState(true);
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedWhisper, setCopiedWhisper] = useState(false);

  const [title, setTitle] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [messageNote, setMessageNote] = useState<string | null>(null);
  const [envelope, setEnvelope] = useState<EnvelopeConfig>(() => createDefaultEnvelopeConfig());
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [pendingOpts, setPendingOpts] = useState<PendingSendOptions | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const repo = getLetterRepository();
        const detail = await repo.getLetter(id!);
        if (!detail) {
          setError('Letter not found.');
          return;
        }
        const env = await getEnvelope(id!);
        const existingLink = await getActiveDeliveryLink(id!);

        let opts: PendingSendOptions | null = null;
        try {
          const raw = window.sessionStorage.getItem(`${SEALING_DRAFT_KEY}${id}`);
          if (raw) opts = JSON.parse(raw) as PendingSendOptions;
        } catch {
          opts = null;
        }

        if (cancelled) return;
        setTitle(formatLetterTitle(detail.letter));
        setRecipientName(env.recipientDisplayName || detail.letter.recipientName);
        setMessageNote(detail.letter.messageNote);
        setEnvelope(env);
        setPendingOpts(opts);

        if (existingLink?.token && !opts) {
          setToken(existingLink.token);
          setShareUrl(buildShareUrl(existingLink.token));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not prepare letter delivery.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleGenerateLink() {
    if (!id) return;
    setIssuing(true);
    setError(null);
    try {
      const link = await issueDeliveryLink(id, {
        lockType: pendingOpts?.lockType ?? 'none',
        lockHint: pendingOpts?.lockHint ?? '',
        lockSecret: pendingOpts?.lockSecret ?? '',
        scheduledDeliveryAt: pendingOpts?.scheduledDeliveryAt ?? null,
      });
      if (link.token) {
        setToken(link.token);
        setShareUrl(buildShareUrl(link.token));
      }
      try {
        window.sessionStorage.removeItem(`${SEALING_DRAFT_KEY}${id}`);
      } catch {
        // Ignore
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate private link.');
    } finally {
      setIssuing(false);
    }
  }

  async function handleCopy() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  const whisperText =
    pendingOpts && (pendingOpts.lockType === 'dial_code' || pendingOpts.lockType === 'word_cipher')
      ? buildLockWhisperMessage(pendingOpts.lockType, pendingOpts.lockHint, pendingOpts.lockSecret)
      : '';

  async function handleCopyWhisper() {
    if (!whisperText) return;
    try {
      await navigator.clipboard.writeText(whisperText);
      setCopiedWhisper(true);
      window.setTimeout(() => setCopiedWhisper(false), 2200);
    } catch {
      setCopiedWhisper(false);
    }
  }

  async function handleNativeShare() {
    if (!shareUrl || !canUseNativeShare()) return;
    try {
      await navigator.share({
        title: 'A handwritten letter for you',
        text: buildShareMessage(recipientName, shareUrl),
        url: shareUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-[#cfcfc1]">
        Preparing your wax-sealed letter…
      </div>
    );
  }

  const shareText = shareUrl ? buildShareMessage(recipientName, shareUrl) : '';

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={`/letters/${id ?? ''}/envelope`}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-[#e7dcc5] hover:text-[#fffdf7] transition-colors"
        >
          <ArrowLeft className="h-4 w-4 text-[#c89a3f]" aria-hidden="true" />
          <span>Edit parcel</span>
        </Link>
        <Link to={`/letters/${id ?? ''}`} className="inline-flex min-h-[44px] items-center text-sm text-[#e5c378] hover:underline">
          Letter details
        </Link>
      </div>

      <div className="text-center">
        <h1 className="text-3xl font-medium text-[#fbf3e2]">
          {shareUrl ? 'Your letter is sealed & ready' : 'Mint your private delivery link'}
        </h1>
        <p className="mt-1.5 text-sm text-[#cfcfc1]">
          {title} — share this private link only with the person it belongs to.
        </p>
      </div>

      <EnvelopePreview envelope={envelope} messageNote={messageNote} />

      {error && (
        <div role="alert" className="rounded-[10px] border border-[#d6989b] bg-[#f6dfdf] px-4 py-3 text-sm text-[#961e26]">
          {error}
        </div>
      )}

      <div className="paper-surface rounded-[14px] p-5 sm:p-6 space-y-4">
        {!shareUrl ? (
          <div className="text-center space-y-3">
            <p className="text-sm text-[#5c4e3c]">
              {pendingOpts?.lockType && pendingOpts.lockType !== 'none'
                ? 'Your tactile puzzle lock and keepsake are armed. Create the private share link below.'
                : 'We will generate an unguessable private keepsake link. It never expires automatically.'}
            </p>
            <Button size="lg" disabled={issuing} onClick={() => void handleGenerateLink()}>
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{issuing ? 'Sealing link…' : 'Create private share link'}</span>
            </Button>
          </div>
        ) : (
          <>
            <div>
              <label htmlFor="share-link-input" className="block text-xs font-mono-meta uppercase tracking-wider text-[#5c4e3c] mb-1.5">
                Message 1 · Private share link
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="share-link-input"
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-h-[44px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 font-mono-meta text-xs text-[#1c1b18]"
                />
                <Button onClick={() => void handleCopy()}>
                  {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                  <span>{copied ? 'Copied!' : 'Copy link'}</span>
                </Button>
              </div>
            </div>

            {whisperText && (
              <div className="rounded-[10px] border border-dashed border-[#961e26] bg-[#fbf3e2] p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-mono-meta uppercase tracking-wider text-[#961e26]">
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Message 2 · Separate clue &amp; secret for WhatsApp</span>
                </div>
                <pre className="whitespace-pre-wrap font-mono-meta text-xs text-[#1c1b18]">
                  {whisperText}
                </pre>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={() => void handleCopyWhisper()}>
                    {copiedWhisper ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                    <span>{copiedWhisper ? 'Clue copied!' : 'Copy clue & code'}</span>
                  </Button>
                  <a
                    href={buildWhatsAppShareUrl(whisperText)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[#c89a3f]/75 bg-[#fbf3e2] px-3 text-sm font-medium text-[#1c1b18] hover:bg-[#eedfbe]"
                  >
                    <MessageCircle className="h-4 w-4 text-[#1e5640]" aria-hidden="true" />
                    <span>Send clue on WhatsApp</span>
                  </a>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              {canUseNativeShare() && (
                <Button variant="secondary" size="sm" onClick={() => void handleNativeShare()}>
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  <span>Share…</span>
                </Button>
              )}
              <a
                href={buildWhatsAppShareUrl(shareText)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[#c89a3f]/75 bg-[#fbf3e2] px-3 text-sm font-medium text-[#1c1b18] hover:bg-[#eedfbe]"
              >
                <MessageCircle className="h-4 w-4 text-[#1e5640]" aria-hidden="true" />
                <span>WhatsApp link</span>
              </a>
              <a
                href={buildTelegramShareUrl(shareUrl, buildShareMessage(recipientName, shareUrl))}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[#c89a3f]/75 bg-[#fbf3e2] px-3 text-sm font-medium text-[#1c1b18] hover:bg-[#eedfbe]"
              >
                <Send className="h-4 w-4 text-[#1e3e6e]" aria-hidden="true" />
                <span>Telegram</span>
              </a>
              <a
                href={buildMailtoShareUrl('A handwritten letter for you', shareText)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[#c89a3f]/75 bg-[#fbf3e2] px-3 text-sm font-medium text-[#1c1b18] hover:bg-[#eedfbe]"
              >
                <Mail className="h-4 w-4 text-[#961e26]" aria-hidden="true" />
                <span>Email</span>
              </a>
            </div>

            {token && (
              <div className="border-t border-[#d4b986] pt-4 flex flex-wrap items-center justify-between gap-2">
                <Link
                  to={`/l/${encodeURIComponent(token)}`}
                  className="inline-flex min-h-[42px] items-center gap-1.5 text-sm font-medium text-[#1e3e6e] hover:underline"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span>Test recipient puzzle &amp; opening</span>
                </Link>
                <Link to={`/letters/${id ?? ''}`} className="text-sm text-[#5c4e3c] hover:text-[#1c1b18] underline">
                  Go to Letter Details
                </Link>
              </div>
            )}

            {isLocalMode && (
              <p className="rounded-[8px] border border-[#c4a772] bg-[#fbf3e2] p-3 text-xs text-[#5c4e3c]">
                <strong>Local workspace mode:</strong> this link opens right here in this browser. Connect Supabase in `.env.local` to share across devices.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
