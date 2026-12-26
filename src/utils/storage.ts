import type {
  ChecklistItem,
  LightBarConfig,
  PatternSettings,
  ProjectionState,
  SessionLogEntry,
  SetCalculatorInputs,
  StudioPreset,
} from '../types/studio';
import { DEFAULT_SET_INPUTS } from './physics';

const KEYS = {
  CHECKLIST: 'lumicast_checklist_v1',
  CALCULATOR: 'lumicast_calculator_v1',
  PRESETS: 'lumicast_presets_v1',
  SESSION_LOG: 'lumicast_session_log_v1',
};

export const INITIAL_CHECKLIST: ChecklistItem[] = [
  // Proyector (XGIMI Horizon Pro)
  {
    id: 'proj-tripod',
    section: 'projector',
    label: 'Proyector firme en trípode/soporte y nivelado',
    detail: 'Verificar rosca 1/4" segura y burbuja centrada para evitar desplazamientos entre pasadas.',
    checked: false,
  },
  {
    id: 'proj-af-off',
    section: 'projector',
    label: 'Autoenfoque automático: DESACTIVADO',
    detail: 'Evita que el XGIMI reenfoque y proyecte su pantalla blanca de calibración al detectar movimiento.',
    checked: false,
  },
  {
    id: 'proj-keystone-off',
    section: 'projector',
    label: 'Corrección Trapezoidal (Keystone) automática: DESACTIVADA',
    detail: 'Mantiene píxeles 4K nativos sin escalado ni marcos grises fantasma.',
    checked: false,
  },
  {
    id: 'proj-brightness-manual',
    section: 'projector',
    label: 'Brillo en modo manual/estándar (sin brillo adaptativo)',
    detail: 'Desactivar AI Brightness / Brillo Automático para exposición repetible.',
    checked: false,
  },

  // Cámara (Sony A7 III)
  {
    id: 'cam-raw',
    section: 'camera',
    label: 'Formato RAW activado',
    detail: 'RAW sin comprimir o comprimido para máxima latitud en Photoshop.',
    checked: false,
  },
  {
    id: 'cam-ibis-off',
    section: 'camera',
    label: 'SteadyShot (IBIS): DESACTIVADO (en trípode)',
    detail: 'Evita micro-trepidación del sensor durante exposiciones de 4s–20s.',
    checked: false,
  },
  {
    id: 'cam-lenr-off',
    section: 'camera',
    label: 'Reducción de Ruido en Larga Exposición (LENR): DESACTIVADA',
    detail: 'Evita doblar el tiempo de espera entre tomas multi-pasada.',
    checked: false,
  },
  {
    id: 'cam-wb-5500',
    section: 'camera',
    label: 'Balance de Blancos: Manual fijo (5500K)',
    detail: 'Garantiza consistencia de color entre capas y permite calibrar Tinte Verde/Magenta desde la app.',
    checked: false,
  },
  {
    id: 'cam-trigger',
    section: 'camera',
    label: 'Disparo: Temporizador de 2s o disparador remoto conectado',
    detail: 'Elimina vibración al presionar el obturador.',
    checked: false,
  },
  {
    id: 'cam-mf',
    section: 'camera',
    label: 'Enfoque fijado en MF sobre el vehículo',
    detail: 'Usá el botón "Lanzar Grilla de Enfoque", enfocá la carrocería y pasá el lente a MF.',
    checked: false,
    actionType: 'focus-grid',
  },

  // Set
  {
    id: 'set-distances',
    section: 'set',
    label: 'Distancias y alturas cargadas (opcional / omitible)',
    detail: 'Configurá la Calculadora Física para ajustar brillo y ancho real 1.2:1.',
    checked: false,
    optional: true,
  },
  {
    id: 'set-blackout',
    section: 'set',
    label: 'Prueba de Blackout verificada',
    detail: 'Confirmá negro puro (#000000) sin contaminación lumínica del celular ni del XGIMI.',
    checked: false,
    actionType: 'blackout-test',
  },
];

