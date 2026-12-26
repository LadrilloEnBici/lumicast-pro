import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppTab,
  BracketingConfig,
  CalibrationOverlay,
  ChecklistItem,
  DisplayMode,
  ImuConfig,
  ImuLiveReading,
  ProjectionState,
  QueueRunnerState,
  QueueStep,
  SessionLogEntry,
  SetCalculatorInputs,
  SetCalculatorOutput,
  StudioPreset,
  VoiceConfig,
} from '../types/studio';
import { calculateSetPhysics } from '../utils/physics';
import {
  INITIAL_CHECKLIST,
  INITIAL_PROJECTION_STATE,
  loadChecklist,
  loadPresets,
  loadSessionLog,
  loadSetInputs,
  saveChecklist,
  savePresets,
  saveSessionLog,
  saveSetInputs,
} from '../utils/storage';
import { StudioSyncHub } from '../utils/sync';
import { playBlackoutCue, playCountdownTick, playShutterClose, playShutterOpen } from '../utils/audio';

interface SyncStatus {
  broadcast: boolean;
  websocket: boolean;
  peers: number;
}

interface StudioContextValue {
  displayMode: DisplayMode;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;

  // Sync & Wake Lock
  syncStatus: SyncStatus;
  wakeLockActive: boolean;
  wakeLockSupported: boolean;
  toggleWakeLock: () => Promise<void>;

  // Checklist (Module 1)
  checklist: ChecklistItem[];
  toggleChecklistItem: (id: string) => void;
  resetChecklist: () => void;

  // Set Calculator (Module 2)
  setInputs: SetCalculatorInputs;
  setSetInputs: React.Dispatch<React.SetStateAction<SetCalculatorInputs>>;
  setOutput: SetCalculatorOutput;
  applyCalculatorToEngine: () => void;

  // Projection Engine & Mask (Modules 3 & 4)
  projection: ProjectionState;
  updateProjection: (updater: (prev: ProjectionState) => ProjectionState) => void;
  toggleBlackout: () => void;
  toggleFocusGrid: () => void;
  setCalibrationOverlay: (overlay: CalibrationOverlay) => void;
  enterCleanProjection: () => void;
  exitCleanProjection: () => void;

  // Director Mode (Module 5)
  presets: StudioPreset[];
  activePresetId: string | null;
  applyPreset: (preset: StudioPreset) => void;
  saveCurrentAsPreset: (name: string, description?: string) => StudioPreset;
  deletePreset: (id: string) => void;

  // One-shot Trigger / Repeat (with optional pre-shot countdown)
  shotDelaySec: 0 | 2 | 5 | 10;
  setShotDelaySec: React.Dispatch<React.SetStateAction<0 | 2 | 5 | 10>>;
  singleShotPhase: 'idle' | 'countdown' | 'exposing';
  singleShotRemainingSec: number;
  triggerSingleShot: (customLabel?: string) => void;
  cancelSingleShot: () => void;
  repeatLastShot: () => void;

  // Long Exposure Accumulator Toggle
  longExposureEnabled: boolean;
  setLongExposureEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  longExposureDurationSec: number;
  setLongExposureDurationSec: React.Dispatch<React.SetStateAction<number>>;
  longExposureResetToken: number;
  resetLongExposure: () => void;
  registerFrameListener: (cb: ((canvas: HTMLCanvasElement) => void) | null) => void;
  emitRenderedFrame: (canvas: HTMLCanvasElement) => void;

  // IMU Gyroscope
  imuConfig: ImuConfig;
  setImuConfig: React.Dispatch<React.SetStateAction<ImuConfig>>;
  imuReading: ImuLiveReading;
  requestImuPermission: () => Promise<void>;

  // Voice Control
  voiceConfig: VoiceConfig;
  toggleVoiceControl: () => void;
  setVoiceLanguage: (lang: 'es-AR' | 'es-ES') => void;

  // Bracketing
  bracketing: BracketingConfig;
  setBracketing: React.Dispatch<React.SetStateAction<BracketingConfig>>;
  startBracketing: () => void;
  stopBracketing: () => void;

  // Stacking Queue
  queueSteps: QueueStep[];
  setQueueSteps: React.Dispatch<React.SetStateAction<QueueStep[]>>;
  queueRunner: QueueRunnerState;
  setQueueRunner: React.Dispatch<React.SetStateAction<QueueRunnerState>>;
  startQueue: () => void;
  stopQueue: () => void;

