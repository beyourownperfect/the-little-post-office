import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Compass, MailOpen, ShieldAlert } from 'lucide-react';
import { Button } from '../../components/Button';
import {
  recordLetterReadEvent,
  resolveDelivery,
  type ResolvedDeliveryPayload,
} from '../../services/deliveryService';
import { EnvelopePreview } from '../envelope/EnvelopePreview';
import { VillageErrorBoundary } from '../village/VillageErrorBoundary';
import { EnvelopeOpeningSequence } from './EnvelopeOpeningSequence';
import { LetterReader } from './LetterReader';

// STRICT ISOLATION: Phaser 3 is ONLY downloaded if the recipient chooses to visit the village.
const LazyVillageExperience = lazy(() => import('../village/VillageExperience'));

type RecipientStage = 'arrival' | 'village' | 'opening' | 'reading';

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

  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<ResolvedDeliveryPayload | null>(null);
  const [stage, setStage] = useState<RecipientStage>('arrival');
  const [villageFailed, setVillageFailed] = useState(false);

  useEffect(() => {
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

  const enterOpening = useCallback(() => {
    setStage('opening');
  }, []);

  const enterReading = useCallback(() => {
    setStage('reading');
    if (token) {
      void recordLetterReadEvent(token);
    }
  }, [token]);

  const handleVillageFallback = useCallback(() => {
    setVillageFailed(true);
    setStage('opening');
  }, []);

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

  const envelopeConfig = {
    envelopeTheme: payload.envelope.envelopeTheme,
    stampTheme: payload.envelope.stampTheme,
    sealTheme: payload.envelope.sealTheme,
    senderDisplayName: payload.envelope.senderDisplayName,
    recipientDisplayName: payload.envelope.recipientDisplayName,
    displayDate: payload.envelope.displayDate,
  };

  if (stage === 'village' && !villageFailed) {
    return (
      <VillageErrorBoundary onFallback={handleVillageFallback}>
        <Suspense
          fallback={
            <div className="mx-auto max-w-md py-20 text-center space-y-4">
              <p className="text-sm text-[#d6cbb3]">Opening the little village post office…</p>
              <Button variant="secondary" size="sm" onClick={enterOpening}>
                Open letter directly
              </Button>
            </div>
          }
        >
          <LazyVillageExperience
            senderName={payload.envelope.senderDisplayName}
            recipientName={payload.envelope.recipientDisplayName}
            onOpenEnvelope={enterOpening}
            onFallback={handleVillageFallback}
          />
        </Suspense>
      </VillageErrorBoundary>
    );
  }

  if (stage === 'opening') {
    return (
      <EnvelopeOpeningSequence
        envelope={envelopeConfig}
        messageNote={payload.envelope.messageNote}
        reducedMotion={reducedMotion}
        onComplete={enterReading}
      />
    );
  }

  if (stage === 'reading') {
    return <LetterReader payload={payload} onFoldBack={() => setStage('arrival')} />;
  }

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

      <EnvelopePreview envelope={envelopeConfig} messageNote={payload.envelope.messageNote} />

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
        {!reducedMotion && !villageFailed && (
          <Button size="lg" onClick={() => setStage('village')}>
            <Compass className="h-4 w-4" aria-hidden="true" />
            <span>Visit the Post Office</span>
          </Button>
        )}
        <Button
          size="lg"
          variant={reducedMotion || villageFailed ? 'primary' : 'secondary'}
          onClick={enterOpening}
        >
          <MailOpen className="h-4 w-4" aria-hidden="true" />
          <span>Open letter directly</span>
        </Button>
      </div>

      <p className="text-center text-xs text-[#d6cbb3]">
        {reducedMotion
          ? 'Reduced motion is enabled — opening directly with a calm reveal.'
          : 'Take a short 20-second stroll to the crimson mailbox, or open your letter right away.'}
      </p>
    </div>
  );
}
