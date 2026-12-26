import React, { useRef, useState } from 'react';
import {
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Film,
  Grid3X3,
  Image as ImageIcon,
  Layers,
  RotateCcw,
  ScanLine,
  Settings2,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Wind,
  Zap,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import type {
  GoboTemplate,
  HdriStyle,
  LightBarConfig,
  Point2D,
  ProjectionMode,
  SweepDirection,
  VaporwavePalette,
} from '../types/studio';

const MODE_OPTIONS: { id: ProjectionMode; label: string; icon: React.ReactNode }[] = [
  { id: 'multi-bar', label: 'Barra de Luz', icon: <Sliders className="w-4 h-4" /> },
  { id: 'hdri-strips', label: 'Tiras HDRI', icon: <Sparkles className="w-4 h-4" /> },
  { id: 'vaporwave', label: 'Vaporwave', icon: <Grid3X3 className="w-4 h-4" /> },
  { id: 'lidar', label: 'Láser LiDAR', icon: <ScanLine className="w-4 h-4" /> },
  { id: 'gobo', label: 'Sombras', icon: <Sun className="w-4 h-4" /> },
  { id: 'wind-tunnel', label: 'Viento', icon: <Wind className="w-4 h-4" /> },
  { id: 'virtual-city', label: 'Ciudad', icon: <Layers className="w-4 h-4" /> },
  { id: 'custom-media', label: 'Tu Imagen', icon: <Film className="w-4 h-4" /> },
];

const QUICK_SWATCHES: {
  id: string;
  label: string;
  preview: string;
  applyToBar: Partial<LightBarConfig>;
  primaryHex: string;
  secondaryHex: string;
}[] = [
  {
    id: 'pure-white',
    label: 'Blanco',
    preview: '#ffffff',
    applyToBar: { colorMode: 'white' },
    primaryHex: '#ffffff',
    secondaryHex: '#99bbff',
  },
  {
    id: 'warm-3200',
    label: 'Cálido',
    preview: '#ffb267',
    applyToBar: { colorMode: 'kelvin', kelvin: 3200 },
    primaryHex: '#ffb267',
    secondaryHex: '#ff5522',
  },
  {
    id: 'day-5600',
    label: 'Neutro',
    preview: '#fff5ea',
    applyToBar: { colorMode: 'kelvin', kelvin: 5600 },
    primaryHex: '#fff5ea',
    secondaryHex: '#cbd5e1',
  },
  {
    id: 'cool-6800',
    label: 'Frío',
    preview: '#bae6fd',
    applyToBar: { colorMode: 'kelvin', kelvin: 6800 },
    primaryHex: '#7dd3fc',
    secondaryHex: '#38bdf8',
  },
  {
    id: 'cyan-neon',
    label: 'Cian',
    preview: '#00f0ff',
    applyToBar: { colorMode: 'rgb', colorA: '#00f0ff' },
    primaryHex: '#00f0ff',
    secondaryHex: '#0066ff',
  },
  {
    id: 'cyber-split',
    label: 'Bicolor',
    preview: 'linear-gradient(135deg, #00f0ff, #ff00aa)',
    applyToBar: { colorMode: 'split-tone', colorA: '#00f0ff', colorB: '#ff00aa' },
    primaryHex: '#00f0ff',
    secondaryHex: '#ff00aa',
  },
];

export const ProjectionEngineModule: React.FC = () => {
  const {
    projection,
    updateProjection,
    presets,
    activePresetId,
    applyPreset,
    saveCurrentAsPreset,
    deletePreset,
  } = useStudio();

  const [showProOptions, setShowProOptions] = useState(false);
  const [showSaveBox, setShowSaveBox] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [selectedBarIdx, setSelectedBarIdx] = useState(0);
  const [draggingCorner, setDraggingCorner] = useState<'tl' | 'tr' | 'br' | 'bl' | null>(null);
  const cornerPadRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeBar = projection.bars[selectedBarIdx] ?? projection.bars[0];

  const updateBar = (idx: number, patch: Partial<LightBarConfig>) => {
    updateProjection((prev) => ({
      ...prev,
      bars: prev.bars.map((b, i) => (i === idx ? { ...b, ...patch } : b)),
    }));
  };

  const handleQuickColor = (sw: (typeof QUICK_SWATCHES)[number]) => {
    updateProjection((prev) => ({
      ...prev,
      bars: prev.bars.map((b, idx) => (idx === selectedBarIdx ? { ...b, ...sw.applyToBar } : b)),
      pattern: {
        ...prev.pattern,
        primaryColor: sw.primaryHex,
        secondaryColor: sw.secondaryHex,
      },
    }));
  };

  const handleCornerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingCorner || !cornerPadRef.current) return;
    const rect = cornerPadRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    updateProjection((prev) => ({
      ...prev,
      cornerPin: {
        ...prev.cornerPin,
        enabled: true,
        [draggingCorner]: { x: Number(x.toFixed(3)), y: Number(y.toFixed(3)) } as Point2D,
      },
    }));
  };

  const resetCornerPin = () => {
    updateProjection((prev) => ({
      ...prev,
      cornerPin: {
        enabled: false,
        tl: { x: 0, y: 0 },
        tr: { x: 1, y: 0 },
        br: { x: 1, y: 1 },
        bl: { x: 0, y: 1 },
      },
    }));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo = file.type.startsWith('video/');

    const applyMedia = (url: string) => {
      updateProjection((prev) => ({
        ...prev,
        mode: 'custom-media',
        calibrationOverlay: 'none',
        blackout: false,
        customMedia: {
          ...prev.customMedia,
          type: isVideo ? 'video' : 'image',
          url,
          name: file.name,
          playing: true,
          loop: true,
        },
      }));
    };

    if (!isVideo && file.size <= 8 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => applyMedia(String(reader.result));
      reader.readAsDataURL(file);
    } else {
      applyMedia(URL.createObjectURL(file));
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* STEP 1: 1-TAP VISUAL PRESETS ("Looks Rápidos") */}
      <section className="rounded-2xl border border-[#440909] bg-[#080000] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-black uppercase tracking-wider text-[#ee7777]">
            1. Looks Listos para Usar
          </h2>
          <button
            type="button"
            onClick={() => setShowSaveBox((v) => !v)}
            className="text-xs font-bold text-[#cc4444] flex items-center gap-1 px-2 py-1 rounded-lg bg-[#160202] border border-[#4d0a0a]"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            Guardar actual
          </button>
        </div>

        {showSaveBox && (
          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Nombre de tu look..."
              className="flex-1 min-h-10 px-3 rounded-xl bg-black border border-[#5a0d0d] text-xs text-[#ee7777]"
            />
            <button
              type="button"
              onClick={() => {
                saveCurrentAsPreset(presetName);
                setPresetName('');
                setShowSaveBox(false);
              }}
              className="min-h-10 px-4 rounded-xl bg-[#990000] text-black text-xs font-black"
            >
              OK
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {presets.map((pr) => {
            const isSelected = activePresetId === pr.id;
            return (
              <div
                key={pr.id}
                className={`relative rounded-xl border transition-all ${
                  isSelected
                    ? 'border-[#ff3333] bg-[#240303]'
                    : 'border-[#330606] bg-black hover:border-[#660e0e]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => applyPreset(pr)}
                  className="w-full text-left p-2.5 min-h-14 flex flex-col justify-between"
                >
                  <div className="text-xs font-bold text-[#f07575] leading-snug pr-4">
                    {pr.name}
                  </div>
                  <div className="text-[10px] text-[#883a3a] mt-1 line-clamp-1">
                    {pr.sweep.durationSec}s · {pr.masterBrightnessPct}% brillo
                  </div>
                </button>
                {!pr.builtIn && (
                  <button
                    type="button"
                    onClick={() => deletePreset(pr.id)}
                    className="absolute top-1.5 right-1.5 p-1 text-[#7a3333] hover:text-[#ff4444]"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* STEP 2: SIMPLE ESSENTIAL CONTROLS */}
      <section className="rounded-2xl border border-[#440909] bg-[#080000] p-3.5 space-y-4">
        <h2 className="text-xs font-black uppercase tracking-wider text-[#ee7777]">
          2. Efecto y Ajustes Básicos
        </h2>

        {/* Effect Pills */}
        <div className="grid grid-cols-4 gap-1.5">
          {MODE_OPTIONS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() =>
                updateProjection((prev) => ({
                  ...prev,
                  mode: m.id,
                  calibrationOverlay: 'none',
                }))
              }
              className={`min-h-11 px-1.5 py-1.5 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-colors ${
                projection.mode === m.id
                  ? 'bg-[#990000] text-black border-[#cc2222]'
                  : 'bg-black text-[#b85050] border-[#330606]'
              }`}
            >
              {m.icon}
              <span className="truncate max-w-full">{m.label}</span>
            </button>
          ))}
        </div>

        {/* Custom Media Quick Uploader (only when Tu Imagen is selected) */}
        {projection.mode === 'custom-media' && (
          <div className="rounded-xl border border-[#520b0b] bg-black p-3 space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/webp,image/jpeg,video/mp4,video/webm"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-12 rounded-xl bg-[#990000] text-black text-xs font-black flex items-center justify-center gap-2"
            >
              <Upload className="w-4 h-4" />
              {projection.customMedia.type === 'none'
                ? 'Elegir PNG o Video del Celular'
                : 'Cambiar Imagen / Video'}
            </button>
            {projection.customMedia.type !== 'none' && (
              <div className="flex items-center justify-between text-xs text-[#cc5c5c]">
                <span className="flex items-center gap-1.5 truncate">
                  <ImageIcon className="w-4 h-4 shrink-0" />
                  {projection.customMedia.name}
                </span>
                <span className="font-mono">{projection.customMedia.scale.toFixed(1)}x</span>
              </div>
            )}
          </div>
        )}

        {/* Essential Slider 1: BRIGHTNESS */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="font-bold text-[#e07070]">Brillo de Luz</span>
            <span className="font-mono font-black text-[#ff4444]">{projection.masterBrightnessPct}%</span>
          </div>
          <input
            type="range"
            min={5}
            max={100}
            value={projection.masterBrightnessPct}
            onChange={(e) =>
              updateProjection((p) => ({ ...p, masterBrightnessPct: Number(e.target.value) }))
            }
            className="darkroom-slider"
          />
        </div>

        {/* Essential Slider 2: DURATION / SPEED */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="font-bold text-[#e07070]">
              {projection.mode === 'multi-bar' ? 'Duración de la Pasada' : 'Tiempo de Toma / Velocidad'}
            </span>
            <span className="font-mono font-black text-[#ff4444]">
              {projection.sweep.durationSec} seg
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {[4, 6, 8, 12, 16].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() =>
                  updateProjection((p) => ({
                    ...p,
                    sweep: { ...p.sweep, durationSec: sec },
                  }))
                }
                className={`min-h-10 rounded-xl border text-xs font-mono font-bold ${
                  projection.sweep.durationSec === sec
                    ? 'bg-[#990000] text-black border-[#cc2222]'
                    : 'bg-black text-[#b85050] border-[#330606]'
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
          {projection.mode !== 'multi-bar' && projection.mode !== 'custom-media' && (
            <div className="pt-1 space-y-1">
              <div className="flex justify-between text-[11px] text-[#9e4646]">
                <span>Velocidad de animación</span>
                <span className="font-mono">{projection.pattern.speed.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={projection.pattern.speed}
                onChange={(e) =>
                  updateProjection((p) => ({
                    ...p,
                    pattern: { ...p.pattern, speed: parseFloat(e.target.value) },
                  }))
                }
                className="darkroom-slider"
              />
            </div>
          )}
        </div>

        {/* Essential Slider 3: THICKNESS / SCALE */}
        <div className="space-y-1">
          {projection.mode === 'multi-bar' ? (
            <>
              <div className="flex justify-between text-xs">
                <span className="font-bold text-[#e07070]">Ancho de la Barra</span>
                <span className="font-mono text-[#ff6666]">
                  {activeBar.thicknessPct < 1 ? 'Láser Fino' : `${Math.round(activeBar.thicknessPct)}%`}
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={45}
                step={0.2}
                value={activeBar.thicknessPct}
                onChange={(e) => updateBar(selectedBarIdx, { thicknessPct: parseFloat(e.target.value) })}
                className="darkroom-slider"
              />
            </>
          ) : projection.mode === 'custom-media' ? (
            <>
              <div className="flex justify-between text-xs">
                <span className="font-bold text-[#e07070]">Tamaño de Imagen</span>
                <span className="font-mono text-[#ff6666]">{projection.customMedia.scale.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={3.0}
                step={0.05}
                value={projection.customMedia.scale}
                onChange={(e) =>
                  updateProjection((p) => ({
                    ...p,
                    customMedia: { ...p.customMedia, scale: parseFloat(e.target.value) },
                  }))
                }
                className="darkroom-slider"
              />
            </>
          ) : (
            <>
              <div className="flex justify-between text-xs">
                <span className="font-bold text-[#e07070]">
                  {projection.mode === 'gobo' ? 'Desenfoque de Sombra' : 'Tamaño del Patrón'}
                </span>
                <span className="font-mono text-[#ff6666]">
                  {projection.mode === 'gobo'
                    ? `${projection.pattern.goboBlurPx}px`
                    : `${projection.pattern.scale.toFixed(1)}x`}
                </span>
              </div>
              {projection.mode === 'gobo' ? (
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={projection.pattern.goboBlurPx}
                  onChange={(e) =>
                    updateProjection((p) => ({
                      ...p,
                      pattern: { ...p.pattern, goboBlurPx: Number(e.target.value) },
                    }))
                  }
                  className="darkroom-slider"
                />
              ) : (
                <input
                  type="range"
                  min={0.4}
                  max={2.4}
                  step={0.1}
                  value={projection.pattern.scale}
                  onChange={(e) =>
                    updateProjection((p) => ({
                      ...p,
                      pattern: { ...p.pattern, scale: parseFloat(e.target.value) },
                    }))
                  }
                  className="darkroom-slider"
                />
              )}
            </>
          )}
        </div>

        {/* Mode Quick Variant Sub-Pills (Simple 1-row choice for Gobo / HDRI / Vaporwave) */}
        {projection.mode === 'gobo' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {(
              [
                ['venetian', 'Persianas'],
                ['industrial-grate', 'Reja'],
                ['foliage', 'Ramas/Hojas'],
                ['windows', 'Ventanal'],
              ] as [GoboTemplate, string][]
            ).map(([tpl, label]) => (
              <button
                key={tpl}
                type="button"
                onClick={() =>
                  updateProjection((p) => ({ ...p, pattern: { ...p.pattern, goboTemplate: tpl } }))
                }
                className={`min-h-9 rounded-lg border text-xs font-bold ${
                  projection.pattern.goboTemplate === tpl
                    ? 'bg-[#990000] text-black border-[#cc2222]'
                    : 'bg-black text-[#b85050] border-[#330606]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {projection.mode === 'hdri-strips' && (
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['parabolic-softbox', 'Softbox 3D'],
                ['tunnel-tubes', 'Tubos Túnel'],
                ['industrial-skylight', 'Claraboyas'],
              ] as [HdriStyle, string][]
            ).map(([st, label]) => (
              <button
                key={st}
                type="button"
                onClick={() =>
                  updateProjection((p) => ({ ...p, pattern: { ...p.pattern, hdriStyle: st } }))
                }
                className={`min-h-9 rounded-lg border text-xs font-bold ${
                  projection.pattern.hdriStyle === st
                    ? 'bg-[#990000] text-black border-[#cc2222]'
                    : 'bg-black text-[#b85050] border-[#330606]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {projection.mode === 'vaporwave' && (
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['cyan-magenta', 'Cian/Rosa'],
                ['orange-violet', 'Sunset'],
                ['minimal-white', 'Blanco'],
              ] as [VaporwavePalette, string][]
            ).map(([pal, label]) => (
              <button
                key={pal}
                type="button"
                onClick={() =>
                  updateProjection((p) => ({
                    ...p,
                    pattern: { ...p.pattern, vaporwavePalette: pal },
                  }))
                }
                className={`min-h-9 rounded-lg border text-xs font-bold ${
                  projection.pattern.vaporwavePalette === pal
                    ? 'bg-[#990000] text-black border-[#cc2222]'
                    : 'bg-black text-[#b85050] border-[#330606]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Essential 4: 1-Tap Color Swatches */}
        {projection.mode !== 'custom-media' && projection.mode !== 'vaporwave' && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#e07070]">Color de la Luz</span>
              <label className="flex items-center gap-1.5 text-[11px] text-[#aa4c4c] cursor-pointer">
                <span>Color libre</span>
                <input
                  type="color"
                  value={projection.mode === 'multi-bar' ? activeBar.colorA : projection.pattern.primaryColor}
                  onChange={(e) => {
                    const hex = e.target.value;
                    if (projection.mode === 'multi-bar') {
                      updateBar(selectedBarIdx, { colorMode: 'rgb', colorA: hex });
                    } else {
                      updateProjection((p) => ({
                        ...p,
                        pattern: { ...p.pattern, primaryColor: hex },
                      }));
                    }
                  }}
                  className="w-6 h-6 rounded bg-black border border-[#5a0d0d]"
                />
              </label>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {QUICK_SWATCHES.map((sw) => (
                <button
                  key={sw.id}
                  type="button"
                  onClick={() => handleQuickColor(sw)}
                  className="min-h-11 rounded-xl border border-[#3d0808] bg-black p-1.5 flex flex-col items-center justify-center gap-1 active:scale-95"
                >
                  <span
                    className="w-4 h-4 rounded-full border border-white/25"
                    style={{ background: sw.preview }}
                  />
                  <span className="text-[10px] font-semibold text-[#c95c5c]">{sw.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* STEP 3: COLLAPSIBLE PRO OPTIONS (Hidden by default so UI stays super clean!) */}
      <section className="rounded-2xl border border-[#380707] bg-[#060000] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowProOptions((v) => !v)}
          className="w-full min-h-12 px-4 flex items-center justify-between text-xs font-bold text-[#b85050]"
        >
          <span className="flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-[#cc2222]" />
            Opciones Avanzadas (Dirección, Multibarra, Perspectiva 4 Esquinas, Estrobo)
          </span>
          {showProOptions ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showProOptions && (
          <div className="p-3.5 pt-1 space-y-4 border-t border-[#2b0505]">
            {/* Sweep Direction & Rotation (for Multi-Bar) */}
            {projection.mode === 'multi-bar' && (
              <div className="rounded-xl border border-[#330606] bg-black p-3 space-y-3">
                <div className="text-xs font-bold text-[#de6060]">Dirección y Barras Extra</div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {(
                    [
                      ['ltr', 'Izq → Der'],
                      ['rtl', 'Der → Izq'],
                      ['ttb', 'Arriba → Abajo'],
                      ['btt', 'Abajo → Arriba'],
                      ['ping-pong', 'Ida y Vuelta'],
                    ] as [SweepDirection, string][]
                  ).map(([dir, lbl]) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() =>
                        updateProjection((p) => ({ ...p, sweep: { ...p.sweep, direction: dir } }))
                      }
                      className={`min-h-9 px-2 rounded-lg border text-[11px] font-bold ${
                        projection.sweep.direction === dir
                          ? 'bg-[#990000] text-black border-[#cc2222]'
                          : 'bg-[#0a0000] text-[#aa4c4c] border-[#330606]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {/* Bar selector 1 / 2 / 3 */}
                <div className="flex items-center gap-2">
                  {projection.bars.map((bar, idx) => (
                    <button
                      key={bar.id}
                      type="button"
                      onClick={() => setSelectedBarIdx(idx)}
                      className={`flex-1 min-h-9 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 ${
                        selectedBarIdx === idx
                          ? 'bg-[#990000] text-black border-[#cc2222]'
                          : 'bg-[#0a0000] text-[#aa4c4c] border-[#330606]'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          bar.enabled ? (selectedBarIdx === idx ? 'bg-black' : 'bg-[#ff3333]') : 'bg-[#3d0808]'
                        }`}
                      />
                      Barra {idx + 1}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => updateBar(selectedBarIdx, { enabled: !activeBar.enabled })}
                    className="min-h-9 px-3 rounded-lg border border-[#5a0d0d] text-xs font-bold text-[#ff6666]"
                  >
                    {activeBar.enabled ? 'Apagar' : 'Encender'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span>Suavizado (Feather)</span>
                      <span className="font-mono">{activeBar.featherPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={activeBar.featherPct}
                      onChange={(e) => updateBar(selectedBarIdx, { featherPct: Number(e.target.value) })}
                      className="darkroom-slider"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span>Ángulo de Barra</span>
                      <span className="font-mono">{activeBar.rotationDeg}°</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={180}
                      value={activeBar.rotationDeg}
                      onChange={(e) => updateBar(selectedBarIdx, { rotationDeg: Number(e.target.value) })}
                      className="darkroom-slider"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 4-Corner Pinning Perspective Pad */}
            <div className="rounded-xl border border-[#330606] bg-black p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#de6060]">
                  Ajustar Perspectiva (4 Esquinas)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateProjection((p) => ({
                        ...p,
                        cornerPin: { ...p.cornerPin, enabled: !p.cornerPin.enabled },
                      }))
                    }
                    className={`min-h-8 px-2.5 rounded-lg text-[11px] font-bold border ${
                      projection.cornerPin.enabled
                        ? 'bg-[#990000] text-black border-[#cc2222]'
                        : 'bg-[#0a0000] text-[#8a3b3b] border-[#3d0808]'
                    }`}
                  >
                    {projection.cornerPin.enabled ? 'Activo' : 'Inactivo'}
                  </button>
                  <button
                    type="button"
                    onClick={resetCornerPin}
                    className="min-h-8 px-2 rounded-lg border border-[#3d0808] text-[#b84c4c]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div
                ref={cornerPadRef}
                onPointerMove={handleCornerPointerMove}
                onPointerUp={() => setDraggingCorner(null)}
                onPointerLeave={() => setDraggingCorner(null)}
                className="relative w-full aspect-video max-h-44 mx-auto rounded-lg bg-[#080000] border border-[#4d0a0a] touch-none select-none overflow-hidden"
              >
                <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
                  <polygon
                    points={`${projection.cornerPin.tl.x * 100},${projection.cornerPin.tl.y * 100} ${projection.cornerPin.tr.x * 100},${projection.cornerPin.tr.y * 100} ${projection.cornerPin.br.x * 100},${projection.cornerPin.br.y * 100} ${projection.cornerPin.bl.x * 100},${projection.cornerPin.bl.y * 100}`}
                    fill="rgba(153,0,0,0.18)"
                    stroke="#cc2222"
                    strokeWidth="1.2"
                  />
                </svg>
                {(['tl', 'tr', 'br', 'bl'] as const).map((corner) => {
                  const pt = projection.cornerPin[corner];
                  return (
                    <button
                      key={corner}
                      type="button"
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDraggingCorner(corner);
                      }}
                      style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#990000] border-2 border-[#ff4444] text-[9px] font-mono font-bold text-black flex items-center justify-center touch-none"
                    >
                      {corner.toUpperCase()}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Strobe + LED Tint + 4K Resolution */}
            <div className="rounded-xl border border-[#330606] bg-black p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#de6060] flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-[#cc2222]" />
                  Efecto Estrobo (Parpadeo)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateProjection((p) => ({
                      ...p,
                      strobe: { ...p.strobe, enabled: !p.strobe.enabled },
                    }))
                  }
                  className={`min-h-8 px-3 rounded-lg text-xs font-bold border ${
                    projection.strobe.enabled
                      ? 'bg-[#990000] text-black border-[#cc2222]'
                      : 'bg-[#0a0000] text-[#8a3b3b] border-[#3d0808]'
                  }`}
                >
                  {projection.strobe.enabled ? 'ON' : 'OFF'}
                </button>
              </div>
              {projection.strobe.enabled && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span>Velocidad Estrobo</span>
                    <span className="font-mono">{projection.strobe.frequencyHz} Hz</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={25}
                    step={0.5}
                    value={projection.strobe.frequencyHz}
                    onChange={(e) =>
                      updateProjection((p) => ({
                        ...p,
                        strobe: { ...p.strobe, frequencyHz: parseFloat(e.target.value) },
                      }))
                    }
                    className="darkroom-slider"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#220404]">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span>Corrección Tinte LED (Verde ↔ Magenta)</span>
                    <span className="font-mono">{projection.globalTint}</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={projection.globalTint}
                    onChange={(e) =>
                      updateProjection((p) => ({ ...p, globalTint: Number(e.target.value) }))
                    }
                    className="darkroom-slider"
                  />
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-2">
                  <span className="text-[11px] text-[#9e4646]">Calidad:</span>
                  <select
                    value={projection.resolution}
                    onChange={(e) =>
                      updateProjection((p) => ({
                        ...p,
                        resolution: e.target.value as 'auto' | '1080p' | '4k',
                      }))
                    }
                    className="min-h-9 px-2.5 rounded-lg bg-[#0d0101] border border-[#4d0a0a] text-xs font-mono text-[#e06666]"
                  >
                    <option value="auto">Automática</option>
                    <option value="1080p">Full HD 1080p</option>
                    <option value="4k">4K Nativo (XGIMI)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
