import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  MailOpen,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Button } from '../../components/Button';
import { PostOfficeScene, type VillageInputState } from './PostOfficeScene';
import { isVillageMuted, setVillageMuted } from './villageSound';

interface VillageExperienceProps {
  senderName: string;
  recipientName: string;
  onOpenEnvelope: () => void;
  onFallback: () => void;
}

export default function VillageExperience({
  senderName,
  recipientName,
  onOpenEnvelope,
  onFallback,
}: VillageExperienceProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<VillageInputState>({
    up: false,
    down: false,
    left: false,
    right: false,
    interactQueued: false,
  });

  const [muted, setMuted] = useState(isVillageMuted());
  const [prompt, setPrompt] = useState<string | null>(null);
  const [isGoal, setIsGoal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [discovered, setDiscovered] = useState({ found: 0, total: 6 });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let toastTimer: number | undefined;
    let ready = false;
    const timeoutId = window.setTimeout(() => {
      if (!ready) onFallback();
    }, 6000);

    let game: Phaser.Game | null = null;
    try {
      const scene = new PostOfficeScene(inputRef.current, {
        senderName,
        recipientName,
        onOpenEnvelope,
        onToast: (msg) => {
          setToast(msg);
          if (toastTimer) window.clearTimeout(toastTimer);
          toastTimer = window.setTimeout(() => setToast(null), 3200);
        },
        onPromptChange: (label, goal) => {
          setPrompt(label);
          setIsGoal(goal);
        },
        onDiscoveryChange: (found, total) => setDiscovered({ found, total }),
      });

      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: container,
        width: 384,
        height: 216,
        backgroundColor: '#287ed6',
        pixelArt: true,
        roundPixels: true,
        scale: {
          mode: Phaser.Scale.FIT,
          autoCenter: Phaser.Scale.CENTER_BOTH,
        },
        scene: [scene],
      });
      ready = true;
      window.clearTimeout(timeoutId);
    } catch {
      window.clearTimeout(timeoutId);
      onFallback();
    }

    return () => {
      window.clearTimeout(timeoutId);
      if (toastTimer) window.clearTimeout(toastTimer);
      game?.destroy(true);
    };
  }, [senderName, recipientName, onOpenEnvelope, onFallback]);

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    setVillageMuted(next);
  }

  function bindDir(dir: 'up' | 'down' | 'left' | 'right') {
    return {
      onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        inputRef.current[dir] = true;
      },
      onPointerUp: () => {
        inputRef.current[dir] = false;
      },
      onPointerCancel: () => {
        inputRef.current[dir] = false;
      },
      onPointerLeave: () => {
        inputRef.current[dir] = false;
      },
    };
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {/* Top village bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute village sounds' : 'Mute village sounds'}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-[#c49a48]/60 bg-[#0c251d]/90 text-[#fbf4e4] hover:bg-[#194234] cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c49a48]/45 bg-[#0c251d]/85 px-3 py-1 font-mono-meta text-xs text-[#e5c378]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{discovered.found}/{discovered.total} village moments</span>
          </span>
        </div>

        <Button variant="secondary" size="sm" onClick={onOpenEnvelope}>
          <MailOpen className="h-4 w-4 text-[#8e1b22]" aria-hidden="true" />
          <span>Open letter directly</span>
        </Button>
      </div>

      {/* Crisp Pixel-Art Stage */}
      <div className="relative overflow-hidden rounded-[12px] border-2 border-[#c49a48]/75 bg-[#123328] shadow-[0_18px_38px_rgba(4,14,10,0.48)]">
        <div
          ref={mountRef}
          className="aspect-[16/9] w-full [&_canvas]:!block [&_canvas]:!w-full [&_canvas]:!h-full"
          style={{ imageRendering: 'pixelated' }}
          aria-label="Interactive pixel-art village post office. Walk right to the crimson mailbox to open your letter."
        />

        {toast && (
          <div
            role="status"
            className="pointer-events-none absolute left-1/2 top-3 z-20 max-w-[90%] -translate-x-1/2 rounded-[8px] border border-[#c49a48] bg-[#0c251d]/95 px-3.5 py-2 text-center text-xs sm:text-sm text-[#fbf4e4] shadow-lg"
          >
            {toast}
          </div>
        )}
      </div>

      {/* Comfortable controls bar (always usable on touch & desktop) */}
      <div className="flex items-center justify-between gap-4 pt-1">
        {/* Touch D-Pad */}
        <div className="grid grid-cols-3 gap-1.5" aria-label="Movement controls">
          <div />
          <button
            type="button"
            aria-label="Move up"
            {...bindDir('up')}
            className="flex h-12 w-12 items-center justify-center rounded-[10px] border border-[#c49a48]/60 bg-[#0c251d]/90 text-[#fbf4e4] active:bg-[#1e5640] touch-none select-none cursor-pointer"
          >
            <ArrowUp className="h-5 w-5" aria-hidden="true" />
          </button>
          <div />
          <button
            type="button"
            aria-label="Move left"
            {...bindDir('left')}
            className="flex h-12 w-12 items-center justify-center rounded-[10px] border border-[#c49a48]/60 bg-[#0c251d]/90 text-[#fbf4e4] active:bg-[#1e5640] touch-none select-none cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Move down"
            {...bindDir('down')}
            className="flex h-12 w-12 items-center justify-center rounded-[10px] border border-[#c49a48]/60 bg-[#0c251d]/90 text-[#fbf4e4] active:bg-[#1e5640] touch-none select-none cursor-pointer"
          >
            <ArrowDown className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Move right"
            {...bindDir('right')}
            className="flex h-12 w-12 items-center justify-center rounded-[10px] border border-[#c49a48]/60 bg-[#0c251d]/90 text-[#fbf4e4] active:bg-[#1e5640] touch-none select-none cursor-pointer"
          >
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <p className="hidden sm:block text-center text-xs text-[#d6cbb3]">
          Walk with <strong className="text-[#fbf4e4]">Arrow keys</strong> or <strong className="text-[#fbf4e4]">WASD</strong> · Press <strong className="text-[#fbf4e4]">Space</strong> to interact with the cat, bell, lanterns, flowers, sign, or mailbox.
        </p>

        {/* Contextual Action Button */}
        <Button
          size="lg"
          variant={isGoal ? 'primary' : prompt ? 'secondary' : 'secondary'}
          className={`min-w-[132px] transition-transform ${isGoal ? 'ring-2 ring-[#ffd147] scale-105' : ''}`}
          disabled={!prompt}
          onClick={() => {
            inputRef.current.interactQueued = true;
          }}
        >
          {prompt ?? 'Walk to explore'}
        </Button>
      </div>
    </div>
  );
}
