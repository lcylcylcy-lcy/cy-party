export type ScreenId =
  | 'main-menu'
  | 'player-setup'
  | 'board-game'
  | 'wardrobe'
  | 'board-select'
  | 'minigames'
  | 'collection'
  | 'records'
  | 'settings'
  | 'online';

export type CharacterAnimationId =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'land'
  | 'turn'
  | 'wave'
  | 'celebrate'
  | 'surprise'
  | 'sad'
  | 'win'
  | 'lose'
  | 'roll-dice'
  | 'use-item'
  | 'shop'
  | 'teleport'
  | 'fall'
  | 'sit';

export interface AnimationMeta {
  id: CharacterAnimationId;
  label: string;
  englishLabel: string;
  description: string;
  loop: boolean;
}

export type BoardCameraPreference = 'overview' | 'follow-player' | 'free-orbit';

export interface GameSettings {
  masterVolume: number;
  bgmEnabled: boolean;
  bgmVolume: number;
  sfxEnabled: boolean;
  sfxVolume: number;
  autoRotateStage: boolean;
  graphicsQuality: 'low' | 'medium' | 'high';
  effectsQuality: 'low' | 'medium' | 'high';
  cameraShake: 'off' | 'subtle' | 'normal';
  showControlHints: boolean;
  hapticsEnabled: boolean;
  defaultCameraMode: BoardCameraPreference;
}

export interface GameRecordEntry {
  id: string;
  playedAt: string;
  boardName: string;
  winnerName: string;
  winnerColor: string;
  playerCount: number;
  turns: number;
}
