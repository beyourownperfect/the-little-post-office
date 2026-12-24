import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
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
import {
  getActiveDeliveryLink,
  getEnvelope,
  issueDeliveryLink,
} from '../../services/deliveryService';
import { getLetterRepository } from '../../services/letterRepository';
import { EnvelopePreview } from '../envelope/EnvelopePreview';

export function SendLetterPage() {
  const { id } = useParams<{ id: string }>();

  const [loading, setLoading] = useState(true);
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [title, setTitle] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [messageNote, setMessageNote] = useState<string | null>(null);
  const [envelope, setEnvelope] = useState<EnvelopeConfig>(() => createDefaultEnvelopeConfig());
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);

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
        if (cancelled) return;

        setTitle(formatLetterTitle(detail.letter));
        setRecipientName(env.recipientDisplayName || detail.letter.recipientName);
        setMessageNote(detail.letter.messageNote);
        setEnvelope(env);

        if (existingLink?.token) {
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
      const link = await issueDeliveryLink(id);
      if (link.token) {
        setToken(link.token);
        setShareUrl(buildShareUrl(link.token));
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
      // Readonly input remains visible so user can copy manually even inside WebViews.
      setCopied(false);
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
      // User dismissed share sheet — ignore silently.
    }
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-[#d6cbb3]">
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
          <ArrowLeft className="h-4 w-4 text-[#c49a48]" aria-hidden="true" />
          <span>Edit envelope</span>
        </Link>
        <Link
          to={`/letters/${id ?? ''}`}
          className="inline-flex min-h-[44px] items-center text-sm text-[#e5c378] hover:underline"
        >
          Letter details
        </Link>
      </div>

      <div className="text-center">
        <h1 className="text-3xl font-medium text-[#fbf4e4]">
          {shareUrl ? 'Your letter is sealed & ready' : 'Ready to seal your link?'}
        </h1>
        <p className="mt-1.5 text-sm text-[#d6cbb3]">
          {title} — share this private link only with the person it belongs to.
        </p>
      </div>

      <EnvelopePreview envelope={envelope} messageNote={messageNote} />

      {error && (
        <div role="alert" className="rounded-[10px] border border-[#d6989b] bg-[#f6dfdf] px-4 py-3 text-sm text-[#8e1b22]">
          {error}
        </div>
      )}

      <div className="paper-surface rounded-[14px] p-5 sm:p-6 space-y-4">
        {!shareUrl ? (
          <div className="text-center space-y-3">
            <p className="text-sm text-[#5c4e3c]">
              We will generate an unguessable private keepsake link. It never expires automatically — you can revoke access anytime from Letter Details.
            </p>
            <Button size="lg" disabled={issuing} onClick={() => void handleGenerateLink()}>
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{issuing ? 'Generating link…' : 'Create private share link'}</span>
            </Button>
          </div>
        ) : (
          <>
            <div>
              <label htmlFor="share-link-input" className="block text-xs font-mono-meta uppercase tracking-wider text-[#5c4e3c] mb-1.5">
                Private shareable link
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
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[#c49a48]/75 bg-[#fbf4e4] px-3 text-sm font-medium text-[#1c1b18] hover:bg-[#eedfbe]"
              >
                <MessageCircle className="h-4 w-4 text-[#1e5640]" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
              <a
                href={buildTelegramShareUrl(shareUrl, buildShareMessage(recipientName, shareUrl))}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[#c49a48]/75 bg-[#fbf4e4] px-3 text-sm font-medium text-[#1c1b18] hover:bg-[#eedfbe]"
              >
                <Send className="h-4 w-4 text-[#1b4b84]" aria-hidden="true" />
                <span>Telegram</span>
              </a>
              <a
                href={buildMailtoShareUrl('A handwritten letter for you', shareText)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[#c49a48]/75 bg-[#fbf4e4] px-3 text-sm font-medium text-[#1c1b18] hover:bg-[#eedfbe]"
              >
                <Mail className="h-4 w-4 text-[#8e1b22]" aria-hidden="true" />
                <span>Email</span>
              </a>
            </div>

            {token && (
              <div className="border-t border-[#d8c299] pt-4 flex flex-wrap items-center justify-between gap-2">
                <Link
                  to={`/l/${encodeURIComponent(token)}`}
                  className="inline-flex min-h-[42px] items-center gap-1.5 text-sm font-medium text-[#1b4b84] hover:underline"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span>Preview recipient view</span>
                </Link>
                <Link
                  to={`/letters/${id ?? ''}`}
                  className="text-sm text-[#5c4e3c] hover:text-[#1c1b18] underline"
                >
                  Go to Letter Details
                </Link>
              </div>
            )}

            {isLocalMode && (
              <p className="rounded-[8px] border border-[#c4a772] bg-[#fbf4e4] p-3 text-xs text-[#5c4e3c]">
                <strong>Local workspace mode:</strong> this link opens right here in this browser to preview the recipient journey. Connect a Supabase project in `.env.local` to share letters across phones and devices.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
