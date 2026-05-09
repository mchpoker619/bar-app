import { Platform } from 'react-native';

let _ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (Platform.OS !== 'web') return null;
  if (!_ctx) {
    try {
      _ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    } catch { return null; }
  }
  return _ctx;
}

function beep(freq: number, duration: number, delay = 0, vol = 0.25): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.value = freq;
    const t = ctx.currentTime + delay;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  } catch {}
}

// For bartender: two rising beeps when new order arrives
export function playNewOrderSound(): void {
  beep(660, 0.15, 0);
  beep(880, 0.25, 0.18);
}

// For waiter: three-tone chime when drink is ready for pickup
export function playReadySound(): void {
  beep(523, 0.18, 0);
  beep(659, 0.18, 0.22);
  beep(784, 0.35, 0.44);
}
