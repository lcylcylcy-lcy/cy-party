import type { MinigameDefinition, MinigameId, MinigameSceneFactory } from '../core/types';
import { createBalloonBattleScene } from '../competition/BalloonBattleScene';
import { createColorSplashScene } from '../competition/ColorSplashScene';
import { createCookingRushScene } from '../cooperative/CookingRushScene';
import { createRescueRushScene } from '../cooperative/RescueRushScene';
import { createTreasureHuntScene } from '../exploration/TreasureHuntScene';
import { createMemoryMazeScene } from '../memory/MemoryMazeScene';
import { createCandyKartRushScene } from '../racing/CandyKartRushScene';
import { createSnowSlideScene } from '../racing/SnowSlideScene';
import { createBumpArenaScene } from '../scenes/BumpArenaScene';
import { createLawnMowerScene } from '../scenes/LawnMowerScene';
import { createMemoryFlipScene } from '../scenes/MemoryFlipScene';
import { createObstacleDodgeScene } from '../scenes/ObstacleDodgeScene';
import { createRhythmReactionScene } from '../scenes/RhythmReactionScene';
import { createCandyTowerDefenseScene } from '../strategy/CandyTowerDefenseScene';
import { createSpinPlatformScene } from '../survival/SpinPlatformScene';

export interface RegisteredMinigame {
  definition: MinigameDefinition;
  createScene: MinigameSceneFactory;
}

