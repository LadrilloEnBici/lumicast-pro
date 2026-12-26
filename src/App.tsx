import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Compass,
  Crosshair,
  Download,
  EyeOff,
  Maximize,
  Mic,
  Pause,
  Play,
  Power,
  Radio,
  ScanFace,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Square,
  Timer,
} from 'lucide-react';
import { StudioProvider, useStudio } from './context/StudioContext';
import { ProjectionCanvas } from './components/ProjectionCanvas';
import { ProjectionEngineModule } from './components/ProjectionEngineModule';
import { SmartMaskModule } from './components/SmartMaskModule';
import { DirectorModule } from './components/DirectorModule';
import { SetGuideModule } from './components/SetGuideModule';
import { AndroidConnectModal } from './components/AndroidConnectModal';
import type { AppTab, DisplayMode } from './types/studio';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function resolveDisplayMode(): DisplayMode {
  const params = new URLSearchParams(window.location.search);
  const qMode = params.get('mode')?.toLowerCase();
  if (qMode === 'projector') return 'projector';
  if (qMode === 'remote') return 'remote';

  const hash = window.location.hash.toLowerCase();
  if (hash.includes('projector')) return 'projector';
  if (hash.includes('remote')) return 'remote';

  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  if (path.endsWith('/projector')) return 'projector';
  if (path.endsWith('/remote')) return 'remote';
  return 'mirror';
}

const ProjectorOnlyView: React.FC = () => {
  const { syncStatus } = useStudio();
  return (
    <div className="fixed inset-0 bg-black overflow-hidden">
      <ProjectionCanvas fullscreen />
      {syncStatus.peers === 0 && (
        <div className="pointer-events-none fixed bottom-3 left-3 px-2.5 py-1 rounded bg-black/80 border border-[#3d0808] text-[10px] font-mono text-[#6e2828]">
          LUMICAST /projector · Esperando control desde /remote ({syncStatus.websocket ? 'Wi-Fi' : 'Local'})
        </div>
      )}
    </div>
  );
};

