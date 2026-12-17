export interface AudioSettingsConfig {
  masterVolume: number;
  bgmEnabled: boolean;
  bgmVolume: number;
  sfxEnabled: boolean;
  sfxVolume: number;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettingsConfig = {
  masterVolume: 0.85,
  bgmEnabled: true,
  bgmVolume: 0.65,
  sfxEnabled: true,
  sfxVolume: 0.78,
};

export function clampVolume(val: number | undefined, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.min(1, val));
}

export function normalizeAudioSettings(
  raw: Partial<AudioSettingsConfig> | undefined,
): AudioSettingsConfig {
  return {
    masterVolume: clampVolume(raw?.masterVolume, DEFAULT_AUDIO_SETTINGS.masterVolume),
    bgmEnabled:
      typeof raw?.bgmEnabled === 'boolean' ? raw.bgmEnabled : DEFAULT_AUDIO_SETTINGS.bgmEnabled,
    bgmVolume: clampVolume(raw?.bgmVolume, DEFAULT_AUDIO_SETTINGS.bgmVolume),
    sfxEnabled:
      typeof raw?.sfxEnabled === 'boolean' ? raw.sfxEnabled : DEFAULT_AUDIO_SETTINGS.sfxEnabled,
    sfxVolume: clampVolume(raw?.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume),
  };
}
