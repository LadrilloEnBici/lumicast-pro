export type AppTab = 'checklist' | 'calculator' | 'engine' | 'mask' | 'director';

export type DisplayMode = 'mirror' | 'remote' | 'projector';

export type RenderResolution = 'auto' | '1080p' | '4k';

export interface ChecklistItem {
  id: string;
  section: 'projector' | 'camera' | 'set';
  label: string;
  detail?: string;
  checked: boolean;
  optional?: boolean;
  actionType?: 'focus-grid' | 'blackout-test';
}

export type RelativePosition = 'frontal' | 'lateral45' | 'perfil90' | 'trasera';
export type CarFinish = 'dark-matte' | 'dark-gloss' | 'silver-gray' | 'white-light';
export type AmbientLight = 'total-dark' | 'urban-residual' | 'garage';

export interface SetCalculatorInputs {
  projectorDistanceM: number; // default 4.8m
  projectorHeightM: number;   // default 1.9m
  cameraDistanceM: number;    // default 5.0m
  focalLengthMm: 24 | 35 | 50 | 85;
  cameraHeightM: number;      // default 1.0m
  relativePosition: RelativePosition;
  carFinish: CarFinish;
  ambientLight: AmbientLight;
}

export interface GeometricAlert {
  level: 'warning' | 'ok' | 'info';
  title: string;
  message: string;
}

export interface SetCalculatorOutput {
  projectedWidthM: number;
  projectedHeightM: number;
  pixelsPerCmAt4K: number;
  shutterSeconds: number;
  aperture: string;
  iso: 100 | 640;
  recommendedBrightnessPct: number;
  recommendedHorizonNorm: number; // 0..1 for vaporwave/grid
  cameraFovWidthM: number;
  alerts: GeometricAlert[];
}

export type BarColorMode = 'white' | 'kelvin' | 'rgb' | 'split-tone';

export interface LightBarConfig {
  id: string;
  name: string;
  enabled: boolean;
  thicknessPct: number; // 0.05 (approx 1px at 4K) to 50%
  featherPct: number;   // 0..100
  rotationDeg: number;  // 0..360
  offsetPct: number;    // -50..50 perpendicular base offset
  brightnessPct: number; // 0..100
  colorMode: BarColorMode;
  kelvin: number;       // 2700..8000
  colorA: string;       // hex
  colorB: string;       // hex (split-tone)
  tint: number;         // -100 (green) to +100 (magenta)
}

export type SweepDirection = 'ltr' | 'rtl' | 'ttb' | 'btt' | 'ping-pong';
export type SweepEasing = 'linear' | 'ease-in-out';

export interface SweepConfig {
  playing: boolean;
  durationSec: number; // 1..30
  direction: SweepDirection;
  easing: SweepEasing;
  manualProgress: number; // 0..1 when paused
  loop: boolean;
}

export type ProjectionMode =
  | 'multi-bar'
  | 'vaporwave'
  | 'hdri-strips'
  | 'lidar'
  | 'wind-tunnel'
  | 'virtual-city'
  | 'gobo'
  | 'custom-media';

export type VaporwavePalette = 'cyan-magenta' | 'orange-violet' | 'minimal-white';
export type HdriStyle = 'tunnel-tubes' | 'industrial-skylight' | 'parabolic-softbox';
export type GoboTemplate = 'venetian' | 'industrial-grate' | 'foliage' | 'windows';
export type PatternDirection = 'forward' | 'reverse' | 'ltr' | 'rtl';

export interface PatternSettings {
  speed: number;       // 0.1..4.0
  scale: number;       // 0.3..3.0
  brightness: number;  // 0..100
  direction: PatternDirection;
  primaryColor: string;
  secondaryColor: string;
  // Vaporwave specific
  vaporwavePalette: VaporwavePalette;
  vaporwaveHorizon: number; // 0.15..0.85
  vaporwaveSun: boolean;
  // HDRI specific
  hdriStyle: HdriStyle;
  hdriCount: number; // 2..12
  hdriFalloff: number; // 0.5..5.0 exponential sharpness
  // LiDAR specific
  lidarGlow: number; // 0..100
  lidarDensity: number; // 5..40
  // Wind tunnel specific
  windTurbulence: number; // 0..100
  windLines: number; // 6..40
  // Virtual city specific
  cityDensity: number; // 10..80
  cityBokehSize: number; // 0.4..2.5
  // Gobo specific
  goboTemplate: GoboTemplate;
  goboBlurPx: number; // 0..45
  goboRotationDeg: number; // 0..360
}

