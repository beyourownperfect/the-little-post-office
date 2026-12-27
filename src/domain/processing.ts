import { z } from 'zod';

export const PointSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

export type Point = z.infer<typeof PointSchema>;

/** Ordered clockwise: top-left, top-right, bottom-right, bottom-left. */
export const CropQuadSchema = z.tuple([PointSchema, PointSchema, PointSchema, PointSchema]);
export type CropQuad = z.infer<typeof CropQuadSchema>;

export const PROCESSING_PRESET_IDS = [
  'original_clean',
  'warm_ivory',
  'aged_parchment',
  'old_heirloom',
  'soft_dusk_linen',
] as const;

export type ProcessingPresetId = (typeof PROCESSING_PRESET_IDS)[number];

export const PAPER_TEXTURE_IDS = [
  'none',
  'parchment',
  'trifold',
  'crumpled',
] as const;

export type PaperTextureId = (typeof PAPER_TEXTURE_IDS)[number];

export interface PaperTextureDefinition {
  id: PaperTextureId;
  label: string;
  description: string;
  fileName: string | null;
  defaultIntensity: number;
}

export const PAPER_TEXTURES: Record<PaperTextureId, PaperTextureDefinition> = {
  none: {
    id: 'none',
    label: 'Smooth',
    description: 'No photo overlay texture.',
    fileName: null,
    defaultIntensity: 0,
  },
  parchment: {
    id: 'parchment',
    label: 'Aged Parchment',
    description: 'Toasted edges, tide rings & foxing.',
    fileName: 'parchment.webp',
    defaultIntensity: 40,
  },
  trifold: {
    id: 'trifold',
    label: 'Tri-Fold Cotton',
    description: 'Horizontal envelope fold creases.',
    fileName: 'trifold.webp',
    defaultIntensity: 45,
  },
  crumpled: {
    id: 'crumpled',
    label: 'Lightly Crumpled',
    description: 'Soft organic creases & rag grain.',
    fileName: 'crumpled.webp',
    defaultIntensity: 42,
  },
};

export const PAPER_TEXTURE_LIST: PaperTextureDefinition[] = PAPER_TEXTURE_IDS.map(
  (id) => PAPER_TEXTURES[id],
);

export const ProcessingConfigSchema = z.object({
  version: z.literal(1).default(1),
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
  cropQuad: CropQuadSchema.default([
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ]),
  preset: z.enum(PROCESSING_PRESET_IDS).default('warm_ivory'),
  agingIntensity: z.number().min(0).max(100).default(40),
  texture: z.enum(PAPER_TEXTURE_IDS).default('none'),
  textureIntensity: z.number().min(0).max(100).default(40),
  readabilityBoost: z.number().min(0).max(100).default(20),
  brightness: z.number().min(-40).max(40).default(0),
  contrast: z.number().min(-30).max(50).default(8),
});

export type ProcessingConfig = z.infer<typeof ProcessingConfigSchema>;

export const FULL_FRAME_QUAD: CropQuad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

export interface PaperPresetDefinition {
  id: ProcessingPresetId;
  label: string;
  description: string;
  swatchHex: string;
  /** Subtle tint applied to bright paper areas (preserving dark ink). */
  paperTint: { r: number; g: number; b: number; strength: number };
  /** Vignette warmth around edges (0..1). */
  vignetteStrength: number;
  /** Organic paper fiber grain amplitude (0..1). */
  grainStrength: number;
  /** Subtle center fold line visibility (0..1). */
  foldStrength: number;
  /** Very faint natural age specks/tea-warmth mottling (0..1). */
  mottleStrength: number;
  defaultAging: number;
}

export const PAPER_PRESETS: Record<ProcessingPresetId, PaperPresetDefinition> = {
  original_clean: {
    id: 'original_clean',
    label: 'Original Clean',
    description: 'Pure crop & gentle readability without vintage tint.',
    swatchHex: '#FFFFFF',
    paperTint: { r: 255, g: 255, b: 255, strength: 0 },
    vignetteStrength: 0,
    grainStrength: 0,
    foldStrength: 0,
    mottleStrength: 0,
    defaultAging: 0,
  },
  warm_ivory: {
    id: 'warm_ivory',
    label: 'Warm Ivory',
    description: 'Soft cream warmth and fine cotton paper grain.',
    swatchHex: '#F7EFE0',
    paperTint: { r: 245, g: 233, b: 207, strength: 0.42 },
    vignetteStrength: 0.14,
    grainStrength: 0.22,
    foldStrength: 0,
    mottleStrength: 0.08,
    defaultAging: 40,
  },
  aged_parchment: {
    id: 'aged_parchment',
    label: 'Aged Parchment',
    description: 'Sun-warmed yellowing with gentle corner aging.',
    swatchHex: '#EEDCB9',
    paperTint: { r: 234, g: 211, b: 168, strength: 0.62 },
    vignetteStrength: 0.3,
    grainStrength: 0.32,
    foldStrength: 0.12,
    mottleStrength: 0.18,
    defaultAging: 55,
  },
  old_heirloom: {
    id: 'old_heirloom',
    label: 'Old Heirloom',
    description: 'Decades-kept letter with soft crease & worn edges.',
    swatchHex: '#E4CCA0',
    paperTint: { r: 222, g: 193, b: 146, strength: 0.72 },
    vignetteStrength: 0.42,
    grainStrength: 0.4,
    foldStrength: 0.28,
    mottleStrength: 0.26,
    defaultAging: 65,
  },
  soft_dusk_linen: {
    id: 'soft_dusk_linen',
    label: 'Dusk Linen',
    description: 'Calm muted stationery with faint matte fiber.',
    swatchHex: '#EAE4DA',
    paperTint: { r: 228, g: 221, b: 208, strength: 0.48 },
    vignetteStrength: 0.2,
    grainStrength: 0.3,
    foldStrength: 0.08,
    mottleStrength: 0.1,
    defaultAging: 45,
  },
};

