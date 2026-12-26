import React, { useState } from 'react';
import {
  AlertTriangle,
  Aperture,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Circle,
  Crosshair,
  Info,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import type { AmbientLight, CarFinish } from '../types/studio';

export const SetGuideModule: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    setInputs,
    setSetInputs,
    setOutput,
    applyCalculatorToEngine,
    checklist,
    toggleChecklistItem,
    resetChecklist,
    toggleFocusGrid,
    projection,
  } = useStudio();

  const [showMoreDimensions, setShowMoreDimensions] = useState(false);
  const [appliedToast, setAppliedToast] = useState(false);

  const view: 'recipe' | 'checklist' = activeTab === 'checklist' ? 'checklist' : 'recipe';

  const handleApplyRecipe = () => {
    applyCalculatorToEngine();
    setAppliedToast(true);
    window.setTimeout(() => {
      setAppliedToast(false);
      setActiveTab('engine');
    }, 650);
  };

  const finishes: { value: CarFinish; label: string }[] = [
    { value: 'dark-matte', label: 'Oscuro Mate' },
    { value: 'dark-gloss', label: 'Oscuro Brillo' },
    { value: 'silver-gray', label: 'Gris / Plata' },
    { value: 'white-light', label: 'Blanco / Claro' },
  ];

  const ambients: { value: AmbientLight; label: string }[] = [
    { value: 'total-dark', label: 'Oscuro Total' },
    { value: 'urban-residual', label: 'Calle / Noche' },
    { value: 'garage', label: 'Garaje' },
  ];

  const completedCount = checklist.filter((i) => i.checked).length;
  const pct = Math.round((completedCount / Math.max(1, checklist.length)) * 100);

  return (
    <div className="space-y-4">
      {/* Simple 2-Pill Sub-Switcher: Receta Sony A7 III | Checklist */}
      <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#0a0000] border border-[#3d0808]">
        <button
          type="button"
          onClick={() => setActiveTab('calculator')}
          className={`min-h-11 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 ${
            view === 'recipe' ? 'bg-[#990000] text-black' : 'text-[#b85050]'
          }`}
        >
          <Aperture className="w-4 h-4" />
          Receta Sony A7 III
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('checklist')}
          className={`min-h-11 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 ${
            view === 'checklist' ? 'bg-[#990000] text-black' : 'text-[#b85050]'
          }`}
        >
          <CheckSquare className="w-4 h-4" />
          Checklist ({completedCount}/{checklist.length})
        </button>
      </div>

      {/* SUB-VIEW 1: SIMPLE SONY A7 III & XGIMI CALCULATOR */}
      {view === 'recipe' && (
        <div className="space-y-4">
          {/* HERO RECIPE RESULT CARD AT TOP */}
          <section className="rounded-2xl border border-[#7a1111] bg-[#120101] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black uppercase tracking-wider text-[#ff6666]">
                Ajustes Recomendados para tu Foto
              </span>
              <span className="font-mono text-[11px] text-[#b85050]">WB 5500K · RAW</span>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl bg-black border border-[#4d0a0a] p-2.5">
                <div className="text-[10px] text-[#883a3a] uppercase">Tiempo</div>
                <div className="text-xl font-mono font-black text-[#ff4444]">{setOutput.shutterSeconds}&quot;</div>
              </div>
              <div className="rounded-xl bg-black border border-[#4d0a0a] p-2.5">
                <div className="text-[10px] text-[#883a3a] uppercase">Diafragma</div>
                <div className="text-xl font-mono font-black text-[#ff4444]">{setOutput.aperture}</div>
              </div>
              <div className="rounded-xl bg-black border border-[#4d0a0a] p-2.5">
                <div className="text-[10px] text-[#883a3a] uppercase">ISO</div>
                <div className="text-xl font-mono font-black text-[#ff4444]">{setOutput.iso}</div>
              </div>
              <div className="rounded-xl bg-black border border-[#4d0a0a] p-2.5">
                <div className="text-[10px] text-[#883a3a] uppercase">Luz XGIMI</div>
                <div className="text-xl font-mono font-black text-[#ff4444]">
                  {setOutput.recommendedBrightnessPct}%
                </div>
              </div>
            </div>

            <div className="text-center text-[11px] text-[#aa4c4c] font-mono">
              A {setInputs.projectorDistanceM.toFixed(1)}m el proyector ilumina{' '}
              <strong className="text-[#ff6666]">{setOutput.projectedWidthM}m de ancho</strong> ×{' '}
              {setOutput.projectedHeightM}m de alto.
            </div>

            <button
              type="button"
              onClick={handleApplyRecipe}
              className="w-full min-h-12 rounded-xl bg-[#990000] text-black text-xs font-black flex items-center justify-center gap-2 active:scale-[0.99]"
            >
              <Sparkles className="w-4 h-4" />
              {appliedToast
                ? '¡Listo! Volviendo a Luces...'
                : `Usar ${setOutput.shutterSeconds}s y ${setOutput.recommendedBrightnessPct}% de Brillo`}
            </button>
          </section>

          {/* 3 SIMPLE QUESTIONS */}
          <section className="rounded-2xl border border-[#440909] bg-[#080000] p-3.5 space-y-4">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-bold text-[#e07070]">1. Distancia del Proyector al Auto</span>
                <span className="font-mono font-black text-[#ff4444]">
                  {setInputs.projectorDistanceM.toFixed(1)} metros
                </span>
              </div>
              <input
                type="range"
                min={1.5}
                max={10}
                step={0.1}
                value={setInputs.projectorDistanceM}
                onChange={(e) =>
                  setSetInputs((p) => ({ ...p, projectorDistanceM: parseFloat(e.target.value) }))
                }
                className="darkroom-slider"
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#e07070] block">2. Color / Pintura del Auto</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {finishes.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setSetInputs((p) => ({ ...p, carFinish: f.value }))}
                    className={`min-h-10 rounded-xl border text-xs font-bold ${
                      setInputs.carFinish === f.value
                        ? 'bg-[#990000] text-black border-[#cc2222]'
                        : 'bg-black text-[#b85050] border-[#330606]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#e07070] block">3. Luz Ambiente del Lugar</span>
              <div className="grid grid-cols-3 gap-1.5">
                {ambients.map((a) => (
                  <button
                    key={a.value}
                    type="button"
                    onClick={() => setSetInputs((p) => ({ ...p, ambientLight: a.value }))}
                    className={`min-h-10 rounded-xl border text-xs font-bold ${
                      setInputs.ambientLight === a.value
                        ? 'bg-[#990000] text-black border-[#cc2222]'
                        : 'bg-black text-[#b85050] border-[#330606]'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Collapsible Extra Set Measurements */}
            <div className="pt-1 border-t border-[#2b0505]">
              <button
                type="button"
                onClick={() => setShowMoreDimensions((v) => !v)}
                className="w-full py-1.5 flex items-center justify-between text-xs font-bold text-[#9e4646]"
              >
                <span>Ajustar alturas y lente ({setInputs.focalLengthMm}mm)</span>
                {showMoreDimensions ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showMoreDimensions && (
                <div className="pt-3 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span>Altura Proyector</span>
                        <span className="font-mono">{setInputs.projectorHeightM.toFixed(2)}m</span>
                      </div>
                      <input
                        type="range"
                        min={0.4}
                        max={3.0}
                        step={0.05}
                        value={setInputs.projectorHeightM}
                        onChange={(e) =>
                          setSetInputs((p) => ({ ...p, projectorHeightM: parseFloat(e.target.value) }))
                        }
                        className="darkroom-slider"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span>Altura Cámara</span>
                        <span className="font-mono">{setInputs.cameraHeightM.toFixed(2)}m</span>
                      </div>
                      <input
                        type="range"
                        min={0.25}
                        max={2.2}
                        step={0.05}
                        value={setInputs.cameraHeightM}
                        onChange={(e) =>
                          setSetInputs((p) => ({ ...p, cameraHeightM: parseFloat(e.target.value) }))
                        }
                        className="darkroom-slider"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {([24, 35, 50, 85] as const).map((mm) => (
                      <button
                        key={mm}
                        type="button"
                        onClick={() => setSetInputs((p) => ({ ...p, focalLengthMm: mm }))}
                        className={`min-h-9 rounded-lg border text-xs font-mono font-bold ${
                          setInputs.focalLengthMm === mm
                            ? 'bg-[#990000] text-black border-[#cc2222]'
                            : 'bg-black text-[#b85050] border-[#330606]'
                        }`}
                      >
                        {mm}mm
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Compact Smart Tip */}
          {setOutput.alerts[0] && (
            <div className="rounded-2xl border border-[#440909] bg-[#080000] p-3.5 flex items-start gap-2.5 text-xs">
              {setOutput.alerts[0].level === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-[#ff4444] shrink-0 mt-0.5" />
              ) : setOutput.alerts[0].level === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-[#cc3333] shrink-0 mt-0.5" />
              ) : (
                <Info className="w-4 h-4 text-[#aa4444] shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-bold text-[#ee7777]">{setOutput.alerts[0].title}</div>
                <p className="text-[11px] text-[#9e4646] mt-0.5">{setOutput.alerts[0].message}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-VIEW 2: CLEAN PRE-SHOOT CHECKLIST */}
      {view === 'checklist' && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-[#440909] bg-[#080000] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#ee7777]">
                Preparación rápida ({pct}%)
              </span>
              <button
                type="button"
                onClick={resetChecklist}
                className="text-xs text-[#aa4c4c] flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reiniciar
              </button>
            </div>
            <div className="h-2.5 rounded-full bg-[#1a0303] overflow-hidden">
              <div className="h-full bg-[#990000] transition-all" style={{ width: `${pct}%` }} />
            </div>
            <button
              type="button"
              onClick={toggleFocusGrid}
              className={`w-full min-h-11 rounded-xl border text-xs font-black flex items-center justify-center gap-2 ${
                projection.calibrationOverlay === 'focus-grid'
                  ? 'bg-[#cc1111] text-black border-[#ff5555]'
                  : 'bg-[#1a0303] text-[#ff6666] border-[#6e0f0f]'
              }`}
            >
              <Crosshair className="w-4 h-4" />
              {projection.calibrationOverlay === 'focus-grid'
                ? 'Quitar Grilla de Enfoque'
                : 'Proyectar Grilla para Enfocar (luego pasá a MF)'}
            </button>
          </div>

          <div className="rounded-2xl border border-[#440909] bg-[#080000] divide-y divide-[#240404] overflow-hidden">
            {checklist.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleChecklistItem(item.id)}
                className="w-full text-left px-3.5 py-3 flex items-start gap-3 active:bg-[#140202]"
              >
                {item.checked ? (
                  <CheckCircle2 className="w-5 h-5 shrink-0 text-[#cc1111] mt-0.5" />
                ) : (
                  <Circle className="w-5 h-5 shrink-0 text-[#5c1a1a] mt-0.5" />
                )}
                <div>
                  <div
                    className={`text-xs font-bold ${
                      item.checked ? 'line-through text-[#773232]' : 'text-[#ee7777]'
                    }`}
                  >
                    {item.label}
                  </div>
                  {item.detail && (
                    <div className="text-[11px] text-[#883a3a] mt-0.5">{item.detail}</div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
