import type { Point2D } from '../types/studio';

/**
 * Solves 2D projective homography matrix H (3x3, row-major) mapping 4 source points -> 4 destination points.
 * Uses Direct Linear Transform (DLT) solved via Gaussian elimination with partial pivoting.
 */
export function solveHomography(src: [Point2D, Point2D, Point2D, Point2D], dst: [Point2D, Point2D, Point2D, Point2D]): number[] {
  // Build 8x9 augmented matrix A * h = b
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const x = src[i].x;
    const y = src[i].y;
    const u = dst[i].x;
    const v = dst[i].y;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }

  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    let maxVal = Math.abs(A[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(A[row][col]);
      if (val > maxVal) {
        maxVal = val;
        maxRow = row;
      }
    }
    if (maxVal < 1e-12) {
      return [1, 0, 0, 0, 1, 0, 0, 0, 1];
    }
    if (maxRow !== col) {
      const tmp = A[col];
      A[col] = A[maxRow];
      A[maxRow] = tmp;
    }

    const pivot = A[col][col];
    for (let j = col; j <= n; j++) {
      A[col][j] /= pivot;
    }

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      if (Math.abs(factor) < 1e-14) continue;
      for (let j = col; j <= n; j++) {
        A[row][j] -= factor * A[col][j];
      }
    }
  }

  return [
    A[0][8], A[1][8], A[2][8],
    A[3][8], A[4][8], A[5][8],
    A[6][8], A[7][8], 1,
  ];
}

export function applyHomography(H: number[], p: Point2D): Point2D {
  const denom = H[6] * p.x + H[7] * p.y + H[8];
  if (Math.abs(denom) < 1e-10) return { x: p.x, y: p.y };
  return {
    x: (H[0] * p.x + H[1] * p.y + H[2]) / denom,
    y: (H[3] * p.x + H[4] * p.y + H[5]) / denom,
  };
}

export function invert3x3(m: number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const D = -(b * i - c * h);
  const E = a * i - c * g;
  const F = -(a * h - b * g);
  const G = b * f - c * e;
  const H = -(a * f - c * d);
  const I = a * e - b * d;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) {
    return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  }
  const inv = 1 / det;
  return [
    A * inv, D * inv, G * inv,
    B * inv, E * inv, H * inv,
    C * inv, F * inv, I * inv,
  ];
}

/**
 * Warps a source ImageData through a homography H (mapping dst -> src inverse)
 * into a destination ImageData of (dstW x dstH). Used for Camera-to-Projector Auto-Masking.
 */
export function warpMaskWithHomography(
  srcCanvas: HTMLCanvasElement,
  srcCorners: [Point2D, Point2D, Point2D, Point2D],
  dstW: number,
  dstH: number
): HTMLCanvasElement {
  const outCanvas = document.createElement('canvas');
  outCanvas.width = dstW;
  outCanvas.height = dstH;
  const outCtx = outCanvas.getContext('2d');
  const srcCtx = srcCanvas.getContext('2d');
  if (!outCtx || !srcCtx) return outCanvas;

  const srcW = srcCanvas.width;
  const srcH = srcCanvas.height;
  const srcImg = srcCtx.getImageData(0, 0, srcW, srcH);
  const dstImg = outCtx.createImageData(dstW, dstH);

  // Map normalized destination corners (0,0)-(1,1) -> normalized source corners (in camera image)
  const dstUnit: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  const H_dstToSrc = solveHomography(dstUnit, srcCorners);

  const sData = srcImg.data;
  const dData = dstImg.data;

  for (let y = 0; y < dstH; y++) {
    const ny = y / (dstH - 1 || 1);
    for (let x = 0; x < dstW; x++) {
      const nx = x / (dstW - 1 || 1);
      const denom = H_dstToSrc[6] * nx + H_dstToSrc[7] * ny + H_dstToSrc[8];
      if (Math.abs(denom) < 1e-8) continue;
      const sx = ((H_dstToSrc[0] * nx + H_dstToSrc[1] * ny + H_dstToSrc[2]) / denom) * (srcW - 1);
      const sy = ((H_dstToSrc[3] * nx + H_dstToSrc[4] * ny + H_dstToSrc[5]) / denom) * (srcH - 1);
      const ix = Math.round(sx);
      const iy = Math.round(sy);
      if (ix >= 0 && ix < srcW && iy >= 0 && iy < srcH) {
        const sIdx = (iy * srcW + ix) * 4;
        const dIdx = (y * dstW + x) * 4;
        dData[dIdx] = sData[sIdx];
        dData[dIdx + 1] = sData[sIdx + 1];
        dData[dIdx + 2] = sData[sIdx + 2];
        dData[dIdx + 3] = sData[sIdx + 3];
      }
    }
  }

  outCtx.putImageData(dstImg, 0, 0);
  return outCanvas;
}