const REGISTRY: RegisteredMinigame[] = [
  {
    // Id kept as 'coin-rush' for save/pending-minigame compatibility;
    // the game itself is now 割草大作戰 (replaced 搶金幣大作戰).
    definition: {
      id: 'coin-rush',
      name: '割草大作戰',
      category: 'all-vs-all',
      categoryLabel: '全員搶分',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 50,
      controlKind: 'joystick-action',
      shortControlHint: '割草裝滿回家卸貨才得分 · 跑錯家分數送人 · 金草 +3',
      actionLabel: '衝刺',
      previewTag: '草坪割草',
      selectionWeight: 1,
      accentHex: '#22C55E',
      secondaryHex: '#15803D',
      badgeText: '金草 +3',
    },
    createScene: createLawnMowerScene,
  },
  {
    definition: {
      id: 'obstacle-dodge',
      name: '躲避障礙',
      category: 'survival',
      categoryLabel: '生存類',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 24,
      controlKind: 'joystick-action',
      shortControlHint: '閃避隕石滾木 · 跳過旋轉棒',
      actionLabel: '跳躍',
      previewTag: '生存閃避',
      selectionWeight: 1,
      accentHex: '#0AC470',
      secondaryHex: '#078D7E',
      badgeText: '生存積分',
    },
    createScene: createObstacleDodgeScene,
  },
  {
    definition: {
      id: 'rhythm-reaction',
      name: '節奏反應',
      category: 'rhythm',
      categoryLabel: '節奏反應',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 22,
      controlKind: 'rhythm-pads',
      shortControlHint: '節拍落線點擊對應方向鍵',
      previewTag: '連擊音遊',
      selectionWeight: 1,
      accentHex: '#A855F7',
      secondaryHex: '#EC4899',
      badgeText: '連擊加分',
    },
    createScene: createRhythmReactionScene,
  },
  {
    definition: {
      id: 'memory-flip',
      name: '記憶翻牌',
      category: 'memory',
      categoryLabel: '記憶類',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 75,
      controlKind: 'card-tap',
      shortControlHint: '記住牌面點擊 3D 卡片配對',
      previewTag: '翻牌配對',
      selectionWeight: 0.9,
      accentHex: '#1689FF',
      secondaryHex: '#1D4ED8',
      badgeText: '幸運 +3',
    },
    createScene: createMemoryFlipScene,
  },
  {
    definition: {
      id: 'bump-arena',
      name: '推推大亂鬥',
      category: 'brawl',
      categoryLabel: '亂鬥競技',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 22,
      controlKind: 'joystick-action',
      shortControlHint: '衝刺撞飛對手落水',
      actionLabel: '衝刺撞',
      previewTag: '平台撞飛',
      selectionWeight: 1,
      accentHex: '#FF2E54',
      secondaryHex: '#E11D48',
      badgeText: '擊飛 +5',
    },
    createScene: createBumpArenaScene,
  },
  // Stage 9 — 10 New 3D Minigames
  {
    definition: {
      id: 'candy-kart-rush',
      name: '糖果賽車大亂鬥',
      category: 'racing',
      categoryLabel: '競速類',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 24,
      controlKind: 'joystick-action',
      shortControlHint: '左右漂移蓄力 · 按鍵噴射加速',
      actionLabel: '蓄力噴射',
      previewTag: '賽道漂移',
      selectionWeight: 1.05,
      accentHex: '#0EA5E9',
      secondaryHex: '#2563EB',
      badgeText: '極速加速',
    },
    createScene: createCandyKartRushScene,
  },
  {
    definition: {
      id: 'balloon-battle',
      name: '飛天氣球爭奪戰',
      category: 'competition',
      categoryLabel: '競技類',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 22,
      controlKind: 'joystick-action',
      shortControlHint: '移動戳粉氣球 · 金/星氣球要跳戳',
      actionLabel: '跳戳',
      previewTag: '氣球積分',
      selectionWeight: 1.05,
      accentHex: '#EC4899',
      secondaryHex: '#DB2777',
      badgeText: '星氣球 +5',
    },
    createScene: createBalloonBattleScene,
  },
  {
    definition: {
      id: 'candy-tower-defense',
      name: '糖果塔防守戰',
      category: 'strategy',
      categoryLabel: '策略類',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 24,
      controlKind: 'joystick-action',
      shortControlHint: '踩砲台啟動自動砲 · 猛擊史萊姆',
      actionLabel: '砲塔/猛擊',
      previewTag: '防禦波次',
      selectionWeight: 1,
      accentHex: '#7C3AED',
      secondaryHex: '#5B21B6',
      badgeText: '守護蛋糕',
    },
    createScene: createCandyTowerDefenseScene,
  },
  {
    definition: {
      id: 'snow-slide',
      name: '滑雪衝刺',
      category: 'racing',
      categoryLabel: '競速類',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 22,
      controlKind: 'joystick-action',
      shortControlHint: '過旗門加速 · 跳躍閃雪球',
      actionLabel: '跳躍',
      previewTag: '雪坡旗門',
      selectionWeight: 1.05,
      accentHex: '#0284C7',
      secondaryHex: '#38BDF8',
      badgeText: '旗門 +5',
    },
    createScene: createSnowSlideScene,
  },
  {
    definition: {
      id: 'rescue-rush',
      name: '搶救小動物',
      category: 'cooperative',
      categoryLabel: '合作類',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 24,
      controlKind: 'joystick-action',
      shortControlHint: '靠近按鍵抱起小動物送回帳篷 · 再按放下',
      actionLabel: '抱起/放下',
      previewTag: '團隊救援',
      isCooperative: true,
      selectionWeight: 0.95,
      accentHex: '#10B981',
      secondaryHex: '#059669',
      badgeText: '合作加成',
    },
    createScene: createRescueRushScene,
  },
  {
    definition: {
      id: 'color-splash',
      name: '魔法顏料大戰',
      category: 'competition',
      categoryLabel: '競技類',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 22,
      controlKind: 'joystick-action',
      shortControlHint: '踩地染色 · 按鍵九宮格大噴漆',
      actionLabel: '大噴漆',
      previewTag: '領地搶色',
      selectionWeight: 1.05,
      accentHex: '#8B5CF6',
      secondaryHex: '#6D28D9',
      badgeText: '九宮格染色',
    },
    createScene: createColorSplashScene,
  },
  {
    definition: {
      id: 'memory-maze',
      name: '記憶迷宮逃脫',
      category: 'memory',
      categoryLabel: '記憶類',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 24,
      controlKind: 'joystick-action',
      shortControlHint: '記住藍光安全路 · 倒數結束才起跑 · 按鍵衝刺',
      actionLabel: '衝刺',
      previewTag: '迷宮記憶',
      selectionWeight: 1,
      accentHex: '#2563EB',
      secondaryHex: '#1E40AF',
      badgeText: '先到 +6',
    },
    createScene: createMemoryMazeScene,
  },
  {
    definition: {
      id: 'spin-platform',
      name: '旋轉平台大挑戰',
      category: 'survival',
      categoryLabel: '生存類',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 24,
      controlKind: 'joystick-action',
      shortControlHint: '對抗轉盤離心力 · 跳過掃蕩橫桿',
      actionLabel: '跳躍',
      previewTag: '轉盤生存',
      selectionWeight: 1.05,
      accentHex: '#F43F5E',
      secondaryHex: '#BE123C',
      badgeText: '存活積分',
    },
    createScene: createSpinPlatformScene,
  },
  {
    definition: {
      id: 'cooking-rush',
      name: '烹飪大作戰',
      category: 'cooperative',
      categoryLabel: '合作類',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 24,
      controlKind: 'joystick-action',
      shortControlHint: '手持草莓/麵糰入烤箱 · 送出蛋糕',
      actionLabel: '拿取/料理',
      previewTag: '團隊廚房',
      isCooperative: true,
      selectionWeight: 0.95,
      accentHex: '#F97316',
      secondaryHex: '#EA580C',
      badgeText: '協力出餐',
    },
    createScene: createCookingRushScene,
  },
  {
    definition: {
      id: 'treasure-hunt',
      name: '寶藏尋找大冒險',
      category: 'exploration',
      categoryLabel: '探索類',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 24,
      controlKind: 'joystick-action',
      shortControlHint: '循閃光圈找土堆 · 按鍵挖掘寶箱',
      actionLabel: '挖掘',
      previewTag: '遺跡尋寶',
      selectionWeight: 1.05,
      accentHex: '#D97706',
      secondaryHex: '#B45309',
      badgeText: '寶箱 +6',
    },
    createScene: createTreasureHuntScene,
  },
];

export class MinigameRegistry {
  static getAll(): RegisteredMinigame[] {
    return REGISTRY;
  }

  static getDefinitions(): MinigameDefinition[] {
    return REGISTRY.map((r) => r.definition);
  }

  static getEntry(id: MinigameId): RegisteredMinigame | undefined {
    return REGISTRY.find((r) => r.definition.id === id);
  }

  static getDefinition(id: MinigameId): MinigameDefinition {
    return MinigameRegistry.getEntry(id)?.definition ?? REGISTRY[0].definition;
  }
}
