import type { CropQuad, Point } from './processing';

/** 3x3 homography matrix in row-major order (h[8] = 1). */
export type Matrix3 = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Estimates natural output width/height for a perspective-corrected quad in pixel space.
 */
export function computeQuadOutputSize(
  quadPx: CropQuad,
  maxLongEdge = 2200,
): { width: number; height: number } {
  const top = distance(quadPx[0], quadPx[1]);
  const bottom = distance(quadPx[3], quadPx[2]);
  const left = distance(quadPx[0], quadPx[3]);
  const right = distance(quadPx[1], quadPx[2]);

  const rawWidth = Math.max(16, Math.max(top, bottom));
  const rawHeight = Math.max(16, Math.max(left, right));

  const scale = Math.min(1, maxLongEdge / Math.max(rawWidth, rawHeight));
  return {
    width: Math.max(16, Math.round(rawWidth * scale)),
    height: Math.max(16, Math.round(rawHeight * scale)),
  };
}

/**
 * Solves an 8x8 linear system Ax = b via Gaussian elimination with partial pivoting.
 */
function solveLinear8(a: number[][], b: number[]): number[] | null {
  const n = 8;
  const aug = a.map((row, i) => [...row, b[i] ?? 0]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let pivotAbs = Math.abs(aug[col]?.[col] ?? 0);

    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(aug[row]?.[col] ?? 0);
      if (val > pivotAbs) {
        pivotAbs = val;
        pivotRow = row;
      }
    }

    if (pivotAbs < 1e-10) return null;

    if (pivotRow !== col) {
      const temp = aug[col]!;
      aug[col] = aug[pivotRow]!;
      aug[pivotRow] = temp;
    }

    const diag = aug[col]![col]!;
    for (let j = col; j <= n; j++) {
      aug[col]![j] = aug[col]![j]! / diag;
    }

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = aug[row]![col]!;
      for (let j = col; j <= n; j++) {
        aug[row]![j] = aug[row]![j]! - factor * aug[col]![j]!;
      }
    }
  }

  return aug.map((row) => row[n]!);
}

/**
 * Computes homography mapping destination rectangle corners -> source quad points
 * (ideal for inverse warping each output pixel with bilinear interpolation).
 */
export function computeRectToQuadHomography(
  dstWidth: number,
  dstHeight: number,
  srcQuad: CropQuad,
): Matrix3 | null {
  const dst: readonly Point[] = [
    { x: 0, y: 0 },
    { x: dstWidth, y: 0 },
    { x: dstWidth, y: dstHeight },
    { x: 0, y: dstHeight },
  ];

  const a: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const u = dst[i]!.x;
    const v = dst[i]!.y;
    const x = srcQuad[i]!.x;
    const y = srcQuad[i]!.y;

    a.push([u, v, 1, 0, 0, 0, -x * u, -x * v]);
    b.push(x);
    a.push([0, 0, 0, u, v, 1, -y * u, -y * v]);
    b.push(y);
  }

  const h = solveLinear8(a, b);
  if (!h || h.some((v) => !Number.isFinite(v))) return null;

  return [h[0]!, h[1]!, h[2]!, h[3]!, h[4]!, h[5]!, h[6]!, h[7]!, 1];
}

export function applyHomography(h: Matrix3, x: number, y: number): Point {
  const w = h[6] * x + h[7] * y + h[8];
  if (Math.abs(w) < 1e-10) {
    return { x: 0, y: 0 };
  }
  return {
    x: (h[0] * x + h[1] * y + h[2]) / w,
    y: (h[3] * x + h[4] * y + h[5]) / w,
  };
}

/**
 * Checks whether a normalized 4-corner quad is convex and non-degenerate.
 */
export function isValidCropQuad(quad: CropQuad): boolean {
  const cross = (a: Point, b: Point, c: Point): number =>
    (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);

  const signs: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a = quad[i]!;
    const b = quad[(i + 1) % 4]!;
    const c = quad[(i + 2) % 4]!;
    const z = cross(a, b, c);
    if (Math.abs(z) < 1e-5) return false;
    signs.push(z > 0 ? 1 : -1);
  }

  const first = signs[0];
  if (!signs.every((s) => s === first)) return false;

  // Shoelace area check (must cover at least 2% of frame)
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const p1 = quad[i]!;
    const p2 = quad[(i + 1) % 4]!;
    area += p1.x * p2.y - p2.x * p1.y;
  }
  return Math.abs(area) * 0.5 >= 0.02;
}
