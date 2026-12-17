export type SoundEffectType =
  | 'tap'
  | 'switch'
  | 'confirm'
  | 'back'
  | 'menu-open'
  | 'menu-close'
  | 'roulette-tick'
  | 'roulette-win'
  | 'color'
  | 'dice-spin'
  | 'dice-stop'
  | 'step'
  | 'tile-land'
  | 'jump'
  | 'celebrate'
  | 'fall'
  | 'coin'
  | 'coin-loss'
  | 'shop'
  | 'item'
  | 'star'
  | 'event-trigger'
  | 'boost'
  | 'conveyor'
  | 'pearl'
  | 'portal'
  | 'gear'
  | 'mg-start'
  | 'countdown'
  | 'score'
  | 'combo'
  | 'hit'
  | 'eliminate'
  | 'win'
  | 'lose'
  | 'result'
  | 'award-announce'
  | 'award-winner'
  | 'champion-reveal'
  | 'firework'
  // Tile-effect beats (hammer slam, claw grab, tornado carry, gift pop)
  | 'hammer-slam'
  | 'claw-grab'
  | 'tornado-wind'
  | 'gift-pop';

const EFFECT_COOLDOWN_MS: Partial<Record<SoundEffectType, number>> = {
  tap: 38,
  switch: 45,
  'roulette-tick': 65,
  'dice-spin': 85,
  step: 75,
  coin: 55,
  score: 65,
  combo: 90,
  hit: 90,
  firework: 140,
};

export class SFXManager {
  private lastPlayedAt = new Map<SoundEffectType, number>();
  private noiseBuffer: AudioBuffer | null = null;

