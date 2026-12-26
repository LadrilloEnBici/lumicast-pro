/**
 * Colorimetry & White Balance calibration helpers for Sony A7 III (5500K locked) + XGIMI LED projector.
 */

export interface RGB {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Converts color temperature in Kelvin (2700K–8000K, works 1000K–40000K) to sRGB using
 * Tanner Helland's blackbody approximation.
 */
export function kelvinToRgb(kelvin: number): RGB {
  const temp = clamp(kelvin, 1000, 40000) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  return {
    r: Math.round(clamp(r, 0, 255)),
    g: Math.round(clamp(g, 0, 255)),
    b: Math.round(clamp(b, 0, 255)),
  };
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToCss(rgb: RGB, alpha = 1): string {
  if (alpha >= 0.999) {
    return `rgb(${Math.round(clamp(rgb.r, 0, 255))}, ${Math.round(clamp(rgb.g, 0, 255))}, ${Math.round(clamp(rgb.b, 0, 255))})`;
  }
  return `rgba(${Math.round(clamp(rgb.r, 0, 255))}, ${Math.round(clamp(rgb.g, 0, 255))}, ${Math.round(clamp(rgb.b, 0, 255))}, ${clamp(alpha, 0, 1).toFixed(3)})`;
}

/**
 * Applies Green/Magenta Tint shift (-100 = strong green, +100 = strong magenta)
 * to counteract LED projector spectral spikes against Sony A7 III fixed 5500K WB.
 */
export function applyTintToRgb(rgb: RGB, tint: number): RGB {
  const t = clamp(tint, -100, 100) / 100;
  // Positive tint (magenta) attenuates green and boosts R/B slightly; negative tint (green) boosts green
  const gMul = t >= 0 ? 1 - t * 0.48 : 1 + Math.abs(t) * 0.35;
  const rbMul = t >= 0 ? 1 + t * 0.22 : 1 - Math.abs(t) * 0.35;
  return {
    r: Math.round(clamp(rgb.r * rbMul, 0, 255)),
    g: Math.round(clamp(rgb.g * gMul, 0, 255)),
    b: Math.round(clamp(rgb.b * rbMul, 0, 255)),
  };
}

export function tintMultipliers(tint: number): [number, number, number] {
  const t = clamp(tint, -100, 100) / 100;
  const gMul = t >= 0 ? 1 - t * 0.48 : 1 + Math.abs(t) * 0.35;
  const rbMul = t >= 0 ? 1 + t * 0.22 : 1 - Math.abs(t) * 0.35;
  return [rbMul, gMul, rbMul];
}

export function hslToRgb(h: number, s: number, l: number): RGB {
  const hue = ((h % 360) + 360) % 360 / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return {
    r: Math.round(hue2rgb(hue + 1 / 3) * 255),
    g: Math.round(hue2rgb(hue) * 255),
    b: Math.round(hue2rgb(hue - 1 / 3) * 255),
  };
}

export function shiftHueRgb(rgb: RGB, hueShiftDeg: number): RGB {
  if (Math.abs(hueShiftDeg) < 0.5) return rgb;
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h *= 60;
  }
  return hslToRgb(h + hueShiftDeg, s, l);
}