  // Photoshop Session Log
  sessionLog: SessionLogEntry[];
  addLogEntry: (label: string, durationSec: number, brightnessPct: number, maskOverride?: string) => void;
  clearSessionLog: () => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export const useStudio = () => {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used within StudioProvider');
  return ctx;
};

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const StudioProvider: React.FC<{ displayMode: DisplayMode; children: React.ReactNode }> = ({
  displayMode,
  children,
}) => {
  const [activeTab, setActiveTab] = useState<AppTab>('engine');

  // Module 1: Checklist
  const [checklist, setChecklist] = useState<ChecklistItem[]>(() => loadChecklist());
  useEffect(() => saveChecklist(checklist), [checklist]);

  const toggleChecklistItem = useCallback((id: string) => {
    setChecklist((prev) => prev.map((it) => (it.id === id ? { ...it, checked: !it.checked } : it)));
  }, []);

  const resetChecklist = useCallback(() => {
    setChecklist(INITIAL_CHECKLIST.map((it) => ({ ...it, checked: false })));
  }, []);

  // Module 2: Set Physics Calculator
  const [setInputs, setSetInputs] = useState<SetCalculatorInputs>(() => loadSetInputs());
  useEffect(() => saveSetInputs(setInputs), [setInputs]);
  const setOutput = useMemo(() => calculateSetPhysics(setInputs), [setInputs]);

  // Module 3 & 4: Projection State
  const [projection, setProjection] = useState<ProjectionState>(INITIAL_PROJECTION_STATE);
  const projectionRef = useRef(projection);
  projectionRef.current = projection;

  // Sync Hub (BroadcastChannel + WebSocket)
  const syncHubRef = useRef<StudioSyncHub | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({ broadcast: false, websocket: false, peers: 0 });

  const broadcastState = useCallback((next: ProjectionState) => {
    if (displayMode === 'projector') return;
    syncHubRef.current?.send({
      type: 'STATE_SYNC',
      payload: next,
      senderId: syncHubRef.current.clientId,
    });
  }, [displayMode]);

  const updateProjection = useCallback(
    (updater: (prev: ProjectionState) => ProjectionState) => {
      setProjection((prev) => {
        const next = updater(prev);
        broadcastState(next);
        return next;
      });
    },
    [broadcastState]
  );

  // IMU State
  const [imuConfig, setImuConfig] = useState<ImuConfig>({
    enabled: false,
    mode: 'horizon-level',
    reactiveTarget: 'hue',
    sensitivity: 1.0,
    simulatedBeta: 0,
    simulatedGamma: 0,
    useSimulator: false,
  });

  const [imuReading, setImuReading] = useState<ImuLiveReading>(() => ({
    alpha: 0,
    beta: 0,
    gamma: 0,
    panVelocity: 0,
    supported: typeof window !== 'undefined' && 'DeviceOrientationEvent' in window,
    permissionState: typeof window !== 'undefined' && 'DeviceOrientationEvent' in window ? 'prompt' : 'unsupported',
  }));

  useEffect(() => {
    const hub = new StudioSyncHub(displayMode);
    syncHubRef.current = hub;

    const unsubStatus = hub.onStatus(setSyncStatus);
    const unsubMsg = hub.onMessage((msg) => {
      if (msg.type === 'STATE_SYNC' && displayMode === 'projector') {
        setProjection(msg.payload);
      } else if (msg.type === 'REQUEST_STATE' && displayMode !== 'projector') {
        hub.send({ type: 'STATE_SYNC', payload: projectionRef.current, senderId: hub.clientId });
      } else if (msg.type === 'IMU_SYNC' && displayMode === 'projector') {
        setImuReading((prev) => ({
          ...prev,
          gamma: msg.payload.gamma,
          beta: msg.payload.beta,
          panVelocity: msg.payload.panVelocity,
        }));
      }
    });

    if (displayMode === 'projector') {
      hub.send({ type: 'REQUEST_STATE', senderId: hub.clientId });
    } else {
      hub.ping();
    }

    return () => {
      unsubStatus();
      unsubMsg();
      hub.destroy();
    };
  }, [displayMode]);

  // Screen Wake Lock API
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  const toggleWakeLock = useCallback(async () => {
    if (!wakeLockSupported) return;
    try {
      if (wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
        setWakeLockActive(false);
      } else {
        const sentinel = await navigator.wakeLock.request('screen');
        wakeLockRef.current = sentinel;
        setWakeLockActive(true);
        sentinel.addEventListener('release', () => {
          wakeLockRef.current = null;
          setWakeLockActive(false);
        });
      }
    } catch {
      setWakeLockActive(false);
    }
  }, [wakeLockSupported]);

  // Auto-request wake lock in projector mode or clean projection mode
  useEffect(() => {
    if ((displayMode === 'projector' || projection.cleanMode) && wakeLockSupported && !wakeLockRef.current) {
      navigator.wakeLock
        .request('screen')
        .then((s) => {
          wakeLockRef.current = s;
          setWakeLockActive(true);
        })
        .catch(() => undefined);
    }
  }, [displayMode, projection.cleanMode, wakeLockSupported]);

  // DeviceOrientationEvent listener for IMU Sync
  const lastAlphaRef = useRef<{ val: number; ts: number } | null>(null);

  const handleOrientation = useCallback((ev: DeviceOrientationEvent) => {
    const alpha = ev.alpha ?? 0;
    const beta = ev.beta ?? 0;
    const gamma = ev.gamma ?? 0;
    const now = performance.now();
    let panVel = 0;
    if (lastAlphaRef.current) {
      let delta = alpha - lastAlphaRef.current.val;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      const dt = Math.max(0.016, (now - lastAlphaRef.current.ts) / 1000);
      panVel = delta / dt;
    }
    lastAlphaRef.current = { val: alpha, ts: now };

    setImuReading((prev) => ({
      ...prev,
      alpha,
      beta,
      gamma,
      panVelocity: panVel,
      permissionState: 'granted',
    }));

    if (displayMode !== 'projector') {
      syncHubRef.current?.send({
        type: 'IMU_SYNC',
        payload: { gamma, beta, panVelocity: panVel },
        senderId: syncHubRef.current.clientId,
      });
    }
  }, [displayMode]);

  const requestImuPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setImuReading((prev) => ({ ...prev, supported: false, permissionState: 'unsupported' }));
      return;
    }
    try {
      const doe = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof doe.requestPermission === 'function') {
        const res = await doe.requestPermission();
        setImuReading((prev) => ({ ...prev, permissionState: res }));
        if (res === 'granted') {
          setImuConfig((prev) => ({ ...prev, enabled: true }));
        }
      } else {
        setImuReading((prev) => ({ ...prev, permissionState: 'granted' }));
        setImuConfig((prev) => ({ ...prev, enabled: true }));
      }
    } catch {
      setImuReading((prev) => ({ ...prev, permissionState: 'denied' }));
    }
  }, []);

  useEffect(() => {
    if (!imuConfig.enabled || imuConfig.useSimulator) return;
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return;
    window.addEventListener('deviceorientation', handleOrientation);
    return () => window.removeEventListener('deviceorientation', handleOrientation);
  }, [imuConfig.enabled, imuConfig.useSimulator, handleOrientation]);

  // Apply Calculator to Engine
  const applyCalculatorToEngine = useCallback(() => {
    updateProjection((prev) => ({
      ...prev,
      projectedWidthM: setOutput.projectedWidthM,
      masterBrightnessPct: setOutput.recommendedBrightnessPct,
      sweep: {
        ...prev.sweep,
        durationSec: setOutput.shutterSeconds,
      },
      pattern: {
        ...prev.pattern,
        vaporwaveHorizon: setOutput.recommendedHorizonNorm,
      },
    }));
    setLongExposureDurationSec(setOutput.shutterSeconds);
  }, [setOutput, updateProjection]);

  // Core Quick Actions
  const toggleBlackout = useCallback(() => {
    playBlackoutCue();
    updateProjection((prev) => ({ ...prev, blackout: !prev.blackout }));
  }, [updateProjection]);

  const toggleFocusGrid = useCallback(() => {
    updateProjection((prev) => ({
      ...prev,
      blackout: false,
      calibrationOverlay: prev.calibrationOverlay === 'focus-grid' ? 'none' : 'focus-grid',
    }));
  }, [updateProjection]);

  const setCalibrationOverlay = useCallback(
    (overlay: CalibrationOverlay) => {
      updateProjection((prev) => ({ ...prev, blackout: false, calibrationOverlay: overlay }));
    },
    [updateProjection]
  );

  const enterCleanProjection = useCallback(() => {
    updateProjection((prev) => ({ ...prev, cleanMode: true }));
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => undefined);
    }
    const orient = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    if (orient && typeof orient.lock === 'function') {
      orient.lock('landscape').catch(() => undefined);
    }
  }, [updateProjection]);

  const exitCleanProjection = useCallback(() => {
    updateProjection((prev) => ({ ...prev, cleanMode: false }));
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => undefined);
    }
    if (screen.orientation && typeof screen.orientation.unlock === 'function') {
      try {
        screen.orientation.unlock();
      } catch {
        // ignore unsupported unlock
      }
    }
  }, [updateProjection]);

  // Presets Manager
  const [presets, setPresets] = useState<StudioPreset[]>(() => loadPresets());
  const [activePresetId, setActivePresetId] = useState<string | null>(presets[0]?.id ?? null);
  useEffect(() => savePresets(presets), [presets]);

  const applyPreset = useCallback(
    (preset: StudioPreset) => {
      setActivePresetId(preset.id);
      updateProjection((prev) => ({
        ...prev,
        blackout: false,
        calibrationOverlay: 'none',
        mode: preset.mode,
        masterBrightnessPct: preset.masterBrightnessPct,
        globalTint: preset.globalTint,
        bars: preset.bars.map((b) => ({ ...b })),
        sweep: { ...preset.sweep },
        pattern: { ...preset.pattern },
        strobe: { ...preset.strobe },
        maskAdj: {
          ...prev.maskAdj,
          enabled: preset.useMask ? true : prev.maskAdj.enabled && preset.useMask,
          inverted: preset.maskInverted,
        },
      }));
    },
    [updateProjection]
  );

  const saveCurrentAsPreset = useCallback(
    (name: string, description = 'Preset personalizado'): StudioPreset => {
      const cur = projectionRef.current;
      const created: StudioPreset = {
        id: `user-${Date.now()}`,
        name: name.trim() || `Preset ${presets.length + 1}`,
        description,
        mode: cur.mode,
        masterBrightnessPct: cur.masterBrightnessPct,
        globalTint: cur.globalTint,
        bars: cur.bars.map((b) => ({ ...b })),
        sweep: { ...cur.sweep },
        pattern: { ...cur.pattern },
        strobe: { ...cur.strobe },
        useMask: cur.maskAdj.enabled,
        maskInverted: cur.maskAdj.inverted,
        createdAt: Date.now(),
      };
      setPresets((prev) => [...prev, created]);
      setActivePresetId(created.id);
      return created;
    },
    [presets.length]
  );

  const deletePreset = useCallback((id: string) => {
    setPresets((prev) => prev.filter((p) => p.id !== id || p.builtIn));
  }, []);

  // Photoshop Session Log
  const [sessionLog, setSessionLog] = useState<SessionLogEntry[]>(() => loadSessionLog());
  useEffect(() => saveSessionLog(sessionLog), [sessionLog]);

  const addLogEntry = useCallback(
    (label: string, durationSec: number, brightnessPct: number, maskOverride?: string) => {
      const cur = projectionRef.current;
      const maskNote =
        maskOverride !== undefined
          ? maskOverride
          : cur.maskAdj.enabled
            ? cur.maskAdj.inverted
              ? '[Auto-Máscara: Solo Auto]'
              : '[Auto-Máscara]'
            : '';

      const recipe = `${setOutput.shutterSeconds}" · ${setOutput.aperture} · ISO ${setOutput.iso} · 5500K`;

      setSessionLog((prev) => {
        const entry: SessionLogEntry = {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          takeNumber: prev.length + 1,
          timestamp: new Date().toLocaleTimeString('es-AR', { hour12: false }),
          label,
          durationSec,
          brightnessPct,
          mode: cur.mode,
          maskNote,
          cameraRecipe: recipe,
        };
        return [...prev, entry];
      });
    },
    [setOutput]
  );

  const clearSessionLog = useCallback(() => setSessionLog([]), []);

  // Long Exposure Accumulator Frame Tap
  const [longExposureEnabled, setLongExposureEnabled] = useState(false);
  const [longExposureDurationSec, setLongExposureDurationSec] = useState(8);
  const [longExposureResetToken, setLongExposureResetToken] = useState(0);
  const frameListenerRef = useRef<((canvas: HTMLCanvasElement) => void) | null>(null);

  const registerFrameListener = useCallback((cb: ((canvas: HTMLCanvasElement) => void) | null) => {
    frameListenerRef.current = cb;
  }, []);

  const emitRenderedFrame = useCallback((canvas: HTMLCanvasElement) => {
    frameListenerRef.current?.(canvas);
  }, []);

  const resetLongExposure = useCallback(() => {
    setLongExposureResetToken((n) => n + 1);
  }, []);

  // Single Shot Trigger & Repeat (with optional pre-shot countdown so camera shutter can open in dark)
  const lastShotMetaRef = useRef<{ label: string; durationSec: number; brightnessPct: number } | null>(null);
  const [shotDelaySec, setShotDelaySec] = useState<0 | 2 | 5 | 10>(0);
  const [singleShotPhase, setSingleShotPhase] = useState<'idle' | 'countdown' | 'exposing'>('idle');
  const [singleShotRemainingSec, setSingleShotRemainingSec] = useState<number>(0);
  const singleShotCancelRef = useRef(false);

  const cancelSingleShot = useCallback(() => {
    singleShotCancelRef.current = true;
    setSingleShotPhase('idle');
    setSingleShotRemainingSec(0);
  }, []);

  const triggerSingleShot = useCallback(
    (customLabel?: string) => {
      singleShotCancelRef.current = false;
      const cur = projectionRef.current;
      const durationSec = cur.sweep.durationSec;
      const activePreset = presets.find((p) => p.id === activePresetId);
      const label = customLabel || activePreset?.name || `Modo ${cur.mode}`;
      const delay = shotDelaySec;

      const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

      (async () => {
        if (delay > 0) {
          updateProjection((prev) => ({ ...prev, blackout: true }));
          for (let c = delay; c >= 1; c--) {
            if (singleShotCancelRef.current) return;
            setSingleShotPhase('countdown');
            setSingleShotRemainingSec(c);
            playCountdownTick();
            await sleep(1000);
          }
          if (singleShotCancelRef.current) return;
        }

        playShutterOpen();
        resetLongExposure();
        const now = Date.now();
        updateProjection((prev) => ({
          ...prev,
          blackout: false,
          calibrationOverlay: 'none',
          sweep: { ...prev.sweep, playing: true },
          shotTriggerId: prev.shotTriggerId + 1,
          shotDurationMs: durationSec * 1000,
          shotActiveUntilMs: now + durationSec * 1000,
        }));

        lastShotMetaRef.current = {
          label,
          durationSec,
          brightnessPct: cur.masterBrightnessPct,
        };
        addLogEntry(label, durationSec, cur.masterBrightnessPct);

        for (let r = durationSec; r >= 1; r--) {
          if (singleShotCancelRef.current) return;
          setSingleShotPhase('exposing');
          setSingleShotRemainingSec(r);
          await sleep(1000);
        }
        if (singleShotCancelRef.current) return;

        playShutterClose();
        if (delay > 0) {
          // Auto-blackout at end of timed camera exposure to prevent over-exposing paint!
          updateProjection((prev) => ({ ...prev, blackout: true }));
        }
        setSingleShotPhase('idle');
        setSingleShotRemainingSec(0);
      })();
    },
    [activePresetId, addLogEntry, presets, resetLongExposure, shotDelaySec, updateProjection]
  );

  const repeatLastShot = useCallback(() => {
    if (lastShotMetaRef.current) {
      triggerSingleShot(`${lastShotMetaRef.current.label} (Repetición)`);
    } else {
      triggerSingleShot();
    }
  }, [triggerSingleShot]);

  // Brightness Bracketing (30% / 60% / 100%)
  const [bracketing, setBracketing] = useState<BracketingConfig>({
    levels: [30, 60, 100],
    shotDurationSec: 4,
    pauseBetweenSec: 3,
    running: false,
    currentStepIndex: -1,
  });
  const bracketCancelRef = useRef(false);

  const stopBracketing = useCallback(() => {
    bracketCancelRef.current = true;
    setBracketing((prev) => ({ ...prev, running: false, currentStepIndex: -1 }));
  }, []);

  const startBracketing = useCallback(() => {
    if (bracketing.running) return;
    bracketCancelRef.current = false;
    const { levels, shotDurationSec, pauseBetweenSec } = bracketing;
    const origBrightness = projectionRef.current.masterBrightnessPct;
    const activeName = presets.find((p) => p.id === activePresetId)?.name || projectionRef.current.mode;

    setBracketing((prev) => ({ ...prev, running: true, currentStepIndex: 0 }));

    const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

    (async () => {
      for (let i = 0; i < levels.length; i++) {
        if (bracketCancelRef.current) break;
        const lvl = levels[i];
        setBracketing((prev) => ({ ...prev, currentStepIndex: i }));

        // Pre-shot countdown
        updateProjection((prev) => ({ ...prev, blackout: true, masterBrightnessPct: lvl }));
        for (let c = pauseBetweenSec; c >= 1; c--) {
          if (bracketCancelRef.current) break;
          playCountdownTick();
          await sleep(1000);
        }
        if (bracketCancelRef.current) break;

        // Expose
        playShutterOpen();
        resetLongExposure();
        const now = Date.now();
        updateProjection((prev) => ({
          ...prev,
          blackout: false,
          calibrationOverlay: 'none',
          masterBrightnessPct: lvl,
          sweep: { ...prev.sweep, durationSec: shotDurationSec, playing: true },
          shotTriggerId: prev.shotTriggerId + 1,
          shotDurationMs: shotDurationSec * 1000,
          shotActiveUntilMs: now + shotDurationSec * 1000,
        }));
        addLogEntry(`${activeName} [Bracket ${i + 1}/3]`, shotDurationSec, lvl);

        await sleep(shotDurationSec * 1000);
        if (bracketCancelRef.current) break;
        playShutterClose();
        updateProjection((prev) => ({ ...prev, blackout: true }));
      }

      if (!bracketCancelRef.current) {
        updateProjection((prev) => ({ ...prev, blackout: false, masterBrightnessPct: origBrightness }));
      }
      setBracketing((prev) => ({ ...prev, running: false, currentStepIndex: -1 }));
    })();
  }, [activePresetId, addLogEntry, bracketing, presets, resetLongExposure, updateProjection]);

  // Multi-Pass Stacking Queue + Shutter Sync
  const [queueSteps, setQueueSteps] = useState<QueueStep[]>([
    {
      id: 'q-1',
      presetId: 'preset-softbox-body',
      label: 'Softbox Carrocería',
      durationSec: 8,
      brightnessPct: 60,
      useMask: false,
      maskInverted: false,
    },
    {
      id: 'q-2',
      presetId: 'preset-dual-rim-roof',
      label: 'Llantas y Zócalo',
      durationSec: 4,
      brightnessPct: 80,
      useMask: false,
      maskInverted: false,
    },
    {
      id: 'q-3',
      presetId: 'preset-vaporwave-bg',
      label: 'Rejilla Vaporwave Fondo',
      durationSec: 6,
      brightnessPct: 75,
      useMask: true,
      maskInverted: false,
    },
  ]);

  const [queueRunner, setQueueRunner] = useState<QueueRunnerState>({
    countdownSec: 5,
    soundEnabled: true,
    running: false,
    phase: 'idle',
    activeStepIndex: -1,
    remainingSec: 0,
    activeLabel: '',
  });
  const queueCancelRef = useRef(false);

  const stopQueue = useCallback(() => {
    queueCancelRef.current = true;
    setQueueRunner((prev) => ({
      ...prev,
      running: false,
      phase: 'idle',
      activeStepIndex: -1,
      remainingSec: 0,
      activeLabel: '',
    }));
  }, []);

  const startQueue = useCallback(() => {
    if (queueRunner.running || queueSteps.length === 0) return;
    queueCancelRef.current = false;
    const { countdownSec, soundEnabled } = queueRunner;

    const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

    setQueueRunner((prev) => ({ ...prev, running: true, activeStepIndex: 0 }));

    (async () => {
      for (let i = 0; i < queueSteps.length; i++) {
        if (queueCancelRef.current) break;
        const step = queueSteps[i];
        const preset = presets.find((p) => p.id === step.presetId);

        // Apply preset in blackout during countdown
        updateProjection((prev) => ({
          ...prev,
          blackout: true,
          calibrationOverlay: 'none',
          mode: preset ? preset.mode : prev.mode,
          bars: preset ? preset.bars.map((b) => ({ ...b })) : prev.bars,
          pattern: preset ? { ...preset.pattern } : prev.pattern,
          strobe: preset ? { ...preset.strobe } : prev.strobe,
          masterBrightnessPct: step.brightnessPct,
          sweep: {
            ...(preset ? preset.sweep : prev.sweep),
            durationSec: step.durationSec,
            playing: true,
          },
          maskAdj: {
            ...prev.maskAdj,
            enabled: step.useMask,
            inverted: step.maskInverted,
          },
        }));

        // Countdown before opening shutter
        for (let c = countdownSec; c >= 1; c--) {
          if (queueCancelRef.current) break;
          setQueueRunner((prev) => ({
            ...prev,
            phase: 'countdown',
            activeStepIndex: i,
            remainingSec: c,
            activeLabel: step.label,
          }));
          if (soundEnabled) playCountdownTick();
          await sleep(1000);
        }
        if (queueCancelRef.current) break;

        // Open shutter & expose
        if (soundEnabled) playShutterOpen();
        resetLongExposure();
        const now = Date.now();
        updateProjection((prev) => ({
          ...prev,
          blackout: false,
          shotTriggerId: prev.shotTriggerId + 1,
          shotDurationMs: step.durationSec * 1000,
          shotActiveUntilMs: now + step.durationSec * 1000,
        }));

        const maskText = step.useMask
          ? step.maskInverted
            ? '[Auto-Máscara: Solo Auto]'
            : '[Auto-Máscara]'
          : '';
        addLogEntry(step.label, step.durationSec, step.brightnessPct, maskText);

        for (let r = step.durationSec; r >= 1; r--) {
          if (queueCancelRef.current) break;
          setQueueRunner((prev) => ({
            ...prev,
            phase: 'exposing',
            activeStepIndex: i,
            remainingSec: r,
            activeLabel: step.label,
          }));
          await sleep(1000);
        }
        if (queueCancelRef.current) break;

        if (soundEnabled) playShutterClose();
        updateProjection((prev) => ({ ...prev, blackout: true }));
      }

      if (!queueCancelRef.current) {
        updateProjection((prev) => ({ ...prev, blackout: false }));
      }
      setQueueRunner((prev) => ({
        ...prev,
        running: false,
        phase: 'idle',
        activeStepIndex: -1,
        remainingSec: 0,
        activeLabel: '',
      }));
    })();
  }, [addLogEntry, presets, queueRunner, queueSteps, resetLongExposure, updateProjection]);

  // Hands-free Spanish Voice Control (Web Speech API)
  const [voiceConfig, setVoiceConfig] = useState<VoiceConfig>(() => {
    const supported =
      typeof window !== 'undefined' &&
      ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
    return {
      enabled: false,
      language: 'es-AR',
      lastTranscript: '',
      lastCommand: null,
      status: supported ? 'idle' : 'unsupported',
    };
  });

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceEnabledRef = useRef(false);
  voiceEnabledRef.current = voiceConfig.enabled;

  const handleVoiceCommand = useCallback(
    (transcript: string) => {
      const normalized = transcript
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();

      let matched: string | null = null;
      if (normalized.includes('blackout') || normalized.includes('negro') || normalized.includes('apagar')) {
        matched = 'Blackout';
        toggleBlackout();
      } else if (normalized.includes('enfoque') || normalized.includes('grilla')) {
        matched = 'Enfoque';
        toggleFocusGrid();
      } else if (normalized.includes('disparar') || normalized.includes('dispara') || normalized.includes('foto')) {
        matched = 'Disparar';
        triggerSingleShot();
      } else if (normalized.includes('repetir') || normalized.includes('repite')) {
        matched = 'Repetir';
        repeatLastShot();
      } else if (normalized.includes('siguiente') || normalized.includes('proximo')) {
        matched = 'Siguiente';
        const idx = presets.findIndex((p) => p.id === activePresetId);
        const nextPreset = presets[(idx + 1) % presets.length];
        if (nextPreset) applyPreset(nextPreset);
      }

      setVoiceConfig((prev) => ({
        ...prev,
        lastTranscript: transcript,
        lastCommand: matched ?? prev.lastCommand,
      }));
    },
    [activePresetId, applyPreset, presets, repeatLastShot, toggleBlackout, toggleFocusGrid, triggerSingleShot]
  );

  const handleVoiceCommandRef = useRef(handleVoiceCommand);
  handleVoiceCommandRef.current = handleVoiceCommand;

  useEffect(() => {
    if (!voiceConfig.enabled) {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceConfig((prev) => ({
        ...prev,
        enabled: false,
        status: 'unsupported',
        errorMessage: 'Web Speech API no disponible en este navegador.',
      }));
      return;
    }

    const rec = new SpeechRec();
    rec.lang = voiceConfig.language;
    rec.continuous = true;
    rec.interimResults = false;

    rec.onresult = (ev) => {
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) {
          handleVoiceCommandRef.current(res[0].transcript);
        }
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setVoiceConfig((prev) => ({
          ...prev,
          enabled: false,
          status: 'error',
          errorMessage: 'Permiso de micrófono denegado.',
        }));
      }
    };

    rec.onend = () => {
      if (voiceEnabledRef.current) {
        try {
          rec.start();
        } catch {
          // ignore restart collision
        }
      }
    };

    try {
      rec.start();
      recognitionRef.current = rec;
      setVoiceConfig((prev) => ({ ...prev, status: 'listening', errorMessage: undefined }));
    } catch {
      setVoiceConfig((prev) => ({
        ...prev,
        enabled: false,
        status: 'error',
        errorMessage: 'No se pudo iniciar el reconocimiento de voz.',
      }));
    }

    return () => {
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // ignore
      }
    };
  }, [voiceConfig.enabled, voiceConfig.language]);

  const toggleVoiceControl = useCallback(() => {
    setVoiceConfig((prev) => {
      if (prev.status === 'unsupported') return prev;
      return { ...prev, enabled: !prev.enabled, status: !prev.enabled ? 'listening' : 'idle' };
    });
  }, []);

  const setVoiceLanguage = useCallback((language: 'es-AR' | 'es-ES') => {
    setVoiceConfig((prev) => ({ ...prev, language }));
  }, []);

  // Global keyboard shortcuts (Space/B = Blackout, Escape = Exit Clean Mode)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape' && projectionRef.current.cleanMode) {
        exitCleanProjection();
      } else if (e.key.toLowerCase() === 'b' && e.ctrlKey) {
        e.preventDefault();
        toggleBlackout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exitCleanProjection, toggleBlackout]);

  const value: StudioContextValue = {
    displayMode,
    activeTab,
    setActiveTab,
    syncStatus,
    wakeLockActive,
    wakeLockSupported,
    toggleWakeLock,
    checklist,
    toggleChecklistItem,
    resetChecklist,
    setInputs,
    setSetInputs,
    setOutput,
    applyCalculatorToEngine,
    projection,
    updateProjection,
    toggleBlackout,
    toggleFocusGrid,
    setCalibrationOverlay,
    enterCleanProjection,
    exitCleanProjection,
    presets,
    activePresetId,
    applyPreset,
    saveCurrentAsPreset,
    deletePreset,
    shotDelaySec,
    setShotDelaySec,
    singleShotPhase,
    singleShotRemainingSec,
    triggerSingleShot,
    cancelSingleShot,
    repeatLastShot,
    longExposureEnabled,
    setLongExposureEnabled,
    longExposureDurationSec,
    setLongExposureDurationSec,
    longExposureResetToken,
    resetLongExposure,
    registerFrameListener,
    emitRenderedFrame,
    imuConfig,
    setImuConfig,
    imuReading,
    requestImuPermission,
    voiceConfig,
    toggleVoiceControl,
    setVoiceLanguage,
    bracketing,
    setBracketing,
    startBracketing,
    stopBracketing,
    queueSteps,
    setQueueSteps,
    queueRunner,
    setQueueRunner,
    startQueue,
    stopQueue,
    sessionLog,
    addLogEntry,
    clearSessionLog,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};
