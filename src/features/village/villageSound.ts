// Lightweight Web Audio API sound effects for the pixel-art village.
// Zero audio file downloads; safely gated behind user gesture and mute toggle.

let audioCtx: AudioContext | null = null;
let muted = false;

export function setVillageMuted(nextMuted: boolean): void {
  muted = nextMuted;
}

export function isVillageMuted(): boolean {
  return muted;
}

function getContext(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delay = 0,
): void {
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playBellChime(): void {
  playTone(880, 0.55, 'triangle', 0.09, 0);
  playTone(1318.5, 0.45, 'sine', 0.05, 0.06);
  playTone(1760, 0.35, 'sine', 0.03, 0.12);
}

export function playCatChirp(): void {
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(780, now + 0.11);
  osc.frequency.exponentialRampToValueAtTime(640, now + 0.22);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.06, now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.26);
}

export function playPetalRustle(): void {
  playTone(660, 0.12, 'sine', 0.035, 0);
  playTone(784, 0.14, 'sine', 0.03, 0.05);
}

export function playLanternToggle(on: boolean): void {
  playTone(on ? 587 : 440, 0.14, 'triangle', 0.05, 0);
}

export function playMailboxOpen(): void {
  playTone(523.25, 0.22, 'triangle', 0.07, 0);
  playTone(659.25, 0.22, 'triangle', 0.07, 0.08);
  playTone(783.99, 0.36, 'triangle', 0.08, 0.16);
  playTone(1046.5, 0.5, 'sine', 0.06, 0.26);
}

export function playSignRead(): void {
  playTone(392, 0.14, 'triangle', 0.045, 0);
}
