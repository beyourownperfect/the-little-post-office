import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Sound, type AmbienceName } from '../../scenes/sound.js';
import { isFoleyMuted, setFoleyMuted } from '../../domain/foley';
import { SoundCredits } from './SoundCredits';
import './desk.css';

const AMBIENCES: Array<[AmbienceName | 'quiet', string]> = [
  ['fire', 'Fire'],
  ['river', 'River'],
  ['ocean', 'Ocean'],
  ['rain', 'Rain'],
  ['quiet', 'Quiet'],
];
const KEYS = { ambience: 'letter-desk-background', touch: 'letter-desk-touch', air: 'letter-desk-air' };

function remembered(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function remember(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private browsing: the choice just lasts for this visit
  }
}

function rememberedLevel(kind: 'touch' | 'air'): number {
  const raw = remembered(KEYS[kind]);
  const level = raw === null || raw === '' ? 70 : Number(raw);
  return level >= 0 && level <= 100 ? level : 70;
}

const rememberedAmbience = () => AMBIENCES.find(([id]) => id === remembered(KEYS.ambience))?.[0] ?? 'fire';

interface DeskShellProps {
  label: string;
  /** Hidden but kept as it was, while another page is in front. */
  hidden?: boolean;
  back?: ReactNode;
  children: (startSound: () => void) => ReactNode;
}

/** The dark desk that every scene sits on, with one set of sound controls that lasts from scene to scene. */
export function DeskShell({ label, hidden = false, back, children }: DeskShellProps) {
  const [ambience, setAmbience] = useState<AmbienceName | 'quiet' | null>(() =>
    rememberedAmbience() === 'quiet' ? 'quiet' : null,
  );
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(isFoleyMuted);
  const [levels, setLevels] = useState(() => ({
    touch: rememberedLevel('touch'),
    air: rememberedLevel('air'),
  }));
  const volumeButton = useRef<HTMLButtonElement>(null);
  const started = useRef(false);

  useEffect(() => {
    Sound.mute(isFoleyMuted());
    Sound.volume('touch', rememberedLevel('touch') / 100);
    Sound.volume('air', rememberedLevel('air') / 100);
    return () => {
      Sound.ambient(null);
      started.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      volumeButton.current?.focus();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  // Browsers allow sound only after a touch, so the background starts with the first one
  const startSound = useCallback(() => {
    setOpen(false);
    Sound.wake();
    if (started.current) return;
    started.current = true;
    const name = rememberedAmbience();
    setAmbience(name);
    Sound.ambient(name === 'quiet' ? null : name);
  }, []);

  function choose(id: AmbienceName | 'quiet') {
    const next = id === ambience ? 'quiet' : id;
    started.current = true;
    remember(KEYS.ambience, next);
    setAmbience(next);
    Sound.wake();
    Sound.ambient(next === 'quiet' ? null : next);
  }

  function toggleMute() {
    const next = !muted;
    Sound.wake();
    Sound.mute(next);
    setFoleyMuted(next);
    setMuted(next);
  }

  const ambienceButtons = (
    <div className="desk-ambience" role="group" aria-label="Background sound">
      {AMBIENCES.map(([id, name]) => (
        <button
          key={id}
          type="button"
          aria-pressed={ambience === id}
          title={id === 'quiet' ? 'No background sound. Paper, wax and other sounds stay on.' : undefined}
          onClick={() => choose(id)}
        >
          {name}
        </button>
      ))}
    </div>
  );

  return (
    <section className="desk-scene" aria-label={label} style={hidden ? { display: 'none' } : undefined}>
      {children(startSound)}
      <div className={`desk-bar top ${back ? 'has-back' : ''}`}>
        {back}
        {ambienceButtons}
        <button
          ref={volumeButton}
          type="button"
          className="desk-btn"
          aria-expanded={open}
          onClick={() => {
            Sound.wake();
            setOpen(!open);
          }}
        >
          {muted ? 'Muted' : back ? 'Sound' : 'Volume'}
        </button>
      </div>
      {open && (
        <div className="desk-volume" role="group" aria-label="Volume">
          {ambienceButtons}
          {(
            [
              ['air', 'Background'],
              ['touch', 'Letter, paper and wax'],
            ] as const
          ).map(([kind, name]) => (
            <label key={kind}>
              {name}
              <input
                type="range"
                min={0}
                max={100}
                value={levels[kind]}
                style={{ ['--v' as string]: `${levels[kind]}%` }}
                onChange={(e) => {
                  const level = Number(e.target.value);
                  setLevels((prev) => ({ ...prev, [kind]: level }));
                  Sound.volume(kind, level / 100);
                  remember(KEYS[kind], String(level));
                }}
                onPointerUp={() => kind === 'touch' && Sound.play('photoflip', 0.7)}
              />
            </label>
          ))}
          <button type="button" className="desk-btn" onClick={toggleMute}>
            {muted ? 'Turn sound back on' : 'Mute everything'}
          </button>
          <SoundCredits />
        </div>
      )}
    </section>
  );
}
