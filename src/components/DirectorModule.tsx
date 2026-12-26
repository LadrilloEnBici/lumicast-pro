import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Download,
  Film,
  ListVideo,
  Mic,
  MicOff,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  Square,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';

export const DirectorModule: React.FC = () => {
  const {
    presets,
    longExposureEnabled,
    setLongExposureEnabled,
    longExposureDurationSec,
    setLongExposureDurationSec,
    longExposureResetToken,
    resetLongExposure,
    registerFrameListener,
    imuConfig,
    setImuConfig,
    imuReading,
    requestImuPermission,
    voiceConfig,
    toggleVoiceControl,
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
    clearSessionLog,
  } = useStudio();

  const accumCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const accumStartRef = useRef<number>(performance.now());
  const [accumProgressPct, setAccumProgressPct] = useState(0);
  const [copiedLog, setCopiedLog] = useState(false);
  const [showProTools, setShowProTools] = useState(false);

  useEffect(() => {
    const c = accumCanvasRef.current;
    if (c) {
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, c.width, c.height);
      }
    }
    accumStartRef.current = performance.now();
    setAccumProgressPct(0);
  }, [longExposureResetToken, longExposureEnabled]);

  useEffect(() => {
    if (!longExposureEnabled) {
      registerFrameListener(null);
      return;
    }

    const listener = (sourceCanvas: HTMLCanvasElement) => {
      const target = accumCanvasRef.current;
      if (!target) return;
      const elapsedSec = (performance.now() - accumStartRef.current) / 1000;
      const pct = Math.min(100, Math.round((elapsedSec / Math.max(1, longExposureDurationSec)) * 100));
      setAccumProgressPct(pct);
      if (elapsedSec > longExposureDurationSec) return;

      const ctx = target.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0.035, Math.min(0.22, 1.4 / (longExposureDurationSec * 12)));
      ctx.drawImage(sourceCanvas, 0, 0, target.width, target.height);
      ctx.restore();
    };

    registerFrameListener(listener);
    return () => registerFrameListener(null);
  }, [longExposureDurationSec, longExposureEnabled, registerFrameListener]);

  const formattedPhotoshopLog = sessionLog
    .map(
      (e) =>
        `Toma ${String(e.takeNumber).padStart(2, '0')}: ${e.label} ${e.durationSec}s @ ${e.brightnessPct}%${
          e.maskNote ? ` ${e.maskNote}` : ''
        } (${e.cameraRecipe})`
    )
    .join(' | ');

  const copySessionLog = async () => {
    if (!formattedPhotoshopLog) return;
    try {
      await navigator.clipboard.writeText(formattedPhotoshopLog);
      setCopiedLog(true);
      window.setTimeout(() => setCopiedLog(false), 1800);
    } catch {
      // ignore
    }
  };

  const downloadSessionLog = () => {
    if (!formattedPhotoshopLog) return;
    const lines = sessionLog
      .map(
        (e) =>
          `[${e.timestamp}] Toma ${String(e.takeNumber).padStart(2, '0')}: ${e.label} ${e.durationSec}s @ ${
            e.brightnessPct
          }% ${e.maskNote} — ${e.cameraRecipe}`
      )
      .join('\n');
    const blob = new Blob([lines + '\n\n' + formattedPhotoshopLog], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lumicast-notas-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const addQueueStep = () => {
    const first = presets[0];
    setQueueSteps((prev) => [
      ...prev,
      {
        id: `q-${Date.now()}`,
        presetId: first?.id ?? 'preset-softbox-body',
        label: first?.name ?? 'Nueva Pasada',
        durationSec: 6,
        brightnessPct: 70,
        useMask: false,
        maskInverted: false,
      },
    ]);
  };

  return (
    <div className="space-y-4">
      {/* 1. HANDS-FREE VOICE CONTROL (Super clean 1-switch card) */}
      <section className="rounded-2xl border border-[#440909] bg-[#080000] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {voiceConfig.enabled ? (
              <Mic className="w-5 h-5 text-[#ff3333] animate-pulse shrink-0" />
            ) : (
              <MicOff className="w-5 h-5 text-[#883a3a] shrink-0" />
            )}
            <div>
              <h2 className="text-xs font-black uppercase tracking-wider text-[#ee7777]">
                Control por Voz (Manos Libres)
              </h2>
              <p className="text-[11px] text-[#883a3a]">
                Hablale al celular sin tocar la pantalla en la oscuridad
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={voiceConfig.status === 'unsupported'}
            onClick={toggleVoiceControl}
            className={`min-h-10 px-4 rounded-xl text-xs font-black border disabled:opacity-40 ${
              voiceConfig.enabled
                ? 'bg-[#cc1111] text-black border-[#ff5555]'
                : 'bg-black text-[#ee7777] border-[#5c0d0d]'
            }`}
          >
            {voiceConfig.status === 'unsupported'
              ? 'No disponible'
              : voiceConfig.enabled
                ? 'ESCUCHANDO'
                : 'Activar'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
          {['"Disparar"', '"Blackout"', '"Enfoque"', '"Siguiente"', '"Repetir"'].map((cmd) => (
            <span key={cmd} className="px-2 py-1 rounded-lg bg-black border border-[#380707] text-[#cc5c5c]">
              {cmd}
            </span>
          ))}
        </div>

        {(voiceConfig.lastTranscript || voiceConfig.errorMessage) && (
          <div className="rounded-xl bg-black border border-[#330606] px-3 py-2 text-xs flex items-center justify-between">
            <span className="text-[#9e4646] truncate">
              {voiceConfig.errorMessage || `Oído: "${voiceConfig.lastTranscript}"`}
            </span>
            {voiceConfig.lastCommand && (
              <span className="ml-2 px-2 py-0.5 rounded bg-[#990000] text-black font-bold text-[10px]">
                ✓ {voiceConfig.lastCommand}
              </span>
            )}
          </div>
        )}
      </section>

      {/* 2. QUICK 3-BRIGHTNESS TEST (Bracketing 30% / 60% / 100%) */}
      <section className="rounded-2xl border border-[#440909] bg-[#080000] p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-black uppercase tracking-wider text-[#ee7777] flex items-center gap-1.5">
              <Sun className="w-4 h-4 text-[#cc2222]" />
              Prueba Rápida de 3 Brillos (Bracketing)
            </h2>
            <p className="text-[11px] text-[#883a3a] mt-0.5">
              Dispara 3 fotos seguidas (30%, 60% y 100%) para elegir la exposición perfecta
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          {bracketing.levels.map((lvl, idx) => (
            <div
              key={idx}
              className={`rounded-xl border py-2 font-mono font-bold text-xs ${
                bracketing.running && bracketing.currentStepIndex === idx
                  ? 'border-[#ff3333] bg-[#990000] text-black'
                  : 'border-[#380707] bg-black text-[#d46a6a]'
              }`}
            >
              Foto {idx + 1}: {lvl}%
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={bracketing.running ? stopBracketing : startBracketing}
          className={`w-full min-h-12 rounded-xl text-xs font-black flex items-center justify-center gap-2 ${
            bracketing.running ? 'bg-[#cc1111] text-black' : 'bg-[#990000] text-black'
          }`}
        >
          {bracketing.running ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          {bracketing.running
            ? `Cancelar Prueba (${bracketing.currentStepIndex + 1}/3)`
            : `Iniciar 3 Fotos (${bracketing.shotDurationSec}s cada una)`}
        </button>
      </section>

      {/* 3. SIMULADOR DE FOTO FINAL (Only opens canvas when turned ON!) */}
      <section className="rounded-2xl border border-[#440909] bg-[#080000] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-black uppercase tracking-wider text-[#ee7777] flex items-center gap-1.5">
              <Film className="w-4 h-4 text-[#cc2222]" />
              Simulador de Larga Exposición
            </h2>
            <p className="text-[11px] text-[#883a3a] mt-0.5">
              Muestra en el celular cómo se acumulará la luz en la foto
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLongExposureEnabled((v) => !v)}
            className={`min-h-10 px-3.5 rounded-xl text-xs font-black border ${
              longExposureEnabled
                ? 'bg-[#990000] text-black border-[#ff4444]'
                : 'bg-black text-[#d46a6a] border-[#4d0a0a]'
            }`}
          >
            {longExposureEnabled ? 'Activo' : 'Ver Simulación'}
          </button>
        </div>

        {longExposureEnabled && (
          <div className="space-y-2.5 pt-1">
            <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-[#4d0a0a] bg-black">
              <canvas ref={accumCanvasRef} width={640} height={360} className="w-full h-full block bg-black" />
              <div className="absolute bottom-2 left-2 right-2 h-1.5 bg-[#1a0303] rounded-full overflow-hidden">
                <div className="h-full bg-[#cc1111]" style={{ width: `${accumProgressPct}%` }} />
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex-1 flex items-center gap-2 text-xs">
                <span className="shrink-0">Tiempo: {longExposureDurationSec}s</span>
                <input
                  type="range"
                  min={2}
                  max={20}
                  value={longExposureDurationSec}
                  onChange={(e) => setLongExposureDurationSec(Number(e.target.value))}
                  className="darkroom-slider"
                />
              </div>
              <button
                type="button"
                onClick={resetLongExposure}
                className="min-h-9 px-3 rounded-lg border border-[#4d0a0a] bg-black text-xs text-[#ee7777] flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Limpiar
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 4. PHOTOSHOP TAKE NOTES (Simple & clean) */}
      <section className="rounded-2xl border border-[#440909] bg-[#080000] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-black uppercase tracking-wider text-[#ee7777]">
            Historial de Tomas ({sessionLog.length})
          </h2>
          {sessionLog.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={copySessionLog}
                className="min-h-8 px-2.5 rounded-lg border border-[#5a0d0d] bg-black text-xs font-bold text-[#ee7777] flex items-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedLog ? '¡Copiado!' : 'Copiar'}
              </button>
              <button
                type="button"
                onClick={downloadSessionLog}
                className="min-h-8 px-2.5 rounded-lg border border-[#4d0a0a] bg-black text-xs text-[#cc5c5c]"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={clearSessionLog}
                className="min-h-8 px-2 rounded-lg border border-[#3d0808] bg-black text-[#883a3a]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {sessionLog.length === 0 ? (
          <p className="text-xs text-[#773232]">
            Cada vez que toques <strong>DISPARAR</strong>, acá se guarda automáticamente qué luz, duración y brillo usaste para ordenar tus capas en Photoshop.
          </p>
        ) : (
          <div className="rounded-xl bg-black border border-[#330606] p-2.5 max-h-40 overflow-y-auto space-y-1 font-mono text-[11px]">
            {sessionLog.slice().reverse().map((entry) => (
              <div key={entry.id} className="text-[#d46a6a] border-b border-[#1c0303] pb-1 last:border-none">
                <strong className="text-[#ff5555]">#{String(entry.takeNumber).padStart(2, '0')}</strong>{' '}
                {entry.label} · {entry.durationSec}s @ {entry.brightnessPct}% {entry.maskNote}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. COLLAPSIBLE PRO TOOLS (Multi-Pass Stacking Queue & Gyroscope IMU) */}
      <section className="rounded-2xl border border-[#380707] bg-[#060000] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowProTools((v) => !v)}
          className="w-full min-h-12 px-4 flex items-center justify-between text-xs font-bold text-[#b85050]"
        >
          <span className="flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-[#cc2222]" />
            Herramientas Pro (Secuencia Multi-Pasada y Giroscopio)
          </span>
          {showProTools ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showProTools && (
          <div className="p-3.5 pt-1 space-y-4 border-t border-[#2b0505]">
            {/* Multi-Pass Queue */}
            <div className="rounded-xl border border-[#330606] bg-black p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#de6060] flex items-center gap-1.5">
                  <ListVideo className="w-4 h-4 text-[#cc2222]" />
                  Secuencia Automática de Varias Luces
                </span>
                <div className="flex items-center gap-1">
                  {([2, 5, 10] as const).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setQueueRunner((p) => ({ ...p, countdownSec: sec }))}
                      className={`px-2 py-1 rounded text-[10px] font-mono font-bold border ${
                        queueRunner.countdownSec === sec
                          ? 'bg-[#990000] text-black border-[#cc2222]'
                          : 'bg-[#0a0000] text-[#9e4646] border-[#330606]'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setQueueRunner((p) => ({ ...p, soundEnabled: !p.soundEnabled }))}
                    className="p-1.5 rounded border border-[#330606] text-[#d46a6a]"
                  >
                    {queueRunner.soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {queueSteps.map((step, idx) => (
                <div key={step.id} className="flex items-center gap-1.5 text-xs">
                  <span className="w-5 font-mono text-[#883a3a]">{idx + 1}.</span>
                  <select
                    value={step.presetId}
                    onChange={(e) => {
                      const pr = presets.find((p) => p.id === e.target.value);
                      setQueueSteps((prev) =>
                        prev.map((s) =>
                          s.id === step.id
                            ? { ...s, presetId: e.target.value, label: pr?.name ?? s.label }
                            : s
                        )
                      );
                    }}
                    className="flex-1 min-h-9 px-2 rounded-lg bg-[#0d0101] border border-[#3d0808] text-xs text-[#ee7777]"
                  >
                    {presets.map((pr) => (
                      <option key={pr.id} value={pr.id}>
                        {pr.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={step.durationSec}
                    onChange={(e) =>
                      setQueueSteps((prev) =>
                        prev.map((s) => (s.id === step.id ? { ...s, durationSec: Math.max(1, Number(e.target.value)) } : s))
                      )
                    }
                    className="w-12 min-h-9 rounded-lg bg-[#0d0101] border border-[#3d0808] text-center font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setQueueSteps((prev) => prev.filter((s) => s.id !== step.id))}
                    className="p-2 text-[#883a3a]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={addQueueStep}
                  className="min-h-10 px-3 rounded-xl border border-[#4d0a0a] text-xs font-bold text-[#cc5c5c] flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Paso
                </button>
                <button
                  type="button"
                  onClick={queueRunner.running ? stopQueue : startQueue}
                  className="flex-1 min-h-10 rounded-xl bg-[#990000] text-black text-xs font-black flex items-center justify-center gap-1.5"
                >
                  {queueRunner.running ? 'Detener Secuencia' : `Ejecutar ${queueSteps.length} Pasadas`}
                </button>
              </div>
            </div>

            {/* IMU Gyroscope Leveling */}
            <div className="rounded-xl border border-[#330606] bg-black p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#de6060] flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-[#cc2222]" />
                  Nivelar Horizonte con Giroscopio
                </span>
                <div className="flex items-center gap-1.5">
                  {imuReading.permissionState === 'prompt' && (
                    <button
                      type="button"
                      onClick={requestImuPermission}
                      className="px-2.5 py-1 rounded-lg bg-[#990000] text-black text-xs font-bold"
                    >
                      Permitir
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setImuConfig((p) => ({ ...p, enabled: !p.enabled }))}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                      imuConfig.enabled
                        ? 'bg-[#990000] text-black border-[#cc2222]'
                        : 'bg-[#0a0000] text-[#883a3a] border-[#330606]'
                    }`}
                  >
                    {imuConfig.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setImuConfig((p) => ({ ...p, mode: 'horizon-level' }))}
                  className={`min-h-9 rounded-lg border text-xs font-bold ${
                    imuConfig.mode === 'horizon-level'
                      ? 'bg-[#990000] text-black border-[#cc2222]'
                      : 'bg-[#0a0000] text-[#9e4646] border-[#330606]'
                  }`}
                >
                  Mantener Nivel
                </button>
                <button
                  type="button"
                  onClick={() => setImuConfig((p) => ({ ...p, mode: 'pan-reactive' }))}
                  className={`min-h-9 rounded-lg border text-xs font-bold ${
                    imuConfig.mode === 'pan-reactive'
                      ? 'bg-[#990000] text-black border-[#cc2222]'
                      : 'bg-[#0a0000] text-[#9e4646] border-[#330606]'
                  }`}
                >
                  Reaccionar al Giro
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
