// Procedural Web Audio foley engine for The Little Post Office.
// Routed through a soft DynamicsCompressorNode + master gain so every sound is
// warm, crisp, genuinely audible on laptop/phone speakers, and never clips.

const MUTE_KEY = 'lpo:foley_muted';

let audioCtx: AudioContext | null = null;
let masterBus: AudioNode | null = null;
let mutedState: boolean = readInitialMuted();
let unlockAttached = false;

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
  if (!next) unlockFoleyAudio();
}

function ensureGraph(): { ctx: AudioContext; out: AudioNode } | null {
  if (mutedState || typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;

  if (!audioCtx) {
    audioCtx = new Ctx();
    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.14;

    const masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.9;

    compressor.connect(masterGain);
    masterGain.connect(audioCtx.destination);
    masterBus = compressor;
  }

  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }

  if (!masterBus) return null;
  return { ctx: audioCtx, out: masterBus };
}

/**
 * Call once from App root so AudioContext wakes up on the very first user gesture
 * (otherwise browsers can silently swallow the first foley trigger).
 */
export function attachFoleyUnlock(): void {
  if (unlockAttached || typeof window === 'undefined') return;
  unlockAttached = true;

  const wake = () => {
    unlockFoleyAudio();
    if (audioCtx && audioCtx.state === 'running') {
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    }
  };
  window.addEventListener('pointerdown', wake, { passive: true });
  window.addEventListener('keydown', wake, { passive: true });
}

function unlockFoleyAudio(): void {
  ensureGraph();
}

function noiseBurst(
  duration: number,
  filterFreq: number,
  q: number,
  gainPeak: number,
  type: BiquadFilterType = 'bandpass',
  delay = 0,
  freqEnd?: number,
): void {
  const g = ensureGraph();
  if (!g) return;
  const { ctx, out } = g;

  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Warm pink-ish envelope so paper sounds crisp & tactile rather than harsh static
  let last = 0;
  for (let i = 0; i < sampleCount; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.35 * white) / 1.35;
    const env = Math.sin(Math.min(1, i / (sampleCount * 0.12)) * (Math.PI / 2)) *
      Math.exp(-i / (sampleCount * 0.58));
    data[i] = (white * 0.55 + last * 0.85) * env;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = type;
  const start = ctx.currentTime + delay;
  filter.frequency.setValueAtTime(filterFreq, start);
  if (freqEnd !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), start + duration);
  }
  filter.Q.value = q;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(out);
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
  const g = ensureGraph();
  if (!g) return;
  const { ctx, out } = g;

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
  gain.connect(out);
  osc.start(start);
  osc.stop(start + duration + 0.03);
}

/** Subtle, relaxing felt-and-wood click when switching tabs, textures, or presets. */
export function playPaperSelect(): void {
  tone(265, 165, 0.05, 0.12, 'sine');
  noiseBurst(0.032, 1250, 0.7, 0.11, 'bandpass');
}

/** Soft, silky cotton sheet sliding across baize. */
export function playPaperSlide(): void {
  noiseBurst(0.36, 780, 0.5, 0.24, 'bandpass', 0, 1250);
  noiseBurst(0.24, 1500, 0.65, 0.12, 'bandpass', 0.1, 980);
}

/** Crisp yet calm double-layered paper fold + hand smoothing along a crease. */
export function playLetterFold(): void {
  noiseBurst(0.24, 1100, 0.55, 0.26, 'bandpass', 0, 680);
  tone(160, 98, 0.08, 0.1, 'sine', 0.05);
  noiseBurst(0.28, 1380, 0.5, 0.2, 'bandpass', 0.18, 860);
}

/** Gentle upward unfold of a letter sheet + quiet warm harmonic settle. */
export function playLetterUnfold(): void {
  noiseBurst(0.28, 820, 0.45, 0.24, 'bandpass', 0, 1680);
  noiseBurst(0.28, 1450, 0.55, 0.16, 'bandpass', 0.14, 960);
  tone(392, 523.25, 0.34, 0.07, 'sine', 0.16);
}

/** Soft matte card flick when flipping an enclosed photograph over. */
export function playPhotoFlip(): void {
  noiseBurst(0.11, 1400, 0.65, 0.24, 'bandpass', 0, 2100);
  tone(220, 130, 0.055, 0.11, 'sine', 0.02);
}

/** Wax seal press completion thud. */
export function playWaxPress(): void {
  noiseBurst(0.22, 480, 0.55, 0.2, 'lowpass');
  tone(160, 62, 0.18, 0.28, 'sine');
  tone(330, 392, 0.26, 0.09, 'sine', 0.05);
}

export function playSoftChime(): void {
  tone(523.25, 523.25, 0.58, 0.09, 'sine', 0);
  tone(659.25, 659.25, 0.52, 0.075, 'sine', 0.1);
  tone(783.99, 783.99, 0.68, 0.065, 'sine', 0.2);
}