export const DEFAULT_BARS: LightBarConfig[] = [
  {
    id: 'bar-1',
    name: 'Barra 1 · Techo / Softbox',
    enabled: true,
    thicknessPct: 14,
    featherPct: 65,
    rotationDeg: 0,
    offsetPct: -18,
    brightnessPct: 100,
    colorMode: 'kelvin',
    kelvin: 6200,
    colorA: '#e8f4ff',
    colorB: '#38bdf8',
    tint: 0,
  },
  {
    id: 'bar-2',
    name: 'Barra 2 · Llantas / Zócalo',
    enabled: false,
    thicknessPct: 4.5,
    featherPct: 35,
    rotationDeg: 0,
    offsetPct: 26,
    brightnessPct: 90,
    colorMode: 'kelvin',
    kelvin: 3200,
    colorA: '#ff9b42',
    colorB: '#ff3b30',
    tint: 0,
  },
  {
    id: 'bar-3',
    name: 'Barra 3 · Acento Láser',
    enabled: false,
    thicknessPct: 0.4,
    featherPct: 10,
    rotationDeg: 45,
    offsetPct: 0,
    brightnessPct: 100,
    colorMode: 'split-tone',
    kelvin: 5500,
    colorA: '#00f0ff',
    colorB: '#ff00aa',
    tint: 0,
  },
];

export const DEFAULT_PATTERN: PatternSettings = {
  speed: 1.0,
  scale: 1.0,
  brightness: 100,
  direction: 'forward',
  primaryColor: '#00f0ff',
  secondaryColor: '#ff00aa',
  vaporwavePalette: 'cyan-magenta',
  vaporwaveHorizon: 0.52,
  vaporwaveSun: true,
  hdriStyle: 'parabolic-softbox',
  hdriCount: 5,
  hdriFalloff: 2.2,
  lidarGlow: 70,
  lidarDensity: 18,
  windTurbulence: 55,
  windLines: 18,
  cityDensity: 36,
  cityBokehSize: 1.1,
  goboTemplate: 'venetian',
  goboBlurPx: 8,
  goboRotationDeg: 0,
};

export const INITIAL_PROJECTION_STATE: ProjectionState = {
  blackout: false,
  cleanMode: false,
  resolution: 'auto',
  calibrationOverlay: 'none',
  mode: 'multi-bar',
  masterBrightnessPct: 75,
  globalTint: 0,
  projectedWidthM: 4.0,
  bars: DEFAULT_BARS,
  sweep: {
    playing: true,
    durationSec: 8,
    direction: 'ltr',
    easing: 'ease-in-out',
    manualProgress: 0.5,
    loop: true,
  },
  pattern: DEFAULT_PATTERN,
  cornerPin: {
    enabled: false,
    tl: { x: 0, y: 0 },
    tr: { x: 1, y: 0 },
    br: { x: 1, y: 1 },
    bl: { x: 0, y: 1 },
  },
  strobe: {
    enabled: false,
    frequencyHz: 8,
    dutyCyclePct: 35,
  },
  customMedia: {
    type: 'none',
    url: null,
    name: '',
    scale: 1.0,
    opacityPct: 100,
    loop: true,
    playing: true,
  },
  maskAdj: {
    enabled: false,
    inverted: false,
    showRedGuide: false,
    offsetX: 0,
    offsetY: 0,
    expandPx: 0,
    featherPx: 8,
  },
  maskData: {
    baseMaskDataUrl: null,
    polygon: [],
    polygonClosed: false,
    sourceMode: 'none',
    updatedAt: 0,
  },
  shotTriggerId: 0,
  shotActiveUntilMs: null,
  shotDurationMs: 8000,
};

