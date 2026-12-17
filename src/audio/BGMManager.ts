import { BoardRegistry } from '../board/BoardRegistry';

export type MusicSceneKey =
  | 'main-menu'
  | 'player-setup'
  | 'wardrobe'
  | 'board-select'
  | 'board'
  | 'minigame-racing'
  | 'minigame-survival'
  | 'minigame-memory'
  | 'minigame-action'
  | 'minigame-coop'
  | 'ceremony'
  | 'champion'
  | 'silent';

interface TrackPreset {
  bpm: number;
  leadWave: OscillatorType;
  bassWave: OscillatorType;
  leadScale: number[];
  bassLine: number[];
  pattern: number[];
  shimmer?: 'chime' | 'bubbles' | 'steam' | 'sparkle' | 'pulse';
}

const STATIC_TRACKS: Record<Exclude<MusicSceneKey, 'board' | 'silent'>, TrackPreset> = {
  'main-menu': {
    bpm: 118,
    leadWave: 'triangle',
    bassWave: 'sine',
    leadScale: [523.25, 587.33, 659.25, 783.99, 880, 1046.5],
    bassLine: [130.81, 164.81, 196.0, 146.83],
    pattern: [0, 2, 3, 5, 4, 3, 2, 1],
    shimmer: 'sparkle',
  },
  'player-setup': {
    bpm: 124,
    leadWave: 'sine',
    bassWave: 'triangle',
    leadScale: [587.33, 659.25, 783.99, 880, 1046.5, 1174.66],
    bassLine: [146.83, 196.0, 220.0, 174.61],
    pattern: [0, 1, 3, 2, 4, 3, 5, 2],
    shimmer: 'chime',
  },
  wardrobe: {
    bpm: 102,
    leadWave: 'sine',
    bassWave: 'sine',
    leadScale: [440, 523.25, 587.33, 659.25, 783.99, 880],
    bassLine: [110, 146.83, 164.81, 130.81],
    pattern: [0, 2, 4, 3, 1, 3, 5, 2],
    shimmer: 'chime',
  },
  'board-select': {
    bpm: 110,
    leadWave: 'triangle',
    bassWave: 'sine',
    leadScale: [493.88, 587.33, 659.25, 739.99, 880, 987.77],
    bassLine: [123.47, 146.83, 164.81, 185.0],
    pattern: [0, 2, 3, 5, 4, 2, 1, 3],
    shimmer: 'sparkle',
  },
  'minigame-racing': {
    bpm: 146,
    leadWave: 'sawtooth',
    bassWave: 'triangle',
    leadScale: [523.25, 659.25, 783.99, 880, 1046.5, 1174.66],
    bassLine: [130.81, 130.81, 164.81, 196.0],
    pattern: [0, 2, 4, 5, 3, 4, 5, 2],
    shimmer: 'pulse',
  },
  'minigame-survival': {
    bpm: 136,
    leadWave: 'square',
    bassWave: 'triangle',
    leadScale: [440, 493.88, 523.25, 659.25, 698.46, 880],
    bassLine: [110, 123.47, 130.81, 164.81],
    pattern: [0, 2, 1, 4, 3, 5, 2, 1],
    shimmer: 'pulse',
  },
  'minigame-memory': {
    bpm: 108,
    leadWave: 'sine',
    bassWave: 'sine',
    leadScale: [523.25, 587.33, 659.25, 783.99, 880, 1046.5],
    bassLine: [130.81, 174.61, 196.0, 146.83],
    pattern: [0, 2, 1, 3, 2, 4, 3, 1],
    shimmer: 'chime',
  },
  'minigame-action': {
    bpm: 132,
    leadWave: 'triangle',
    bassWave: 'triangle',
    leadScale: [587.33, 659.25, 783.99, 880, 1046.5, 1174.66],
    bassLine: [146.83, 196.0, 220.0, 164.81],
    pattern: [0, 3, 2, 5, 4, 2, 3, 1],
    shimmer: 'sparkle',
  },
  'minigame-coop': {
    bpm: 126,
    leadWave: 'triangle',
    bassWave: 'sine',
    leadScale: [523.25, 659.25, 783.99, 880, 1046.5, 1318.5],
    bassLine: [130.81, 174.61, 196.0, 220.0],
    pattern: [0, 2, 4, 3, 5, 4, 2, 1],
    shimmer: 'sparkle',
  },
  ceremony: {
    bpm: 114,
    leadWave: 'triangle',
    bassWave: 'sine',
    leadScale: [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5],
    bassLine: [130.81, 196.0, 220.0, 174.61],
    pattern: [0, 2, 4, 5, 4, 2, 3, 5],
    shimmer: 'sparkle',
  },
  champion: {
    bpm: 128,
    leadWave: 'triangle',
    bassWave: 'triangle',
    leadScale: [587.33, 739.99, 880, 987.77, 1174.66, 1479.98],
    bassLine: [146.83, 220.0, 246.94, 196.0],
    pattern: [0, 2, 4, 5, 5, 4, 2, 5],
    shimmer: 'sparkle',
  },
};

