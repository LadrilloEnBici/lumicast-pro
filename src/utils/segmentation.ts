import type { MaskAdjustment, Point2D } from '../types/studio';

// MediaPipe ImageSegmenter lazy loader with graceful offline fallback
let segmenterInstance: unknown = null;
let segmenterInitPromise: Promise<unknown> | null = null;

// PASCAL VOC / DeepLab-v3 vehicle category IDs: 7 = car, 6 = bus, 14 = motorbike
const VEHICLE_CLASSES = new Set([6, 7, 14]);

async function getMediaPipeSegmenter() {
  if (segmenterInstance) return segmenterInstance;
  if (segmenterInitPromise) return segmenterInitPromise;

  segmenterInitPromise = (async () => {
    try {
      const vision = await import('@mediapipe/tasks-vision');
      const fileset = await vision.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm'
      );
      const segmenter = await vision.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/image_segmenter/deeplab_v3/float32/1/deeplab_v3.tflite',
          delegate: 'GPU',
        },
        outputCategoryMask: true,
        outputConfidenceMasks: false,
        runningMode: 'IMAGE',
      });
      segmenterInstance = segmenter;
      return segmenter;
    } catch {
      return null;
    }
  })();

  return segmenterInitPromise;
}

export interface SegmentationResult {
  maskCanvas: HTMLCanvasElement;
  engine: 'mediapipe' | 'fallback-luminance' | 'experimental-diff';
  coveragePct: number;
  note: string;
}

/**
 * Segments the vehicle in a captured frame using @mediapipe/tasks-vision (DeepLab-v3).
 * Falls back cleanly to a contrast/silhouette heuristic if offline or WASM is blocked.
 */
export async function segmentVehicleFromCanvas(
  sourceCanvas: HTMLCanvasElement
): Promise<SegmentationResult> {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const outCtx = out.getContext('2d')!;

  const seg = (await getMediaPipeSegmenter()) as {
    segment: (input: HTMLCanvasElement) => {
      categoryMask?: {
        width: number;
        height: number;
        getAsUint8Array: () => Uint8Array;
      };
    };
  } | null;

  if (seg) {
    try {
      const res = seg.segment(sourceCanvas);
      const catMask = res.categoryMask;
      if (catMask) {
        const cats = catMask.getAsUint8Array();
        const mw = catMask.width;
        const mh = catMask.height;
        const temp = document.createElement('canvas');
        temp.width = mw;
        temp.height = mh;
        const tCtx = temp.getContext('2d')!;
        const imgData = tCtx.createImageData(mw, mh);
        let vehiclePixels = 0;

        for (let i = 0; i < cats.length; i++) {
          const isVehicle = VEHICLE_CLASSES.has(cats[i]);
          if (isVehicle) {
            vehiclePixels++;
            imgData.data[i * 4] = 255;
            imgData.data[i * 4 + 1] = 255;
            imgData.data[i * 4 + 2] = 255;
            imgData.data[i * 4 + 3] = 255;
          }
        }

        const coveragePct = Number(((vehiclePixels / Math.max(1, cats.length)) * 100).toFixed(1));
        if (coveragePct >= 2.0) {
          tCtx.putImageData(imgData, 0, 0);
          outCtx.drawImage(temp, 0, 0, w, h);
          return {
            maskCanvas: out,
            engine: 'mediapipe',
            coveragePct,
            note: `MediaPipe Image Segmenter detectó vehículo (${coveragePct}% del cuadro).`,
          };
        }
      }
    } catch {
      // fall through to heuristic
    }
  }

  // Fallback local silhouette segmentation (works 100% offline / darkroom)
  const srcCtx = sourceCanvas.getContext('2d')!;
  const srcImg = srcCtx.getImageData(0, 0, w, h);
  const dstImg = outCtx.createImageData(w, h);
  const data = srcImg.data;

  // Estimate border background luminance (top 12% and side margins)
  let bgSum = 0;
  let bgCount = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (y < h * 0.14 || x < w * 0.06 || x > w * 0.94) {
        const idx = (y * w + x) * 4;
        bgSum += 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        bgCount++;
      }
    }
  }
  const bgLum = bgSum / Math.max(1, bgCount);
  let fgPixels = 0;

  for (let y = 0; y < h; y++) {
    const ny = y / h;
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const idx = (y * w + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      const diff = Math.abs(lum - bgLum);

      // Weight central-lower automotive zone slightly higher
      const cx = (nx - 0.5) / 0.42;
      const cy = (ny - 0.6) / 0.34;
      const inCarPrior = cx * cx + cy * cy <= 1.15;

      if (diff > 26 && (inCarPrior || diff > 45)) {
        dstImg.data[idx] = 255;
        dstImg.data[idx + 1] = 255;
        dstImg.data[idx + 2] = 255;
        dstImg.data[idx + 3] = 255;
        fgPixels++;
      }
    }
  }

  outCtx.putImageData(dstImg, 0, 0);
  const coveragePct = Number(((fgPixels / Math.max(1, w * h)) * 100).toFixed(1));
  return {
    maskCanvas: out,
    engine: 'fallback-luminance',
    coveragePct,
    note: `Segmentación local por contraste/silueta (${coveragePct}% del cuadro). Podés afinar con Paralaje o Pincel.`,
  };
}

