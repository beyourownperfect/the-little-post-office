import { isValidCropQuad } from './homography';
import type { CropQuad, Point } from './processing';

/**
 * Pure-TypeScript lightweight paper boundary detector (progressive enhancement).
 * Works best on bright paper photographed against a darker desk/table/cloth.
 * Returns null whenever confidence is low so manual crop handles remain untouched.
 */
export function detectPaperQuadFromImageData(
  imageData: ImageData,
): { quad: CropQuad; confidence: number } | null {
  const { width, height, data } = imageData;
  if (width < 40 || height < 40) return null;

  const total = width * height;
  const lum = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    lum[i] = 0.299 * data[p]! + 0.587 * data[p + 1]! + 0.114 * data[p + 2]!;
  }

  // Sample border ring luminance to estimate background brightness
  let borderSum = 0;
  let borderCount = 0;
  const stepX = Math.max(1, Math.floor(width / 40));
  const stepY = Math.max(1, Math.floor(height / 40));
  for (let x = 0; x < width; x += stepX) {
    borderSum += lum[x]! + lum[(height - 1) * width + x]!;
    borderCount += 2;
  }
  for (let y = 0; y < height; y += stepY) {
    borderSum += lum[y * width]! + lum[y * width + (width - 1)]!;
    borderCount += 2;
  }
  const borderMean = borderSum / Math.max(1, borderCount);

  // Sample center box luminance to check if paper is brighter than border
  let centerSum = 0;
  let centerCount = 0;
  const cx0 = Math.floor(width * 0.3);
  const cx1 = Math.floor(width * 0.7);
  const cy0 = Math.floor(height * 0.3);
  const cy1 = Math.floor(height * 0.7);
  for (let y = cy0; y < cy1; y += stepY) {
    for (let x = cx0; x < cx1; x += stepX) {
      centerSum += lum[y * width + x]!;
      centerCount++;
    }
  }
  const centerMean = centerSum / Math.max(1, centerCount);
  const contrast = centerMean - borderMean;

  // Require meaningful brightness contrast between sheet and background
  if (contrast < 24) return null;

  const threshold = borderMean + contrast * 0.48;

  // Find extreme corner candidates (TL: min x+y, TR: max x-y, BR: max x+y, BL: min x-y)
  let tl: Point = { x: width, y: height };
  let tr: Point = { x: 0, y: height };
  let br: Point = { x: 0, y: 0 };
  let bl: Point = { x: width, y: 0 };
  let tlScore = Infinity;
  let trScore = -Infinity;
  let brScore = -Infinity;
  let blScore = Infinity;
  let brightCount = 0;

  // Require a 3x3 majority so stray desk reflections don't pull corners
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      if (lum[y * width + x]! < threshold) continue;
      let neighbors = 0;
      if (lum[(y - 2) * width + x]! >= threshold) neighbors++;
      if (lum[(y + 2) * width + x]! >= threshold) neighbors++;
      if (lum[y * width + (x - 2)]! >= threshold) neighbors++;
      if (lum[y * width + (x + 2)]! >= threshold) neighbors++;
      if (neighbors < 3) continue;

      brightCount++;
      const sum = x + y;
      const diff = x - y;
      if (sum < tlScore) {
        tlScore = sum;
        tl = { x, y };
      }
      if (diff > trScore) {
        trScore = diff;
        tr = { x, y };
      }
      if (sum > brScore) {
        brScore = sum;
        br = { x, y };
      }
      if (diff < blScore) {
        blScore = diff;
        bl = { x, y };
      }
    }
  }

  const coverage = brightCount / total;
  if (coverage < 0.14 || coverage > 0.92) return null;

  const quad: CropQuad = [
    { x: tl.x / width, y: tl.y / height },
    { x: tr.x / width, y: tr.y / height },
    { x: br.x / width, y: br.y / height },
    { x: bl.x / width, y: bl.y / height },
  ];

  if (!isValidCropQuad(quad)) return null;

  const confidence = Math.min(1, Math.max(0.2, contrast / 95));
  return { quad, confidence };
}
