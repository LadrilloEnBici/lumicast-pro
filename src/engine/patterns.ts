import type {
  CalibrationOverlay,
  ImuConfig,
  LightBarConfig,
  PatternSettings,
  ProjectionState,
} from '../types/studio';
import {
  applyTintToRgb,
  clamp,
  hexToRgb,
  kelvinToRgb,
  rgbToCss,
  shiftHueRgb,
  type RGB,
} from '../utils/color';

export interface RenderRuntimeContext {
  timeSec: number;
  sweepProgress: number; // 0..1
  imuRollDeg: number;    // horizon compensation angle
  imuPanSpeed: number;   // deg/s
  imuConfig: ImuConfig;
  customImageEl: HTMLImageElement | null;
  customVideoEl: HTMLVideoElement | null;
}

/**
 * Deterministic 2D value noise for Wind Tunnel aerodynamics (fast 60fps).
 */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function getBarColors(bar: LightBarConfig, hueShiftDeg: number): [RGB, RGB] {
  let cA: RGB;
  let cB: RGB;
  if (bar.colorMode === 'white') {
    cA = { r: 255, g: 255, b: 255 };
    cB = cA;
  } else if (bar.colorMode === 'kelvin') {
    cA = kelvinToRgb(bar.kelvin);
    cB = cA;
  } else if (bar.colorMode === 'rgb') {
    cA = hexToRgb(bar.colorA);
    cB = cA;
  } else {
    cA = hexToRgb(bar.colorA);
    cB = hexToRgb(bar.colorB);
  }
  cA = applyTintToRgb(shiftHueRgb(cA, hueShiftDeg), bar.tint);
  cB = applyTintToRgb(shiftHueRgb(cB, hueShiftDeg), bar.tint);
  return [cA, cB];
}

export function applyEasing(t: number, easing: 'linear' | 'ease-in-out'): number {
  const ct = clamp(t, 0, 1);
  if (easing === 'linear') return ct;
  return ct < 0.5 ? 2 * ct * ct : 1 - Math.pow(-2 * ct + 2, 2) / 2;
}

/**
 * Renders calibration overlays (Focus Grid, Fiducial 4-Corners, Uniform White, Structured Grid).
 */