/**
 * Experimental Mode: Computes car silhouette from the difference between
 * Frame A (uniform soft light) and Frame B (projected structured grid).
 * The 3D vehicle body distorts/breaks high-frequency grid uniformity & shadow boundaries compared to flat background.
 */
export function segmentExperimentalGridDifference(
  uniformFrame: HTMLCanvasElement,
  gridFrame: HTMLCanvasElement
): SegmentationResult {
  const w = Math.min(uniformFrame.width, gridFrame.width);
  const h = Math.min(uniformFrame.height, gridFrame.height);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const outCtx = out.getContext('2d')!;

  const uData = uniformFrame.getContext('2d')!.getImageData(0, 0, w, h).data;
  const gData = gridFrame.getContext('2d')!.getImageData(0, 0, w, h).data;
  const dstImg = outCtx.createImageData(w, h);

  // Measure per-pixel delta and local variance ratio
  const diffMap = new Float32Array(w * h);
  let meanDiff = 0;

  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    const lu = 0.299 * uData[idx] + 0.587 * uData[idx + 1] + 0.114 * uData[idx + 2];
    const lg = 0.299 * gData[idx] + 0.587 * gData[idx + 1] + 0.114 * gData[idx + 2];
    const d = Math.abs(lu - lg);
    diffMap[i] = d;
    meanDiff += d;
  }
  meanDiff /= Math.max(1, w * h);

  // Block-based local contrast response (radius 4px) to detect surfaces that caught structured grid modulation
  const blockR = 4;
  let fgPixels = 0;
  const threshold = Math.max(12, meanDiff * 1.15);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let count = 0;
      for (let dy = -blockR; dy <= blockR; dy += 2) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -blockR; dx <= blockR; dx += 2) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          sum += diffMap[yy * w + xx];
          count++;
        }
      }
      const localResp = sum / Math.max(1, count);
      if (localResp >= threshold) {
        const idx = (y * w + x) * 4;
        dstImg.data[idx] = 255;
        dstImg.data[idx + 1] = 255;
        dstImg.data[idx + 2] = 255;
        dstImg.data[idx + 3] = 255;
        fgPixels++;
      }
    }
  }

  outCtx.putImageData(dstImg, 0, 0);
  const coveragePct = Number(((fgPixels / Math.max(1, w * h)) * 100).toFixed(1));
  return {
    maskCanvas: out,
    engine: 'experimental-diff',
    coveragePct,
    note: `Modo Experimental (Fondo vs Grilla): ${coveragePct}% detectado por modulación estructurada.`,
  };
}

/**
 * Generates a realistic demo automotive silhouette mask for instant testing without a physical car in front of the webcam.
 */
export function generateDemoCarSilhouette(width = 640, height = 360): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  // Sleek sports coupe profile (3/4 lateral)
  ctx.moveTo(width * 0.14, height * 0.74);
  ctx.quadraticCurveTo(width * 0.13, height * 0.62, width * 0.22, height * 0.56);
  ctx.lineTo(width * 0.34, height * 0.52); // hood
  ctx.quadraticCurveTo(width * 0.43, height * 0.37, width * 0.56, height * 0.36); // windshield & roof
  ctx.quadraticCurveTo(width * 0.69, height * 0.36, width * 0.78, height * 0.49); // fastback rear glass
  ctx.quadraticCurveTo(width * 0.87, height * 0.53, width * 0.88, height * 0.66); // rear fender
  ctx.lineTo(width * 0.86, height * 0.75);
  ctx.lineTo(width * 0.16, height * 0.75);
  ctx.closePath();
  ctx.fill();

  // Wheels
  ctx.beginPath();
  ctx.arc(width * 0.29, height * 0.74, height * 0.11, 0, Math.PI * 2);
  ctx.arc(width * 0.73, height * 0.74, height * 0.11, 0, Math.PI * 2);
  ctx.fill();

  return c;
}

