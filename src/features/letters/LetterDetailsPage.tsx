import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Image,
  Mail,
  RefreshCw,
  ShieldOff,
  Trash2,
} from 'lucide-react';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { StatusBadge } from '../../components/StatusBadge';
import { buildShareUrl } from '../../domain/delivery';
import { createDefaultEnvelopeConfig, type EnvelopeConfig } from '../../domain/envelope';
import {
  formatLetterTitle,
  formatShortDate,
  isLetterSealed,
  type LetterEvent,
  type LetterEventType,
  type LetterSummary,
} from '../../domain/letter';
import {
  deleteLocalEnvelopeAndLinks,
  getActiveDeliveryLink,
  getEnvelope,
  revokeDeliveryLink,
  rotateDeliveryLink,
} from '../../services/deliveryService';
import { getLetterRepository } from '../../services/letterRepository';
import { EnvelopePreview } from '../envelope/EnvelopePreview';

const EVENT_LABELS: Record<LetterEventType, string> = {
  created: 'Letter created',
  sent: 'First sealed & sent',
  link_issued: 'Share link issued',
  opened: 'Opened by recipient',
  read: 'Read completely',
  revoked: 'Access revoked',
};

export function LetterDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [letter, setLetter] = useState<LetterSummary | null>(null);
  const [events, setEvents] = useState<LetterEvent[]>([]);
  const [envelope, setEnvelope] = useState<EnvelopeConfig>(() => createDefaultEnvelopeConfig());
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [confirmKind, setConfirmKind] = useState<'rotate' | 'revoke' | 'delete' | null>(null);

  const loadAll = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await getLetterRepository().getLetter(id);
      if (!detail) {
        setError('Letter not found.');
        setLetter(null);
        return;
      }
      const env = await getEnvelope(id);
      const link = await getActiveDeliveryLink(id);
      setLetter(detail.letter);
      setEvents(detail.events);
      setEnvelope(env);
      setActiveToken(link?.token ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load letter details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCopy() {
    if (!activeToken) return;
    try {
      await navigator.clipboard.writeText(buildShareUrl(activeToken));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function executeRotateLink() {
    if (!id) return;
    setBusy(true);
    setError(null);
    try {
      await rotateDeliveryLink(id);
      setConfirmKind(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not issue new link.');
    } finally {
      setBusy(false);
    }
  }

  async function executeRevoke() {
    if (!id) return;
    setBusy(true);
    setError(null);
    try {
      await revokeDeliveryLink(id);
      setConfirmKind(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke access.');
    } finally {
      setBusy(false);
    }
  }

  async function executeDelete() {
    if (!letter) return;
    setBusy(true);
    try {
      await deleteLocalEnvelopeAndLinks(letter.id);
      await getLetterRepository().deleteLetter(letter.id);
      navigate('/letters', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete letter.');
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-[#d6cbb3]">
        Opening letter ledger…
      </div>
    );
  }

  if (!letter) {
    return (
      <div className="paper-surface mx-auto max-w-md p-8 text-center">
        <p className="text-[#1c1b18]">{error ?? 'Letter not found.'}</p>
        <Link to="/letters" className="mt-4 inline-block text-sm font-medium text-[#8e1b22] underline">
          Return to My Letters
        </Link>
      </div>
    );
  }

  const shareUrl = activeToken ? buildShareUrl(activeToken) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/letters"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-[#e7dcc5] hover:text-[#fffdf7]"
        >
          <ArrowLeft className="h-4 w-4 text-[#c49a48]" aria-hidden="true" />
          <span>My letters</span>
        </Link>
        <StatusBadge status={letter.status} />
      </div>

      <div>
        <h1 className="text-3xl font-medium text-[#fbf4e4]">{formatLetterTitle(letter)}</h1>
        <p className="mt-1 font-semibold text-[13px] text-[#d6cbb3]">
          {letter.pageCount} {letter.pageCount === 1 ? 'page' : 'pages'} · Downloads {letter.allowDownload ? 'enabled' : 'disabled'} · Updated {formatShortDate(letter.updatedAt)}
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-[10px] border border-[#d6989b] bg-[#f6dfdf] px-4 py-3 text-sm text-[#8e1b22]">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-start">
        <div className="space-y-4">
          <EnvelopePreview envelope={envelope} />
          {isLetterSealed(letter.status) ? (
            <p className="text-sm text-[#d6cbb3]">
              This letter is sealed, so its pages and envelope can&apos;t change. To edit it, revoke
              the link first.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Link
                to={`/letters/${letter.id}/pages`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#c49a48]/70 bg-[#fbf4e4] px-4 text-sm font-medium text-[#1c1b18] hover:bg-[#eedfbe]"
              >
                <Image className="h-4 w-4" aria-hidden="true" />
                <span>Edit pages</span>
              </Link>
              <Link
                to={`/letters/${letter.id}/envelope`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#c49a48]/70 bg-[#fbf4e4] px-4 text-sm font-medium text-[#1c1b18] hover:bg-[#eedfbe]"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>Edit envelope</span>
              </Link>
            </div>
          )}
        </div>

        <div className="space-y-5">
          {/* Private Link Controls */}
          <section className="paper-surface p-5 space-y-4">
            <h2 className="text-xl font-medium text-[#1c1b18]">Delivery link</h2>

            {shareUrl ? (
              <div className="space-y-3">
                <input
                  type="text"
                  readOnly
                  aria-label="Active private share link"
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full min-h-[42px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 font-semibold text-[13px] text-[#1c1b18]"
                />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => void handleCopy()}>
                    {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                    <span>{copied ? 'Copied!' : 'Copy link'}</span>
                  </Button>
                  <Link
                    to={`/letters/${letter.id}/preview`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#c49a48]/75 bg-[#fbf4e4] px-3 text-sm font-medium text-[#1b4b84] hover:bg-[#eedfbe]"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    <span>Preview</span>
                  </Link>
                  <Button variant="secondary" size="sm" disabled={busy} onClick={() => setConfirmKind('rotate')}>
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>New link</span>
                  </Button>
                  <Button variant="danger" size="sm" disabled={busy} onClick={() => setConfirmKind('revoke')}>
                    <ShieldOff className="h-4 w-4" aria-hidden="true" />
                    <span>Revoke</span>
                  </Button>
                </div>
                <p className="text-xs text-[#5c4e3c]">
                  This keepsake link does not expire automatically. Revoking cuts off access immediately.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-[#5c4e3c]">
                  {letter.status === 'revoked'
                    ? 'Access to the previous link was revoked. You can issue a fresh link anytime.'
                    : isLetterSealed(letter.status)
                      ? 'The link you shared still works, but it can’t be shown here. A new link would replace it.'
                      : 'This letter has not been shared yet.'}
                </p>
                {letter.status === 'draft' ? (
                  <Link
                    to={`/letters/${letter.id}/${letter.pageCount < 1 ? 'pages' : 'send'}`}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#c49a48]/55 bg-[#8e1b22] px-4 text-[15px] font-medium text-[#fff7eb] shadow-sm hover:bg-[#6f1218]"
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    <span>{letter.pageCount < 1 ? 'Add pages' : 'Create share link'}</span>
                  </Link>
                ) : (
                  <Button
                    disabled={busy || letter.pageCount < 1}
                    onClick={() =>
                      letter.status === 'revoked' ? void executeRotateLink() : setConfirmKind('rotate')
                    }
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    <span>Issue new share link</span>
                  </Button>
                )}
              </div>
            )}
          </section>

          {/* One-Shot Recipient Echo (when left by recipient) */}
          {letter.recipientEcho && (
            <section className="paper-surface p-5 space-y-2 border-l-4 border-l-[#1e5640]">
              <p className="font-semibold text-[13px] text-[#1e5640]">
                Note back from recipient
              </p>
              <p className="font-serif-display text-lg leading-relaxed text-[#1c1b18]">
                “{letter.recipientEcho}”
              </p>
              {letter.recipientEchoAt && (
                <p className="font-semibold text-[13px] text-[#5c4e3c]">
                  {new Intl.DateTimeFormat(undefined, {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  }).format(new Date(letter.recipientEchoAt))}
                </p>
              )}
            </section>
          )}

          {/* Minimal Event Timeline */}
          <section className="paper-surface p-5 space-y-3">
            <h2 className="text-xl font-medium text-[#1c1b18]">Postmark history</h2>
            {events.length === 0 ? (
              <p className="text-sm text-[#5c4e3c]">No activity recorded yet.</p>
            ) : (
              <ul className="space-y-2">
                {events.map((ev) => (
                  <li key={ev.id} className="flex items-center justify-between gap-2 text-sm border-b border-[#e4d3b0] pb-2 last:border-0 last:pb-0">
                    <span className="text-[#1c1b18]">{EVENT_LABELS[ev.eventType]}</span>
                    <span className="font-semibold text-[13px] text-[#5c4e3c]">
                      {new Intl.DateTimeFormat(undefined, {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      }).format(new Date(ev.createdAt))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="pt-1">
            <Button variant="danger" size="sm" disabled={busy} onClick={() => setConfirmKind('delete')}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Delete letter &amp; photographs</span>
            </Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmKind === 'rotate'}
        title="Issue a new share link?"
        description="The previous share link will stop working immediately. The puzzle and delivery time stay the same."
        confirmLabel="Issue new link"
        danger={false}
        busy={busy}
        onConfirm={() => void executeRotateLink()}
        onCancel={() => setConfirmKind(null)}
      />
      <ConfirmDialog
        open={confirmKind === 'revoke'}
        title="Revoke access to this letter?"
        description="Recipients will no longer be able to open the link online. You can then edit the letter, or issue a fresh link later."
        confirmLabel="Revoke access"
        busy={busy}
        onConfirm={() => void executeRevoke()}
        onCancel={() => setConfirmKind(null)}
      />
      <ConfirmDialog
        open={confirmKind === 'delete'}
        title={`Delete “${formatLetterTitle(letter)}”?`}
        description="This permanently removes the letter, its envelope, delivery link, and all uploaded photographs."
        confirmLabel="Delete permanently"
        busy={busy}
        onConfirm={() => void executeDelete()}
        onCancel={() => setConfirmKind(null)}
      />
    </div>
  );
}
