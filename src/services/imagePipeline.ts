import {
  applyHomography,
  computeQuadOutputSize,
  computeRectToQuadHomography,
  isValidCropQuad,
} from '../domain/homography';
import {
  MAX_IMAGE_DIMENSION,
  MAX_PROCESSED_LONG_EDGE,
} from '../domain/page';
import {
  PAPER_PRESETS,
  isFullFrameQuad,
  type CropQuad,
  type ProcessingConfig,
} from '../domain/processing';

/**
 * Decodes an image Blob respecting EXIF orientation via native browser APIs.
 * Guarded against decompression bombs (MAX_IMAGE_DIMENSION).
 */
export async function decodeImageNormalized(blob: Blob): Promise<HTMLCanvasElement> {
  let width = 0;
  let height = 0;
  let drawSource: CanvasImageSource;
  let closeFn: (() => void) | undefined;

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    width = bitmap.width;
    height = bitmap.height;
    drawSource = bitmap;
    closeFn = () => bitmap.close();
  } else {
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not decode this image file.'));
        el.src = url;
      });
      width = img.naturalWidth;
      height = img.naturalHeight;
      drawSource = img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  try {
    if (width <= 0 || height <= 0 || width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
      throw new Error(
        `Image dimensions (${width}×${height}) are out of the supported range (max ${MAX_IMAGE_DIMENSION}px).`,
      );
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable.');
    ctx.drawImage(drawSource, 0, 0, width, height);
    return canvas;
  } finally {
    closeFn?.();
  }
}

export function rotateCanvas(source: HTMLCanvasElement, rotation: 0 | 90 | 180 | 270): HTMLCanvasElement {
  if (rotation === 0) return source;
  const swap = rotation === 90 || rotation === 270;
  const out = document.createElement('canvas');
  out.width = swap ? source.height : source.width;
  out.height = swap ? source.width : source.height;
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');

  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return out;
}

/** Deterministic pseudo-random noise helper so previews never flicker between renders. */
function hash2d(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Perspective-warps the rotated image using bilinear interpolation.
 * Falls back cleanly to a downscaled full copy if the quad is degenerate.
 */
function warpPerspective(
  rotated: HTMLCanvasElement,
  quad: CropQuad,
  maxLongEdge: number,
): HTMLCanvasElement {
  if (isFullFrameQuad(quad) || !isValidCropQuad(quad)) {
    const scale = Math.min(1, maxLongEdge / Math.max(rotated.width, rotated.height));
    const out = document.createElement('canvas');
    out.width = Math.max(16, Math.round(rotated.width * scale));
    out.height = Math.max(16, Math.round(rotated.height * scale));
    const ctx = out.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable.');
    ctx.drawImage(rotated, 0, 0, out.width, out.height);
    return out;
  }

  const quadPx: CropQuad = [
    { x: quad[0].x * rotated.width, y: quad[0].y * rotated.height },
    { x: quad[1].x * rotated.width, y: quad[1].y * rotated.height },
    { x: quad[2].x * rotated.width, y: quad[2].y * rotated.height },
    { x: quad[3].x * rotated.width, y: quad[3].y * rotated.height },
  ];

  const { width: outW, height: outH } = computeQuadOutputSize(quadPx, maxLongEdge);
  const h = computeRectToQuadHomography(outW, outH, quadPx);
  if (!h) {
    return warpPerspective(rotated, [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ], maxLongEdge);
  }

  const srcCtx = rotated.getContext('2d');
  if (!srcCtx) throw new Error('Source canvas context unavailable.');
  const srcImg = srcCtx.getImageData(0, 0, rotated.width, rotated.height);
  const srcData = srcImg.data;
  const sw = rotated.width;
  const sh = rotated.height;

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const outCtx = out.getContext('2d');
  if (!outCtx) throw new Error('Output canvas context unavailable.');
  const dstImg = outCtx.createImageData(outW, outH);
  const dstData = dstImg.data;

  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const p = applyHomography(h, x, y);
      const sx = Math.min(sw - 1.001, Math.max(0, p.x));
      const sy = Math.min(sh - 1.001, Math.max(0, p.y));
      const x0 = sx | 0;
      const y0 = sy | 0;
      const x1 = Math.min(sw - 1, x0 + 1);
      const y1 = Math.min(sh - 1, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;

      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const outIdx = (y * outW + x) * 4;
      dstData[outIdx] =
        srcData[i00]! * w00 +
        srcData[i10]! * w10 +
        srcData[i01]! * w01 +
        srcData[i11]! * w11;
      dstData[outIdx + 1] =
        srcData[i00 + 1]! * w00 +
        srcData[i10 + 1]! * w10 +
        srcData[i01 + 1]! * w01 +
        srcData[i11 + 1]! * w11;
      dstData[outIdx + 2] =
        srcData[i00 + 2]! * w00 +
        srcData[i10 + 2]! * w10 +
        srcData[i01 + 2]! * w01 +
        srcData[i11 + 2]! * w11;
      dstData[outIdx + 3] = 255;
    }
  }

  outCtx.putImageData(dstImg, 0, 0);
  return out;
}