export function renderCalibrationOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  overlay: CalibrationOverlay,
  projectedWidthM: number
) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  if (overlay === 'uniform-white') {
    ctx.fillStyle = '#cfcfcf';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (overlay === 'structured-grid') {
    // High-contrast structured checkerboard/grid for experimental difference segmentation
    const step = Math.max(16, Math.round(w / 48));
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, w / 640);
    for (let x = 0; x <= w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    return;
  }

  if (overlay === 'fiducial-markers') {
    // Soft white fill + 4 high-contrast corner calibration markers
    ctx.fillStyle = 'rgba(220, 220, 220, 0.55)';
    ctx.fillRect(0, 0, w, h);

    const m = Math.round(Math.min(w, h) * 0.08);
    const pad = Math.round(Math.min(w, h) * 0.04);
    const corners = [
      { x: pad, y: pad, label: 'TL' },
      { x: w - pad - m, y: pad, label: 'TR' },
      { x: w - pad - m, y: h - pad - m, label: 'BR' },
      { x: pad, y: h - pad - m, label: 'BL' },
    ];

    for (const c of corners) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(c.x, c.y, m, m);
      ctx.strokeStyle = '#00ff66';
      ctx.lineWidth = Math.max(3, w / 320);
      ctx.strokeRect(c.x + 2, c.y + 2, m - 4, m - 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(c.x + m * 0.25, c.y + m * 0.25, m * 0.5, m * 0.5);
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(c.x + m * 0.5, c.y + m * 0.5, m * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (overlay === 'focus-grid') {
    // 4K Optical Focus & Scale Alignment Chart
    const pxPerMeter = w / Math.max(0.5, projectedWidthM);
    const minorStep = pxPerMeter / 4; // 25cm grid
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = Math.max(1, w / 1920);

    for (let x = w / 2; x < w; x += minorStep) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let x = w / 2; x > 0; x -= minorStep) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = h / 2; y < h; y += minorStep) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (let y = h / 2; y > 0; y -= minorStep) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // 1-meter major lines
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = Math.max(1.5, w / 1280);
    for (let x = w / 2; x < w; x += pxPerMeter) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let x = w / 2; x > 0; x -= pxPerMeter) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = h / 2; y < h; y += pxPerMeter) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (let y = h / 2; y > 0; y -= pxPerMeter) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // Center & corner Siemens focus stars
    const stars = [
      [w * 0.5, h * 0.5, Math.min(w, h) * 0.14],
      [w * 0.15, h * 0.2, Math.min(w, h) * 0.075],
      [w * 0.85, h * 0.2, Math.min(w, h) * 0.075],
      [w * 0.15, h * 0.8, Math.min(w, h) * 0.075],
      [w * 0.85, h * 0.8, Math.min(w, h) * 0.075],
    ];
    for (const [cx, cy, r] of stars) {
      const spokes = 24;
      for (let i = 0; i < spokes; i++) {
        if (i % 2 !== 0) continue;
        const a0 = (i / spokes) * Math.PI * 2;
        const a1 = ((i + 1) / spokes) * Math.PI * 2;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, a0, a1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = '#ff2222';
      ctx.lineWidth = Math.max(2, w / 960);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer frame + real-width HUD text
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(3, w / 640);
    ctx.strokeRect(4, 4, w - 8, h - 8);

    const fontSize = Math.max(16, Math.round(w * 0.018));
    ctx.font = `bold ${fontSize}px ui-monospace, monospace`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(
      `LUMICAST PRO · ENFOQUE 4K · ANCHO REAL ${projectedWidthM.toFixed(2)}m (1.2:1) · FIJAR LENTE EN MF`,
      w / 2,
      fontSize * 1.9
    );
  }
}

/**
 * Renders Mode A: Multi-Bar Virtual Studio Rig (1–3 independent light bars)
 */
function renderMultiBar(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: ProjectionState,
  rt: RenderRuntimeContext
) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const diag = Math.hypot(w, h);
  const progress = rt.sweepProgress; // already eased 0..1

  const reactiveHue =
    rt.imuConfig.enabled && rt.imuConfig.mode === 'pan-reactive' && rt.imuConfig.reactiveTarget === 'hue'
      ? clamp(rt.imuPanSpeed * 1.8 * rt.imuConfig.sensitivity, -180, 180)
      : 0;

  const reactiveThicknessMul =
    rt.imuConfig.enabled && rt.imuConfig.mode === 'pan-reactive' && rt.imuConfig.reactiveTarget === 'thickness'
      ? clamp(1 + (Math.abs(rt.imuPanSpeed) / 45) * rt.imuConfig.sensitivity, 0.4, 3.0)
      : 1;

  // Sweep travel coordinate (-0.65..+0.65 of axis)
  const dir = state.sweep.direction;
  let sweepNorm = progress - 0.5;
  if (dir === 'rtl' || dir === 'btt') sweepNorm = 0.5 - progress;
  const verticalSweep = dir === 'ttb' || dir === 'btt';

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const bar of state.bars) {
    if (!bar.enabled) continue;

    const [colA, colB] = getBarColors(bar, reactiveHue);
    const alpha = clamp(bar.brightnessPct / 100, 0, 1);

    // Thickness from 1px laser (0.05%) up to 50% softbox
    const rawThicknessPx = Math.max(1, (bar.thicknessPct / 100) * Math.min(w, h) * reactiveThicknessMul);
    const featherRatio = clamp(bar.featherPct / 100, 0, 1);
    const featherPx = rawThicknessPx * (0.05 + featherRatio * 1.6);
    const totalHalf = rawThicknessPx * 0.5 + featherPx;

    // Position center
    const travelRange = verticalSweep ? h * 1.15 : w * 1.15;
    const sweepPos = sweepNorm * travelRange;
    const offsetPx = (bar.offsetPct / 100) * (verticalSweep ? h : w);

    const cx = w * 0.5 + (verticalSweep ? 0 : sweepPos + offsetPx);
    const cy = h * 0.5 + (verticalSweep ? sweepPos + offsetPx : offsetPx * 0.5);

    const rotRad = ((bar.rotationDeg + (verticalSweep ? 90 : 0) + rt.imuRollDeg) * Math.PI) / 180;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotRad);

    // Split-tone runs along the bar length; cross-bar feather runs perpendicular
    if (bar.colorMode === 'split-tone') {
      // Draw offscreen-free gradient by layering cross-section falloff
      const lengthGrad = ctx.createLinearGradient(0, -diag * 0.6, 0, diag * 0.6);
      lengthGrad.addColorStop(0, rgbToCss(colA, alpha));
      lengthGrad.addColorStop(0.5, rgbToCss({
        r: (colA.r + colB.r) * 0.5,
        g: (colA.g + colB.g) * 0.5,
        b: (colA.b + colB.b) * 0.5,
      }, alpha));
      lengthGrad.addColorStop(1, rgbToCss(colB, alpha));

      // Approximate soft feathering with concentric strokes
      const steps = featherRatio > 0.05 ? 7 : 1;
      for (let s = steps; s >= 1; s--) {
        const frac = s / steps;
        const halfW = rawThicknessPx * 0.5 + featherPx * frac;
        const stepAlpha = steps === 1 ? alpha : alpha * Math.pow(1 - (frac - 1 / steps), 1.8) * (1.8 / steps);
        ctx.fillStyle = lengthGrad;
        ctx.globalAlpha = clamp(stepAlpha, 0, 1);
        ctx.fillRect(-halfW, -diag, halfW * 2, diag * 2);
      }
      ctx.globalAlpha = 1;
    } else {
      const grad = ctx.createLinearGradient(-totalHalf, 0, totalHalf, 0);
      const coreEdge = clamp((rawThicknessPx * 0.5) / Math.max(0.001, totalHalf), 0.001, 0.99);
      const cZero = rgbToCss(colA, 0);
      const cFull = rgbToCss(colA, alpha);
      grad.addColorStop(0, cZero);
      if (featherRatio > 0.02) {
        const midStop = (0.5 - coreEdge * 0.5) * 0.5;
        grad.addColorStop(clamp(midStop, 0.01, 0.48), rgbToCss(colA, alpha * 0.35));
      }
      grad.addColorStop(clamp(0.5 - coreEdge * 0.5, 0.01, 0.495), cFull);
      grad.addColorStop(clamp(0.5 + coreEdge * 0.5, 0.505, 0.99), cFull);
      if (featherRatio > 0.02) {
        const midStop2 = 1 - (0.5 - coreEdge * 0.5) * 0.5;
        grad.addColorStop(clamp(midStop2, 0.52, 0.99), rgbToCss(colA, alpha * 0.35));
      }
      grad.addColorStop(1, cZero);

      ctx.fillStyle = grad;
      ctx.fillRect(-totalHalf, -diag, totalHalf * 2, diag * 2);
    }

    ctx.restore();
  }

  ctx.restore();
}

