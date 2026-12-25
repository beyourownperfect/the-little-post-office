// Lightweight procedural Web Audio foley engine for The Little Post Office.
// Enabled by default after first user gesture, with a persistent mute toggle.

const MUTE_KEY = 'lpo:foley_muted';

let audioCtx: AudioContext | null = null;
let mutedState: boolean = readInitialMuted();

function readInitialMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isFoleyMuted(): boolean {
  return mutedState;
}

export function setFoleyMuted(next: boolean): void {
  mutedState = next;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MUTE_KEY, next ? '1' : '0');
  } catch {
    // Ignore storage failures in private browsing
  }
}

function getCtx(): AudioContext | null {
  if (mutedState || typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function noiseBurst(
  duration: number,
  filterFreq: number,
  q: number,
  gainPeak: number,
  type: BiquadFilterType = 'bandpass',
  delay = 0,
): void {
  const ctx = getCtx();
  if (!ctx) return;
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.45));
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  filter.Q.value = q;
  const gain = ctx.createGain();
  const start = ctx.currentTime + delay;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(start);
}

function tone(
  freqStart: number,
  freqEnd: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
  delay = 0,
): void {
  const ctx = getCtx();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playPaperSlide(): void {
  noiseBurst(0.26, 1200, 0.85, 0.14, 'bandpass');
  noiseBurst(0.18, 1750, 1.3, 0.08, 'bandpass', 0.08);
}

export function playPaperSlice(): void {
  noiseBurst(0.32, 2600, 1.6, 0.15, 'bandpass');
  noiseBurst(0.16, 4200, 2.2, 0.08, 'highpass', 0.1);
}

export function playDialTick(): void {
  tone(820, 320, 0.04, 0.09, 'triangle');
  noiseBurst(0.03, 2400, 2.5, 0.07, 'bandpass');
}

export function playTypewriterClack(): void {
  tone(280, 90, 0.055, 0.12, 'triangle');
  noiseBurst(0.045, 1900, 1.8, 0.12, 'bandpass');
}

export function playLatchFail(): void {
  tone(160, 88, 0.11, 0.12, 'sawtooth');
  tone(120, 70, 0.11, 0.08, 'triangle', 0.06);
}

export function playLatchOpen(): void {
  tone(330, 520, 0.12, 0.09, 'triangle', 0);
  tone(523.25, 659.25, 0.18, 0.08, 'triangle', 0.09);
  tone(783.99, 1046.5, 0.36, 0.07, 'sine', 0.18);
  noiseBurst(0.08, 1600, 2.0, 0.08, 'bandpass');
}

export function playCeramicSnap(): void {
  tone(1080, 620, 0.06, 0.08, 'triangle');
  noiseBurst(0.04, 3400, 2.8, 0.08, 'bandpass');
}

export function playStampThump(): void {
  tone(185, 60, 0.12, 0.2, 'sine');
  noiseBurst(0.06, 860, 1.2, 0.09, 'bandpass');
}

export function playBrassSlam(): void {
  tone(132, 42, 0.18, 0.28, 'triangle');
  noiseBurst(0.09, 2200, 2.2, 0.12, 'bandpass');
}

export function playWaxPress(): void {
  noiseBurst(0.22, 620, 0.7, 0.14, 'lowpass');
  tone(300, 460, 0.24, 0.05, 'sine');
}

export function playWaxCrack(): void {
  noiseBurst(0.09, 3200, 1.8, 0.26, 'bandpass');
  noiseBurst(0.07, 4400, 2.1, 0.15, 'highpass', 0.035);
  playStampThump();
}

export function playSoftChime(): void {
  tone(523.25, 523.25, 0.5, 0.055, 'sine', 0);
  tone(659.25, 659.25, 0.45, 0.045, 'sine', 0.08);
  tone(783.99, 783.99, 0.6, 0.04, 'sine', 0.16);
}
