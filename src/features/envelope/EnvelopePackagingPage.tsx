import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock, Lock, Sparkles } from 'lucide-react';
import { Button } from '../../components/Button';
import { KeepsakeEmblem } from '../../components/KeepsakeEmblem';
import {
  ATMOSPHERE_LIST,
  ENVELOPE_THEME_LIST,
  KEEPSAKE_LIST,
  LOCK_TYPES,
  SEAL_THEME_LIST,
  STAMP_THEME_LIST,
  createDefaultEnvelopeConfig,
  type EnvelopeConfig,
  type LockType,
} from '../../domain/envelope';
import {
  playBrassSlam,
  playPaperSlide,
  playStampThump,
  playWaxPress,
} from '../../domain/foley';
import { formatLetterTitle } from '../../domain/letter';
import { LOCK_META, normalizeLockSecret, validateLockSecret } from '../../domain/lock';
import { getEnvelope, saveEnvelope } from '../../services/deliveryService';
import { getLetterRepository } from '../../services/letterRepository';
import { useAuth } from '../auth/AuthContext';
import { EnvelopePreview } from './EnvelopePreview';
import { HoldToSealButton } from './HoldToSealButton';

type SealStage = 'edit' | 'fold' | 'stamp' | 'postmark' | 'wax';

const SEALING_DRAFT_KEY = 'lpo:pending_send_options:';