export class BGMManager {
  private activeKey: MusicSceneKey = 'silent';
  private activeBoardId = 'sunny-candy-island';
  private timerId: number | null = null;
  private step = 0;
  private bgmBus: GainNode | null = null;
  private targetVolume = 0;
  private duckFactor = 1;
  private duckTimeoutId: number | null = null;

  private ensureBus(ctx: AudioContext): GainNode {
    if (!this.bgmBus || this.bgmBus.context !== ctx) {
      this.bgmBus = ctx.createGain();
      this.bgmBus.gain.setValueAtTime(0.0001, ctx.currentTime);
      this.bgmBus.connect(ctx.destination);
    }
    return this.bgmBus;
  }

  getActiveTrack(): { sceneKey: MusicSceneKey; boardId: string } {
    return { sceneKey: this.activeKey, boardId: this.activeBoardId };
  }

  setTargetVolume(ctx: AudioContext | null, volume: number, fadeSec = 0.35): void {
    this.targetVolume = Math.max(0, Math.min(1, volume));
    if (!ctx || !this.bgmBus || this.bgmBus.context !== ctx) return;
    const now = ctx.currentTime;
    const desired = Math.max(0.0001, this.targetVolume * this.duckFactor * 0.055);
    this.bgmBus.gain.cancelScheduledValues(now);
    this.bgmBus.gain.setValueAtTime(Math.max(0.0001, this.bgmBus.gain.value), now);
    this.bgmBus.gain.linearRampToValueAtTime(desired, now + fadeSec);
  }

  startTrack(
    getCtx: () => AudioContext | null,
    sceneKey: MusicSceneKey,
    boardId: string,
    volume: number,
  ): void {
    const unchanged =
      this.activeKey === sceneKey &&
      (sceneKey !== 'board' || this.activeBoardId === boardId) &&
      this.timerId !== null;
    if (unchanged) {
      this.setTargetVolume(getCtx(), volume, 0.25);
      return;
    }

    this.activeKey = sceneKey;
    this.activeBoardId = boardId;
    this.targetVolume = Math.max(0, Math.min(1, volume));

    if (sceneKey === 'silent' || this.targetVolume <= 0.005) {
      this.stop(getCtx());
      return;
    }

    this.clearTimer();
    this.step = 0;

    const ctx = getCtx();
    if (ctx && this.bgmBus && this.bgmBus.context === ctx) {
      const now = ctx.currentTime;
      this.bgmBus.gain.cancelScheduledValues(now);
      this.bgmBus.gain.setValueAtTime(Math.max(0.0001, this.bgmBus.gain.value), now);
      this.bgmBus.gain.linearRampToValueAtTime(0.0001, now + 0.14);
      this.bgmBus.gain.linearRampToValueAtTime(
        Math.max(0.0001, this.targetVolume * this.duckFactor * 0.055),
        now + 0.55,
      );
    }

    this.scheduleLoop(getCtx);
  }

