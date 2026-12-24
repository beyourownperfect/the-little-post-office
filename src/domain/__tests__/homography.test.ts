import { describe, expect, it } from 'vitest';
import {
  applyHomography,
  computeQuadOutputSize,
  computeRectToQuadHomography,
  isValidCropQuad,
} from '../homography';
import type { CropQuad } from '../processing';

describe('homography math', () => {
  it('maps rectangle corners accurately onto a perspective trapezoid', () => {
    const srcQuad: CropQuad = [
      { x: 120, y: 80 },
      { x: 680, y: 100 },
      { x: 760, y: 920 },
      { x: 60, y: 900 },
    ];
    const h = computeRectToQuadHomography(400, 600, srcQuad);
    expect(h).not.toBeNull();

    const tl = applyHomography(h!, 0, 0);
    const tr = applyHomography(h!, 400, 0);
    const br = applyHomography(h!, 400, 600);
    const bl = applyHomography(h!, 0, 600);

    expect(tl.x).toBeCloseTo(120, 3);
    expect(tl.y).toBeCloseTo(80, 3);
    expect(tr.x).toBeCloseTo(680, 3);
    expect(tr.y).toBeCloseTo(100, 3);
    expect(br.x).toBeCloseTo(760, 3);
    expect(br.y).toBeCloseTo(920, 3);
    expect(bl.x).toBeCloseTo(60, 3);
    expect(bl.y).toBeCloseTo(900, 3);
  });

  it('caps output dimensions cleanly at maxLongEdge', () => {
    const bigQuad: CropQuad = [
      { x: 0, y: 0 },
      { x: 3000, y: 0 },
      { x: 3000, y: 4000 },
      { x: 0, y: 4000 },
    ];
    const size = computeQuadOutputSize(bigQuad, 2000);
    expect(size.height).toBe(2000);
    expect(size.width).toBe(1500);
  });

  it('accepts convex quads and rejects self-intersecting or tiny quads', () => {
    expect(
      isValidCropQuad([
        { x: 0.1, y: 0.1 },
        { x: 0.9, y: 0.1 },
        { x: 0.9, y: 0.9 },
        { x: 0.1, y: 0.9 },
      ]),
    ).toBe(true);

    // Bowtie / crossed corners
    expect(
      isValidCropQuad([
        { x: 0.1, y: 0.1 },
        { x: 0.9, y: 0.9 },
        { x: 0.9, y: 0.1 },
        { x: 0.1, y: 0.9 },
      ]),
    ).toBe(false);

    // Tiny sliver
    expect(
      isValidCropQuad([
        { x: 0.4, y: 0.4 },
        { x: 0.45, y: 0.4 },
        { x: 0.45, y: 0.45 },
        { x: 0.4, y: 0.45 },
      ]),
    ).toBe(false);
  });
});
