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
import { createTeamSoccerScene } from '../team/TeamSoccerScene';
import { createTeamFaceScene } from '../team/TeamFaceScene';
import { createKingHuntScene } from '../team/KingHuntScene';
import { createKingStompScene } from '../team/KingStompScene';
import { createFruitSliceScene } from '../ads/FruitSliceScene';
import { createStackTowerScene } from '../ads/StackTowerScene';
import { createDubaiQmochiScene } from '../ads/DubaiQmochiScene';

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
  {
    definition: {
      id: 'team-soccer',
      name: '傳球射門大作戰',
      category: 'team-2v2',
      categoryLabel: '2v2 團隊戰',
      minPlayers: 4,
      maxPlayers: 4,
      durationSeconds: 45,
      controlKind: 'joystick-action',
      shortControlHint: '2v2 · 傳給隊友再射門得分更高 · 按鍵傳球/射門/鏟球',
      actionLabel: '傳球/射門',
      previewTag: '雙人足球',
      selectionWeight: 1.1,
      teamMode: '2v2',
      accentHex: '#16A34A',
      secondaryHex: '#2563EB',
      badgeText: '助攻 +2',
    },
    createScene: createTeamSoccerScene,
  },
  {
    // Id kept as 'team-carry' for save/pending-minigame compatibility;
    // the game itself is now 雙人拼臉大作戰 (replaced 雙人搬運大作戰).
    definition: {
      id: 'team-carry',
      name: '雙人拼臉大作戰',
      category: 'team-2v2',
      categoryLabel: '2v2 團隊戰',
      minPlayers: 4,
      maxPlayers: 4,
      durationSeconds: 60,
      controlKind: 'axis-buttons',
      shortControlHint: '2v2 臉譜吊臂 · 三輪梗圖拼臉（14種目標臉）· 一人只有左右鍵一人只有上下鍵 · 每件 5 秒自動放下 · 看示意圖比準確度%',
      actionLabel: '移動吊臂',
      previewTag: '雙人拼臉',
      selectionWeight: 1.1,
      teamMode: '2v2',
      accentHex: '#FF4D8D',
      secondaryHex: '#A855F7',
      badgeText: '準確度 %',
    },
    createScene: createTeamFaceScene,
  },
  {
    definition: {
      id: 'king-hunt',
      name: '王者追捕',
      category: 'team-1v3',
      categoryLabel: '1v3 王者挑戰',
      minPlayers: 4,
      maxPlayers: 4,
      durationSeconds: 45,
      controlKind: 'joystick-action',
      shortControlHint: '1v3 · 王者衝刺抓人關籠 · 挑戰者撿金幣救隊友',
      actionLabel: '衝刺',
      previewTag: '王者抓人',
      selectionWeight: 1.1,
      teamMode: '1v3',
      accentHex: '#F59E0B',
      secondaryHex: '#B45309',
      badgeText: '救援 +3',
    },
    createScene: createKingHuntScene,
  },
  {
    definition: {
      id: 'king-stomp',
      name: '巨人踩踏',
      category: 'team-1v3',
      categoryLabel: '1v3 王者挑戰',
      minPlayers: 4,
      maxPlayers: 4,
      durationSeconds: 40,
      controlKind: 'joystick-action',
      shortControlHint: '1v3 · 王者跳踩震波 · 挑戰者跳過光圈撿星星踩機關',
      actionLabel: '跳躍踩踏',
      previewTag: '巨人震波',
      selectionWeight: 1.1,
      teamMode: '1v3',
      accentHex: '#DC2626',
      secondaryHex: '#7C2D12',
      badgeText: '鐵砧反擊',
    },
    createScene: createKingStompScene,
  },
  {
    definition: {
      id: 'fruit-slice',
      name: '切水果大亂鬥',
      category: 'all-vs-all',
      categoryLabel: '全員搶分',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 38,
      controlKind: 'swipe-touch',
      shortControlHint: '只看自己的畫面 · 手指滑動揮刀切水果 · 連切 3 次 +2 · 炸彈別切',
      actionLabel: '揮刀',
      previewTag: '連切水果',
      selectionWeight: 1.15,
      accentHex: '#FF8A3D',
      secondaryHex: '#FF2E54',
      badgeText: '連擊 +2',
    },
    createScene: createFruitSliceScene,
  },
  {
    definition: {
      id: 'stack-tower',
      name: '疊高高大作戰',
      category: 'all-vs-all',
      categoryLabel: '全員搶分',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 30,
      controlKind: 'button-only',
      shortControlHint: '只看自己的塔 · 方塊左右擺抓時機放下 · 鏡頭跟著往上',
      actionLabel: '放下方塊',
      previewTag: '疊疊樂',
      selectionWeight: 1.15,
      accentHex: '#00C2FF',
      secondaryHex: '#2563EB',
      badgeText: 'PERFECT +3',
    },
    createScene: createStackTowerScene,
  },
  {
    definition: {
      id: 'dubai-qmochi',
      name: '杜拜巧克力Q餅製作',
      category: 'cooperative',
      categoryLabel: '製作類',
      minPlayers: 1,
      maxPlayers: 4,
      durationSeconds: 60,
      controlKind: 'touch-maker',
      shortControlHint: '只看自己的製作台 · 手指轉圈拌餡、左右搓揉、點按封口、上下拖裹醬、連點撒料',
      actionLabel: '觸控製作',
      previewTag: 'Q餅製作',
      selectionWeight: 1.15,
      accentHex: '#7FB069',
      secondaryHex: '#5C3317',
      badgeText: '完美工藝 +2',
    },
    createScene: createDubaiQmochiScene,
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
    // 已移除的遊戲（spin-platform / pin-pull）：舊存檔若待打該場，改打替代遊戲。
    const effectiveId = id === 'spin-platform' ? 'obstacle-dodge'
      : id === 'pin-pull' ? 'fruit-slice' : id;
    return REGISTRY.find((r) => r.definition.id === effectiveId);
  }

  static getDefinition(id: MinigameId): MinigameDefinition {
    return MinigameRegistry.getEntry(id)?.definition ?? REGISTRY[0].definition;
  }
}
