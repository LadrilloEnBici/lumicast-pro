import React, { useEffect, useRef, useState } from 'react';
import { useStudio } from '../context/StudioContext';
import { applyEasing, renderProjectionSource } from '../engine/patterns';
import { ProjectionCompositor } from '../engine/webglCompositor';
import { buildProcessedMaskCanvas } from '../utils/segmentation';
import { clamp } from '../utils/color';

interface ProjectionCanvasProps {
  /** True for full-viewport projection (/projector or Clean Projection Mode), false for inline darkroom monitor */
  fullscreen?: boolean;
  /** Optional click/touch handler override */
  onExitCleanMode?: () => void;
  className?: string;
}

export const ProjectionCanvas: React.FC<ProjectionCanvasProps> = ({
  fullscreen = false,
  onExitCleanMode,
  className = '',
}) => {
  const { projection, imuConfig, imuReading, emitRenderedFrame } = useStudio();

  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const compositorRef = useRef<ProjectionCompositor | null>(null);

  const customImageRef = useRef<HTMLImageElement | null>(null);
  const customVideoRef = useRef<HTMLVideoElement | null>(null);

  // Baked processed mask canvas & version counter for fast GPU texture upload
  const bakedMaskRef = useRef<HTMLCanvasElement | null>(null);
  const maskVersionRef = useRef<number>(0);

  // Latest state refs to avoid tearing down requestAnimationFrame loop on slider drags
  const projRef = useRef(projection);
  projRef.current = projection;
  const imuConfigRef = useRef(imuConfig);
  imuConfigRef.current = imuConfig;
  const imuReadingRef = useRef(imuReading);
  imuReadingRef.current = imuReading;
  const emitFrameRef = useRef(emitRenderedFrame);
  emitFrameRef.current = emitRenderedFrame;

  // Sweep clock synced to shotTriggerId
  const sweepStartRef = useRef<number>(performance.now());
  const lastShotIdRef = useRef<number>(projection.shotTriggerId);
  const [fps, setFps] = useState<number>(60);

  // Sync custom media elements
  useEffect(() => {
    const media = projection.customMedia;
    if (media.type === 'image' && media.url) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        customImageRef.current = img;
      };
      img.src = media.url;
    } else {
      customImageRef.current = null;
    }

    if (media.type === 'video' && media.url) {
      const vid = document.createElement('video');
      vid.src = media.url;
      vid.loop = media.loop;
      vid.muted = true;
      vid.playsInline = true;
      vid.crossOrigin = 'anonymous';
      if (media.playing) {
        vid.play().catch(() => undefined);
      }
      customVideoRef.current = vid;
      return () => {
        vid.pause();
        vid.src = '';
        customVideoRef.current = null;
      };
    } else {
      customVideoRef.current = null;
    }
  }, [projection.customMedia.type, projection.customMedia.url, projection.customMedia.loop]);

  useEffect(() => {
    const vid = customVideoRef.current;
    if (!vid) return;
    if (projection.customMedia.playing) vid.play().catch(() => undefined);
    else vid.pause();
  }, [projection.customMedia.playing]);

  // Bake Smart Car Mask whenever maskData or maskAdj changes
  useEffect(() => {
    const { maskData, maskAdj } = projection;
    if (!maskAdj.enabled) {
      bakedMaskRef.current = null;
      maskVersionRef.current++;
      return;
    }

    const maskW = 960;
    const maskH = 540;

    if (maskData.baseMaskDataUrl) {
      const img = new Image();
      img.onload = () => {
        bakedMaskRef.current = buildProcessedMaskCanvas(
          maskW,
          maskH,
          img,
          maskData.polygon,
          maskData.polygonClosed,
          maskAdj
        );
        maskVersionRef.current++;
      };
      img.src = maskData.baseMaskDataUrl;
    } else if (maskData.polygon.length >= 3 && maskData.polygonClosed) {
      bakedMaskRef.current = buildProcessedMaskCanvas(
        maskW,
        maskH,
        null,
        maskData.polygon,
        maskData.polygonClosed,
        maskAdj
      );
      maskVersionRef.current++;
    } else {
      bakedMaskRef.current = null;
      maskVersionRef.current++;
    }
  }, [projection.maskData, projection.maskAdj]);

  // Reset sweep start when shotTriggerId changes
  useEffect(() => {
    if (projection.shotTriggerId !== lastShotIdRef.current) {
      lastShotIdRef.current = projection.shotTriggerId;
      sweepStartRef.current = performance.now();
    }
  }, [projection.shotTriggerId]);

  // Main 60fps 4K Render Loop
  useEffect(() => {
    const displayCanvas = displayCanvasRef.current;
    if (!displayCanvas) return;

    const sourceCanvas = document.createElement('canvas');
    sourceCanvasRef.current = sourceCanvas;
    const sourceCtx = sourceCanvas.getContext('2d', { alpha: false });
    if (!sourceCtx) return;

    const compositor = new ProjectionCompositor(displayCanvas);
    compositorRef.current = compositor;

    let rafId = 0;
    let frameCount = 0;
    let fpsTimer = performance.now();

    const getTargetSize = (): [number, number] => {
      const res = projRef.current.resolution;
      if (!fullscreen) {
        // Monitor preview uses crisp 16:9 960x540 to preserve phone battery & lock 60fps
        return [960, 540];
      }
      if (res === '4k') return [3840, 2160];
      if (res === '1080p') return [1920, 1080];
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(640, Math.round(window.innerWidth * dpr));
      const h = Math.max(360, Math.round(window.innerHeight * dpr));
      return [w, h];
    };

    const tick = (now: number) => {
      const st = projRef.current;
      const imuCfg = imuConfigRef.current;
      const imuRd = imuReadingRef.current;

      const [targetW, targetH] = getTargetSize();
      if (displayCanvas.width !== targetW || displayCanvas.height !== targetH) {
        displayCanvas.width = targetW;
        displayCanvas.height = targetH;
      }
      // Keep source canvas crisp (up to 1920x1080 for 2D procedural shaders, upscaled smoothly on GPU at 4K,
      // or full 3840x2160 for focus grid / multi-bar laser sharpness!)
      const srcW = st.calibrationOverlay === 'focus-grid' || st.resolution === '4k' ? Math.min(targetW, 2560) : Math.min(targetW, 1920);
      const srcH = Math.round((srcW * targetH) / Math.max(1, targetW));
      if (sourceCanvas.width !== srcW || sourceCanvas.height !== srcH) {
        sourceCanvas.width = srcW;
        sourceCanvas.height = srcH;
      }

      // Compute sweep progress (0..1)
      const durMs = Math.max(500, st.sweep.durationSec * 1000);
      let rawProg = st.sweep.manualProgress;
      if (st.sweep.playing) {
        const elapsed = now - sweepStartRef.current;
        if (st.sweep.direction === 'ping-pong') {
          const cycle = (elapsed % (durMs * 2)) / durMs;
          rawProg = cycle <= 1 ? cycle : 2 - cycle;
        } else if (st.sweep.loop) {
          rawProg = (elapsed % durMs) / durMs;
        } else {
          rawProg = clamp(elapsed / durMs, 0, 1);
        }
      }
      const sweepProgress = applyEasing(rawProg, st.sweep.easing);

      // Compute IMU horizon compensation & pan velocity
      const activeGamma = imuCfg.useSimulator ? imuCfg.simulatedGamma : imuRd.gamma;
      const activePanVel = imuCfg.useSimulator ? imuCfg.simulatedBeta * 1.5 : imuRd.panVelocity;
      const imuRollDeg =
        imuCfg.enabled && imuCfg.mode === 'horizon-level'
          ? clamp(-activeGamma * imuCfg.sensitivity, -45, 45)
          : 0;

      // Render source frame
      renderProjectionSource(sourceCtx, srcW, srcH, st, {
        timeSec: now / 1000,
        sweepProgress,
        imuRollDeg,
        imuPanSpeed: activePanVel,
        imuConfig: imuCfg,
        customImageEl: customImageRef.current,
        customVideoEl: customVideoRef.current,
      });

      // Compute Strobe multiplier (including IMU pan-reactive strobe modulation)
      let strobeMul = 1.0;
      const imuStrobeActive =
        imuCfg.enabled && imuCfg.mode === 'pan-reactive' && imuCfg.reactiveTarget === 'strobe' && Math.abs(activePanVel) > 6;

      if (!st.blackout && st.calibrationOverlay === 'none' && (st.strobe.enabled || imuStrobeActive)) {
        const freq = imuStrobeActive
          ? clamp(2 + Math.abs(activePanVel) * 0.25 * imuCfg.sensitivity, 1, 30)
          : clamp(st.strobe.frequencyHz, 1, 30);
        const duty = clamp(st.strobe.dutyCyclePct / 100, 0.05, 0.95);
        const periodMs = 1000 / freq;
        const phase = (now % periodMs) / periodMs;
        strobeMul = phase <= duty ? 1.0 : 0.0;
      }

      const masterBright = st.blackout
        ? 0.0
        : st.calibrationOverlay !== 'none'
          ? 1.0
          : clamp(st.masterBrightnessPct / 100, 0, 1) * strobeMul;

      const isPatternBrightness =
        st.mode !== 'multi-bar' && st.mode !== 'custom-media' && st.calibrationOverlay === 'none'
          ? clamp(st.pattern.brightness / 100, 0, 1)
          : 1.0;

      compositor.render(sourceCanvas, {
        cornerPin: st.calibrationOverlay === 'none' ? st.cornerPin : { ...st.cornerPin, enabled: false },
        brightness: masterBright * isPatternBrightness,
        tint: st.calibrationOverlay === 'none' ? st.globalTint : 0,
        useMask: st.calibrationOverlay === 'none' && st.maskAdj.enabled && bakedMaskRef.current !== null,
        showRedGuide: st.maskAdj.showRedGuide && !fullscreen,
        maskCanvas: bakedMaskRef.current,
        maskVersion: maskVersionRef.current,
      });

      // Feed Long-Exposure Preview Accumulator without modifying real projection
      if (!fullscreen) {
        emitFrameRef.current(displayCanvas);
      }

      frameCount++;
      if (now - fpsTimer >= 1000) {
        setFps(Math.round((frameCount * 1000) / (now - fpsTimer)));
        frameCount = 0;
        fpsTimer = now;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      compositor.destroy();
    };
  }, [fullscreen]);

  // Two-finger double-tap detector for Clean Projection Mode exit (plus desktop double-click fallback)
  const lastTwoFingerTapRef = useRef<number>(0);

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!fullscreen || !onExitCleanMode) return;
    if (e.touches.length === 2) {
      const now = Date.now();
      if (now - lastTwoFingerTapRef.current < 480) {
        e.preventDefault();
        onExitCleanMode();
        lastTwoFingerTapRef.current = 0;
      } else {
        lastTwoFingerTapRef.current = now;
      }
    }
  };

  return (
    <div className={`relative bg-black select-none ${fullscreen ? 'fixed inset-0 z-50 w-screen h-screen overflow-hidden' : 'w-full aspect-video rounded-xl overflow-hidden border border-[#4d0a0a]'} ${className}`}>
      <canvas
        ref={displayCanvasRef}
        onTouchStart={handleTouchStart}
        onDoubleClick={() => {
          if (fullscreen && onExitCleanMode) onExitCleanMode();
        }}
        className="w-full h-full block bg-black touch-none"
      />
      {!fullscreen && (
        <div className="pointer-events-none absolute top-2 right-2 flex items-center gap-1.5 rounded bg-black/80 px-2 py-0.5 text-[10px] font-mono text-[#a84444] border border-[#4d0a0a]">
          <span>{fps} FPS</span>
          <span>·</span>
          <span>{projection.resolution === '4k' ? '4K UHD' : projection.resolution === '1080p' ? '1080p' : 'AUTO'}</span>
          {projection.blackout && <span className="text-[#ff2222] font-bold">BLACKOUT</span>}
        </div>
      )}
    </div>
  );
};
