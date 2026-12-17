import type { BoardTileDefinition, BoardTileType } from '../../board/types';
import type { EconomyPlayerResources } from '../../core/EconomySystem';

export type BoardEventCategory =
  | 'economy'
  | 'item'
  | 'party-gift'
  | 'warp'
  | 'interaction'
  | 'chain'
  | 'challenge';

export type BoardEventIconId =
  | 'candy-fireworks'
  | 'sea-breeze-tax'
  | 'drift-bottle-item'
  | 'coin-swap-whirlwind'
  | 'boost-wind'
  | 'seagull-treasure'
  | 'star-blessing-refund'
  | 'party-stipend'
  | 'interactive-gift-or-tease'
  | 'interactive-swap-duel'
  | 'chain-gold-zone'
  | 'chain-bridge-shift'
  | 'chain-discount-market'
  | 'party-roll-challenge';

export interface BoardEventConfig {
  id: BoardEventIconId;
  category: BoardEventCategory;
  title: string;
  subtitle: string;
  weight: number;
  minRound?: number;
  requiresOpponents?: boolean;
  isChain?: boolean;
  isMajor?: boolean;
}

export interface InteractiveEventChoice {
  id: string;
  label: string;
  badgeText: string;
  tone: 'positive' | 'negative' | 'star';
  kind:
    | 'accept-swap'
    | 'decline-swap'
    | 'help-lagging'
    | 'disrupt-leader'
    | 'safe-caramel'
    | 'risk-overdrive';
  targetPlayerId?: string;
}

export interface PendingInteractiveEvent {
  eventId: BoardEventIconId;
  title: string;
  subtitle: string;
  description: string;
  targetPlayerId?: string;
  targetPlayerName?: string;
  amount: number;
  options: InteractiveEventChoice[];
}

export interface PartyChallengeParticipantRoll {
  playerId: string;
  roll: number;
  bonusCoins: number;
}

export interface PartyChallengeState {
  title: string;
  subtitle: string;
  description: string;
  prizeFirst: number;
  prizeSecond: number;
  rolls: PartyChallengeParticipantRoll[];
  resolved: boolean;
  winnerIds: string[];
}

export type ActiveChainEventKind =
  | 'gold-zone'
  | 'route-detour'
  | 'discount-shop'
  | 'round-stipend';

export interface ActiveChainEventState {
  id: string;
  kind: ActiveChainEventKind;
  title: string;
  badgeText: string;
  accentHex: string;
  remainingRounds: number;
  totalRounds: number;
  affectedTileIds: string[];
  previousTileSnapshots: Record<
    string,
    { type: BoardTileType; coinDelta?: number; name: string }
  >;
  blockedTileIds: string[];
  enablesDiscountShop?: boolean;
  roundStartStipend?: number;
}

export interface ActiveBoardEvent {
  id: BoardEventIconId;
  title: string;
  subtitle: string;
  description: string;
  tone: 'positive' | 'negative' | 'info' | 'star';
  coinsDelta: number;
  receivedItemId?: string;
  otherPlayerName?: string;
  isMajor?: boolean;
  chainBadge?: string;
}

export interface EventParticipant extends EconomyPlayerResources {
  inventory: string[];
  currentTileId: string;
  activeEffects: {
    diceMode: 'normal' | 'double' | 'turbo-ten';
    dicePlus: number;
    luckyClover: boolean;
    starDiscount: boolean;
  };
}

export interface EventVisualCue {
  animationHint: 'celebrate' | 'wave' | 'jump' | 'fall' | 'idle';
  burstHex: string;
  isMajor: boolean;
}

export interface BoardEventContext {
  boardTiles: BoardTileDefinition[];
  baseBoardTiles: BoardTileDefinition[];
  activeChains: ActiveChainEventState[];
  blockedTileIds: string[];
  recentEventIds: BoardEventIconId[];
  chainStreakCount: number;
}