export const PAPER_PRESET_LIST: PaperPresetDefinition[] = PROCESSING_PRESET_IDS.map(
  (id) => PAPER_PRESETS[id],
);

export function createDefaultProcessingConfig(): ProcessingConfig {
  return {
    version: 1,
    rotation: 0,
    cropQuad: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ],
    preset: 'warm_ivory',
    agingIntensity: 40,
    texture: 'none',
    textureIntensity: 40,
    readabilityBoost: 20,
    brightness: 0,
    contrast: 8,
  };
}

export function createOriginalProcessingConfig(): ProcessingConfig {
  return {
    version: 1,
    rotation: 0,
    cropQuad: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ],
    preset: 'original_clean',
    agingIntensity: 0,
    texture: 'none',
    textureIntensity: 0,
    readabilityBoost: 0,
    brightness: 0,
    contrast: 0,
  };
}

export function clampPoint(point: Point): Point {
  return {
    x: Math.min(1, Math.max(0, point.x)),
    y: Math.min(1, Math.max(0, point.y)),
  };
}

export function isFullFrameQuad(quad: CropQuad, epsilon = 0.004): boolean {
  return (
    quad[0].x <= epsilon &&
    quad[0].y <= epsilon &&
    quad[1].x >= 1 - epsilon &&
    quad[1].y <= epsilon &&
    quad[2].x >= 1 - epsilon &&
    quad[2].y >= 1 - epsilon &&
    quad[3].x <= epsilon &&
    quad[3].y >= 1 - epsilon
  );
}

export function rotateQuad90(quad: CropQuad, direction: 'cw' | 'ccw'): CropQuad {
  const rotate = (p: Point): Point =>
    direction === 'cw' ? { x: 1 - p.y, y: p.x } : { x: p.y, y: 1 - p.x };

  const mapped = quad.map(rotate);
  // Shift index order so the quad stays [TL, TR, BR, BL]
  if (direction === 'cw') {
    return [mapped[3]!, mapped[0]!, mapped[1]!, mapped[2]!];
  }
  return [mapped[1]!, mapped[2]!, mapped[3]!, mapped[0]!];
}

export interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

export function createHistory<T>(initial: T): HistoryState<T> {
  return { past: [], present: initial, future: [] };
}

export function pushHistory<T>(history: HistoryState<T>, next: T, maxDepth = 30): HistoryState<T> {
  const past = [...history.past, history.present];
  if (past.length > maxDepth) {
    past.shift();
  }
  return { past, present: next, future: [] };
}

export function undoHistory<T>(history: HistoryState<T>): HistoryState<T> {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1]!;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redoHistory<T>(history: HistoryState<T>): HistoryState<T> {
  if (history.future.length === 0) return history;
  const next = history.future[0]!;
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
  };
}

export function configsEqual(a: ProcessingConfig, b: ProcessingConfig): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export type CropAspectPreset = 'free' | 'portrait' | 'landscape' | 'square';

/**
 * Computes the largest centered rectangular crop quad matching targetRatio
 * (real-world width / height) inside an image of dimensions (imageW × imageH).
 */
export function computeAspectQuad(
  imageW: number,
  imageH: number,
  preset: CropAspectPreset,
): CropQuad {
  if (preset === 'free' || imageW <= 0 || imageH <= 0) {
    return [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ];
  }
  const targetRatio = preset === 'portrait' ? 3 / 4 : preset === 'landscape' ? 4 / 3 : 1;
  const currentRatio = imageW / imageH;

  let nx = 1;
  let ny = 1;
  if (currentRatio > targetRatio) {
    // Image is wider than desired crop -> trim left/right evenly
    nx = targetRatio / currentRatio;
  } else {
    // Image is taller than desired crop -> trim top/bottom evenly
    ny = currentRatio / targetRatio;
  }
  const mx = (1 - nx) / 2;
  const my = (1 - ny) / 2;
  return [
    { x: Number(mx.toFixed(4)), y: Number(my.toFixed(4)) },
    { x: Number((1 - mx).toFixed(4)), y: Number(my.toFixed(4)) },
    { x: Number((1 - mx).toFixed(4)), y: Number((1 - my).toFixed(4)) },
    { x: Number(mx.toFixed(4)), y: Number((1 - my).toFixed(4)) },
  ];
}
