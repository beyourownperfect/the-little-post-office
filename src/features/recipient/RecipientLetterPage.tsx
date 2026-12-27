import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ShieldAlert, Volume2, VolumeX } from 'lucide-react';
import { Button } from '../../components/Button';
import { isPuzzle } from '../../domain/envelope';
import { isFoleyMuted, setFoleyMuted } from '../../domain/foley';
import {
  recordLetterReadEvent,
  resolveDelivery,
  type ResolvedDeliveryReady,
  type ResolvedDeliveryResult,
} from '../../services/deliveryService';
import { OpeningDesk } from '../desk/OpeningDesk';
import { deliveredLetter } from '../desk/letterSource';
import { InTransitCubby } from './InTransitCubby';
import { LetterReader } from './LetterReader';

type Stage = 'loading' | 'unreachable' | 'unavailable' | 'in_transit' | 'locked' | 'opening' | 'reading';

interface RecipientLetterPageProps {
  /** Set only for the sender's own preview: nothing is recorded and nothing can be sent back. */
  previewToken?: string;
}

export function RecipientLetterPage({ previewToken }: RecipientLetterPageProps = {}) {
  const params = useParams<{ token: string }>();
  const token = previewToken ?? params.token;
  const isPreview = Boolean(previewToken);
  const [stage, setStage] = useState<Stage>('loading');
  const [result, setResult] = useState<ResolvedDeliveryResult | null>(null);
  const [readyPayload, setReadyPayload] = useState<ResolvedDeliveryReady | null>(null);
  const [deskFailed, setDeskFailed] = useState(false);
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
    let resolved: ResolvedDeliveryResult | null;
    try {
      resolved = await resolveDelivery(token, { record: !isPreview });
    } catch {
      setStage('unreachable');
      return;
    }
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
      setStage('opening');
    }
  }, [token, isPreview]);

  useEffect(() => {
    void loadDelivery();
  }, [loadDelivery]);

  /** Image links expire after 30 minutes. Fetches fresh ones without counting as another opening. */
  const renewImages = useCallback(async (): Promise<ResolvedDeliveryReady | null> => {
    if (!token) return null;
    try {
      const resolved = await resolveDelivery(token, { record: false });
      if (resolved?.state !== 'ready') return null;
      setReadyPayload(resolved);
      return resolved;
    } catch {
      return null;
    }
  }, [token]);

  const readRecorded = useRef(false);
  function recordRead() {
    if (!token || isPreview || readRecorded.current) return;
    readRecorded.current = true;
    void recordLetterReadEvent(token);
  }

  function handleEnterReading() {
    setStage('reading');
    recordRead();
  }

  /** Without 3D there is no desk to open the letter on, so it is shown as plain pages. */
  function handleNoDesk() {
    setDeskFailed(true);
    handleEnterReading();
  }

  const payloadRef = useRef(readyPayload);
  payloadRef.current = readyPayload;
  const hasLetter = readyPayload !== null;
  const deskSource = useMemo(
    () => (hasLetter ? deliveredLetter(() => payloadRef.current!, renewImages) : null),
    [hasLetter, renewImages],
  );

  function toggleSound() {
    const next = !muted;
    setMuted(next);
    setFoleyMuted(next);
  }

  const desk = !deskFailed && deskSource && readyPayload && (stage === 'opening' || stage === 'reading') && (
    <OpeningDesk
      source={deskSource}
      puzzle={isPuzzle(readyPayload.lockType) ? readyPayload.lockType : null}
      puzzleLevel={readyPayload.envelope.desk?.puzzleLevel ?? 0}
      hidden={stage === 'reading'}
      onReadLetter={recordRead}
      onUnsupported={handleNoDesk}
      onSkip={handleEnterReading}
      afterwards={
        <button type="button" className="desk-btn" onClick={handleEnterReading}>
          {isPreview ? 'Keep it' : 'Keep it or write back'}
        </button>
      }
    />
  );
  if (desk && stage === 'opening') return desk;

  return (
    <>
    {desk}
    <div className="relative min-h-[100dvh] w-full">
      <div className="relative z-10 mx-auto max-w-4xl px-4 py-5 sm:px-6 sm:py-8">
        <div className="flex justify-end gap-2 pb-3">
          <button
            type="button"
            onClick={toggleSound}
            aria-label={muted ? 'Turn sound on' : 'Mute sound'}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#c89a3f]/50 bg-[#1c0f07]/85 px-3.5 text-[13px] font-semibold text-[#f5ebd4] hover:bg-[#4a2c18] cursor-pointer"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" aria-hidden="true" /> : <Volume2 className="h-3.5 w-3.5 text-[#f0b95a]" aria-hidden="true" />}
            <span>{muted ? 'Muted' : 'Sound on'}</span>
          </button>
        </div>

        {stage === 'loading' && (
          <div className="py-24 text-center text-sm text-[#cfcfc1]">
            Fetching your letter…
          </div>
        )}

        {stage === 'unreachable' && (
          <div className="mx-auto max-w-md py-12">
            <div role="alert" className="paper-surface p-8 text-center space-y-3">
              <h1 className="text-2xl font-medium text-[#1c1b18]">We couldn&apos;t fetch your letter</h1>
              <p className="text-sm text-[#5c4e3c]">
                Your link is fine to keep. Check your connection, then try again.
              </p>
              <Button onClick={() => void loadDelivery()}>Try again</Button>
            </div>
          </div>
        )}

        {stage === 'unavailable' && (
          <div className="mx-auto max-w-md py-12">
            <div className="paper-surface overflow-hidden text-center">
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

        {stage === 'locked' && (
          <div className="mx-auto max-w-md py-12">
            <div className="paper-surface p-8 text-center space-y-3">
              <h1 className="text-2xl font-medium text-[#1c1b18]">This letter has an older lock</h1>
              <p className="text-sm text-[#5c4e3c]">
                The code and word locks have been retired, so it can&apos;t be opened with this link. Ask
                {result?.envelope.senderDisplayName ? ` ${result.envelope.senderDisplayName} ` : ' the sender '}
                to pack it again and send you a new one.
              </p>
            </div>
          </div>
        )}

        {stage === 'reading' && readyPayload && (
          <LetterReader
            shareToken={isPreview ? undefined : token}
            payload={readyPayload}
            onRenewImages={renewImages}
            onFoldBack={deskFailed ? undefined : () => setStage('opening')}
          />
        )}
      </div>
    </div>
    </>
  );
}