export interface PendingSendOptions {
  lockType: LockType;
  lockHint: string;
  lockSecret: string;
  scheduledDeliveryAt: string | null;
}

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

  const [lockType, setLockType] = useState<LockType>('none');
  const [lockHint, setLockHint] = useState('');
  const [lockSecret, setLockSecret] = useState('');
  const [deliveryTiming, setDeliveryTiming] = useState<'now' | 'evening' | 'custom'>('now');
  const [customDateTime, setCustomDateTime] = useState('');

  const [sealStage, setSealStage] = useState<SealStage>('edit');
  const [shake, setShake] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const detail = await getLetterRepository().getLetter(id!);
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
          setError(err instanceof Error ? err.message : 'Could not load envelope workbench.');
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

  function computeScheduledIso(): string | null {
    if (deliveryTiming === 'now') return null;
    if (deliveryTiming === 'evening') {
      const target = new Date();
      target.setHours(20, 0, 0, 0);
      if (target.getTime() <= Date.now()) {
        target.setDate(target.getDate() + 1);
      }
      return target.toISOString();
    }
    if (!customDateTime) return null;
    const d = new Date(customDateTime);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  function validateBeforeSave(): boolean {
    if (pageCount < 1) {
      setError('Add at least one handwritten page before sealing the envelope.');
      return false;
    }
    if (lockType === 'dial_code' || lockType === 'word_cipher') {
      const check = validateLockSecret(lockType, lockSecret);
      if (!check.ok) {
        setError(check.error ?? 'Check your secret lock code.');
        return false;
      }
    }
    return true;
  }

  async function persistAndProceed() {
    if (!id || !validateBeforeSave()) return;
    setSaving(true);
    setError(null);
    try {
      await saveEnvelope(id, envelope);
      await getLetterRepository().updateLetterMetadata(id, {
        recipientName: envelope.recipientDisplayName || undefined,
        messageNote: messageNote.trim() || null,
        allowDownload,
      });
      const pending: PendingSendOptions = {
        lockType,
        lockHint: lockHint.trim(),
        lockSecret: normalizeLockSecret(lockType, lockSecret),
        scheduledDeliveryAt: computeScheduledIso(),
      };
      try {
        window.sessionStorage.setItem(`${SEALING_DRAFT_KEY}${id}`, JSON.stringify(pending));
      } catch {
        // Ignore sessionStorage errors in restricted WebViews
      }
      navigate(`/letters/${id}/send`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save envelope.');
    } finally {
      setSaving(false);
    }
  }

  function startRitual() {
    setError(null);
    if (!validateBeforeSave()) return;
    playPaperSlide();
    setSealStage('fold');
  }

  function advanceRitual() {
    if (sealStage === 'fold') {
      playPaperSlide();
      setSealStage('stamp');
    } else if (sealStage === 'stamp') {
      playStampThump();
      setSealStage('postmark');
    } else if (sealStage === 'postmark') {
      playBrassSlam();
      setShake(true);
      window.setTimeout(() => setShake(false), 260);
      setSealStage('wax');
    } else if (sealStage === 'wax') {
      playWaxPress();
      setShake(true);
      window.setTimeout(() => {
        setShake(false);
        void persistAndProceed();
      }, 360);
    }
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-[#cfcfc1]">
        Setting out envelopes, keepsakes, and brass locks…
      </div>
    );
  }

  // Mindful 4-step tactile sealing ritual overlay
  if (sealStage !== 'edit') {
    const stageCopy: Record<Exclude<SealStage, 'edit'>, { kicker: string; heading: string; desc: string; cta: string }> = {
      fold: {
        kicker: 'Step 1 of 4 · Mindful Folding',
        heading: 'Fold your letter gently',
        desc: `Tucking ${envelope.keepsake === 'none' ? 'your pages' : `a ${KEEPSAKE_LIST.find((k) => k.id === envelope.keepsake)?.label.toLowerCase() ?? 'keepsake'}`} safely inside before sliding into the envelope.`,
        cta: 'Fold & tuck inside',
      },
      stamp: {
        kicker: 'Step 2 of 4 · Postage',
        heading: 'Affix the postage stamp',
        desc: 'Press the perforated stamp firmly onto the upper-right corner.',
        cta: 'Press stamp down',
      },
      postmark: {
        kicker: 'Step 3 of 4 · Brass Postmark',
        heading: 'Cancel with the brass postmark',
        desc: 'Mark the date this letter began its journey.',
        cta: 'Stamp the postmark',
      },
      wax: {
        kicker: 'Step 4 of 4 · Final Seal',
        heading: 'Seal the envelope',
        desc: 'Press and hold the wax stamp to close this letter.',
        cta: saving ? 'Sealing…' : 'Seal',
      },
    };
    const info = stageCopy[sealStage];

    return (
      <div className="mx-auto max-w-xl py-6 space-y-5 text-center">
        <div className={`walnut-tray rounded-[16px] p-4 sm:p-6 ${shake ? 'animate-desk-shake' : ''}`}>
          <div className="baize-mat rounded-[12px] p-5 sm:p-6 space-y-5">
            <div className="space-y-1">
              <p className="font-mono-meta text-xs uppercase tracking-[0.18em] text-[#e5c378]">
                {info.kicker}
              </p>
              <h1 className="text-2xl sm:text-3xl font-medium text-[#fbf3e2]">
                {info.heading}
              </h1>
              <p className="text-sm text-[#cfcfc1]">{info.desc}</p>
            </div>

            <div className={sealStage === 'stamp' ? 'animate-stamp-thump' : ''}>
              <EnvelopePreview envelope={envelope} messageNote={messageNote.trim() || null} />
            </div>

            {error && (
              <p role="alert" className="rounded-[8px] border border-[#d6989b] bg-[#f6dfdf] px-3 py-2 text-sm text-[#961e26]">
                {error}
              </p>
            )}

            <div className="flex flex-col items-center gap-3 pt-1">
              {sealStage === 'wax' ? (
                <HoldToSealButton
                  sealTheme={envelope.sealTheme}
                  disabled={saving}
                  onSealed={advanceRitual}
                />
              ) : (
                <Button size="lg" disabled={saving} onClick={advanceRitual}>
                  {info.cta}
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="!text-[#e5c378] hover:!bg-[#1d4737]"
                disabled={saving}
                onClick={() => void persistAndProceed()}
              >
                Skip ritual &amp; save
              </Button>
            </div>
          </div>
        </div>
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
          <ArrowLeft className="h-4 w-4 text-[#c89a3f]" aria-hidden="true" />
          <span>Back to pages</span>
        </Link>

        <Button
          variant="secondary"
          size="sm"
          disabled={saving || pageCount < 1}
          onClick={() => void persistAndProceed()}
        >
          <Sparkles className="h-4 w-4 text-[#961e26]" aria-hidden="true" />
          <span>Skip ritual &amp; continue</span>
        </Button>
      </div>

      <div>
        <h1 className="text-3xl font-medium text-[#fbf3e2]">Prepare your parcel</h1>
        <p className="mt-1 text-sm text-[#cfcfc1]">
          {letterLabel} · {pageCount} {pageCount === 1 ? 'page' : 'pages'}. Choose the mood, keepsake, and optional puzzle lock.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-[10px] border border-[#d6989b] bg-[#f6dfdf] px-4 py-3 text-sm text-[#961e26]">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        {/* Live Envelope Preview */}
        <div className="space-y-4 lg:sticky lg:top-24">
          <div className="walnut-tray rounded-[16px] p-3.5 sm:p-4">
            <div className="baize-mat rounded-[10px] p-3.5 sm:p-4 space-y-3">
              <EnvelopePreview envelope={envelope} messageNote={messageNote.trim() || null} />
              {envelope.keepsake !== 'none' && (
                <div className="flex items-center justify-center gap-2 rounded-full border border-[#c89a3f]/45 bg-[#0e261d]/75 px-3 py-1.5 text-xs text-[#f3e5c8]">
                  <KeepsakeEmblem id={envelope.keepsake} size={24} />
                  <span>
                    Tucked inside: <strong>{KEEPSAKE_LIST.find((k) => k.id === envelope.keepsake)?.label}</strong>
                  </span>
                </div>
              )}
            </div>
          </div>
          <p className="text-center font-mono-meta text-xs text-[#cfcfc1]">
            Your recipient experiences the exact mood, keepsake, and lock you set here.
          </p>
        </div>

        {/* Customization Panel */}
        <div className="paper-surface rounded-[14px] p-5 sm:p-6 space-y-6">
          {/* Atmosphere Mood Window */}
          <section className="space-y-2.5">
            <h2 className="text-lg font-medium text-[#1c1b18]">Atmosphere</h2>
            <div className="grid grid-cols-2 gap-2">
              {ATMOSPHERE_LIST.map((atm) => {
                const selected = envelope.atmosphere === atm.id;
                return (
                  <button
                    key={atm.id}
                    type="button"
                    onClick={() => setEnvelope((prev) => ({ ...prev, atmosphere: atm.id }))}
                    className={`rounded-[8px] border p-2.5 text-left transition cursor-pointer ${
                      selected
                        ? 'border-[#961e26] ring-2 ring-[#961e26]/25 bg-[#fffdf8]'
                        : 'border-[#d4b986] bg-[#fbf3e2] hover:border-[#c89a3f]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3.5 w-3.5 rounded-full shrink-0 border border-black/15"
                        style={{ backgroundColor: atm.swatchHex }}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-semibold text-[#1c1b18]">{atm.label}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#5c4e3c] leading-snug">{atm.description}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Tucked Botanical / Seasonal Keepsake */}
          <section className="space-y-2.5 border-t border-[#d4b986] pt-5">
            <h2 className="text-lg font-medium text-[#1c1b18]">Tucked inside</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {KEEPSAKE_LIST.map((ks) => {
                const selected = envelope.keepsake === ks.id;
                return (
                  <button
                    key={ks.id}
                    type="button"
                    onClick={() => setEnvelope((prev) => ({ ...prev, keepsake: ks.id }))}
                    className={`flex flex-col items-center gap-1 rounded-[8px] border px-2 py-2 text-center transition cursor-pointer ${
                      selected
                        ? 'border-[#961e26] ring-2 ring-[#961e26]/25 bg-[#fffdf8]'
                        : 'border-[#d4b986] bg-[#fbf3e2] hover:border-[#c89a3f]'
                    }`}
                  >
                    {ks.id !== 'none' ? (
                      <KeepsakeEmblem id={ks.id} size={28} />
                    ) : (
                      <span className="h-7 w-7 rounded-full border border-dashed border-[#8c8170]" aria-hidden="true" />
                    )}
                    <span className="text-[11px] font-medium text-[#1c1b18]">{ks.label}</span>
                  </button>
                );
              })}
            </div>
            {envelope.keepsake !== 'none' && (
              <div>
                <label htmlFor="env-keepsake-note" className="block text-xs font-medium text-[#1c1b18] mb-1">
                  Note about this <span className="font-normal text-[#5c4e3c]">(optional)</span>
                </label>
                <input
                  id="env-keepsake-note"
                  type="text"
                  maxLength={80}
                  value={envelope.keepsakeNote ?? ''}
                  onChange={(e) =>
                    setEnvelope((prev) => ({ ...prev, keepsakeNote: e.target.value || null }))
                  }
                  placeholder="Only if you want to say why you put it in"
                  className="w-full min-h-[40px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 text-sm text-[#1c1b18]"
                />
              </div>
            )}
            <div>
              <label htmlFor="env-ps" className="block text-xs font-medium text-[#1c1b18] mb-1">
                Optional P.S. slip
              </label>
              <input
                id="env-ps"
                type="text"
                maxLength={240}
                value={envelope.psNote ?? ''}
                onChange={(e) => setEnvelope((prev) => ({ ...prev, psNote: e.target.value || null }))}
                placeholder="e.g., P.S. Look inside your jacket pocket too."
                className="w-full min-h-[40px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 text-sm text-[#1c1b18]"
              />
            </div>
          </section>

          {/* Tactile Puzzle Lock */}
          <section className="space-y-3 border-t border-[#d4b986] pt-5">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#961e26]" aria-hidden="true" />
              <h2 className="text-lg font-medium text-[#1c1b18]">Puzzle lock</h2>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {LOCK_TYPES.map((lt) => {
                const selected = lockType === lt;
                const meta = LOCK_META[lt];
                return (
                  <button
                    key={lt}
                    type="button"
                    onClick={() => {
                      setLockType(lt);
                      setLockSecret('');
                    }}
                    className={`rounded-[8px] border p-2.5 text-left transition cursor-pointer ${
                      selected
                        ? 'border-[#961e26] ring-2 ring-[#961e26]/25 bg-[#fffdf8]'
                        : 'border-[#d4b986] bg-[#fbf3e2] hover:border-[#c89a3f]'
                    }`}
                  >
                    <span className="block text-xs font-semibold text-[#1c1b18]">{meta.label}</span>
                    <span className="mt-0.5 block text-[11px] text-[#5c4e3c] leading-snug">
                      {meta.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>

            {(lockType === 'dial_code' || lockType === 'word_cipher') && (
              <div className="rounded-[10px] border border-[#c89a3f]/60 bg-[#fbf3e2] p-3.5 space-y-3">
                <div>
                  <label htmlFor="lock-secret" className="block text-xs font-medium text-[#1c1b18] mb-1">
                    {lockType === 'dial_code' ? '4-digit brass dial code' : 'Secret word (3–10 letters)'}
                  </label>
                  <input
                    id="lock-secret"
                    type="text"
                    inputMode={lockType === 'dial_code' ? 'numeric' : 'text'}
                    maxLength={lockType === 'dial_code' ? 4 : 10}
                    value={lockSecret}
                    onChange={(e) => setLockSecret(normalizeLockSecret(lockType, e.target.value))}
                    placeholder={lockType === 'dial_code' ? '1225' : 'CHAI'}
                    className="w-full min-h-[42px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 font-mono-meta text-base tracking-[0.2em] text-[#1c1b18]"
                  />
                </div>
                <div>
                  <label htmlFor="lock-hint" className="block text-xs font-medium text-[#1c1b18] mb-1">
                    Friendly clue shown on the lock <span className="font-normal text-[#5c4e3c]">(optional)</span>
                  </label>
                  <input
                    id="lock-hint"
                    type="text"
                    maxLength={140}
                    value={lockHint}
                    onChange={(e) => setLockHint(e.target.value)}
                    placeholder="e.g., The day we got caught in the rain"
                    className="w-full min-h-[40px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 text-sm text-[#1c1b18]"
                  />
                </div>
              </div>
            )}
          </section>

          {/* Delivery Timing ("Evening Post") */}
          <section className="space-y-2.5 border-t border-[#d4b986] pt-5">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#c96a29]" aria-hidden="true" />
              <h2 className="text-lg font-medium text-[#1c1b18]">Delivery timing</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['now', 'Right away'],
                  ['evening', 'Evening post (8 PM)'],
                  ['custom', 'Pick date & time'],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setDeliveryTiming(val)}
                  className={`min-h-[38px] rounded-full border px-3 text-xs font-medium transition cursor-pointer ${
                    deliveryTiming === val
                      ? 'border-[#961e26] bg-[#961e26] text-[#fff7eb]'
                      : 'border-[#c4a772] bg-[#fbf3e2] text-[#1c1b18]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            {deliveryTiming === 'custom' && (
              <input
                type="datetime-local"
                aria-label="Scheduled delivery date and time"
                value={customDateTime}
                onChange={(e) => setCustomDateTime(e.target.value)}
                className="w-full min-h-[42px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 text-sm text-[#1c1b18]"
              />
            )}
          </section>

          {/* Envelope style, stamp, wax seal */}
          <section className="space-y-3 border-t border-[#d4b986] pt-5">
            <h2 className="text-lg font-medium text-[#1c1b18]">Stationery &amp; wax</h2>
            <div className="grid grid-cols-2 gap-2">
              {ENVELOPE_THEME_LIST.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => setEnvelope((prev) => ({ ...prev, envelopeTheme: theme.id }))}
                  className={`flex min-h-[48px] items-center gap-2 rounded-[8px] border px-2.5 text-left cursor-pointer ${
                    envelope.envelopeTheme === theme.id
                      ? 'border-[#961e26] ring-2 ring-[#961e26]/25 bg-[#fffdf8]'
                      : 'border-[#d4b986] bg-[#fbf3e2]'
                  }`}
                >
                  <span
                    className="h-4 w-5 shrink-0 rounded-[2px] border"
                    style={{ backgroundColor: theme.bgHex, borderColor: theme.paperEdgeHex }}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-medium text-[#1c1b18]">{theme.label}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {STAMP_THEME_LIST.map((stamp) => (
                <button
                  key={stamp.id}
                  type="button"
                  onClick={() => setEnvelope((prev) => ({ ...prev, stampTheme: stamp.id }))}
                  className={`flex min-h-[48px] flex-col items-center justify-center rounded-[6px] border px-1.5 py-1 text-center cursor-pointer ${
                    envelope.stampTheme === stamp.id
                      ? 'border-[#961e26] ring-2 ring-[#961e26]/25 bg-[#fffdf8]'
                      : 'border-[#d4b986] bg-[#fbf3e2]'
                  }`}
                >
                  <span className="font-mono-meta text-xs font-bold" style={{ color: stamp.inkHex }}>
                    {stamp.valueText}
                  </span>
                  <span className="text-[10px] text-[#5c4e3c] leading-tight">{stamp.label}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {SEAL_THEME_LIST.map((seal) => (
                <button
                  key={seal.id}
                  type="button"
                  onClick={() => setEnvelope((prev) => ({ ...prev, sealTheme: seal.id }))}
                  className={`flex min-h-[46px] items-center gap-1.5 rounded-[8px] border px-2 text-left cursor-pointer ${
                    envelope.sealTheme === seal.id
                      ? 'border-[#961e26] ring-2 ring-[#961e26]/25 bg-[#fffdf8]'
                      : 'border-[#d4b986] bg-[#fbf3e2]'
                  }`}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border"
                    style={{ backgroundColor: seal.waxHex, borderColor: seal.rimHex }}
                    aria-hidden="true"
                  />
                  <span className="text-[10px] font-medium text-[#1c1b18] leading-tight">{seal.label}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Addressing */}
          <section className="space-y-3 border-t border-[#d4b986] pt-5">
            <h2 className="text-lg font-medium text-[#1c1b18]">
              Addressing <span className="text-sm font-normal text-[#5c4e3c]">(optional)</span>
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="env-to" className="block text-xs font-medium text-[#1c1b18] mb-1">To</label>
                <input
                  id="env-to"
                  type="text"
                  maxLength={80}
                  value={envelope.recipientDisplayName}
                  onChange={(e) => setEnvelope((prev) => ({ ...prev, recipientDisplayName: e.target.value }))}
                  placeholder="Recipient name"
                  className="w-full min-h-[42px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 text-sm text-[#1c1b18]"
                />
              </div>
              <div>
                <label htmlFor="env-from" className="block text-xs font-medium text-[#1c1b18] mb-1">From</label>
                <input
                  id="env-from"
                  type="text"
                  maxLength={80}
                  value={envelope.senderDisplayName}
                  onChange={(e) => setEnvelope((prev) => ({ ...prev, senderDisplayName: e.target.value }))}
                  placeholder="Your name"
                  className="w-full min-h-[42px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 text-sm text-[#1c1b18]"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="env-date" className="block text-xs font-medium text-[#1c1b18] mb-1">Postmark date</label>
                <input
                  id="env-date"
                  type="date"
                  value={envelope.displayDate ?? ''}
                  onChange={(e) => setEnvelope((prev) => ({ ...prev, displayDate: e.target.value || null }))}
                  className="w-full min-h-[42px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 text-sm text-[#1c1b18]"
                />
              </div>
              <div>
                <label htmlFor="env-event-tag" className="block text-xs font-medium text-[#1c1b18] mb-1">
                  Occasion tag <span className="font-normal text-[#5c4e3c]">(optional)</span>
                </label>
                <input
                  id="env-event-tag"
                  type="text"
                  maxLength={40}
                  value={envelope.eventTag ?? ''}
                  onChange={(e) => setEnvelope((prev) => ({ ...prev, eventTag: e.target.value || null }))}
                  placeholder="e.g., Durga Puja, Christmas, Annual Fest"
                  className="w-full min-h-[42px] rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 text-sm text-[#1c1b18]"
                />
              </div>
            </div>
            <div>
              <label htmlFor="env-note" className="block text-xs font-medium text-[#1c1b18] mb-1">Short delivery note</label>
              <textarea
                id="env-note"
                rows={2}
                maxLength={500}
                value={messageNote}
                onChange={(e) => setMessageNote(e.target.value)}
                placeholder="e.g., Read this with warm chai."
                className="w-full rounded-[8px] border border-[#c4a772] bg-[#fffdf8] px-3 py-2 text-sm text-[#1c1b18]"
              />
            </div>
            <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={allowDownload}
                onChange={(e) => setAllowDownload(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#961e26]"
              />
              <span className="text-sm text-[#1c1b18]">
                Allow recipient to save offline keepsake backup &amp; download pages
                <span className="block text-xs text-[#5c4e3c]">
                  Only processed vintage pages are shared; raw originals stay private.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={envelope.allowEcho}
                onChange={(e) => setEnvelope((prev) => ({ ...prev, allowEcho: e.target.checked }))}
                className="mt-1 h-4 w-4 accent-[#961e26]"
              />
              <span className="text-sm text-[#1c1b18]">
                Allow one short line back after reading
                <span className="block text-xs text-[#5c4e3c]">
                  Optional, sent once — no chat thread.
                </span>
              </span>
            </label>
          </section>

          <Button size="lg" className="w-full" disabled={saving || pageCount < 1} onClick={startRitual}>
            <span>Begin sealing ritual</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
