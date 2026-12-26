import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Download,
  QrCode,
  ShieldAlert,
  Smartphone,
  Wifi,
  X,
} from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AndroidConnectModalProps {
  open: boolean;
  onClose: () => void;
  installPrompt: BeforeInstallPromptEvent | null;
  onTriggerInstall: () => void;
  isStandalone: boolean;
}

export const AndroidConnectModal: React.FC<AndroidConnectModalProps> = ({
  open,
  onClose,
  installPrompt,
  onTriggerInstall,
  isStandalone,
}) => {
  const [route, setRoute] = useState<'/' | '/remote' | '/projector'>('/remote');
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const basePath = import.meta.env.BASE_URL || '/';
  const defaultAppBase = `${window.location.origin}${basePath.endsWith('/') ? basePath : `${basePath}/`}`;
  const [selectedBase, setSelectedBase] = useState<string>(defaultAppBase);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    fetch(`${basePath}api/network-info`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { protocol: string; port: number; lanIps: string[] } | null) => {
        if (data && data.lanIps?.length > 0) {
          const bases = data.lanIps.map((ip) => `${data.protocol}://${ip}:${data.port}/`);
          setLanUrls(bases);
          if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            setSelectedBase(bases[0]);
          } else {
            setSelectedBase(defaultAppBase);
          }
        } else {
          setSelectedBase(defaultAppBase);
        }
      })
      .catch(() => {
        setSelectedBase(defaultAppBase);
      });
  }, [open, basePath, defaultAppBase]);

  const normalizedBase = selectedBase.endsWith('/') ? selectedBase : `${selectedBase}/`;
  const targetUrl =
    route === '/'
      ? normalizedBase
      : `${normalizedBase}?mode=${route.replace('/', '')}`;

  useEffect(() => {
    if (!open || !targetUrl) return;
    QRCode.toDataURL(targetUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#ff4444',
        light: '#000000',
      },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [open, targetUrl]);

  if (!open) return null;

  const isHttps = selectedBase.startsWith('https://');

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl border border-[#7a0e0e] bg-[#080000] p-4 sm:p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#3d0808] pb-3">
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-[#ff3333]" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#e66666]">
                Cargar en Android · Xiaomi 14T (HyperOS)
              </h2>
              <p className="text-[11px] text-[#8a3b3b]">
                Escaneá el QR desde tu Xiaomi 14T o instalá como App PWA AMOLED
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 min-w-10 rounded-lg border border-[#4d0a0a] bg-black text-[#c95c5c] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* One-tap Android PWA Install */}
        <div className="rounded-xl border border-[#5a0d0d] bg-[#120202] p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs">
            <div className="font-bold text-[#e66666] flex items-center gap-1.5">
              {isStandalone ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#ff4444]" />
                  Ejecutando como App Instalada (Pantalla Completa)
                </>
              ) : (
                <>
                  <Download className="w-4 h-4 text-[#ff4444]" />
                  Instalar como App Nativa en Xiaomi 14T
                </>
              )}
            </div>
            <p className="text-[11px] text-[#8a3b3b] mt-0.5">
              {isStandalone
                ? 'Modo pantalla completa sin barras de Chrome activo.'
                : installPrompt
                  ? 'Tocá el botón para instalar el ícono en tu pantalla de inicio.'
                  : 'En Chrome Android: menú (⋮) → "Añadir a pantalla de inicio" → "Instalar".'}
            </p>
          </div>
          {installPrompt && !isStandalone && (
            <button
              type="button"
              onClick={onTriggerInstall}
              className="min-h-10 px-4 rounded-lg bg-[#990000] text-black text-xs font-bold hover:bg-[#b80000]"
            >
              Instalar App
            </button>
          )}
        </div>

        {/* Route & LAN selector + QR */}
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['/', 'Espejo (/)'],
                ['/remote', 'Remoto (/remote)'],
                ['/projector', 'Proyector (/projector)'],
              ] as const
            ).map(([r, label]) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoute(r)}
                className={`min-h-10 rounded-lg border text-xs font-bold ${
                  route === r
                    ? 'bg-[#990000] text-black border-[#cc2222]'
                    : 'bg-black text-[#b84c4c] border-[#3d0808]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {lanUrls.length > 1 && (
            <div className="flex items-center gap-2 text-xs">
              <Wifi className="w-4 h-4 text-[#cc2222] shrink-0" />
              <select
                value={selectedBase}
                onChange={(e) => setSelectedBase(e.target.value)}
                className="flex-1 min-h-9 px-2 rounded bg-black border border-[#4d0a0a] font-mono text-xs text-[#e06666]"
              >
                {lanUrls.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-col items-center gap-2 rounded-xl border border-[#4d0a0a] bg-black p-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR Xiaomi 14T"
                className="w-48 h-48 rounded-lg border border-[#5a0d0d]"
              />
            ) : (
              <div className="w-48 h-48 flex items-center justify-center text-[#7a3333]">
                <QrCode className="w-10 h-10" />
              </div>
            )}
            <code className="text-xs font-mono text-[#ff5555] break-all text-center">{targetUrl}</code>
          </div>
        </div>

        {/* HTTPS Security Notice for Camera / IMU / Voice */}
        {isHttps ? (
          <div className="rounded-lg border border-[#4d0a0a] bg-[#0e0101] p-3 text-[11px] text-[#b85555] space-y-1">
            <div className="font-bold text-[#e06666]">HTTPS Local Activo (Cámara + Giroscopio + Voz habilitados)</div>
            <p>
              Al abrir por primera vez en Chrome del Xiaomi 14T, tocá <strong>Configuración avanzada → Continuar al sitio (no seguro)</strong> para aceptar el certificado local autofirmado. Luego ya podés instalarla como PWA.
            </p>
          </div>
        ) : (
          <div className="rounded-lg border border-[#8a1c1c] bg-[#1a0303] p-3 text-[11px] text-[#ff7777] flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Estás usando HTTP sin cifrar. Android bloquea Cámara, Giroscopio, Voz y Wake Lock fuera de HTTPS. Ejecutá <code>npm run dev</code> (HTTPS por defecto).
            </span>
          </div>
        )}

        {/* Xiaomi 14T / HyperOS Specific Checklist */}
        <div className="rounded-lg border border-[#330606] bg-black p-3 text-[11px] text-[#8f3f3f] space-y-1">
          <div className="font-bold text-[#cc4444]">Tips Xiaomi 14T (AMOLED 6.67&quot; · HyperOS):</div>
          <ul className="list-disc pl-4 space-y-0.5">
            <li>Usá el botón <strong>Proyección Limpia</strong> para bloquear en horizontal y aprovechar el negro real AMOLED (`#000000`).</li>
            <li>Desactivá el <em>Brillo Automático</em> de HyperOS para evitar destellos nocturnos sobre la pintura del auto.</li>
            <li>Para generar APK nativo instalable: ejecutá <code>npm run android:sync</code> y abrí la carpeta <code>android/</code> en Android Studio (o usá el workflow de GitHub Actions incluido).</li>
          </ul>
        </div>
      </div>
    </div>
  );
};
