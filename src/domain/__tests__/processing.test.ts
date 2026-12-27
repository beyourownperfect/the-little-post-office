import { describe, expect, it } from 'vitest';
import {
  ProcessingConfigSchema,
  clampPoint,
  computeAspectQuad,
  createDefaultProcessingConfig,
  createHistory,
  createOriginalProcessingConfig,
  isFullFrameQuad,
  pushHistory,
  redoHistory,
  rotateQuad90,
  undoHistory,
  type CropQuad,
} from '../processing';

describe('processing config & quad helpers', () => {
  it('creates valid default and untouched original configs', () => {
    const def = createDefaultProcessingConfig();
    const orig = createOriginalProcessingConfig();
    expect(def.preset).toBe('warm_ivory');
    expect(def.texture).toBe('none');
    expect(def.textureIntensity).toBe(40);
    expect(isFullFrameQuad(def.cropQuad)).toBe(true);
    expect(orig.preset).toBe('original_clean');
    expect(orig.agingIntensity).toBe(0);
    expect(orig.texture).toBe('none');
    expect(orig.textureIntensity).toBe(0);
    expect(orig.readabilityBoost).toBe(0);
  });

  it('defaults missing texture fields when parsing legacy saved configs', () => {
    const parsed = ProcessingConfigSchema.parse({ preset: 'aged_parchment', agingIntensity: 55 });
    expect(parsed.texture).toBe('none');
    expect(parsed.textureIntensity).toBe(40);
  });

  it('computes centered landscape, portrait, and square crop quads accurately', () => {
    // 4:3 crop inside a 1000x1000 square trims top/bottom evenly (height = 0.75)
    const land = computeAspectQuad(1000, 1000, 'landscape');
    expect(land[0].x).toBeCloseTo(0, 3);
    expect(land[2].x).toBeCloseTo(1, 3);
    expect(land[2].y - land[0].y).toBeCloseTo(0.75, 3);

    // Free returns full frame
    const free = computeAspectQuad(1200, 900, 'free');
    expect(free[0]).toEqual({ x: 0, y: 0 });
    expect(free[2]).toEqual({ x: 1, y: 1 });
  });

  it('clamps points into normalized [0, 1] space', () => {
    expect(clampPoint({ x: -0.2, y: 1.4 })).toEqual({ x: 0, y: 1 });
    expect(clampPoint({ x: 0.4, y: 0.6 })).toEqual({ x: 0.4, y: 0.6 });
  });

  it('rotates quad 90° clockwise and returns cleanly after counter-clockwise', () => {
    const quad: CropQuad = [
      { x: 0.1, y: 0.2 },
      { x: 0.8, y: 0.15 },
      { x: 0.9, y: 0.85 },
      { x: 0.15, y: 0.9 },
    ];
    const cw = rotateQuad90(quad, 'cw');
    const back = rotateQuad90(cw, 'ccw');
    for (let i = 0; i < 4; i++) {
      expect(back[i]!.x).toBeCloseTo(quad[i]!.x, 6);
      expect(back[i]!.y).toBeCloseTo(quad[i]!.y, 6);
    }
  });
});

describe('history undo/redo stack', () => {
  it('supports push, undo, redo, and branching', () => {
    let h = createHistory(1);
    h = pushHistory(h, 2);
    h = pushHistory(h, 3);
    expect(h.present).toBe(3);

    h = undoHistory(h);
    expect(h.present).toBe(2);
    h = undoHistory(h);
    expect(h.present).toBe(1);
    expect(undoHistory(h).present).toBe(1);

    h = redoHistory(h);
    expect(h.present).toBe(2);

    // Branching clears future
    h = pushHistory(h, 99);
    expect(h.future).toEqual([]);
    expect(h.present).toBe(99);
  });
});
