/**
 * Tiny synthesized sound engine (Web Audio API) — no audio files, so it works
 * fully offline in the PWA. Sounds are short oscillator envelopes.
 */

type SfxName = 'correct' | 'wrong' | 'streak' | 'complete';

let ctx: AudioContext | null = null;
let enabled = true;

export function setSfxEnabled(on: boolean): void {
  enabled = on;
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!ctx) ctx = new Ctor();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(
  ac: AudioContext,
  opts: { freq: number; start: number; duration: number; type?: OscillatorType; gain?: number; slideTo?: number }
) {
  const { freq, start, duration, type = 'sine', gain = 0.12, slideTo } = opts;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime + start);
  if (slideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 1), ac.currentTime + start + duration);
  }
  g.gain.setValueAtTime(0, ac.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, ac.currentTime + start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + duration);
  osc.connect(g).connect(ac.destination);
  osc.start(ac.currentTime + start);
  osc.stop(ac.currentTime + start + duration + 0.05);
}

export function playSfx(name: SfxName): void {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;

  switch (name) {
    case 'correct':
      // Bright rising major third
      tone(ac, { freq: 523.25, start: 0, duration: 0.12, type: 'triangle', gain: 0.14 });
      tone(ac, { freq: 659.25, start: 0.09, duration: 0.16, type: 'triangle', gain: 0.14 });
      break;
    case 'wrong':
      // Soft low buzz, descending
      tone(ac, { freq: 220, start: 0, duration: 0.18, type: 'sawtooth', gain: 0.07, slideTo: 140 });
      break;
    case 'streak': {
      // Quick ascending arpeggio (C-E-G-C)
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => tone(ac, { freq: f, start: i * 0.07, duration: 0.14, type: 'triangle', gain: 0.13 }));
      break;
    }
    case 'complete': {
      // Little fanfare
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      notes.forEach((f, i) => tone(ac, { freq: f, start: i * 0.09, duration: 0.18, type: 'triangle', gain: 0.12 }));
      break;
    }
  }
}