/**
 * Applies ink-preserving tonal readability & subtle vintage paper effects.
 * Critical invariant: Dark/colored ink strokes stay sharp and authentic;
 * vintage warmth, grain, and corner aging act predominantly on bright paper pixels.
 */
function applyPaperTreatment(canvas: HTMLCanvasElement, config: ProcessingConfig): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { width, height } = canvas;
  const img = ctx.getImageData(0, 0, width, height);
  const d = img.data;

  const preset = PAPER_PRESETS[config.preset];
  const ageScale = config.agingIntensity / 100;
  const readScale = config.readabilityBoost / 100;

  // Estimate bright paper white-point (92nd percentile luminance) from a fast subsample
  const samples: number[] = [];
  const stride = Math.max(1, Math.floor((width * height) / 1500));
  for (let i = 0; i < width * height; i += stride) {
    const p = i * 4;
    samples.push(0.299 * d[p]! + 0.587 * d[p + 1]! + 0.114 * d[p + 2]!);
  }
  samples.sort((a, b) => a - b);
  const paperWhite = Math.max(130, samples[Math.floor(samples.length * 0.9)] ?? 220);

  const brightOffset = config.brightness * 1.4;
  const contrastFactor = 1 + config.contrast / 100;
  const tintStrength = preset.paperTint.strength * ageScale;
  const tr = preset.paperTint.r;
  const tg = preset.paperTint.g;
  const tb = preset.paperTint.b;
  const vigStrength = preset.vignetteStrength * ageScale;
  const grainAmp = preset.grainStrength * ageScale * 18;
  const foldStrength = preset.foldStrength * ageScale;
  const mottleStrength = preset.mottleStrength * ageScale;

  // Gentle shadow lift + white balance gain so dim indoor shots brighten cleanly
  const whiteGain = 1 + readScale * (Math.min(1.55, 246 / paperWhite) - 1);

  for (let y = 0; y < height; y++) {
    const ny = y / height;
    const dy = (ny - 0.5) * 2;
    // Soft horizontal fold line near center (if preset includes it)
    const foldDist = Math.abs(ny - 0.505);
    const foldFactor =
      foldStrength > 0 && foldDist < 0.018
        ? (foldDist < 0.005 ? -0.09 : 0.04) * (1 - foldDist / 0.018) * foldStrength
        : 0;

    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      let r = d[idx]!;
      let g = d[idx + 1]!;
      let b = d[idx + 2]!;

      // 1. Gentle readability normalization (lifts dim paper without clipping ink)
      if (readScale > 0) {
        r *= whiteGain;
        g *= whiteGain;
        b *= whiteGain;
      }

      // 2. Brightness & contrast anchored around mid-tone
      if (brightOffset !== 0 || contrastFactor !== 1) {
        r = (r - 128) * contrastFactor + 128 + brightOffset;
        g = (g - 128) * contrastFactor + 128 + brightOffset;
        b = (b - 128) * contrastFactor + 128 + brightOffset;
      }

      // Clamp before luminance weighting
      r = Math.min(255, Math.max(0, r));
      g = Math.min(255, Math.max(0, g));
      b = Math.min(255, Math.max(0, b));

      // Weight vintage paper effects by how "paper-like" (bright) this pixel is
      // Dark handwriting pixels get ~0..0.15 weight so ink remains crisp & authentic!
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const paperWeight = Math.min(1, Math.max(0, (lum - 0.25) / 0.58));

      // 3. Paper tint (multiply-blend softly on bright areas)
      if (tintStrength > 0 && paperWeight > 0) {
        const w = tintStrength * paperWeight;
        r = r * (1 - w) + ((r * tr) / 255) * w;
        g = g * (1 - w) + ((g * tg) / 255) * w;
        b = b * (1 - w) + ((b * tb) / 255) * w;
      }

      // 4. Subtle corner/edge aging vignette
      if (vigStrength > 0 && paperWeight > 0.05) {
        const nx = x / width;
        const dx = (nx - 0.5) * 2;
        const dist = Math.hypot(dx, dy) / 1.414;
        const edge = Math.max(0, (dist - 0.52) / 0.48);
        const vig = edge * edge * vigStrength * paperWeight;
        r *= 1 - vig * 0.22;
        g *= 1 - vig * 0.34;
        b *= 1 - vig * 0.5;
      }

      // 5. Fine organic cotton fiber grain + subtle mottling
      if (grainAmp > 0 && paperWeight > 0.1) {
        const grain = (hash2d(x, y) - 0.5) * grainAmp * paperWeight;
        r += grain;
        g += grain * 0.96;
        b += grain * 0.88;
      }

      if (mottleStrength > 0 && paperWeight > 0.2) {
        const lowFreq =
          Math.sin(x * 0.017 + y * 0.011) * Math.cos(x * 0.009 - y * 0.019) * 0.5 +
          Math.sin((x + y) * 0.031) * 0.25;
        const m = lowFreq * mottleStrength * 14 * paperWeight;
        r -= m * 0.3;
        g -= m * 0.65;
        b -= m * 1.1;
      }

      // 6. Optional subtle fold crease
      if (foldFactor !== 0 && paperWeight > 0.1) {
        const f = foldFactor * 255 * paperWeight;
        r += f;
        g += f * 0.95;
        b += f * 0.88;
      }

      d[idx] = Math.min(255, Math.max(0, Math.round(r)));
      d[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      d[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
    }
  }

  ctx.putImageData(img, 0, 0);
}

