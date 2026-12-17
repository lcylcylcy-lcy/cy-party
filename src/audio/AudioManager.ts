import type { GameSettings } from '../core/types';
import { BGMManager, type MusicSceneKey } from './BGMManager';
import { SFXManager, type SoundEffectType } from './SFXManager';

export type { MusicSceneKey, SoundEffectType };

class AudioManagerImpl {
  private ctx: AudioContext | null = null;
  private masterVolume = 0.85;
  private bgmEnabled = true;
  private bgmVolume = 0.65;
  private sfxEnabled = true;
  private sfxVolume = 0.78;
  private hapticsEnabled = true;

  private activeMusicKey: MusicSceneKey = 'silent';
  private activeBoardId = 'sunny-candy-island';

  private sfx = new SFXManager();
  private bgm = new BGMManager();

  configure(
    enabledOrSettings:
      | boolean
      | Pick<
          GameSettings,
          'masterVolume' | 'bgmEnabled' | 'bgmVolume' | 'sfxEnabled' | 'sfxVolume' | 'hapticsEnabled'
        >,
    legacyVolume?: number,
  ): void {
    if (typeof enabledOrSettings === 'boolean') {
      this.sfxEnabled = enabledOrSettings;
      if (typeof legacyVolume === 'number') {
        this.sfxVolume = Math.max(0, Math.min(1, legacyVolume));
      }
    } else {
      this.masterVolume = Math.max(0, Math.min(1, enabledOrSettings.masterVolume));
      this.bgmEnabled = enabledOrSettings.bgmEnabled;
      this.bgmVolume = Math.max(0, Math.min(1, enabledOrSettings.bgmVolume));
      this.sfxEnabled = enabledOrSettings.sfxEnabled;
      this.sfxVolume = Math.max(0, Math.min(1, enabledOrSettings.sfxVolume));
      this.hapticsEnabled = enabledOrSettings.hapticsEnabled;
    }

    const effectiveBgm = this.bgmEnabled ? this.masterVolume * this.bgmVolume : 0;
    if (effectiveBgm <= 0.005) {
      this.bgm.stop(this.ctx);
    } else if (this.activeMusicKey !== 'silent') {
      this.bgm.startTrack(
        () => this.getOrCreateContext(true),
        this.activeMusicKey,
        this.activeBoardId,
        effectiveBgm,
      );
    }
  }

  private getOrCreateContext(allowCreate = true): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx && allowCreate) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setSceneMusic(sceneKey: MusicSceneKey, boardId = this.activeBoardId): void {
    this.activeMusicKey = sceneKey;
    this.activeBoardId = boardId;
    const effectiveBgm = this.bgmEnabled ? this.masterVolume * this.bgmVolume : 0;
    if (sceneKey === 'silent' || effectiveBgm <= 0.005) {
      this.bgm.stop(this.ctx);
      return;
    }
    this.bgm.startTrack(
      () => this.getOrCreateContext(true),
      sceneKey,
      boardId,
      effectiveBgm,
    );
  }

  startBoardMusic(boardId: string): void {
    this.setSceneMusic('board', boardId);
  }

  stopBoardMusic(): void {
    if (this.activeMusicKey === 'board') {
      this.setSceneMusic('silent');
    } else {
      this.bgm.stop(this.ctx);
    }
  }

  playEventStinger(effect: SoundEffectType = 'event-trigger'): void {
    this.bgm.duckTemporarily(this.ctx, 1100);
    this.play(effect);
  }

  play(effect: SoundEffectType): void {
    if (!this.sfxEnabled) return;
    const effectiveSfx = this.masterVolume * this.sfxVolume;
    if (effectiveSfx <= 0.005) return;
    const ctx = this.getOrCreateContext(true);
    if (!ctx) return;
    this.sfx.play(ctx, ctx.destination, effect, effectiveSfx);
  }

  haptic(level: 'light' | 'medium' | 'heavy' = 'light'): void {
    if (!this.hapticsEnabled) return;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(level === 'heavy' ? [22, 18, 28] : level === 'medium' ? 18 : 10);
    } catch {
      // Ignore unsupported vibration calls
    }
  }

  getActiveMusicTrack(): { sceneKey: MusicSceneKey; boardId: string } {
    return this.bgm.getActiveTrack();
  }
}

export const audioManager = new AudioManagerImpl();
