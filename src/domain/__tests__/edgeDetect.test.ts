import { describe, expect, it } from 'vitest';
import { detectPaperQuadFromImageData } from '../edgeDetect';

function makeImageData(
  width: number,
  height: number,
  fill: (x: number, y: number) => [number, number, number],
): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = fill(x, y);
      const i = (y * width + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  return { data, width, height, colorSpace: 'srgb' } as ImageData;
}

describe('detectPaperQuadFromImageData', () => {
  it('detects a bright sheet placed on a darker table', () => {
    const img = makeImageData(120, 160, (x, y) => {
      const onSheet = x >= 20 && x <= 98 && y >= 24 && y <= 136;
      return onSheet ? [242, 238, 228] : [70, 52, 40];
    });
    const result = detectPaperQuadFromImageData(img);
    expect(result).not.toBeNull();
    expect(result!.quad[0].x).toBeGreaterThan(0.1);
    expect(result!.quad[0].x).toBeLessThan(0.25);
    expect(result!.quad[2].x).toBeGreaterThan(0.75);
    expect(result!.quad[2].y).toBeGreaterThan(0.78);
  });

  it('returns null on low-contrast uniform images instead of guessing badly', () => {
    const flat = makeImageData(120, 120, () => [180, 178, 170]);
    expect(detectPaperQuadFromImageData(flat)).toBeNull();
  });
});