/**
 * Pattern 1: Vaporwave / Outrun 3D Perspective Grid
 */
function renderVaporwave(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: PatternSettings,
  rt: RenderRuntimeContext
) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const palettes = {
    'cyan-magenta': { grid: '#00f5ff', glow: '#ff00cc', sunTop: '#ffe600', sunBot: '#ff0088' },
    'orange-violet': { grid: '#ff7b00', glow: '#9d00ff', sunTop: '#fff066', sunBot: '#ff2200' },
    'minimal-white': { grid: '#ffffff', glow: '#99bbff', sunTop: '#ffffff', sunBot: '#667799' },
  };
  const pal = palettes[p.vaporwavePalette];

  const dirSign = p.direction === 'reverse' || p.direction === 'rtl' ? -1 : 1;
  const scroll = ((rt.timeSec * p.speed * 0.65 * dirSign) % 1 + 1) % 1;
  const horizonY = h * clamp(p.vaporwaveHorizon, 0.15, 0.85);

  ctx.save();
  // Horizon leveling from IMU
  if (Math.abs(rt.imuRollDeg) > 0.05) {
    ctx.translate(w / 2, horizonY);
    ctx.rotate((rt.imuRollDeg * Math.PI) / 180);
    ctx.translate(-w / 2, -horizonY);
  }

  // Optional segmented retro sun
  if (p.vaporwaveSun) {
    const sunR = Math.min(w, h) * 0.19 * clamp(p.scale, 0.5, 2.0);
    const sunCy = horizonY - sunR * 0.42;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-w, -h, w * 3, horizonY + h);
    ctx.clip();

    const sunGrad = ctx.createLinearGradient(0, sunCy - sunR, 0, sunCy + sunR);
    sunGrad.addColorStop(0, pal.sunTop);
    sunGrad.addColorStop(1, pal.sunBot);
    ctx.fillStyle = sunGrad;
    ctx.shadowColor = pal.glow;
    ctx.shadowBlur = Math.max(12, w * 0.015);
    ctx.beginPath();
    ctx.arc(w * 0.5, sunCy, sunR, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Horizontal scanline slices on lower half of sun
    ctx.fillStyle = '#000000';
    for (let i = 0; i < 6; i++) {
      const sliceY = sunCy + sunR * (0.08 + i * 0.145);
      const sliceH = sunR * (0.018 + i * 0.014);
      ctx.fillRect(w * 0.5 - sunR - 4, sliceY, sunR * 2 + 8, sliceH);
    }
    ctx.restore();
  }

  // Horizon glow band
  const hGlow = ctx.createLinearGradient(0, horizonY - h * 0.06, 0, horizonY + h * 0.08);
  hGlow.addColorStop(0, 'rgba(0,0,0,0)');
  hGlow.addColorStop(0.5, pal.glow);
  hGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = hGlow;
  ctx.fillRect(-w * 0.2, horizonY - h * 0.06, w * 1.4, h * 0.14);
  ctx.globalAlpha = 1;

  // 3D Perspective ground grid
  const groundH = h * 1.2 - horizonY;
  const lineW = Math.max(1.2, w / 960);
  ctx.strokeStyle = pal.grid;
  ctx.shadowColor = pal.grid;
  ctx.shadowBlur = Math.max(4, w * 0.005);
  ctx.lineWidth = lineW;

  // Horizon line
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, horizonY);
  ctx.lineTo(w * 1.3, horizonY);
  ctx.stroke();

  // Horizontal receding depth lines (exponential perspective z -> y)
  const hCount = Math.round(14 * clamp(p.scale, 0.5, 2.2));
  for (let i = 0; i < hCount; i++) {
    const t = (i + scroll) / hCount;
    const persp = Math.pow(t, 2.6);
    const y = horizonY + persp * groundH;
    ctx.globalAlpha = clamp(0.15 + persp * 0.95, 0, 1);
    ctx.beginPath();
    ctx.moveTo(-w * 0.3, y);
    ctx.lineTo(w * 1.3, y);
    ctx.stroke();
  }

  // Radiating vertical longitude lines from vanishing point
  const vCount = Math.round(16 * clamp(p.scale, 0.5, 2.2));
  const lateralShift = p.direction === 'ltr' ? scroll : p.direction === 'rtl' ? -scroll : 0;
  ctx.globalAlpha = 0.85;
  for (let i = -vCount; i <= vCount; i++) {
    const spread = (i + lateralShift) * (w / (vCount * 0.42));
    ctx.beginPath();
    ctx.moveTo(w * 0.5, horizonY);
    ctx.lineTo(w * 0.5 + spread * 2.8, h * 1.25);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Pattern 2: HDRI Studio Dome Strips (Exponential Falloff Photorealistic Reflections)
 */
function renderHdriStrips(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: PatternSettings,
  rt: RenderRuntimeContext
) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const count = clamp(Math.round(p.hdriCount), 2, 12);
  const falloff = clamp(p.hdriFalloff, 0.5, 5.0);
  const dirSign = p.direction === 'reverse' || p.direction === 'rtl' ? -1 : 1;
  const phase = rt.timeSec * p.speed * 0.25 * dirSign;

  const baseRgb = hexToRgb(p.primaryColor);
  const secRgb = hexToRgb(p.secondaryColor);

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((rt.imuRollDeg * Math.PI) / 180);
  ctx.translate(-w / 2, -h / 2);

  if (p.hdriStyle === 'tunnel-tubes') {
    // High-contrast cylindrical fluorescent tubes sliding cleanly across paint
    const spacing = (h * 1.2) / count;
    for (let i = -1; i <= count + 1; i++) {
      const normPos = ((i + phase * count) % (count + 2) + (count + 2)) % (count + 2) - 1;
      const y = normPos * spacing;
      const bandH = spacing * 0.36 * clamp(p.scale, 0.4, 2.0);
      const grad = ctx.createLinearGradient(0, y - bandH, 0, y + bandH);
      const stops = 10;
      for (let s = 0; s <= stops; s++) {
        const u = s / stops; // 0..1
        const dist = Math.abs(u - 0.5) * 2; // 0 at center, 1 at edge
        const intensity = Math.exp(-Math.pow(dist * 2.3, falloff));
        grad.addColorStop(u, rgbToCss(baseRgb, intensity));
      }
      ctx.fillStyle = grad;
      ctx.fillRect(-w * 0.2, y - bandH, w * 1.4, bandH * 2);
    }
  } else if (p.hdriStyle === 'industrial-skylight') {
    // Segmented overhead skylight panels with dark mullions
    const cellW = (w * 1.2) / count;
    const shiftX = ((phase * w) % cellW + cellW) % cellW;
    const rows = 2;
    const rowH = h * 0.34 * clamp(p.scale, 0.5, 1.8);

    for (let r = 0; r < rows; r++) {
      const cy = h * (r === 0 ? 0.3 : 0.7);
      for (let i = -2; i <= count + 2; i++) {
        const x = i * cellW + shiftX;
        const panelW = cellW * 0.72;
        const grad = ctx.createRadialGradient(
          x + panelW * 0.5, cy, panelW * 0.05,
          x + panelW * 0.5, cy, Math.max(panelW, rowH) * 0.65
        );
        grad.addColorStop(0, rgbToCss(baseRgb, 1));
        grad.addColorStop(clamp(0.45 / Math.sqrt(falloff), 0.15, 0.75), rgbToCss(baseRgb, 0.62));
        grad.addColorStop(1, rgbToCss(baseRgb, 0));
        ctx.fillStyle = grad;
        ctx.fillRect(x, cy - rowH * 0.5, panelW, rowH);
      }
    }
  } else {
    // Parabolic 3D render softboxes (curved studio dome reflection ribbons)
    const diag = Math.hypot(w, h);
    const spacing = (diag * 1.1) / count;
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.18); // subtle studio dome rake angle
    for (let i = -2; i <= count + 2; i++) {
      const offset = (((i / count + phase) % 1 + 1) % 1 - 0.5) * diag * 1.15;
      const halfW = spacing * 0.42 * clamp(p.scale, 0.4, 2.0);
      const col = i % 2 === 0 ? baseRgb : {
        r: Math.round(baseRgb.r * 0.7 + secRgb.r * 0.3),
        g: Math.round(baseRgb.g * 0.7 + secRgb.g * 0.3),
        b: Math.round(baseRgb.b * 0.7 + secRgb.b * 0.3),
      };
      const grad = ctx.createLinearGradient(offset - halfW, 0, offset + halfW, 0);
      for (let s = 0; s <= 12; s++) {
        const u = s / 12;
        const d = Math.abs(u - 0.5) * 2;
        // Asymmetric studio scrim falloff
        const val = Math.exp(-Math.pow(d * 2.1, falloff));
        grad.addColorStop(u, rgbToCss(col, val));
      }
      ctx.fillStyle = grad;
      ctx.fillRect(offset - halfW, -diag, halfW * 2, diag * 2);
    }
  }

  ctx.restore();
}

