/**
 * Darkroom Web Audio synthesizer for Shutter Sync & Director cues.
 */

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function playTone(freq: number, durationMs: number, volume = 0.25, type: OscillatorType = 'sine', delayMs = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delayMs / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationMs / 1000 + 0.02);
}

export function playCountdownTick() {
  playTone(620, 90, 0.2, 'sine');
}

export function playShutterOpen() {
  playTone(1180, 180, 0.3, 'triangle');
}

export function playShutterClose() {
  playTone(440, 120, 0.25, 'sine', 0);
  playTone(330, 180, 0.25, 'sine', 150);
}

export function playBlackoutCue() {
  playTone(220, 160, 0.2, 'sawtooth');
}
