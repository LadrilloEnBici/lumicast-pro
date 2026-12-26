import type {
  GeometricAlert,
  SetCalculatorInputs,
  SetCalculatorOutput,
} from '../types/studio';
import { clamp } from './color';

/**
 * Physical set calculator tuned specifically for:
 * - XGIMI Horizon Pro 4K (Throw Ratio 1.2:1, ~1500 ISO lumens / 2200 ANSI lumens, 16:9 3840x2160)
 * - Sony A7 III (Full Frame 36x24mm sensor, Dual Native ISO 100 & ISO 640)
 */
const XGIMI_THROW_RATIO = 1.2;
const FULL_FRAME_SENSOR_WIDTH_MM = 36;

export const DEFAULT_SET_INPUTS: SetCalculatorInputs = {
  projectorDistanceM: 4.8,
  projectorHeightM: 1.9,
  cameraDistanceM: 5.0,
  focalLengthMm: 35,
  cameraHeightM: 1.0,
  relativePosition: 'lateral45',
  carFinish: 'dark-gloss',
  ambientLight: 'total-dark',
};

export function calculateSetPhysics(inputs: SetCalculatorInputs): SetCalculatorOutput {
  const projDist = clamp(inputs.projectorDistanceM, 1.0, 20.0);
  const projHeight = clamp(inputs.projectorHeightM, 0.2, 5.0);
  const camDist = clamp(inputs.cameraDistanceM, 1.0, 25.0);
  const camHeight = clamp(inputs.cameraHeightM, 0.15, 4.0);

  // 1. Real Projected Width & Height (Throw Ratio 1.2:1, 16:9)
  const projectedWidthM = Number((projDist / XGIMI_THROW_RATIO).toFixed(2));
  const projectedHeightM = Number(((projectedWidthM * 9) / 16).toFixed(2));
  const pixelsPerCmAt4K = Number((3840 / (projectedWidthM * 100)).toFixed(1));

  // Camera horizontal field of view at car plane (Full Frame 36mm sensor)
  const cameraFovWidthM = Number(((FULL_FRAME_SENSOR_WIDTH_MM / inputs.focalLengthMm) * camDist).toFixed(2));

  // 2. Inverse-Square Law + Paint Reflectivity Luminance Compensation
  // Reference baseline: 4.5m distance on dark-gloss car = 70% brightness
  const distanceFactor = Math.pow(projDist / 4.5, 2);

  const finishReflectivity: Record<SetCalculatorInputs['carFinish'], number> = {
    'dark-matte': 1.38,   // absorbs strongly, needs higher projector output
    'dark-gloss': 1.05,   // specular reflections, dark diffuse base
    'silver-gray': 0.78,  // efficient metallic bounce
    'white-light': 0.56,  // clips highlights rapidly, dial down projector
  };

  const ambientMultiplier: Record<SetCalculatorInputs['ambientLight'], number> = {
    'total-dark': 0.9,
    'urban-residual': 1.15,
    'garage': 1.0,
  };

  const rawBrightness = 68 * distanceFactor * finishReflectivity[inputs.carFinish] * ambientMultiplier[inputs.ambientLight];
  const recommendedBrightnessPct = Math.round(clamp(rawBrightness, 18, 100));

  // 3. Sony A7 III Recipe (Dual Native ISO 100 or 640, Shutter, Aperture)
  // Longer focal lengths benefit from slightly deeper aperture (f/8-f/10) for car front-to-back sharpness
  let aperture = 'f/8';
  if (inputs.focalLengthMm === 24) aperture = 'f/6.3';
  else if (inputs.focalLengthMm === 35) aperture = 'f/8';
  else if (inputs.focalLengthMm === 50) aperture = 'f/8';
  else if (inputs.focalLengthMm === 85) aperture = 'f/9';

  if (inputs.ambientLight === 'urban-residual') {
    aperture = inputs.focalLengthMm >= 50 ? 'f/11' : 'f/9';
  }

  // Dual base ISO choice:
  // ISO 100 for clean long exposures in urban ambient or bright cars;
  // ISO 640 (A7 III second native gain stage!) when projecting far (>6.5m) on dark matte cars in total dark.
  const needsSecondBaseIso =
    inputs.ambientLight === 'total-dark' &&
    ((inputs.carFinish === 'dark-matte' && projDist >= 5.5) || projDist >= 7.5 || rawBrightness > 115);

  const iso: 100 | 640 = needsSecondBaseIso ? 640 : 100;

  // Shutter speed tuned for smooth sweep light painting (4s–15s)
  let baseShutter = 8;
  if (inputs.ambientLight === 'urban-residual') baseShutter = 5;
  else if (inputs.ambientLight === 'garage') baseShutter = 6;
  else baseShutter = 8;

  if (inputs.relativePosition === 'perfil90') baseShutter += 2; // full car length sweep takes longer
  if (inputs.carFinish === 'dark-matte' && iso === 100) baseShutter += 2;
  if (inputs.carFinish === 'white-light') baseShutter = Math.max(4, baseShutter - 2);
  if (projDist > 6.0 && iso === 100) baseShutter += 2;

  const shutterSeconds = Math.round(clamp(baseShutter, 3, 20));

  // Recommended Vaporwave horizon linked to camera height:
  // Low camera (0.4m) -> lower horizon (~0.66 of screen height from top)
  // Eye-level camera (1.5m) -> higher horizon (~0.42)
  const recommendedHorizonNorm = Number(clamp(0.72 - camHeight * 0.2, 0.32, 0.78).toFixed(2));

  // 4. Geometric Height & Framing Alerts
  const alerts: GeometricAlert[] = [];

  if (projHeight <= 1.2) {
    alerts.push({
      level: 'warning',
      title: 'Alerta de Hotspots en Vidrios (Proyector Bajo)',
      message: `El XGIMI está a ${projHeight.toFixed(2)}m (≤ 1.2m). El ángulo rasante puede generar reflejos especulares directos (hotspots) en ventanillas y parabrisas. Subilo si buscás barridos limpios de carrocería.`,
    });
  } else if (projHeight >= 1.8) {
    alerts.push({
      level: 'ok',
      title: 'Cobertura Óptima de Techo y Capó',
      message: `A ${projHeight.toFixed(2)}m (≥ 1.8m) el proyector baña uniformemente techo, capó y línea de hombros sin cegar los vidrios laterales.`,
    });
  } else {
    alerts.push({
      level: 'info',
      title: 'Altura Media del Proyector',
      message: `A ${projHeight.toFixed(2)}m priorizás el lateral y las llantas; el techo recibirá luz más rasante.`,
    });
  }

  if (camHeight <= 0.6) {
    alerts.push({
      level: 'info',
      title: 'Contrapicado Detectado (Cámara ≤ 0.6m)',
      message: `Altura de cámara ${camHeight.toFixed(2)}m: el horizonte en Vaporwave/grillas se bajará automáticamente a ${Math.round(recommendedHorizonNorm * 100)}% para igualar la perspectiva real del lente.`,
    });
  }

  if (inputs.relativePosition === 'trasera') {
    alerts.push({
      level: 'info',
      title: 'Proyección hacia el Fondo',
      message: 'Usá el Módulo de Auto-Máscara (sin invertir) para siluetear el auto en negro y dejar solo el fondo iluminado sin derrame sobre la carrocería.',
    });
  }

  if (projectedWidthM < 3.4 && inputs.relativePosition === 'perfil90') {
    alerts.push({
      level: 'warning',
      title: 'Ancho Proyectado Justo para Perfil 90°',
      message: `A ${projDist.toFixed(1)}m el haz cubre ${projectedWidthM}m de ancho. Un auto promedio mide 4.4–4.8m; alejá el XGIMI a ≥ 5.5m para cubrir de paragolpe a paragolpe en una sola pasada.`,
    });
  }

  if (rawBrightness > 105) {
    alerts.push({
      level: 'warning',
      title: 'Caída por Cuadrado Inverso',
      message: `A ${projDist.toFixed(1)}m sobre pintura oscura, el brillo está al 100%. Se activó ISO 640 (2da base nativa de la Sony A7 III) o mayor tiempo de obturación para mantener el rango dinámico.`,
    });
  }

  return {
    projectedWidthM,
    projectedHeightM,
    pixelsPerCmAt4K,
    shutterSeconds,
    aperture,
    iso,
    recommendedBrightnessPct,
    recommendedHorizonNorm,
    cameraFovWidthM,
    alerts,
  };
}