/**
 * Pattern 3: LiDAR / Topographic Scanner
 */
function renderLidar(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: PatternSettings,
  rt: RenderRuntimeContext
) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const dirSign = p.direction === 'reverse' || p.direction === 'rtl' ? -1 : 1;
  const t = rt.timeSec * p.speed * dirSign;
  const density = clamp(Math.round(p.lidarDensity), 5, 40);
  const col = hexToRgb(p.primaryColor);
  const sec = hexToRgb(p.secondaryColor);

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((rt.imuRollDeg * Math.PI) / 180);
  ctx.translate(-w / 2, -h / 2);

  // Subtle topographic horizontal scan lines with wave elevation
  const lineW = Math.max(1, (w / 1920) * 1.4);
  ctx.lineWidth = lineW;
  ctx.strokeStyle = rgbToCss(col, 0.85);
  ctx.shadowColor = rgbToCss(col, 0.9);
  ctx.shadowBlur = (p.lidarGlow / 100) * Math.max(8, w * 0.01);

  const stepY = h / (density + 1);
  const freq = 0.008 * clamp(p.scale, 0.4, 2.5);
  const amp = stepY * 0.48;

  for (let i = 1; i <= density; i++) {
    const baseY = i * stepY;
    ctx.beginPath();
    const segments = 64;
    for (let s = 0; s <= segments; s++) {
      const x = (s / segments) * w;
      const n = noise2D(x * freq + t * 0.35, i * 0.45) - 0.5;
      const wave = Math.sin(x * freq * 2.2 - t * 1.6 + i * 0.5) * 0.5 + n;
      const y = baseY + wave * amp;
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Active high-precision laser scan beam sweeping across
  const scanX = ((((t * 0.22) % 1) + 1) % 1) * w;
  const scanGrad = ctx.createLinearGradient(scanX - w * 0.05, 0, scanX + w * 0.05, 0);
  scanGrad.addColorStop(0, rgbToCss(sec, 0));
  scanGrad.addColorStop(0.5, rgbToCss(sec, 0.95));
  scanGrad.addColorStop(1, rgbToCss(sec, 0));
  ctx.shadowBlur = (p.lidarGlow / 100) * Math.max(14, w * 0.016);
  ctx.shadowColor = rgbToCss(sec, 1);
  ctx.fillStyle = scanGrad;
  ctx.fillRect(scanX - w * 0.04, 0, w * 0.08, h);

  // Crisp 2px core laser line
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(scanX - Math.max(1, w / 1600), 0, Math.max(2, w / 800), h);

  ctx.restore();
}

/**
 * Pattern 4: Wind Tunnel / Aerodynamics (Sinusoidal + Perlin-like streamlines for smoke/haze)
 */
function renderWindTunnel(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: PatternSettings,
  rt: RenderRuntimeContext
) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const dirSign = p.direction === 'reverse' || p.direction === 'rtl' ? -1 : 1;
  const t = rt.timeSec * p.speed * 1.4 * dirSign;
  const lines = clamp(Math.round(p.windLines), 6, 40);
  const turb = clamp(p.windTurbulence / 100, 0, 1);
  const colA = hexToRgb(p.primaryColor);
  const colB = hexToRgb(p.secondaryColor);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (let i = 0; i < lines; i++) {
    const v = (i + 0.5) / lines;
    const baseY = v * h;
    const mix = Math.abs(v - 0.5) * 2;
    const col: RGB = {
      r: Math.round(colA.r * (1 - mix) + colB.r * mix),
      g: Math.round(colA.g * (1 - mix) + colB.g * mix),
      b: Math.round(colA.b * (1 - mix) + colB.b * mix),
    };

    // Draw glowing volumetric streamline
    ctx.strokeStyle = rgbToCss(col, 0.72);
    ctx.lineWidth = Math.max(1.5, (w / 960) * (1.2 + (1 - mix) * 1.8) * clamp(p.scale, 0.5, 2.0));
    ctx.shadowColor = rgbToCss(col, 0.85);
    ctx.shadowBlur = Math.max(6, w * 0.008);

    ctx.beginPath();
    const segs = 80;
    for (let s = 0; s <= segs; s++) {
      const nx = s / segs;
      const x = nx * w;
      // Aerodynamic airfoil lift arch in the center simulating airflow over a car hood/roof
      const arch = Math.exp(-Math.pow((nx - 0.52) / 0.24, 2)) * h * 0.16 * (1 - Math.abs(v - 0.55));
      const sinWave = Math.sin(nx * Math.PI * 3.5 * p.scale - t * 2.2 + i * 0.35) * h * 0.03 * (0.3 + turb);
      const nWave = (noise2D(nx * 4.5 * p.scale - t * 0.6, v * 3.2) - 0.5) * h * 0.12 * turb;
      const y = baseY - arch + sinWave + nWave;
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Pattern 5: Virtual City / Urban Reflections (Parallax Neon & Bokeh)
 */
function renderVirtualCity(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: PatternSettings,
  rt: RenderRuntimeContext
) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const count = clamp(Math.round(p.cityDensity), 10, 80);
  const bokehScale = clamp(p.cityBokehSize, 0.4, 2.5);
  const dirSign = p.direction === 'reverse' || p.direction === 'rtl' ? -1 : 1;
  const colA = hexToRgb(p.primaryColor);
  const colB = hexToRgb(p.secondaryColor);
  const warmSodium: RGB = { r: 255, g: 168, b: 56 };
  const coolWhite: RGB = { r: 230, g: 245, b: 255 };
  const palette = [colA, colB, warmSodium, coolWhite];

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 3 parallax depth layers: distant bokeh, mid neon signs, foreground fast streaks
  for (let i = 0; i < count; i++) {
    const layer = i % 3; // 0 = far, 1 = mid, 2 = near
    const depthSpeed = (layer + 1) * 0.14 * p.speed * dirSign;
    const seedX = hash2(i * 1.7, 3.1);
    const seedY = hash2(i * 2.9, 7.3);
    const seedS = hash2(i * 5.3, 1.9);

    const xNorm = ((seedX + rt.timeSec * depthSpeed) % 1.3 + 1.3) % 1.3 - 0.15;
    const x = xNorm * w;
    const y = (0.08 + seedY * 0.84) * h;
    const col = palette[i % palette.length];

    if (layer === 0) {
      // Soft distant bokeh orb
      const r = (0.018 + seedS * 0.032) * Math.min(w, h) * bokehScale;
      const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
      g.addColorStop(0, rgbToCss(col, 0.65));
      g.addColorStop(0.7, rgbToCss(col, 0.35));
      g.addColorStop(1, rgbToCss(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (layer === 1) {
      // Mid-ground vertical/horizontal neon bar reflection
      const isHoriz = i % 2 === 0;
      const rw = (isHoriz ? 0.08 + seedS * 0.12 : 0.012 + seedS * 0.015) * w * p.scale;
      const rh = (isHoriz ? 0.014 + seedS * 0.02 : 0.12 + seedS * 0.16) * h * p.scale;
      ctx.fillStyle = rgbToCss(col, 0.72);
      ctx.shadowColor = rgbToCss(col, 0.9);
      ctx.shadowBlur = Math.max(10, w * 0.014 * bokehScale);
      ctx.fillRect(x - rw / 2, y - rh / 2, rw, rh);
      ctx.shadowBlur = 0;
    } else {
      // Fast foreground motion-blurred light streak
      const len = (0.12 + seedS * 0.22) * w * p.scale;
      const thick = (0.008 + seedS * 0.014) * h * bokehScale;
      const grad = ctx.createLinearGradient(x - len / 2, y, x + len / 2, y);
      grad.addColorStop(0, rgbToCss(col, 0));
      grad.addColorStop(0.5, rgbToCss(col, 0.88));
      grad.addColorStop(1, rgbToCss(col, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(x - len / 2, y - thick / 2, len, thick);
    }
  }

  ctx.restore();
}

/**
 * Pattern 6: Virtual Gobo Projector (Venetian Blinds / Industrial Grate / Foliage / Windows + Focus Blur)
 */
function renderGobo(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: PatternSettings,
  rt: RenderRuntimeContext
) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const blurPx = clamp(p.goboBlurPx, 0, 45) * (w / 1280);
  const col = hexToRgb(p.primaryColor);
  const fillCss = rgbToCss(col, 1);
  const drift = Math.sin(rt.timeSec * p.speed * 0.4) * Math.min(w, h) * 0.015;

  ctx.save();
  if (blurPx > 0.3) {
    ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  }

  ctx.translate(w / 2, h / 2);
  ctx.rotate(((p.goboRotationDeg + rt.imuRollDeg) * Math.PI) / 180);
  ctx.scale(clamp(p.scale, 0.4, 2.5), clamp(p.scale, 0.4, 2.5));

  const diag = Math.hypot(w, h);

  if (p.goboTemplate === 'venetian') {
    // Classic film noir Venetian blinds
    const slats = 11;
    const pitch = (h * 1.2) / slats;
    const slitH = pitch * 0.42;
    ctx.fillStyle = fillCss;
    for (let i = -slats; i <= slats; i++) {
      ctx.fillRect(-diag, i * pitch + drift - slitH / 2, diag * 2, slitH);
    }
  } else if (p.goboTemplate === 'industrial-grate') {
    // Architectural diamond/square mesh grid
    ctx.fillStyle = fillCss;
    ctx.fillRect(-diag * 0.6, -diag * 0.6, diag * 1.2, diag * 1.2);
    ctx.strokeStyle = '#000000';
    const spacing = Math.min(w, h) * 0.1;
    ctx.lineWidth = spacing * 0.24;
    for (let x = -diag; x <= diag; x += spacing) {
      ctx.beginPath(); ctx.moveTo(x, -diag); ctx.lineTo(x, diag); ctx.stroke();
    }
    for (let y = -diag; y <= diag; y += spacing) {
      ctx.beginPath(); ctx.moveTo(-diag, y); ctx.lineTo(diag, y); ctx.stroke();
    }
  } else if (p.goboTemplate === 'windows') {
    // Tall studio arched/paned window frames
    const cols = 4;
    const rows = 2;
    const panW = w * 0.17;
    const panH = h * 0.34;
    const gap = Math.min(w, h) * 0.04;
    const totalW = cols * panW + (cols - 1) * gap;
    const totalH = rows * panH + (rows - 1) * gap;
    ctx.fillStyle = fillCss;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const x = -totalW / 2 + c * (panW + gap);
        const y = -totalH / 2 + r * (panH + gap);
        ctx.fillRect(x, y, panW, panH);
      }
    }
  } else {
    // Organic foliage & branches dappled light (dappled canopy gobo)
    ctx.fillStyle = fillCss;
    ctx.fillRect(-w * 0.65, -h * 0.65, w * 1.3, h * 1.3);
    ctx.fillStyle = '#000000';
    ctx.strokeStyle = '#000000';
    // Branches
    for (let b = 0; b < 7; b++) {
      const y0 = -h * 0.55 + b * h * 0.18;
      ctx.lineWidth = Math.max(8, h * (0.015 + (b % 3) * 0.008));
      ctx.beginPath();
      ctx.moveTo(-w * 0.65, y0);
      ctx.bezierCurveTo(-w * 0.2, y0 + drift * 2 + (b % 2 ? 40 : -40), w * 0.2, y0 - 30, w * 0.65, y0 + 25);
      ctx.stroke();
    }
    // Clustered leaf silhouettes
    for (let i = 0; i < 42; i++) {
      const lx = (hash2(i * 3.7, 1.2) - 0.5) * w * 1.15;
      const ly = (hash2(i * 5.1, 4.8) - 0.5) * h * 1.05 + drift * (0.5 + (i % 3) * 0.4);
      const rx = (0.03 + hash2(i, 9.1) * 0.045) * w;
      const ry = rx * (0.35 + hash2(i, 2.4) * 0.25);
      const ang = hash2(i, 6.6) * Math.PI;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.filter = 'none';
  ctx.restore();
}

/**
 * Pattern 7: Custom Media (PNG with transparency or Looping Video)
 */
function renderCustomMedia(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: ProjectionState,
  rt: RenderRuntimeContext
) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const media = state.customMedia;
  const el = media.type === 'video' ? rt.customVideoEl : media.type === 'image' ? rt.customImageEl : null;
  if (!el) return;

  const srcW = media.type === 'video' ? (el as HTMLVideoElement).videoWidth : (el as HTMLImageElement).naturalWidth;
  const srcH = media.type === 'video' ? (el as HTMLVideoElement).videoHeight : (el as HTMLImageElement).naturalHeight;
  if (!srcW || !srcH) return;

  const fitScale = Math.min(w / srcW, h / srcH) * clamp(media.scale, 0.1, 4.0);
  const drawW = srcW * fitScale;
  const drawH = srcH * fitScale;

  ctx.save();
  ctx.globalAlpha = clamp(media.opacityPct / 100, 0, 1);
  ctx.translate(w / 2, h / 2);
  ctx.rotate((rt.imuRollDeg * Math.PI) / 180);
  ctx.drawImage(el, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

/**
 * Master source-frame renderer into a 2D offscreen/source canvas.
 */
export function renderProjectionSource(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: ProjectionState,
  rt: RenderRuntimeContext
) {
  if (state.blackout) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (state.calibrationOverlay !== 'none') {
    renderCalibrationOverlay(ctx, w, h, state.calibrationOverlay, state.projectedWidthM);
    return;
  }

  switch (state.mode) {
    case 'multi-bar':
      renderMultiBar(ctx, w, h, state, rt);
      break;
    case 'vaporwave':
      renderVaporwave(ctx, w, h, state.pattern, rt);
      break;
    case 'hdri-strips':
      renderHdriStrips(ctx, w, h, state.pattern, rt);
      break;
    case 'lidar':
      renderLidar(ctx, w, h, state.pattern, rt);
      break;
    case 'wind-tunnel':
      renderWindTunnel(ctx, w, h, state.pattern, rt);
      break;
    case 'virtual-city':
      renderVirtualCity(ctx, w, h, state.pattern, rt);
      break;
    case 'gobo':
      renderGobo(ctx, w, h, state.pattern, rt);
      break;
    case 'custom-media':
      renderCustomMedia(ctx, w, h, state, rt);
      break;
  }
}
