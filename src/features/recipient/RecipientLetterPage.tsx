import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ShieldAlert, Volume2, VolumeX } from 'lucide-react';
import { AtmosphereMat } from '../../components/AtmosphereMat';
import type { AtmosphereId, EnvelopeConfig } from '../../domain/envelope';
import { isFoleyMuted, setFoleyMuted } from '../../domain/foley';
import {
  recordLetterReadEvent,
  resolveDelivery,
  unlockDelivery,
  type ResolvedDeliveryReady,
  type ResolvedDeliveryResult,
} from '../../services/deliveryService';
import { LetterOpeningWorkbench } from '../desk-opening/LetterOpeningWorkbench';
import { BrassDialLock } from '../puzzle-lock/BrassDialLock';
import { MendedSealPuzzle } from '../puzzle-lock/MendedSealPuzzle';
import { TypewriterWordLock } from '../puzzle-lock/TypewriterWordLock';
import { InTransitCubby } from './InTransitCubby';
import { LetterReader } from './LetterReader';

type Stage = 'loading' | 'unavailable' | 'in_transit' | 'locked' | 'jigsaw' | 'opening' | 'reading';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return reduced;
}

export function RecipientLetterPage() {
  const { token } = useParams<{ token: string }>();
  const reducedMotion = usePrefersReducedMotion();

  const [stage, setStage] = useState<Stage>('loading');
  const [result, setResult] = useState<ResolvedDeliveryResult | null>(null);
  const [readyPayload, setReadyPayload] = useState<ResolvedDeliveryReady | null>(null);
  const [muted, setMuted] = useState(isFoleyMuted());

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  const loadDelivery = useCallback(async () => {
    if (!token) {
      setStage('unavailable');
      return;
    }
    setStage('loading');
    const resolved = await resolveDelivery(token);
    if (!resolved) {
      setStage('unavailable');
      return;
    }
    setResult(resolved);
    if (resolved.state === 'in_transit') {
      setStage('in_transit');
    } else if (resolved.state === 'locked') {
      setStage('locked');
    } else {
      setReadyPayload(resolved);
      setStage(resolved.lockType === 'seal_jigsaw' ? 'jigsaw' : 'opening');
    }
  }, [token]);

  useEffect(() => {
    void loadDelivery();
  }, [loadDelivery]);

  async function handleAttemptUnlock(secret: string) {
    if (!token) return { ok: false, error: 'unavailable' };
    const response = await unlockDelivery(token, secret);
    if (response.ok) {
      setReadyPayload(response.payload);
      window.setTimeout(() => setStage('opening'), 450);
      return { ok: true };
    }
    return {
      ok: false,
      error: response.error,
      retryAfterSeconds: response.retryAfterSeconds,
    };
  }

  function handleEnterReading() {
    setStage('reading');
    if (token) void recordLetterReadEvent(token);
  }

  function toggleSound() {
    const next = !muted;
    setMuted(next);
    setFoleyMuted(next);
  }

  const atmosphere: AtmosphereId =
    readyPayload?.envelope.atmosphere ?? result?.envelope.atmosphere ?? 'winter_hearth';

  const envelopeConfig: EnvelopeConfig | null = readyPayload
    ? {
        envelopeTheme: readyPayload.envelope.envelopeTheme,
        stampTheme: readyPayload.envelope.stampTheme,
        sealTheme: readyPayload.envelope.sealTheme,
        atmosphere: readyPayload.envelope.atmosphere,
        keepsake: readyPayload.envelope.keepsake,
        keepsakeNote: readyPayload.envelope.keepsakeNote,
        eventTag: readyPayload.envelope.eventTag,
        allowEcho: readyPayload.envelope.allowEcho,
        psNote: readyPayload.envelope.psNote,
        senderDisplayName: readyPayload.envelope.senderDisplayName,
        recipientDisplayName: readyPayload.envelope.recipientDisplayName,
        displayDate: readyPayload.envelope.displayDate,
      }
    : null;

  return (
    <div className="relative min-h-[calc(100dvh-7px)] w-full">
      <AtmosphereMat atmosphere={atmosphere} />

      <div className="relative z-10 mx-auto max-w-4xl px-4 py-5 sm:px-6 sm:py-8">
        <div className="flex justify-end pb-3">
          <button
            type="button"
            onClick={toggleSound}
            aria-label={muted ? 'Turn sound on' : 'Mute sound'}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#c89a3f]/50 bg-[#0e261d]/85 px-3 text-xs font-mono-meta text-[#f5ebd4] hover:bg-[#1d4737] cursor-pointer"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" aria-hidden="true" /> : <Volume2 className="h-3.5 w-3.5 text-[#f0b95a]" aria-hidden="true" />}
            <span>{muted ? 'Muted' : 'Sound on'}</span>
          </button>
        </div>

        {stage === 'loading' && (
          <div className="py-24 text-center text-sm text-[#cfcfc1]">
            Checking the correspondence tray…
          </div>
        )}

        {stage === 'unavailable' && (
          <div className="mx-auto max-w-md py-12">
            <div className="paper-surface rounded-[14px] overflow-hidden text-center">
              <div className="airmail-stripe w-full" aria-hidden="true" />
              <div className="p-8 space-y-3">
                <ShieldAlert className="mx-auto h-9 w-9 text-[#961e26]" aria-hidden="true" />
                <h1 className="text-2xl font-medium text-[#1c1b18]">This letter is unavailable</h1>
                <p className="text-sm text-[#5c4e3c]">
                  The link may have been revoked or mistyped. Please check with the sender if you believe this is a mistake.
                </p>
              </div>
            </div>
          </div>
        )}

        {stage === 'in_transit' && result?.state === 'in_transit' && (
          <InTransitCubby
            unlocksAt={result.unlocksAt}
            envelope={result.envelope}
            onUnlocked={() => void loadDelivery()}
          />
        )}

        {stage === 'locked' && result?.state === 'locked' && (
          <div className="space-y-6 py-4">
            <div className="text-center space-y-1">
              <p className="font-mono-meta text-xs uppercase tracking-[0.18em] text-[#e5c378]">
                Protected Parcel
              </p>
              <h1 className="text-3xl font-medium text-[#fbf3e2]">
                {result.envelope.recipientDisplayName
                  ? `A letter for ${result.envelope.recipientDisplayName}`
                  : 'A sealed letter awaits you'}
              </h1>
              {result.envelope.senderDisplayName && (
                <p className="text-sm text-[#cfcfc1]">From {result.envelope.senderDisplayName}</p>
              )}
            </div>

            {result.lockType === 'dial_code' ? (
              <BrassDialLock
                hint={result.lockHint}
                initialRetryAfterSeconds={result.retryAfterSeconds}
                onAttemptUnlock={handleAttemptUnlock}
              />
            ) : (
              <TypewriterWordLock
                hint={result.lockHint}
                initialRetryAfterSeconds={result.retryAfterSeconds}
                onAttemptUnlock={handleAttemptUnlock}
              />
            )}
          </div>
        )}

        {stage === 'jigsaw' && readyPayload && (
          <div className="space-y-6 py-4">
            <MendedSealPuzzle
              hint={readyPayload.envelope.messageNote ?? 'Mend the seal to open your letter'}
              onComplete={() => setStage('opening')}
            />
          </div>
        )}

        {stage === 'opening' && readyPayload && envelopeConfig && (
          <LetterOpeningWorkbench
            envelope={envelopeConfig}
            messageNote={readyPayload.envelope.messageNote}
            reducedMotion={reducedMotion}
            onComplete={handleEnterReading}
          />
        )}

        {stage === 'reading' && readyPayload && (
          <LetterReader
            shareToken={token}
            payload={readyPayload}
            onFoldBack={() => setStage('opening')}
          />
        )}
      </div>
    </div>
  );
}