const StudioWorkspace: React.FC = () => {
  const {
    displayMode,
    activeTab,
    setActiveTab,
    projection,
    updateProjection,
    toggleBlackout,
    toggleFocusGrid,
    enterCleanProjection,
    exitCleanProjection,
    syncStatus,
    voiceConfig,
    shotDelaySec,
    setShotDelaySec,
    singleShotPhase,
    singleShotRemainingSec,
    triggerSingleShot,
    cancelSingleShot,
  } = useStudio();

  const [androidModalOpen, setAndroidModalOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches
  );

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
      setIsStandalone(true);
    }
  };

  // Fullscreen Clean Projection Mode: 100% pure black canvas, zero UI bleed
  if (projection.cleanMode && displayMode === 'mirror') {
    return (
      <div className="fixed inset-0 bg-black z-50">
        <ProjectionCanvas fullscreen onExitCleanMode={exitCleanProjection} />
      </div>
    );
  }

  const isSetGuideActive = activeTab === 'calculator' || activeTab === 'checklist';

  const navItems: { id: AppTab; active: boolean; label: string; icon: React.ReactNode }[] = [
    {
      id: 'engine',
      active: activeTab === 'engine',
      label: 'Luces',
      icon: <Sparkles className="w-5 h-5" />,
    },
    {
      id: 'mask',
      active: activeTab === 'mask',
      label: 'Máscara',
      icon: <ScanFace className="w-5 h-5" />,
    },
    {
      id: 'director',
      active: activeTab === 'director',
      label: 'Disparo',
      icon: <Camera className="w-5 h-5" />,
    },
    {
      id: 'calculator',
      active: isSetGuideActive,
      label: 'Mi Set',
      icon: <Compass className="w-5 h-5" />,
    },
  ];

  const cycleDelay = () => {
    const order: (0 | 2 | 5 | 10)[] = [0, 2, 5, 10];
    const next = order[(order.indexOf(shotDelaySec) + 1) % order.length];
    setShotDelaySec(next);
  };

  const insecureLan = typeof window !== 'undefined' && !window.isSecureContext;

  return (
    <div className="min-h-[100dvh] bg-black text-[#d46a6a] pb-28">
      {/* Ultra-Clean Top Header: Only Brand/QR, Focus Grid, and Panic Blackout */}
      <header className="sticky top-0 z-30 bg-black/95 backdrop-blur border-b border-[#380707] safe-top">
        <div className="max-w-3xl mx-auto safe-x py-2.5 flex items-center justify-between gap-2">
          {/* Brand + Connection / Install Pill */}
          <button
            type="button"
            onClick={() => setAndroidModalOpen(true)}
            className="flex items-center gap-2 text-left rounded-xl px-2.5 py-1.5 bg-[#110101] border border-[#4a0a0a] active:scale-[0.98]"
          >
            <Smartphone className="w-4 h-4 text-[#ff3333] shrink-0" />
            <div>
              <div className="text-xs font-black tracking-wide text-[#ee7777] leading-none flex items-center gap-1.5">
                LUMICAST
                {voiceConfig.enabled && <Mic className="w-3 h-3 text-[#ff3333] animate-pulse" />}
              </div>
              <div className="text-[10px] text-[#883a3a] leading-tight mt-0.5">
                {displayMode === 'remote'
                  ? `Remoto · ${syncStatus.peers > 0 ? 'Proyector OK' : 'Conectar'}`
                  : 'Conectar / QR'}
              </div>
            </div>
          </button>

          {/* Right Quick Buttons: Install (if available), Focus, and BLACKOUT */}
          <div className="flex items-center gap-2">
            {installPrompt && !isStandalone && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="min-h-10 px-3 rounded-xl bg-[#220404] border border-[#6e0f0f] text-[#ff6666] text-xs font-bold flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Instalar</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleFocusGrid}
              className={`min-h-10 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                projection.calibrationOverlay === 'focus-grid'
                  ? 'bg-[#cc1111] text-black border-[#ff5555]'
                  : 'bg-[#110101] text-[#cc5c5c] border-[#4a0a0a]'
              }`}
            >
              <Crosshair className="w-4 h-4" />
              <span>Enfoque</span>
            </button>

            <button
              type="button"
              onClick={toggleBlackout}
              className={`min-h-10 px-3.5 rounded-xl border text-xs font-black tracking-wide flex items-center gap-1.5 transition-all ${
                projection.blackout
                  ? 'bg-[#ff1111] text-black border-white shadow-[0_0_16px_rgba(255,17,17,0.6)]'
                  : 'bg-[#260303] text-[#ff4d4d] border-[#8c1111]'
              }`}
            >
              {projection.blackout ? <Power className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span>{projection.blackout ? 'APAGADO' : 'APAGAR'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Single-Column Intuitive Container */}
      <main className="max-w-3xl mx-auto safe-x pt-3 space-y-4">
        {insecureLan && (
          <div className="rounded-xl border border-[#881111] bg-[#1a0303] p-3 text-xs text-[#ff7777] flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 text-[#ff3333] mt-0.5" />
            <div>
              Abriste la app con <code>http://</code>. Para usar Cámara o Voz en Android, tocá <strong>Conectar / QR</strong> arriba y abrí el enlace <code>https://</code>.
            </div>
          </div>
        )}

        {/* Live Preview + Camera-Style Shutter Bar (Always visible except in Set Guide) */}
        {!isSetGuideActive && (
          <section className="rounded-2xl border border-[#440909] bg-[#080000] p-2.5 space-y-2.5">
            <div className="relative">
              <ProjectionCanvas />

              {/* Countdown / Exposure HUD Overlay on Preview */}
              {singleShotPhase !== 'idle' && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/65 backdrop-blur-[2px] rounded-xl">
                  <span className="text-xs font-bold uppercase tracking-widest text-[#ff6666]">
                    {singleShotPhase === 'countdown' ? 'Prepará la Cámara...' : '¡Exponiendo Luz!'}
                  </span>
                  <span className="text-5xl font-mono font-black text-[#ff2222] mt-1">
                    {singleShotRemainingSec}s
                  </span>
                </div>
              )}

              {/* Blackout Notice on Preview with 1-tap Turn On */}
              {projection.blackout && singleShotPhase === 'idle' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 rounded-xl gap-2">
                  <span className="text-xs font-bold text-[#aa4444]">Proyector en Negro (Blackout activo)</span>
                  <button
                    type="button"
                    onClick={toggleBlackout}
                    className="px-4 py-2 rounded-xl bg-[#990000] text-black text-xs font-black"
                  >
                    Encender Luz
                  </button>
                </div>
              )}

              {/* Clean Fullscreen Projection Pill in Bottom-Right of Preview */}
              {displayMode === 'mirror' ? (
                <button
                  type="button"
                  onClick={enterCleanProjection}
                  className="absolute bottom-2 right-2 min-h-9 px-3 rounded-lg bg-black/85 border border-[#7a1111] text-[11px] font-bold text-[#ff6666] flex items-center gap-1.5 backdrop-blur active:scale-95"
                >
                  <Maximize className="w-3.5 h-3.5" />
                  Pantalla Completa
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => window.open(`${import.meta.env.BASE_URL}?mode=projector`, '_blank', 'noopener')}
                  className="absolute bottom-2 right-2 min-h-9 px-3 rounded-lg bg-black/85 border border-[#7a1111] text-[11px] font-bold text-[#ff6666] flex items-center gap-1.5 backdrop-blur"
                >
                  <Radio className="w-3.5 h-3.5" />
                  Abrir /projector
                </button>
              )}
            </div>

            {/* Camera-Style Shutter Action Strip */}
            <div className="flex items-center gap-2">
              {/* Timer Delay Toggle (0s / 2s / 5s / 10s) */}
              <button
                type="button"
                onClick={cycleDelay}
                title="Temporizador antes de disparar"
                className={`min-h-12 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 shrink-0 ${
                  shotDelaySec > 0
                    ? 'bg-[#260404] text-[#ff5555] border-[#8c1111]'
                    : 'bg-black text-[#9e4646] border-[#3b0808]'
                }`}
              >
                <Timer className="w-4 h-4" />
                <span>{shotDelaySec === 0 ? 'Sin espera' : `${shotDelaySec}s`}</span>
              </button>

              {/* Giant Primary Shutter Button */}
              {singleShotPhase === 'idle' ? (
                <button
                  type="button"
                  onClick={() => triggerSingleShot()}
                  className="flex-1 min-h-12 rounded-xl bg-[#990000] hover:bg-[#b30000] active:scale-[0.99] text-black font-black text-sm tracking-wide flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(153,0,0,0.35)]"
                >
                  <span className="w-3 h-3 rounded-full bg-black" />
                  DISPARAR ({projection.sweep.durationSec}s)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={cancelSingleShot}
                  className="flex-1 min-h-12 rounded-xl bg-[#cc1111] text-black font-black text-sm tracking-wide flex items-center justify-center gap-2"
                >
                  <Square className="w-4 h-4 fill-black" />
                  CANCELAR ({singleShotRemainingSec}s)
                </button>
              )}

              {/* Play / Pause Continuous Preview */}
              {projection.mode === 'multi-bar' && (
                <button
                  type="button"
                  onClick={() =>
                    updateProjection((p) => ({
                      ...p,
                      sweep: { ...p.sweep, playing: !p.sweep.playing },
                    }))
                  }
                  title={projection.sweep.playing ? 'Pausar movimiento' : 'Mover en continuo'}
                  className="min-h-12 min-w-12 rounded-xl border border-[#4a0a0a] bg-black text-[#d46a6a] flex items-center justify-center shrink-0"
                >
                  {projection.sweep.playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                </button>
              )}
            </div>
          </section>
        )}

        {/* Active Simplified View */}
        {activeTab === 'engine' && <ProjectionEngineModule />}
        {activeTab === 'mask' && <SmartMaskModule />}
        {activeTab === 'director' && <DirectorModule />}
        {isSetGuideActive && <SetGuideModule />}
      </main>

      {/* Fixed Bottom Thumb Navigation Bar (4 Simple Sections) */}
      <nav
        className="fixed bottom-0 inset-x-0 z-40 bg-black/95 backdrop-blur border-t border-[#420808]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="max-w-3xl mx-auto grid grid-cols-4 px-2 py-1.5 gap-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-13 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                item.active
                  ? 'bg-[#990000] text-black font-black'
                  : 'text-[#9e4646] hover:text-[#e06666] font-semibold'
              }`}
            >
              {item.icon}
              <span className="text-[11px] leading-none mt-0.5">{item.label}</span>
            </button>
          ))}
        </div>
      </nav>

      <AndroidConnectModal
        open={androidModalOpen}
        onClose={() => setAndroidModalOpen(false)}
        installPrompt={installPrompt}
        onTriggerInstall={handleInstallPwa}
        isStandalone={isStandalone}
      />
    </div>
  );
};

export function App() {
  const displayMode = useMemo(() => resolveDisplayMode(), []);

  return (
    <StudioProvider displayMode={displayMode}>
      {displayMode === 'projector' ? <ProjectorOnlyView /> : <StudioWorkspace />}
    </StudioProvider>
  );
}

export default App;
