export type QualityTier = 'low' | 'medium' | 'high';
export type CameraShakeLevel = 'off' | 'subtle' | 'normal';

export interface GraphicsSettingsConfig {
  graphicsQuality: QualityTier;
  effectsQuality: QualityTier;
  cameraShake: CameraShakeLevel;
  showControlHints: boolean;
  hapticsEnabled: boolean;
  autoRotateStage: boolean;
}

export const DEFAULT_GRAPHICS_SETTINGS: GraphicsSettingsConfig = {
  graphicsQuality: 'high',
  effectsQuality: 'high',
  cameraShake: 'normal',
  showControlHints: true,
  hapticsEnabled: true,
  autoRotateStage: true,
};

export function normalizeQualityTier(
  raw: string | undefined,
  fallback: QualityTier = 'high',
): QualityTier {
  if (raw === 'low' || raw === 'medium' || raw === 'high') return raw;
  if (raw === 'balanced') return 'medium';
  return fallback;
}

export function normalizeCameraShake(
  raw: string | undefined,
  fallback: CameraShakeLevel = 'normal',
): CameraShakeLevel {
  if (raw === 'off' || raw === 'subtle' || raw === 'normal') return raw;
  return fallback;
}

export function getCameraShakeScale(level: CameraShakeLevel): number {
  switch (level) {
    case 'off':
      return 0;
    case 'subtle':
      return 0.45;
    case 'normal':
      return 1;
  }
}
