export type BoardTileType =
  | 'start'
  | 'normal'
  | 'coin'
  | 'minus'
  | 'item'
  | 'event'
  | 'shop'
  | 'star'
  | 'warp'
  | 'battle'
  | 'lucky'
  | 'chain-bonus'
  | 'random-warp'
  | 'coin-swap'
  | 'item-boost'
  | 'route-shift'
  | 'party-challenge'
  | 'thief-shop';

export type BoardMechanicTag =
  | 'cloud-gate'
  | 'cloud-boost'
  | 'rainbow-bridge'
  | 'conveyor-forward'
  | 'gear-shift'
  | 'factory-risk'
  | 'current-boost'
  | 'pearl-shell'
  | 'sea-portal'
  | 'carousel-spin'
  | 'fireworks-jackpot';

export interface BoardTileMechanicMeta {
  /** Cloud Kingdom: opens when (round % gateCycle) is in openOnRemainder */
  gateCycle?: number;
  openOnRemainder?: number[];
  /** Cloud / Current: extra steps propelled forward on landing */
  boostSteps?: number;
  /** Conveyor belt / ocean current chain target tile */
  beltTargetId?: string;
  /** Factory rotating gear: alternates tile type by round parity */
  shiftAlternateType?: BoardTileType;
  shiftAlternateCoinDelta?: number;
  shiftAlternateName?: string;
  /** Undersea Pearl Shell bonus coins */
  pearlCoins?: number;
  /** Undersea Coral Portal destination */
  portalTargetId?: string;
}

export interface BoardTileDefinition {
  id: string;
  index: number;
  name: string;
  type: BoardTileType;
  position: [number, number, number];
  nextTileIds: string[];
  branchLabels?: Record<string, string>;
  coinDelta?: number;
  warpTargetId?: string;
  isBridge?: boolean;
  elevation?: number;
  mechanicTag?: BoardMechanicTag;
  mechanicMeta?: BoardTileMechanicMeta;
}

export interface BranchPreviewOption {
  optionTileId: string;
  label: string;
  remainingSteps: number;
  pathTileIds: string[];
  possibleEndings: BoardTileDefinition[];
  isAmbiguous: boolean;
  passesStart: boolean;
  passesStarShop: boolean;
}

export type BoardDifficulty = 'easy' | 'normal' | 'hard';

export interface BoardFeatureTag {
  icon:
    | 'star'
    | 'shop'
    | 'bridge'
    | 'gear'
    | 'pearl'
    | 'cloud'
    | 'portal'
    | 'duel'
    | 'moon';
  label: string;
}

export interface BoardUnlockCondition {
  id: string;
  unlockedByDefault: boolean;
  requirementLabel: string;
  /** Threshold criteria checked by BoardProgressionService */
  minMatchesCompleted?: number;
  minMinigameWins?: number;
  minTotalStars?: number;
  minUniqueBoardsPlayed?: number;
}

export interface BoardAudioProfile {
  bgmTempoBpm: number;
  scaleNotesHz: number[];
  bassNotesHz: number[];
  leadWave: OscillatorType;
  ambientKind: 'breeze' | 'chime' | 'steam' | 'bubbles';
}

export interface BoardEnvironmentConfig {
  id: string;
  name: string;
  subtitle: string;
  difficulty: BoardDifficulty;
  difficultyLabel: string;
  themeColor: string;
  accentColor: string;
  tileCount: number;
  /**
   * Fixed match settings for this board (li: 每個地圖固定輪數那些東西).
   * Picking the board locks totalRounds / startingCoins / starPrice to
   * these values; players no longer adjust them in setup.
   */
  fixedRounds: number;
  startingCoins: number;
  starPrice: number;
  description: string;
  mechanicSummary: string;
  mechanicHints: string[];
  features: BoardFeatureTag[];
  unlockCondition: BoardUnlockCondition;
  audioProfile: BoardAudioProfile;
  overviewCamera: {
    target: [number, number, number];
    position: [number, number, number];
  };
  previewPresets: {
    id: string;
    label: string;
    target: [number, number, number];
    position: [number, number, number];
  }[];
}

export interface BoardDefinition {
  id: string;
  name: string;
  subtitle: string;
  startTileId: string;
  starPrice: number;
  starCandidateTileIds: string[];
  tiles: BoardTileDefinition[];
}

export interface BoardThemeDefinition {
  id: string;
  name: string;
  subtitle: string;
  themeColor: string;
  plannedTiles: number;
  status: 'playable' | 'upcoming';
  description: string;
  difficulty?: BoardDifficulty;
  difficultyLabel?: string;
  mechanicHints?: string[];
  features?: BoardFeatureTag[];
}

export const TILE_TYPE_META: Record<
  BoardTileType,
  { label: string; color: string; summary: string }
> = {
  start: { label: '起點', color: '#FF2E54', summary: '經過可獲得 +5 金幣補給' },
  normal: { label: '一般格', color: '#F5EFE4', summary: '安全休息格，沒有特殊事件' },
  coin: { label: '金幣格', color: '#FFB800', summary: '獲得閃亮金幣獎勵' },
  minus: { label: '負面格', color: '#7C3AED', summary: '踩中陷阱失去部分金幣' },
  item: { label: '道具格', color: '#1689FF', summary: '隨機抽出一件派對道具' },
  event: { label: '事件格', color: '#D946EF', summary: '觸發驚喜隨機派對事件' },
  shop: { label: '商店格', color: '#0AC470', summary: '可使用金幣選購派對道具' },
  star: { label: '星星格', color: '#FFD21F', summary: '可直接花費 20 金幣購買星星' },
  warp: { label: '傳送格', color: '#00B8D9', summary: '透過傳送門移動至指定區域' },
  battle: { label: '對戰格', color: '#FF6A1A', summary: '發起骰子比大小爭奪金幣獎池' },
  lucky: { label: '幸運格', color: '#10B981', summary: '獲得隨機幸運祝福與獎勵' },
  'chain-bonus': { label: '連鎖格', color: '#F59E0B', summary: '全場累積踩踏越多次，金幣紅利越高' },
  'random-warp': { label: '隨機傳送', color: '#06B6D4', summary: '奇幻傳送至島上隨機特殊格' },
  'coin-swap': { label: '金幣交換', color: '#EC4899', summary: '可選擇與對手進行金幣交換挑戰' },
  'item-boost': { label: '道具強化', color: '#3B82F6', summary: '免費獲得進階道具或強化金幣' },
  'route-shift': { label: '路線轉換', color: '#14B8A6', summary: '觸發跨回合路線與格子狀態變化' },
  'party-challenge': { label: '派對挑戰', color: '#F43F5E', summary: '全員即時比骰子，奪取最高金幣獎池' },
  'thief-shop': { label: '偷竊商店', color: '#1E293B', summary: '免費偷對手金幣，或花 40 金幣偷 1 顆星星' },
};
