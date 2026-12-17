import { DEFAULT_AUDIO_SETTINGS } from '../settings/AudioSettings';
import { DEFAULT_GRAPHICS_SETTINGS } from '../settings/GraphicsSettings';
import type { AnimationMeta, GameSettings } from './types';

export const ANIMATION_LIST: AnimationMeta[] = [
  { id: 'idle', label: '待機', englishLabel: 'Idle', description: '自然呼吸與微小動作', loop: true },
  { id: 'walk', label: '行走', englishLabel: 'Walk', description: '輕快踩踏前進', loop: true },
  { id: 'run', label: '跑步', englishLabel: 'Run', description: '前傾全力衝刺', loop: true },
  { id: 'jump', label: '跳躍', englishLabel: 'Jump', description: '蓄力起跳與落地緩衝', loop: true },
  { id: 'land', label: '落地', englishLabel: 'Land', description: '雙膝微蹲吸震站穩', loop: false },
  { id: 'turn', label: '轉身', englishLabel: 'Turn', description: '靈巧踏步轉向', loop: false },
  { id: 'wave', label: '揮手', englishLabel: 'Wave', description: '熱情打招呼', loop: true },
  { id: 'celebrate', label: '慶祝', englishLabel: 'Celebrate', description: '雙手歡呼開懷跳躍', loop: true },
  { id: 'surprise', label: '驚訝', englishLabel: 'Surprise', description: '嚇一跳微彈跳', loop: false },
  { id: 'sad', label: '失落', englishLabel: 'Sad', description: '垂肩嘆氣搖頭', loop: true },
  { id: 'win', label: '勝利', englishLabel: 'Win', description: '冠軍振臂喝采', loop: true },
  { id: 'lose', label: '失敗', englishLabel: 'Lose', description: '沮喪抱頭低落', loop: true },
  { id: 'roll-dice', label: '擲骰', englishLabel: 'Roll Dice', description: '蓄力跳起拍擊骰子', loop: false },
  { id: 'use-item', label: '用道具', englishLabel: 'Use Item', description: '雙手舉高閃耀發動', loop: false },
  { id: 'shop', label: '購物', englishLabel: 'Shop', description: '開心拍手挑選', loop: false },
  { id: 'teleport', label: '傳送', englishLabel: 'Teleport', description: '輕盈旋轉躍入光束', loop: false },
  { id: 'fall', label: '跌倒', englishLabel: 'Fall', description: '滑倒後爬起拍拍身體', loop: true },
];

export const DEFAULT_SETTINGS: GameSettings = {
  ...DEFAULT_AUDIO_SETTINGS,
  ...DEFAULT_GRAPHICS_SETTINGS,
  defaultCameraMode: 'follow-player',
};