export interface Point2D {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface CornerPin {
  enabled: boolean;
  tl: Point2D;
  tr: Point2D;
  br: Point2D;
  bl: Point2D;
}

export interface StrobeConfig {
  enabled: boolean;
  frequencyHz: number; // 1..30
  dutyCyclePct: number; // 5..95
}

export interface CustomMediaConfig {
  type: 'none' | 'image' | 'video';
  url: string | null;
  name: string;
  scale: number; // 0.2..3.0
  opacityPct: number; // 0..100
  loop: boolean;
  playing: boolean;
}

export interface MaskAdjustment {
  enabled: boolean;
  inverted: boolean;
  showRedGuide: boolean;
  offsetX: number;  // -150..150 px (in 1000-unit ref space)
  offsetY: number;  // -150..150 px
  expandPx: number; // -50..50 px
  featherPx: number; // 0..40 px
}

export interface MaskData {
  // Base raster mask encoded as dataURL (white = masked car area, transparent/black = unmasked)
  baseMaskDataUrl: string | null;
  // Vector polygon points in normalized 0..1 canvas space
  polygon: Point2D[];
  polygonClosed: boolean;
  sourceMode: 'none' | 'manual' | 'mediapipe' | 'experimental-diff';
  updatedAt: number;
}

export type CalibrationOverlay =
  | 'none'
  | 'focus-grid'
  | 'fiducial-markers'
  | 'uniform-white'
  | 'structured-grid';

export interface ImuConfig {
  enabled: boolean;
  mode: 'horizon-level' | 'pan-reactive';
  reactiveTarget: 'hue' | 'thickness' | 'strobe';
  sensitivity: number; // 0.2..3.0
  simulatedBeta: number;
  simulatedGamma: number;
  useSimulator: boolean;
}

export interface ImuLiveReading {
  alpha: number;
  beta: number;
  gamma: number;
  panVelocity: number;
  supported: boolean;
  permissionState: 'prompt' | 'granted' | 'denied' | 'unsupported';
}

export interface VoiceConfig {
  enabled: boolean;
  language: 'es-AR' | 'es-ES';
  lastTranscript: string;
  lastCommand: string | null;
  status: 'idle' | 'listening' | 'unsupported' | 'error';
  errorMessage?: string;
}

export interface BracketingConfig {
  levels: [number, number, number]; // default [30, 60, 100]
  shotDurationSec: number;
  pauseBetweenSec: number;
  running: boolean;
  currentStepIndex: number; // -1 when idle
}

export interface StudioPreset {
  id: string;
  name: string;
  description: string;
  mode: ProjectionMode;
  masterBrightnessPct: number;
  globalTint: number;
  bars: LightBarConfig[];
  sweep: SweepConfig;
  pattern: PatternSettings;
  strobe: StrobeConfig;
  useMask: boolean;
  maskInverted: boolean;
  createdAt: number;
  builtIn?: boolean;
}

export interface QueueStep {
  id: string;
  presetId: string;
  label: string;
  durationSec: number;
  brightnessPct: number;
  useMask: boolean;
  maskInverted: boolean;
}

export interface QueueRunnerState {
  countdownSec: 2 | 5 | 10;
  soundEnabled: boolean;
  running: boolean;
  phase: 'idle' | 'countdown' | 'exposing' | 'between';
  activeStepIndex: number;
  remainingSec: number;
  activeLabel: string;
}

export interface SessionLogEntry {
  id: string;
  takeNumber: number;
  timestamp: string;
  label: string;
  durationSec: number;
  brightnessPct: number;
  mode: ProjectionMode;
  maskNote: string;
  cameraRecipe: string;
}

export interface ProjectionState {
  blackout: boolean;
  cleanMode: boolean;
  resolution: RenderResolution;
  calibrationOverlay: CalibrationOverlay;
  mode: ProjectionMode;
  masterBrightnessPct: number; // 0..100
  globalTint: number; // -100..100 Green/Magenta
  projectedWidthM: number; // synced from Set Calculator
  bars: LightBarConfig[];
  sweep: SweepConfig;
  pattern: PatternSettings;
  cornerPin: CornerPin;
  strobe: StrobeConfig;
  customMedia: CustomMediaConfig;
  maskAdj: MaskAdjustment;
  maskData: MaskData;
  // Trigger epoch incremented to restart timed one-shot sweeps cleanly on both mirror & /projector
  shotTriggerId: number;
  shotActiveUntilMs: number | null;
  shotDurationMs: number;
}

export type SyncMessage =
  | { type: 'STATE_SYNC'; payload: ProjectionState; senderId: string }
  | { type: 'REQUEST_STATE'; senderId: string }
  | { type: 'IMU_SYNC'; payload: { gamma: number; beta: number; panVelocity: number }; senderId: string }
  | { type: 'PING'; senderId: string }
  | { type: 'PONG'; senderId: string; role: DisplayMode };