/**
 * Re-encodes canvas as WebP (or JPEG fallback). Automatically strips all EXIF/GPS metadata!
 */
export async function canvasToCleanBlob(
  canvas: HTMLCanvasElement,
  quality = 0.88,
): Promise<{ blob: Blob; mimeType: 'image/webp' | 'image/jpeg' }> {
  const webp = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/webp', quality),
  );
  if (webp && webp.type === 'image/webp') {
    return { blob: webp, mimeType: 'image/webp' };
  }
  const jpeg = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', quality),
  );
  if (!jpeg) throw new Error('Could not export processed image.');
  return { blob: jpeg, mimeType: 'image/jpeg' };
}

export interface RenderedPageResult {
  canvas: HTMLCanvasElement;
  blob: Blob;
  mimeType: 'image/webp' | 'image/jpeg';
  width: number;
  height: number;
}

/**
 * Renders a full processed page (non-destructively) from the normalized original canvas.
 */
export function renderProcessedCanvas(
  normalizedOriginal: HTMLCanvasElement,
  config: ProcessingConfig,
  maxLongEdge = MAX_PROCESSED_LONG_EDGE,
): HTMLCanvasElement {
  const rotated = rotateCanvas(normalizedOriginal, config.rotation);
  const warped = warpPerspective(rotated, config.cropQuad, maxLongEdge);
  applyPaperTreatment(warped, config);
  return warped;
}

export async function processOriginalBlob(
  originalBlob: Blob,
  config: ProcessingConfig,
  maxLongEdge = MAX_PROCESSED_LONG_EDGE,
): Promise<RenderedPageResult & { originalWidth: number; originalHeight: number }> {
  const normalized = await decodeImageNormalized(originalBlob);
  const originalWidth = normalized.width;
  const originalHeight = normalized.height;
  const processedCanvas = renderProcessedCanvas(normalized, config, maxLongEdge);
  const { blob, mimeType } = await canvasToCleanBlob(processedCanvas);
  return {
    canvas: processedCanvas,
    blob,
    mimeType,
    width: processedCanvas.width,
    height: processedCanvas.height,
    originalWidth,
    originalHeight,
  };
}