  duckTemporarily(ctx: AudioContext | null, durationMs = 1100): void {
    this.duckFactor = 0.35;
    this.setTargetVolume(ctx, this.targetVolume, 0.12);
    if (this.duckTimeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.duckTimeoutId);
    }
    if (typeof window !== 'undefined') {
      this.duckTimeoutId = window.setTimeout(() => {
        this.duckFactor = 1;
        this.setTargetVolume(ctx, this.targetVolume, 0.45);
      }, durationMs);
    }
  }

  stop(ctx: AudioContext | null): void {
    this.clearTimer();
    if (ctx && this.bgmBus && this.bgmBus.context === ctx) {
      const now = ctx.currentTime;
      this.bgmBus.gain.cancelScheduledValues(now);
      this.bgmBus.gain.setValueAtTime(Math.max(0.0001, this.bgmBus.gain.value), now);
      this.bgmBus.gain.linearRampToValueAtTime(0.0001, now + 0.25);
    }
  }

  private clearTimer(): void {
    if (this.timerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.timerId);
    }
    this.timerId = null;
  }

  private resolvePreset(): TrackPreset {
    if (this.activeKey === 'board') {
      const p = BoardRegistry.getConfig(this.activeBoardId).audioProfile;
      return {
        bpm: p.bgmTempoBpm,
        leadWave: p.leadWave,
        bassWave: 'sine',
        leadScale: p.scaleNotesHz,
        bassLine: p.bassNotesHz,
        pattern: [0, 3, 1, 4, 2, 5, 3, 1],
        shimmer:
          p.ambientKind === 'bubbles'
            ? 'bubbles'
            : p.ambientKind === 'chime'
              ? 'chime'
              : p.ambientKind === 'steam'
                ? 'steam'
                : 'sparkle',
      };
    }
    if (this.activeKey === 'silent') {
      return STATIC_TRACKS['main-menu'];
    }
    return STATIC_TRACKS[this.activeKey];
  }

  private scheduleLoop(getCtx: () => AudioContext | null): void {
    if (typeof window === 'undefined') return;
    if (this.activeKey === 'silent' || this.targetVolume <= 0.005) {
      this.clearTimer();
      return;
    }

    const preset = this.resolvePreset();
    const stepMs = Math.round((60000 / preset.bpm) * 0.5);
    const ctx = getCtx();

    if (ctx && ctx.state === 'running') {
      const bus = this.ensureBus(ctx);
      const desiredGain = Math.max(0.0001, this.targetVolume * this.duckFactor * 0.055);
      if (Math.abs(bus.gain.value - desiredGain) > 0.015) {
        bus.gain.setTargetAtTime(desiredGain, ctx.currentTime, 0.12);
      }

      const now = ctx.currentTime;
      const scale = preset.leadScale;
      const bass = preset.bassLine;
      const patIdx = preset.pattern[this.step % preset.pattern.length] % scale.length;
      const leadFreq = scale[patIdx];

      if (this.step % 2 === 0 || this.step % 5 === 0) {
        const gain = preset.leadWave === 'sawtooth' || preset.leadWave === 'square' ? 0.36 : 0.7;
        this.playNote(ctx, bus, leadFreq, 0.22, preset.leadWave, now, gain);
      }

      if (this.step % 4 === 0) {
        const bassFreq = bass[Math.floor(this.step / 4) % bass.length];
        this.playNote(ctx, bus, bassFreq, 0.36, preset.bassWave, now, 0.85);
      }

      if (this.step % 8 === 0) {
        if (preset.shimmer === 'bubbles') {
          this.playNote(ctx, bus, 987.77, 0.14, 'sine', now + 0.04, 0.3);
        } else if (preset.shimmer === 'chime') {
          this.playNote(ctx, bus, 1318.5, 0.24, 'sine', now + 0.04, 0.28);
        } else if (preset.shimmer === 'steam') {
          this.playNote(ctx, bus, 220, 0.16, 'triangle', now + 0.04, 0.26);
        } else if (preset.shimmer === 'pulse') {
          this.playNote(ctx, bus, bass[0] * 2, 0.08, 'triangle', now + 0.02, 0.32);
        } else {
          this.playNote(ctx, bus, scale[scale.length - 1], 0.18, 'sine', now + 0.05, 0.26);
        }
      }
    }

    this.step = (this.step + 1) % 32;
    this.timerId = window.setTimeout(() => {
      this.scheduleLoop(getCtx);
    }, stepMs);
  }

  private playNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    dur: number,
    type: OscillatorType,
    startTime: number,
    gainScale: number,
  ): void {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    env.gain.setValueAtTime(0.001, startTime);
    env.gain.linearRampToValueAtTime(gainScale, startTime + 0.014);
    env.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    osc.connect(env);
    env.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.025);
  }
}
