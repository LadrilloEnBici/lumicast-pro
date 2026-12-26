import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Eraser,
  Eye,
  FlaskConical,
  Paintbrush,
  Pentagon,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import type { Point2D } from '../types/studio';
import { warpMaskWithHomography } from '../utils/homography';
import {
  generateDemoCarSilhouette,
  segmentExperimentalGridDifference,
  segmentVehicleFromCanvas,
} from '../utils/segmentation';

type EditTool = 'brush' | 'eraser' | 'polygon';
type MaskMethodTab = 'paint' | 'camera';

export const SmartMaskModule: React.FC = () => {
  const { projection, updateProjection, setCalibrationOverlay } = useStudio();

  const [methodTab, setMethodTab] = useState<MaskMethodTab>('paint');
  const [showEdgeTuning, setShowEdgeTuning] = useState(false);

  // Camera & Auto-Mask state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [fiducials, setFiducials] = useState<[Point2D, Point2D, Point2D, Point2D]>([
    { x: 0.08, y: 0.08 },
    { x: 0.92, y: 0.08 },
    { x: 0.92, y: 0.92 },
    { x: 0.08, y: 0.92 },
  ]);
  const [dragFidIdx, setDragFidIdx] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fidBoxRef = useRef<HTMLDivElement | null>(null);
  const photoUploadRef = useRef<HTMLInputElement | null>(null);

  // Manual Editor state
  const [tool, setTool] = useState<EditTool>('brush');
  const [brushSize, setBrushSize] = useState(32);
  const [dragPolyIdx, setDragPolyIdx] = useState<number | null>(null);
  const editorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    const canvas = editorCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (projection.maskData.baseMaskDataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = projection.maskData.baseMaskDataUrl;
    }
  }, [projection.maskData.baseMaskDataUrl, methodTab]);

  // Intuitive 3-way target selector ("Todo" | "Solo Fondo" | "Solo Auto")
  const activeTarget: 'all' | 'bg-only' | 'car-only' = !projection.maskAdj.enabled
    ? 'all'
    : projection.maskAdj.inverted
      ? 'car-only'
      : 'bg-only';

  const setTargetMode = (target: 'all' | 'bg-only' | 'car-only') => {
    if (target === 'all') {
      updateProjection((p) => ({ ...p, maskAdj: { ...p.maskAdj, enabled: false } }));
    } else if (target === 'bg-only') {
      updateProjection((p) => ({
        ...p,
        maskAdj: { ...p.maskAdj, enabled: true, inverted: false },
      }));
    } else {
      updateProjection((p) => ({
        ...p,
        maskAdj: { ...p.maskAdj, enabled: true, inverted: true },
      }));
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('La cámara requiere abrir la app con HTTPS (tocá Conectar / QR arriba). También podés subir una foto o usar la silueta demo.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
      }, 60);
    } catch {
      setCameraError('Sin acceso a la cámara. Podés subir una foto del auto o usar la Silueta Demo.');
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  const captureVideoToCanvas = (): HTMLCanvasElement | null => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth) return null;
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 360;
    c.getContext('2d')!.drawImage(vid, 0, 0, c.width, c.height);
    return c;
  };

  const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

  const runOneTapCameraAutoMask = async () => {
    if (!cameraActive) {
      setStatusMsg('Primero tocá "1. Encender Cámara" apuntando al auto.');
      return;
    }
    setProcessing(true);
    setStatusMsg('Iluminando marcadores 1 seg y detectando el vehículo...');
    setCalibrationOverlay('fiducial-markers');
    await sleep(1000);

    const frame = captureVideoToCanvas();
    setCalibrationOverlay('none');

    if (!frame) {
      setStatusMsg('No se pudo capturar la imagen.');
      setProcessing(false);
      return;
    }

    setCapturedPhotoUrl(frame.toDataURL('image/jpeg', 0.85));
    const warped = warpMaskWithHomography(frame, fiducials, 640, 360);
    const res = await segmentVehicleFromCanvas(warped);
    const maskUrl = res.maskCanvas.toDataURL('image/png');

    updateProjection((prev) => ({
      ...prev,
      maskAdj: { ...prev.maskAdj, enabled: true },
      maskData: {
        ...prev.maskData,
        baseMaskDataUrl: maskUrl,
        sourceMode: res.engine === 'mediapipe' ? 'mediapipe' : 'manual',
        updatedAt: Date.now(),
      },
    }));
    setStatusMsg(`¡Listo! ${res.note}`);
    setProcessing(false);
  };

  const reSegmentCapturedPhoto = async () => {
    if (!capturedPhotoUrl) return;
    setProcessing(true);
    const img = new Image();
    img.onload = async () => {
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = 640;
      srcCanvas.height = 360;
      srcCanvas.getContext('2d')!.drawImage(img, 0, 0, 640, 360);
      const warped = warpMaskWithHomography(srcCanvas, fiducials, 640, 360);
      const res = await segmentVehicleFromCanvas(warped);
      updateProjection((prev) => ({
        ...prev,
        maskAdj: { ...prev.maskAdj, enabled: true },
        maskData: {
          ...prev.maskData,
          baseMaskDataUrl: res.maskCanvas.toDataURL('image/png'),
          sourceMode: res.engine === 'mediapipe' ? 'mediapipe' : 'manual',
          updatedAt: Date.now(),
        },
      }));
      setStatusMsg(res.note);
      setProcessing(false);
    };
    img.src = capturedPhotoUrl;
  };

  const runExperimentalDiffCapture = async () => {
    if (!cameraActive) {
      setStatusMsg('Encendé primero la cámara.');
      return;
    }
    setProcessing(true);
    setStatusMsg('Capturando diferencia Luz vs Grilla...');
    setCalibrationOverlay('uniform-white');
    await sleep(750);
    const frameA = captureVideoToCanvas();
    setCalibrationOverlay('structured-grid');
    await sleep(750);
    const frameB = captureVideoToCanvas();
    setCalibrationOverlay('none');

    if (frameA && frameB) {
      const warpedA = warpMaskWithHomography(frameA, fiducials, 640, 360);
      const warpedB = warpMaskWithHomography(frameB, fiducials, 640, 360);
      const res = segmentExperimentalGridDifference(warpedA, warpedB);
      updateProjection((prev) => ({
        ...prev,
        maskAdj: { ...prev.maskAdj, enabled: true },
        maskData: {
          ...prev.maskData,
          baseMaskDataUrl: res.maskCanvas.toDataURL('image/png'),
          sourceMode: 'experimental-diff',
          updatedAt: Date.now(),
        },
      }));
      setStatusMsg(res.note);
    }
    setProcessing(false);
  };

  const handleLoadDemoCar = () => {
    const demo = generateDemoCarSilhouette(640, 360);
    updateProjection((prev) => ({
      ...prev,
      maskAdj: { ...prev.maskAdj, enabled: true, showRedGuide: true },
      maskData: {
        ...prev.maskData,
        baseMaskDataUrl: demo.toDataURL('image/png'),
        sourceMode: 'mediapipe',
        updatedAt: Date.now(),
      },
    }));
    setStatusMsg('Silueta de auto de ejemplo aplicada.');
  };

  const handleUploadPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCapturedPhotoUrl(String(reader.result));
      setStatusMsg('Foto cargada. Tocá "Detectar Auto en Foto".');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Manual Brush / Eraser / Polygon
  const getCanvasPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = editorCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
      nx: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      ny: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const commitEditorCanvas = () => {
    const canvas = editorCanvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    updateProjection((prev) => ({
      ...prev,
      maskAdj: { ...prev.maskAdj, enabled: true },
      maskData: {
        ...prev.maskData,
        baseMaskDataUrl: url,
        sourceMode: prev.maskData.sourceMode === 'none' ? 'manual' : prev.maskData.sourceMode,
        updatedAt: Date.now(),
      },
    }));
  };

  const drawStrokeSegment = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const canvas = editorCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushSize;
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#ffffff';
    }
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.restore();
  };

  const handleEditorPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPt(e);
    if (tool === 'polygon') {
      updateProjection((prev) => ({
        ...prev,
        maskAdj: { ...prev.maskAdj, enabled: true },
        maskData: {
          ...prev.maskData,
          polygon: [...prev.maskData.polygon, { x: pt.nx, y: pt.ny }],
          polygonClosed: prev.maskData.polygon.length >= 2,
          updatedAt: Date.now(),
        },
      }));
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    lastPtRef.current = { x: pt.x, y: pt.y };
    drawStrokeSegment(pt, { x: pt.x + 0.1, y: pt.y + 0.1 });
  };

  const handleEditorPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPtRef.current) return;
    const pt = getCanvasPt(e);
    drawStrokeSegment(lastPtRef.current, pt);
    lastPtRef.current = { x: pt.x, y: pt.y };
  };

  const handleEditorPointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPtRef.current = null;
    commitEditorCanvas();
  };

  const clearMaskAll = () => {
    editorCanvasRef.current?.getContext('2d')?.clearRect(0, 0, 640, 360);
    updateProjection((prev) => ({
      ...prev,
      maskAdj: { ...prev.maskAdj, enabled: false },
      maskData: {
        baseMaskDataUrl: null,
        polygon: [],
        polygonClosed: false,
        sourceMode: 'none',
        updatedAt: Date.now(),
      },
    }));
  };

  const handleFiducialMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragFidIdx === null || !fidBoxRef.current) return;
    const rect = fidBoxRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setFiducials((prev) => {
      const copy = [...prev] as [Point2D, Point2D, Point2D, Point2D];
      copy[dragFidIdx] = { x, y };
      return copy;
    });
  };

  return (
    <div className="space-y-4">
      {/* STEP 1: SUPER CLEAR 3-OPTION SELECTOR ("¿Dónde querés proyectar?") */}
      <section className="rounded-2xl border border-[#440909] bg-[#080000] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-black uppercase tracking-wider text-[#ee7777]">
            1. ¿Dónde querés que pegue la luz?
          </h2>
          <button
            type="button"
            onClick={() =>
              updateProjection((p) => ({
                ...p,
                maskAdj: { ...p.maskAdj, showRedGuide: !p.maskAdj.showRedGuide },
              }))
            }
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 ${
              projection.maskAdj.showRedGuide
                ? 'bg-[#990000] text-black border-[#ff4444]'
                : 'bg-black text-[#aa4c4c] border-[#3d0808]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Guía Roja
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setTargetMode('all')}
            className={`min-h-13 px-2 rounded-xl border text-xs font-bold flex flex-col items-center justify-center text-center ${
              activeTarget === 'all'
                ? 'bg-[#990000] text-black border-[#ff3333]'
                : 'bg-black text-[#b85050] border-[#330606]'
            }`}
          >
            <span>Sin Máscara</span>
            <span className="text-[10px] opacity-75 font-normal">Todo iluminado</span>
          </button>

          <button
            type="button"
            onClick={() => setTargetMode('bg-only')}
            className={`min-h-13 px-2 rounded-xl border text-xs font-bold flex flex-col items-center justify-center text-center ${
              activeTarget === 'bg-only'
                ? 'bg-[#990000] text-black border-[#ff3333]'
                : 'bg-black text-[#b85050] border-[#330606]'
            }`}
          >
            <span>Solo al Fondo</span>
            <span className="text-[10px] opacity-75 font-normal">Auto oscuro</span>
          </button>

          <button
            type="button"
            onClick={() => setTargetMode('car-only')}
            className={`min-h-13 px-2 rounded-xl border text-xs font-bold flex flex-col items-center justify-center text-center ${
              activeTarget === 'car-only'
                ? 'bg-[#990000] text-black border-[#ff3333]'
                : 'bg-black text-[#b85050] border-[#330606]'
            }`}
          >
            <span>Solo al Auto</span>
            <span className="text-[10px] opacity-75 font-normal">Fondo oscuro</span>
          </button>
        </div>
      </section>

      {/* STEP 2: SIMPLE METHOD SWITCHER (Pintar con el Dedo vs Auto con Cámara) */}
      <section className="rounded-2xl border border-[#440909] bg-[#080000] p-3.5 space-y-3">
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-black border border-[#330606]">
          <button
            type="button"
            onClick={() => setMethodTab('paint')}
            className={`min-h-10 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
              methodTab === 'paint' ? 'bg-[#990000] text-black' : 'text-[#b85050]'
            }`}
          >
            <Paintbrush className="w-4 h-4" />
            Pintar con el Dedo
          </button>
          <button
            type="button"
            onClick={() => setMethodTab('camera')}
            className={`min-h-10 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
              methodTab === 'camera' ? 'bg-[#990000] text-black' : 'text-[#b85050]'
            }`}
          >
            <Camera className="w-4 h-4" />
            Auto con Cámara (IA)
          </button>
        </div>

        {statusMsg && (
          <div className="rounded-xl border border-[#6e0f0f] bg-[#160202] px-3 py-2 text-xs text-[#ee7777]">
            {statusMsg}
          </div>
        )}

        {/* TAB A: PAINT WITH FINGER (Fastest, zero setup!) */}
        {methodTab === 'paint' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTool('brush')}
                  className={`min-h-10 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                    tool === 'brush'
                      ? 'bg-[#990000] text-black border-[#cc2222]'
                      : 'bg-black text-[#b85050] border-[#3d0808]'
                  }`}
                >
                  <Paintbrush className="w-3.5 h-3.5" /> Marcar Auto
                </button>
                <button
                  type="button"
                  onClick={() => setTool('eraser')}
                  className={`min-h-10 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                    tool === 'eraser'
                      ? 'bg-[#990000] text-black border-[#cc2222]'
                      : 'bg-black text-[#b85050] border-[#3d0808]'
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" /> Borrar
                </button>
                <button
                  type="button"
                  onClick={() => setTool('polygon')}
                  className={`min-h-10 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                    tool === 'polygon'
                      ? 'bg-[#990000] text-black border-[#cc2222]'
                      : 'bg-black text-[#b85050] border-[#3d0808]'
                  }`}
                >
                  <Pentagon className="w-3.5 h-3.5" /> Puntos
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleLoadDemoCar}
                  className="min-h-10 px-2.5 rounded-xl border border-[#4d0a0a] bg-black text-[11px] font-semibold text-[#cc5c5c]"
                >
                  Auto Demo
                </button>
                <button
                  type="button"
                  onClick={clearMaskAll}
                  className="min-h-10 px-2.5 rounded-xl border border-[#4d0a0a] bg-black text-xs text-[#aa4444]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {tool !== 'polygon' ? (
              <div className="flex items-center gap-3">
                <span className="text-xs text-[#aa4c4c] shrink-0">Grosor:</span>
                <input
                  type="range"
                  min={8}
                  max={85}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  className="darkroom-slider"
                />
              </div>
            ) : (
              <div className="flex items-center justify-between text-xs text-[#aa4c4c]">
                <span>Tocá para marcar esquinas del auto.</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateProjection((p) => ({
                        ...p,
                        maskAdj: { ...p.maskAdj, enabled: true },
                        maskData: { ...p.maskData, polygonClosed: true, updatedAt: Date.now() },
                      }))
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#990000] text-black font-bold flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" /> Cerrar
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateProjection((p) => ({
                        ...p,
                        maskData: { ...p.maskData, polygon: [], polygonClosed: false, updatedAt: Date.now() },
                      }))
                    }
                    className="px-2.5 py-1 rounded-lg border border-[#4d0a0a] bg-black"
                  >
                    Limpiar puntos
                  </button>
                </div>
              </div>
            )}

            {/* Drawing Pad */}
            <div
              onPointerMove={(e) => {
                if (dragPolyIdx === null || !editorCanvasRef.current) return;
                const rect = editorCanvasRef.current.getBoundingClientRect();
                const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                updateProjection((prev) => ({
                  ...prev,
                  maskData: {
                    ...prev.maskData,
                    polygon: prev.maskData.polygon.map((pt, i) => (i === dragPolyIdx ? { x: nx, y: ny } : pt)),
                    updatedAt: Date.now(),
                  },
                }));
              }}
              onPointerUp={() => setDragPolyIdx(null)}
              onPointerLeave={() => setDragPolyIdx(null)}
              className="relative w-full aspect-video rounded-xl border border-[#6e0f0f] bg-[#140202] overflow-hidden touch-none select-none"
            >
              <div
                className="absolute inset-0 pointer-events-none opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, #661111 1px, transparent 1px), linear-gradient(to bottom, #661111 1px, transparent 1px)',
                  backgroundSize: '32px 32px',
                }}
              />
              <canvas
                ref={editorCanvasRef}
                width={640}
                height={360}
                onPointerDown={handleEditorPointerDown}
                onPointerMove={handleEditorPointerMove}
                onPointerUp={handleEditorPointerUp}
                onPointerCancel={handleEditorPointerUp}
                className="relative z-10 w-full h-full block touch-none cursor-crosshair opacity-85"
              />
              {projection.maskData.polygon.length > 0 && (
                <svg className="absolute inset-0 z-20 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
                  {projection.maskData.polygonClosed ? (
                    <polygon
                      points={projection.maskData.polygon.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                      fill="rgba(255,255,255,0.45)"
                      stroke="#ff2222"
                      strokeWidth="0.9"
                    />
                  ) : (
                    <polyline
                      points={projection.maskData.polygon.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                      fill="none"
                      stroke="#ff2222"
                      strokeWidth="0.9"
                    />
                  )}
                </svg>
              )}
              {projection.maskData.polygon.map((pt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDragPolyIdx(idx);
                  }}
                  style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
                  className="absolute z-30 -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#cc0000] border-2 border-white text-[9px] font-bold text-black flex items-center justify-center touch-none"
                >
                  {idx + 1}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#883a3a]">
              Pintá la silueta del auto mirando hacia dónde proyecta el XGIMI. Arriba en el monitor ves el resultado en vivo.
            </p>
          </div>
        )}

        {/* TAB B: CAMERA AUTO-DETECT (2 Simple Steps!) */}
        {methodTab === 'camera' && (
          <div className="space-y-3">
            <p className="text-xs text-[#b85555]">
              Apoyá el celular <strong>justo encima del lente del proyector</strong> apuntando al auto y seguí estos 2 pasos:
            </p>

            {cameraError && (
              <div className="rounded-xl border border-[#8a1c1c] bg-[#1a0303] p-2.5 text-xs text-[#ff7777]">
                {cameraError}
              </div>
            )}

            <div
              ref={fidBoxRef}
              onPointerMove={handleFiducialMove}
              onPointerUp={() => setDragFidIdx(null)}
              onPointerLeave={() => setDragFidIdx(null)}
              className="relative w-full aspect-video rounded-xl bg-black border border-[#4d0a0a] overflow-hidden touch-none select-none"
            >
              {cameraActive && !capturedPhotoUrl && (
                <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              )}
              {capturedPhotoUrl && (
                <img src={capturedPhotoUrl} alt="Auto capturado" className="w-full h-full object-cover opacity-85" />
              )}
              {!cameraActive && !capturedPhotoUrl && (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-xs text-[#732f2f] p-4 text-center">
                  <Camera className="w-7 h-7 text-[#591515]" />
                  <span>Tocá &ldquo;1. Encender Cámara&rdquo; o subí una foto del auto.</span>
                </div>
              )}

              {(cameraActive || capturedPhotoUrl) && (
                <>
                  <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
                    <polygon
                      points={fiducials.map((f) => `${f.x * 100},${f.y * 100}`).join(' ')}
                      fill="rgba(153,0,0,0.12)"
                      stroke="#cc2222"
                      strokeWidth="0.9"
                      strokeDasharray="2 2"
                    />
                  </svg>
                  {fiducials.map((f, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDragFidIdx(idx);
                      }}
                      style={{ left: `${f.x * 100}%`, top: `${f.y * 100}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#990000] border-2 border-[#ff5555] text-[9px] font-mono font-bold text-black flex items-center justify-center touch-none"
                    >
                      {['TL', 'TR', 'BR', 'BL'][idx]}
                    </button>
                  ))}
                </>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={cameraActive ? stopCamera : startCamera}
                className="min-h-12 px-3 rounded-xl border border-[#5c0d0d] bg-black text-xs font-bold text-[#ee7777] flex items-center justify-center gap-1.5"
              >
                <Camera className="w-4 h-4" />
                {cameraActive ? 'Apagar Cámara' : '1. Encender Cámara'}
              </button>

              <button
                type="button"
                disabled={processing}
                onClick={capturedPhotoUrl && !cameraActive ? reSegmentCapturedPhoto : runOneTapCameraAutoMask}
                className="min-h-12 px-3 rounded-xl bg-[#990000] text-black text-xs font-black disabled:opacity-40 flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" />
                {capturedPhotoUrl && !cameraActive ? 'Detectar Auto en Foto' : '2. Auto-Detectar Auto'}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                ref={photoUploadRef}
                type="file"
                accept="image/*"
                onChange={handleUploadPhoto}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => photoUploadRef.current?.click()}
                className="flex-1 min-h-10 px-3 rounded-xl border border-[#3d0808] bg-black text-xs text-[#b85050] flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" /> Subir Foto
              </button>
              {capturedPhotoUrl && (
                <button
                  type="button"
                  onClick={reSegmentCapturedPhoto}
                  className="flex-1 min-h-10 px-3 rounded-xl border border-[#3d0808] bg-black text-xs text-[#b85050] flex items-center justify-center gap-1.5"
                >
                  <Wand2 className="w-3.5 h-3.5" /> Recalcular 4 Esquinas
                </button>
              )}
              <button
                type="button"
                disabled={processing || !cameraActive}
                onClick={runExperimentalDiffCapture}
                className="flex-1 min-h-10 px-3 rounded-xl border border-[#3d0808] bg-black text-xs text-[#b85050] disabled:opacity-35 flex items-center justify-center gap-1.5"
              >
                <FlaskConical className="w-3.5 h-3.5" /> Modo Grilla
              </button>
            </div>
          </div>
        )}
      </section>

      {/* STEP 3: COLLAPSIBLE EDGE & POSITION FINE-TUNING */}
      <section className="rounded-2xl border border-[#380707] bg-[#060000] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowEdgeTuning((v) => !v)}
          className="w-full min-h-12 px-4 flex items-center justify-between text-xs font-bold text-[#b85050]"
        >
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#cc2222]" />
            Ajustar Bordes Suaves y Posición (Paralaje)
          </span>
          {showEdgeTuning ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showEdgeTuning && (
          <div className="p-3.5 pt-1 space-y-3 border-t border-[#2b0505]">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() =>
                  updateProjection((p) => ({
                    ...p,
                    maskAdj: { ...p.maskAdj, offsetX: 0, offsetY: 0, expandPx: 0, featherPx: 8 },
                  }))
                }
                className="text-[11px] text-[#aa4c4c] flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Centrar valores
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-0.5">
                <div className="flex justify-between text-xs">
                  <span>Borde Suave (Feather)</span>
                  <span className="font-mono">{projection.maskAdj.featherPx} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={projection.maskAdj.featherPx}
                  onChange={(e) =>
                    updateProjection((p) => ({
                      ...p,
                      maskAdj: { ...p.maskAdj, featherPx: Number(e.target.value) },
                    }))
                  }
                  className="darkroom-slider"
                />
              </div>

              <div className="space-y-0.5">
                <div className="flex justify-between text-xs">
                  <span>Agrandar / Achicar</span>
                  <span className="font-mono">{projection.maskAdj.expandPx} px</span>
                </div>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={projection.maskAdj.expandPx}
                  onChange={(e) =>
                    updateProjection((p) => ({
                      ...p,
                      maskAdj: { ...p.maskAdj, expandPx: Number(e.target.value) },
                    }))
                  }
                  className="darkroom-slider"
                />
              </div>

              <div className="space-y-0.5">
                <div className="flex justify-between text-xs">
                  <span>Mover Izquierda / Derecha</span>
                  <span className="font-mono">{projection.maskAdj.offsetX}</span>
                </div>
                <input
                  type="range"
                  min={-150}
                  max={150}
                  value={projection.maskAdj.offsetX}
                  onChange={(e) =>
                    updateProjection((p) => ({
                      ...p,
                      maskAdj: { ...p.maskAdj, offsetX: Number(e.target.value) },
                    }))
                  }
                  className="darkroom-slider"
                />
              </div>

              <div className="space-y-0.5">
                <div className="flex justify-between text-xs">
                  <span>Mover Arriba / Abajo</span>
                  <span className="font-mono">{projection.maskAdj.offsetY}</span>
                </div>
                <input
                  type="range"
                  min={-150}
                  max={150}
                  value={projection.maskAdj.offsetY}
                  onChange={(e) =>
                    updateProjection((p) => ({
                      ...p,
                      maskAdj: { ...p.maskAdj, offsetY: Number(e.target.value) },
                    }))
                  }
                  className="darkroom-slider"
                />
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