/**
 * Builds the final processed mask canvas (white alpha = blacked-out region)
 * combining raster base mask + vector polygon + parallax Offset X/Y + Expand/Contract + Feather + Invert.
 */
export function buildProcessedMaskCanvas(
  targetWidth: number,
  targetHeight: number,
  baseMaskImg: HTMLImageElement | HTMLCanvasElement | null,
  polygon: Point2D[],
  polygonClosed: boolean,
  adj: MaskAdjustment
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = targetWidth;
  out.height = targetHeight;
  const ctx = out.getContext('2d')!;

  const scaleX = targetWidth / 1000;
  const scaleY = targetHeight / 562.5;
  const dx = adj.offsetX * scaleX;
  const dy = adj.offsetY * scaleY;

  // Step 1: Render combined raw silhouette (white = car) onto work canvas
  const raw = document.createElement('canvas');
  raw.width = targetWidth;
  raw.height = targetHeight;
  const rCtx = raw.getContext('2d')!;

  rCtx.save();
  rCtx.translate(dx, dy);
  if (baseMaskImg) {
    rCtx.drawImage(baseMaskImg, 0, 0, targetWidth, targetHeight);
  }
  if (polygon.length >= 3 && polygonClosed) {
    rCtx.fillStyle = '#ffffff';
    rCtx.beginPath();
    rCtx.moveTo(polygon[0].x * targetWidth, polygon[0].y * targetHeight);
    for (let i = 1; i < polygon.length; i++) {
      rCtx.lineTo(polygon[i].x * targetWidth, polygon[i].y * targetHeight);
    }
    rCtx.closePath();
    rCtx.fill();
  }
  rCtx.restore();

  // Step 2: Morphological Expand / Contract (-50..+50px scaled)
  const expandPx = Math.round(adj.expandPx * scaleX);
  let morphed: HTMLCanvasElement = raw;

  if (Math.abs(expandPx) >= 1) {
    const mCanvas = document.createElement('canvas');
    mCanvas.width = targetWidth;
    mCanvas.height = targetHeight;
    const mCtx = mCanvas.getContext('2d')!;
    const absR = Math.min(48, Math.abs(expandPx));

    if (expandPx > 0) {
      // Dilation via blurred alpha thresholding
      mCtx.filter = `blur(${absR}px)`;
      mCtx.drawImage(raw, 0, 0);
      mCtx.filter = 'none';
      const img = mCtx.getImageData(0, 0, targetWidth, targetHeight);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3] > 28 ? 255 : 0;
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
        d[i + 3] = a;
      }
      mCtx.putImageData(img, 0, 0);
    } else {
      // Erosion via inverted blur thresholding
      const inv = document.createElement('canvas');
      inv.width = targetWidth;
      inv.height = targetHeight;
      const iCtx = inv.getContext('2d')!;
      iCtx.fillStyle = '#ffffff';
      iCtx.fillRect(0, 0, targetWidth, targetHeight);
      iCtx.globalCompositeOperation = 'destination-out';
      iCtx.drawImage(raw, 0, 0);

      mCtx.filter = `blur(${absR}px)`;
      mCtx.drawImage(inv, 0, 0);
      mCtx.filter = 'none';
      const img = mCtx.getImageData(0, 0, targetWidth, targetHeight);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const keep = d[i + 3] < 28 ? 255 : 0;
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
        d[i + 3] = keep;
      }
      mCtx.putImageData(img, 0, 0);
    }
    morphed = mCanvas;
  }

  // Step 3: Feathering (0..40px Gaussian blur) + Inversion
  const featherScaled = Math.max(0, adj.featherPx * scaleX);
  if (!adj.inverted) {
    // Normal: Car silhouette becomes opaque black occluder (white alpha = occlude)
    if (featherScaled > 0.5) ctx.filter = `blur(${featherScaled.toFixed(1)}px)`;
    ctx.drawImage(morphed, 0, 0);
    ctx.filter = 'none';
  } else {
    // Inverted: Background is occluded in black, ONLY the car receives projection
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.globalCompositeOperation = 'destination-out';
    if (featherScaled > 0.5) ctx.filter = `blur(${featherScaled.toFixed(1)}px)`;
    ctx.drawImage(morphed, 0, 0);
    ctx.filter = 'none';
    ctx.globalCompositeOperation = 'source-over';
  }

  return out;
}