  play(
    ctx: AudioContext,
    destination: AudioNode,
    effect: SoundEffectType,
    volume: number,
  ): void {
    if (volume <= 0.005) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const cooldown = EFFECT_COOLDOWN_MS[effect] ?? 32;
    const prev = this.lastPlayedAt.get(effect) ?? 0;
    if (nowMs - prev < cooldown) return;
    this.lastPlayedAt.set(effect, nowMs);

    const now = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(Math.min(0.42, volume * 0.24), now);
    bus.connect(destination);

    switch (effect) {
      case 'tap':
        this.tone(ctx, bus, 560, 690, 0.055, 'sine', now, 0.85);
        break;
      case 'switch':
        this.tone(ctx, bus, 460, 620, 0.05, 'triangle', now, 0.72);
        this.tone(ctx, bus, 620, 740, 0.05, 'sine', now + 0.03, 0.55);
        break;
      case 'color':
        this.tone(ctx, bus, 640, 920, 0.08, 'triangle', now, 0.85);
        break;
      case 'back':
        this.tone(ctx, bus, 470, 310, 0.09, 'sine', now, 0.85);
        break;
      case 'menu-open':
        this.tone(ctx, bus, 440, 587.33, 0.08, 'sine', now, 0.7);
        this.tone(ctx, bus, 587.33, 783.99, 0.1, 'triangle', now + 0.05, 0.75);
        break;
      case 'menu-close':
        this.tone(ctx, bus, 659.25, 440, 0.08, 'sine', now, 0.65);
        this.tone(ctx, bus, 440, 329.63, 0.09, 'sine', now + 0.05, 0.55);
        break;
      case 'confirm':
        this.tone(ctx, bus, 523.25, 523.25, 0.075, 'triangle', now, 0.85);
        this.tone(ctx, bus, 659.25, 783.99, 0.14, 'triangle', now + 0.065, 0.95);
        break;
      case 'roulette-tick':
        this.tone(ctx, bus, 820, 940, 0.035, 'triangle', now, 0.65);
        break;
      case 'roulette-win':
        this.tone(ctx, bus, 587.33, 587.33, 0.08, 'triangle', now, 0.85);
        this.tone(ctx, bus, 783.99, 783.99, 0.09, 'triangle', now + 0.07, 0.9);
        this.tone(ctx, bus, 1046.5, 1174.66, 0.2, 'triangle', now + 0.15, 1);
        break;
      case 'dice-spin':
        this.tone(ctx, bus, 420, 620, 0.045, 'triangle', now, 0.55);
        this.noiseBurst(ctx, bus, 0.03, now, 1600, 0.18);
        break;
      case 'dice-stop':
        this.tone(ctx, bus, 523.25, 659.25, 0.06, 'triangle', now, 0.9);
        this.tone(ctx, bus, 987.77, 1318.5, 0.14, 'sine', now + 0.045, 0.95);
        break;
      case 'step':
        this.tone(ctx, bus, 260, 340, 0.05, 'sine', now, 0.6);
        break;
      case 'tile-land':
        this.tone(ctx, bus, 330, 440, 0.07, 'triangle', now, 0.72);
        break;
      case 'jump':
        this.tone(ctx, bus, 320, 680, 0.13, 'sine', now, 0.85);
        break;
      case 'coin':
        this.tone(ctx, bus, 987.77, 987.77, 0.055, 'sine', now, 0.9);
        this.tone(ctx, bus, 1318.5, 1318.5, 0.15, 'sine', now + 0.055, 0.95);
        break;
      case 'coin-loss':
        this.tone(ctx, bus, 440, 293.66, 0.11, 'triangle', now, 0.78);
        this.tone(ctx, bus, 293.66, 220, 0.14, 'sawtooth', now + 0.09, 0.35);
        break;
      case 'shop':
        this.tone(ctx, bus, 659.25, 659.25, 0.06, 'triangle', now, 0.85);
        this.tone(ctx, bus, 880, 1046.5, 0.15, 'triangle', now + 0.06, 0.95);
        break;
      case 'item':
        this.tone(ctx, bus, 440, 554.37, 0.07, 'triangle', now, 0.85);
        this.tone(ctx, bus, 659.25, 880, 0.14, 'triangle', now + 0.065, 0.92);
        break;
      case 'star':
        this.tone(ctx, bus, 523.25, 523.25, 0.08, 'triangle', now, 0.9);
        this.tone(ctx, bus, 659.25, 659.25, 0.08, 'triangle', now + 0.08, 0.92);
        this.tone(ctx, bus, 783.99, 783.99, 0.09, 'triangle', now + 0.16, 0.96);
        this.tone(ctx, bus, 1046.5, 1318.5, 0.28, 'triangle', now + 0.24, 1.0);
        break;
      case 'event-trigger':
        this.tone(ctx, bus, 392, 523.25, 0.08, 'triangle', now, 0.85);
        this.tone(ctx, bus, 523.25, 783.99, 0.16, 'sine', now + 0.07, 0.9);
        break;
      case 'boost':
        this.tone(ctx, bus, 440, 880, 0.12, 'sine', now, 0.85);
        this.tone(ctx, bus, 659.25, 1318.5, 0.18, 'triangle', now + 0.085, 0.92);
        break;
      case 'conveyor':
        this.tone(ctx, bus, 330, 523.25, 0.1, 'square', now, 0.42);
        this.tone(ctx, bus, 440, 698.46, 0.14, 'square', now + 0.08, 0.42);
        break;
      case 'pearl':
        this.tone(ctx, bus, 783.99, 1046.5, 0.1, 'sine', now, 0.88);
        this.tone(ctx, bus, 1174.66, 1567.98, 0.2, 'sine', now + 0.08, 0.9);
        break;
      case 'portal':
        this.tone(ctx, bus, 392, 987.77, 0.18, 'sine', now, 0.85);
        this.tone(ctx, bus, 783.99, 523.25, 0.22, 'triangle', now + 0.12, 0.85);
        break;
      case 'gear':
        this.tone(ctx, bus, 260, 420, 0.09, 'triangle', now, 0.82);
        this.tone(ctx, bus, 420, 620, 0.14, 'triangle', now + 0.07, 0.86);
        break;
      case 'mg-start':
        this.tone(ctx, bus, 523.25, 523.25, 0.08, 'triangle', now, 0.9);
        this.tone(ctx, bus, 783.99, 1046.5, 0.22, 'triangle', now + 0.08, 1.0);
        break;
      case 'countdown':
        this.tone(ctx, bus, 660, 660, 0.09, 'sine', now, 0.85);
        break;
      case 'score':
        this.tone(ctx, bus, 783.99, 1046.5, 0.09, 'sine', now, 0.9);
        break;
      case 'combo':
        this.tone(ctx, bus, 659.25, 880, 0.07, 'triangle', now, 0.85);
        this.tone(ctx, bus, 880, 1174.66, 0.12, 'triangle', now + 0.06, 0.95);
        break;
      case 'hit':
        this.tone(ctx, bus, 190, 95, 0.1, 'triangle', now, 0.9);
        this.noiseBurst(ctx, bus, 0.07, now, 850, 0.35);
        break;
      case 'eliminate':
        this.tone(ctx, bus, 440, 150, 0.25, 'sawtooth', now, 0.42);
        this.noiseBurst(ctx, bus, 0.12, now, 620, 0.28);
        break;
      case 'win':
      case 'celebrate':
        this.tone(ctx, bus, 523.25, 523.25, 0.09, 'triangle', now, 0.92);
        this.tone(ctx, bus, 659.25, 659.25, 0.09, 'triangle', now + 0.08, 0.94);
        this.tone(ctx, bus, 783.99, 1046.5, 0.22, 'triangle', now + 0.16, 1.0);
        break;
      case 'lose':
      case 'fall':
        this.tone(ctx, bus, 400, 160, 0.22, 'sawtooth', now, 0.35);
        break;
      case 'result':
        this.tone(ctx, bus, 587.33, 587.33, 0.08, 'sine', now, 0.8);
        this.tone(ctx, bus, 739.99, 880, 0.18, 'triangle', now + 0.08, 0.9);
        break;
      case 'award-announce':
        this.tone(ctx, bus, 440, 554.37, 0.09, 'triangle', now, 0.85);
        this.tone(ctx, bus, 554.37, 659.25, 0.12, 'triangle', now + 0.09, 0.9);
        this.tone(ctx, bus, 880, 880, 0.2, 'sine', now + 0.2, 0.85);
        break;
      case 'award-winner':
        this.tone(ctx, bus, 523.25, 659.25, 0.08, 'triangle', now, 0.9);
        this.tone(ctx, bus, 783.99, 1046.5, 0.24, 'triangle', now + 0.08, 1.0);
        break;
      case 'champion-reveal':
        this.tone(ctx, bus, 523.25, 523.25, 0.09, 'triangle', now, 0.95);
        this.tone(ctx, bus, 659.25, 659.25, 0.09, 'triangle', now + 0.09, 0.95);
        this.tone(ctx, bus, 783.99, 783.99, 0.1, 'triangle', now + 0.18, 0.98);
        this.tone(ctx, bus, 1046.5, 1046.5, 0.12, 'triangle', now + 0.28, 1.0);
        this.tone(ctx, bus, 1318.5, 1567.98, 0.35, 'triangle', now + 0.4, 1.0);
        break;
      case 'firework':
        this.tone(ctx, bus, 260, 720, 0.14, 'sine', now, 0.55);
        this.noiseBurst(ctx, bus, 0.22, now + 0.12, 2200, 0.32);
        break;
      case 'hammer-slam':
        // Deep cartoon thud + crunch + a squeaky spring rebound.
        this.tone(ctx, bus, 150, 52, 0.2, 'sine', now, 1.0);
        this.noiseBurst(ctx, bus, 0.1, now, 480, 0.5);
        this.tone(ctx, bus, 320, 880, 0.16, 'triangle', now + 0.13, 0.4);
        break;
      case 'claw-grab':
        // Servo chirps as the crane claw closes, then a rising winch whine.
        this.tone(ctx, bus, 1180, 1560, 0.05, 'square', now, 0.28);
        this.tone(ctx, bus, 1560, 1180, 0.05, 'square', now + 0.07, 0.28);
        this.tone(ctx, bus, 520, 1040, 0.34, 'triangle', now + 0.14, 0.5);
        break;
      case 'tornado-wind':
        this.noiseBurst(ctx, bus, 0.5, now, 900, 0.4);
        this.tone(ctx, bus, 300, 980, 0.42, 'sine', now, 0.45);
        this.tone(ctx, bus, 980, 420, 0.3, 'sine', now + 0.4, 0.4);
        break;
      case 'gift-pop':
        this.noiseBurst(ctx, bus, 0.06, now, 1800, 0.42);
        this.tone(ctx, bus, 660, 1320, 0.14, 'triangle', now + 0.02, 0.8);
        this.tone(ctx, bus, 990, 1760, 0.16, 'sine', now + 0.1, 0.7);
        break;
    }
  }

  private tone(
    ctx: AudioContext,
    destination: AudioNode,
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    startTime: number,
    gainScale = 1,
  ): void {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), startTime + duration);

    env.gain.setValueAtTime(0.001, startTime);
    env.gain.linearRampToValueAtTime(Math.max(0.002, gainScale), startTime + 0.012);
    env.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(env);
    env.connect(destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.025);
  }

  private noiseBurst(
    ctx: AudioContext,
    destination: AudioNode,
    duration: number,
    startTime: number,
    filterHz: number,
    gainScale: number,
  ): void {
    if (!this.noiseBuffer) {
      const length = Math.floor(ctx.sampleRate * 0.35);
      const buf = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterHz, startTime);
    filter.Q.setValueAtTime(1.4, startTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(gainScale, startTime);
    env.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(destination);

    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }
}
