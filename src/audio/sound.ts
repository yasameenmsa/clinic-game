export type SoundKind = 'click' | 'coin' | 'error' | 'clean' | 'success';

let context: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(value: boolean): void {
  enabled = value;
}

function tone(
  ctx: AudioContext,
  frequency: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  peakGain: number,
): void {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + startOffset;
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(peakGain, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

/** Synthesized UI sounds (no audio assets). Must be called from a user gesture at least once. */
export function playSound(kind: SoundKind): void {
  if (!enabled) {
    return;
  }
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') {
      void context.resume();
    }
    switch (kind) {
      case 'click':
        tone(context, 660, 0, 0.07, 'sine', 0.06);
        break;
      case 'coin':
        tone(context, 880, 0, 0.09, 'sine', 0.07);
        tone(context, 1320, 0.07, 0.14, 'sine', 0.07);
        break;
      case 'error':
        tone(context, 160, 0, 0.16, 'sawtooth', 0.05);
        break;
      case 'clean':
        tone(context, 520, 0, 0.1, 'triangle', 0.06);
        tone(context, 380, 0.09, 0.12, 'triangle', 0.06);
        break;
      case 'success':
        tone(context, 523, 0, 0.12, 'sine', 0.07);
        tone(context, 659, 0.09, 0.12, 'sine', 0.07);
        tone(context, 784, 0.18, 0.2, 'sine', 0.07);
        break;
    }
  } catch {
    // Audio unavailable (e.g. headless test env): stay silent.
  }
}