export const BUILTIN_PRESETS: StudioPreset[] = [
  {
    id: 'preset-softbox-body',
    name: 'Softbox Carrocería 5600K',
    description: 'Barrido clásico de barra ancha suave para líneas de carrocería y techo.',
    mode: 'multi-bar',
    masterBrightnessPct: 65,
    globalTint: 0,
    bars: [
      { ...DEFAULT_BARS[0], enabled: true, thicknessPct: 18, featherPct: 75, rotationDeg: 0, offsetPct: 0, colorMode: 'kelvin', kelvin: 5600 },
      { ...DEFAULT_BARS[1], enabled: false },
      { ...DEFAULT_BARS[2], enabled: false },
    ],
    sweep: { playing: true, durationSec: 8, direction: 'ltr', easing: 'ease-in-out', manualProgress: 0.5, loop: true },
    pattern: DEFAULT_PATTERN,
    strobe: { enabled: false, frequencyHz: 8, dutyCyclePct: 35 },
    useMask: false,
    maskInverted: false,
    createdAt: 1,
    builtIn: true,
  },
  {
    id: 'preset-dual-rim-roof',
    name: 'Techo Frío + Llantas Cálidas',
    description: 'Doble barra independiente: softbox frío 6500K arriba + tira fina 3200K abajo.',
    mode: 'multi-bar',
    masterBrightnessPct: 75,
    globalTint: 0,
    bars: [
      { ...DEFAULT_BARS[0], enabled: true, thicknessPct: 14, featherPct: 65, rotationDeg: 90, offsetPct: -22, colorMode: 'kelvin', kelvin: 6500 },
      { ...DEFAULT_BARS[1], enabled: true, thicknessPct: 4.5, featherPct: 35, rotationDeg: 90, offsetPct: 28, colorMode: 'kelvin', kelvin: 3200 },
      { ...DEFAULT_BARS[2], enabled: false },
    ],
    sweep: { playing: true, durationSec: 6, direction: 'ttb', easing: 'ease-in-out', manualProgress: 0.5, loop: true },
    pattern: DEFAULT_PATTERN,
    strobe: { enabled: false, frequencyHz: 8, dutyCyclePct: 35 },
    useMask: false,
    maskInverted: false,
    createdAt: 2,
    builtIn: true,
  },
  {
    id: 'preset-hdri-dome',
    name: 'HDRI Studio Dome Strips',
    description: 'Bandas parabólicas de estudio 3D con falloff exponencial deslizándose por la chapa.',
    mode: 'hdri-strips',
    masterBrightnessPct: 70,
    globalTint: 0,
    bars: DEFAULT_BARS,
    sweep: { playing: true, durationSec: 8, direction: 'ltr', easing: 'linear', manualProgress: 0.5, loop: true },
    pattern: { ...DEFAULT_PATTERN, hdriStyle: 'parabolic-softbox', hdriCount: 5, hdriFalloff: 2.4, speed: 0.85 },
    strobe: { enabled: false, frequencyHz: 8, dutyCyclePct: 35 },
    useMask: false,
    maskInverted: false,
    createdAt: 3,
    builtIn: true,
  },
  {
    id: 'preset-vaporwave-bg',
    name: 'Rejilla Vaporwave Fondo',
    description: 'Grilla Outrun 3D Cian/Magenta pensada para proyectar detrás del auto con Auto-Máscara.',
    mode: 'vaporwave',
    masterBrightnessPct: 80,
    globalTint: 0,
    bars: DEFAULT_BARS,
    sweep: { playing: true, durationSec: 6, direction: 'ltr', easing: 'linear', manualProgress: 0.5, loop: true },
    pattern: { ...DEFAULT_PATTERN, vaporwavePalette: 'cyan-magenta', vaporwaveSun: true, speed: 1.0 },
    strobe: { enabled: false, frequencyHz: 8, dutyCyclePct: 35 },
    useMask: true,
    maskInverted: false,
    createdAt: 4,
    builtIn: true,
  },
  {
    id: 'preset-lidar-scan',
    name: 'Escáner LiDAR Nervaduras',
    description: 'Líneas topográficas ultra finas para resaltar pliegues y volúmenes de la carrocería.',
    mode: 'lidar',
    masterBrightnessPct: 85,
    globalTint: 0,
    bars: DEFAULT_BARS,
    sweep: { playing: true, durationSec: 8, direction: 'ltr', easing: 'linear', manualProgress: 0.5, loop: true },
    pattern: { ...DEFAULT_PATTERN, primaryColor: '#00ffd5', lidarGlow: 75, lidarDensity: 20, speed: 0.9 },
    strobe: { enabled: false, frequencyHz: 8, dutyCyclePct: 35 },
    useMask: true,
    maskInverted: true,
    createdAt: 5,
    builtIn: true,
  },
  {
    id: 'preset-noir-gobo',
    name: 'Gobo Persianas Noir',
    description: 'Sombras dramáticas tipo cine negro con desenfoque focal suave.',
    mode: 'gobo',
    masterBrightnessPct: 75,
    globalTint: 0,
    bars: DEFAULT_BARS,
    sweep: { playing: true, durationSec: 5, direction: 'ltr', easing: 'linear', manualProgress: 0.5, loop: true },
    pattern: { ...DEFAULT_PATTERN, goboTemplate: 'venetian', goboBlurPx: 10, goboRotationDeg: 12, primaryColor: '#fff5e4' },
    strobe: { enabled: false, frequencyHz: 8, dutyCyclePct: 35 },
    useMask: false,
    maskInverted: false,
    createdAt: 6,
    builtIn: true,
  },
];

