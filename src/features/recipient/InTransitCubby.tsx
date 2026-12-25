import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { KeepsakeEmblem } from '../../components/KeepsakeEmblem';
import type { PublicEnvelopeData } from '../../services/deliveryService';

interface InTransitCubbyProps {
  unlocksAt: string;
  envelope: PublicEnvelopeData;
  onUnlocked: () => void;
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return 'Arriving now…';
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  return `${mins}m ${secs}s`;
}

export function InTransitCubby({ unlocksAt, envelope, onUnlocked }: InTransitCubbyProps) {
  const [remainingMs, setRemainingMs] = useState(() =>
    Math.max(0, new Date(unlocksAt).getTime() - Date.now()),
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = Math.max(0, new Date(unlocksAt).getTime() - Date.now());
      setRemainingMs(next);
      if (next <= 0) {
        window.clearInterval(id);
        onUnlocked();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [unlocksAt, onUnlocked]);

  const arrivalText = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(unlocksAt));

  return (
    <div className="mx-auto max-w-md py-10">
      <div className="walnut-tray rounded-[16px] p-5">
        <div className="baize-mat rounded-[10px] p-6 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#c89a3f]/65 bg-[#0e261d]">
            <Clock className="h-6 w-6 text-[#f0b95a]" aria-hidden="true" />
          </div>

          <div className="space-y-1">
            <p className="font-mono-meta text-xs uppercase tracking-[0.18em] text-[#e5c378]">
              In Transit · Evening Post
            </p>
            <h1 className="text-2xl font-medium text-[#fbf3e2]">
              {envelope.recipientDisplayName
                ? `A letter is on its way to ${envelope.recipientDisplayName}`
                : 'Your letter is still on the way'}
            </h1>
            {envelope.senderDisplayName && (
              <p className="text-sm text-[#d6cbb3]">From {envelope.senderDisplayName}</p>
            )}
          </div>

          <div className="paper-surface rounded-[10px] p-4 space-y-2">
            <p className="font-mono-meta text-2xl font-bold text-[#961e26]">
              {formatCountdown(remainingMs)}
            </p>
            <p className="text-xs text-[#5c4e3c]">Scheduled arrival: {arrivalText}</p>
            {envelope.keepsake !== 'none' && (
              <div className="flex justify-center pt-1">
                <KeepsakeEmblem id={envelope.keepsake} size={36} />
              </div>
            )}
          </div>

          <p className="text-xs text-[#cfcfc1]">
            Come back once the post arrives — this page will open automatically when the countdown ends.
          </p>
        </div>
      </div>
    </div>
  );
}
