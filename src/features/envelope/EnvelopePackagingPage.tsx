import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { Button } from '../../components/Button';
import {
  ENVELOPE_THEME_LIST,
  SEAL_THEME_LIST,
  STAMP_THEME_LIST,
  createDefaultEnvelopeConfig,
  type EnvelopeConfig,
} from '../../domain/envelope';
import { formatLetterTitle } from '../../domain/letter';
import { getEnvelope, saveEnvelope } from '../../services/deliveryService';
import { getLetterRepository } from '../../services/letterRepository';
import { useAuth } from '../auth/AuthContext';
import { EnvelopePreview } from './EnvelopePreview';

export function EnvelopePackagingPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [letterLabel, setLetterLabel] = useState('');
  const [pageCount, setPageCount] = useState(0);

  const [envelope, setEnvelope] = useState<EnvelopeConfig>(() =>
    createDefaultEnvelopeConfig({ senderDisplayName: user?.displayName ?? '' }),
  );
  const [messageNote, setMessageNote] = useState('');
  const [allowDownload, setAllowDownload] = useState(true);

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
        const existingEnv = await getEnvelope(id!);
        if (cancelled) return;
        setLetterLabel(formatLetterTitle(detail.letter));
        setPageCount(detail.pages.length);
        setMessageNote(detail.letter.messageNote ?? '');
        setAllowDownload(detail.letter.allowDownload);
        setEnvelope({
          ...existingEnv,
          senderDisplayName: existingEnv.senderDisplayName || user?.displayName || '',
          recipientDisplayName: existingEnv.recipientDisplayName || detail.letter.recipientName,
        });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load envelope studio.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [id, user?.displayName]);

  async function handleSave(skipToSend = false) {
    if (!id) return;
    if (pageCount < 1) {
      setError('Add at least one handwritten page before sealing the envelope.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveEnvelope(id, envelope);
      await getLetterRepository().updateLetterMetadata(id, {
        recipientName: envelope.recipientDisplayName || undefined,
        messageNote: messageNote.trim() || null,
        allowDownload,
      });
      navigate(skipToSend ? `/letters/${id}/send` : `/letters/${id}/send`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save envelope.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-[#d6cbb3]">
        Setting out envelopes and sealing wax…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={`/letters/${id ?? ''}/pages`}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-[#e7dcc5] hover:text-[#fffdf7] transition-colors"
        >
          <ArrowLeft className="h-4 w-4 text-[#c49a48]" aria-hidden="true" />
          <span>Back to pages</span>
        </Link>

        <Button
          variant="secondary"
          size="sm"
          disabled={saving || pageCount < 1}
          onClick={() => void handleSave(true)}
        >
          <Sparkles className="h-4 w-4 text-[#8e1b22]" aria-hidden="true" />
          <span>Skip &amp; send as is</span>
        </Button>
      </div>

      <div>
        <h1 className="text-3xl font-medium text-[#fbf4e4]">Package your letter</h1>
        <p className="mt-1 text-sm text-[#d6cbb3]">
          {letterLabel} · {pageCount} {pageCount === 1 ? 'page' : 'pages'}. Every detail below is optional.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-[10px] border border-[#d6989b] bg-[#f6dfdf] px-4 py-3 text-sm text-[#8e1b22]">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-start">
        {/* Live Envelope Preview */}
        <div className="space-y-3 lg:sticky lg:top-24">
          <EnvelopePreview envelope={envelope} messageNote={messageNote.trim() || null} />
          <p className="text-center font-mono-meta text-xs text-[#d6cbb3]">
            Live preview — your recipient sees this sealed before opening.
          </p>
        </div>

        {/* Customization Panel */}
        <div className="paper-surface rounded-[14px] p-5 sm:p-6 space-y-6">
          {/* Envelope style */}
          <section className="space-y-2.5">
            <h2 className="text-lg font-medium text-[#1c1b18]">Envelope style</h2>
            <div className="grid grid-cols-2 gap-2.5">
              {ENVELOPE_THEME_LIST.map((theme) => {
                const selected = envelope.envelopeTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => setEnvelope((prev) => ({ ...prev, envelopeTheme: theme.id }))}
                    className={`flex min-h-[60px] flex-col justify-between rounded-[8px] border p-2.5 text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-[#8e1b22] ring-2 ring-[#8e1b22]/30 bg-[#fffdf8]'
                        : 'border-[#d6c3a1] bg-[#fbf4e4] hover:border-[#c49a48]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-4 w-6 rounded-[2px] border shrink-0"
                        style={{ backgroundColor: theme.bgHex, borderColor: theme.paperEdgeHex }}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-semibold text-[#1c1b18] leading-tight">
                        {theme.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Postage stamp */}
          <section className="space-y-2.5 border-t border-[#d8c299] pt-5">
            <h2 className="text-lg font-medium text-[#1c1b18]">Postage stamp</h2>
            <div className="grid grid-cols-3 gap-2">
              {STAMP_THEME_LIST.map((stamp) => {
                const selected = envelope.stampTheme === stamp.id;
                return (
                  <button
                    key={stamp.id}
                    type="button"
                    onClick={() => setEnvelope((prev) => ({ ...prev, stampTheme: stamp.id }))}
                    className={`flex min-h-[54px] flex-col items-center justify-center rounded-[6px] border px-2 py-1.5 text-center transition-all cursor-pointer ${
                      selected
                        ? 'border-[#8e1b22] ring-2 ring-[#8e1b22]/30 bg-[#fffdf8]'
                        : 'border-[#d6c3a1] bg-[#fbf4e4] hover:border-[#c49a48]'
                    }`}
                  >
                    <span
                      className="font-mono-meta text-xs font-bold"
                      style={{ color: stamp.inkHex }}
                    >
                      {stamp.valueText}
                    </span>
                    <span className="text-[11px] text-[#5c4e3c] leading-tight mt-0.5">
                      {stamp.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Wax seal */}
          <section className="space-y-2.5 border-t border-[#d8c299] pt-5">
            <h2 className="text-lg font-medium text-[#1c1b18]">Wax seal</h2>
            <div className="grid grid-cols-3 gap-2">
              {SEAL_THEME_LIST.map((seal) => {
                const selected = envelope.sealTheme === seal.id;
                return (
                  <button
                    key={seal.id}
                    type="button"
                    onClick={() => setEnvelope((prev) => ({ ...prev, sealTheme: seal.id }))}
                    className={`flex min-h-[54px] items-center gap-2 rounded-[8px] border px-2.5 py-1.5 text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-[#8e1b22] ring-2 ring-[#8e1b22]/30 bg-[#fffdf8]'
                        : 'border-[#d6c3a1] bg-[#fbf4e4] hover:border-[#c49a48]'
                    }`}
                  >
                    <span
                      className="h-5 w-5 shrink-0 rounded-full border shadow-sm"
                      style={{ backgroundColor: seal.waxHex, borderColor: seal.rimHex }}
                      aria-hidden="true"
                    />
                    <span className="text-[11px] font-medium text-[#1c1b18] leading-tight">
                      {seal.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Optional addressing fields */}
          <section className="space-y-3.5 border-t border-[#d8c299] pt-5">
            <h2 className="text-lg font-medium text-[#1c1b18]">
              Addressing <span className="text-sm font-normal text-[#5c4e3c]">(optional)</span>
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="env-to" className="block text-xs font-medium text-[#1c1b18] mb-1">
                  To
                </label>
                <input
                  id="env-to"
                  type="text"
                  maxLength={80}
                  value={envelope.recipientDisplayName}
                  onChange={(e) =>
                    setEnvelope((prev) => ({ ...prev, recipientDisplayName: e.target.value }))
                  }
                  placeholder="Recipient name"
                  className="w-full min-h-[42px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 text-sm text-[#1c1b18]"
                />
              </div>
              <div>
                <label htmlFor="env-from" className="block text-xs font-medium text-[#1c1b18] mb-1">
                  From
                </label>
                <input
                  id="env-from"
                  type="text"
                  maxLength={80}
                  value={envelope.senderDisplayName}
                  onChange={(e) =>
                    setEnvelope((prev) => ({ ...prev, senderDisplayName: e.target.value }))
                  }
                  placeholder="Your name"
                  className="w-full min-h-[42px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 text-sm text-[#1c1b18]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="env-date" className="block text-xs font-medium text-[#1c1b18] mb-1">
                Postmark date
              </label>
              <input
                id="env-date"
                type="date"
                value={envelope.displayDate ?? ''}
                onChange={(e) =>
                  setEnvelope((prev) => ({ ...prev, displayDate: e.target.value || null }))
                }
                className="w-full min-h-[42px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 text-sm text-[#1c1b18]"
              />
            </div>

            <div>
              <label htmlFor="env-note" className="block text-xs font-medium text-[#1c1b18] mb-1">
                Short delivery note
              </label>
              <textarea
                id="env-note"
                rows={2}
                maxLength={500}
                value={messageNote}
                onChange={(e) => setMessageNote(e.target.value)}
                placeholder="e.g., Read this with a warm cup of chai."
                className="w-full rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 py-2 text-sm text-[#1c1b18]"
              />
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={allowDownload}
                onChange={(e) => setAllowDownload(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#8e1b22]"
              />
              <span className="text-sm text-[#1c1b18]">
                Allow recipient to download letter pages
                <span className="block text-xs text-[#5c4e3c]">
                  Only processed vintage pages are shared; raw originals stay private.
                </span>
              </span>
            </label>
          </section>

          <Button
            size="lg"
            className="w-full"
            disabled={saving || pageCount < 1}
            onClick={() => void handleSave(false)}
          >
            <span>{saving ? 'Sealing envelope…' : 'Seal & prepare share link'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