export function loadChecklist(): ChecklistItem[] {
  try {
    const raw = localStorage.getItem(KEYS.CHECKLIST);
    if (!raw) return INITIAL_CHECKLIST;
    const saved = JSON.parse(raw) as Record<string, boolean>;
    return INITIAL_CHECKLIST.map((item) => ({
      ...item,
      checked: Boolean(saved[item.id]),
    }));
  } catch {
    return INITIAL_CHECKLIST;
  }
}

export function saveChecklist(items: ChecklistItem[]) {
  try {
    const map: Record<string, boolean> = {};
    for (const item of items) map[item.id] = item.checked;
    localStorage.setItem(KEYS.CHECKLIST, JSON.stringify(map));
  } catch {
    // ignore storage quota
  }
}

export function loadSetInputs(): SetCalculatorInputs {
  try {
    const raw = localStorage.getItem(KEYS.CALCULATOR);
    if (!raw) return DEFAULT_SET_INPUTS;
    return { ...DEFAULT_SET_INPUTS, ...(JSON.parse(raw) as Partial<SetCalculatorInputs>) };
  } catch {
    return DEFAULT_SET_INPUTS;
  }
}

export function saveSetInputs(inputs: SetCalculatorInputs) {
  try {
    localStorage.setItem(KEYS.CALCULATOR, JSON.stringify(inputs));
  } catch {
    // ignore
  }
}

export function loadPresets(): StudioPreset[] {
  try {
    const raw = localStorage.getItem(KEYS.PRESETS);
    if (!raw) return BUILTIN_PRESETS;
    const userPresets = JSON.parse(raw) as StudioPreset[];
    const userFiltered = userPresets.filter((p) => !p.builtIn);
    return [...BUILTIN_PRESETS, ...userFiltered];
  } catch {
    return BUILTIN_PRESETS;
  }
}

export function savePresets(presets: StudioPreset[]) {
  try {
    const userOnly = presets.filter((p) => !p.builtIn);
    localStorage.setItem(KEYS.PRESETS, JSON.stringify(userOnly));
  } catch {
    // ignore
  }
}

export function loadSessionLog(): SessionLogEntry[] {
  try {
    const raw = localStorage.getItem(KEYS.SESSION_LOG);
    if (!raw) return [];
    return JSON.parse(raw) as SessionLogEntry[];
  } catch {
    return [];
  }
}

export function saveSessionLog(entries: SessionLogEntry[]) {
  try {
    localStorage.setItem(KEYS.SESSION_LOG, JSON.stringify(entries));
  } catch {
    // ignore
  }
}
