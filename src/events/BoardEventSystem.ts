import type { BoardTileDefinition } from '../board/types';
import type { EconomyTransaction } from '../core/EconomySystem';
import { EventEffects } from './effects/EventEffects';
import {
  BoardEventManager,
  type BoardEventResolution,
} from './manager/BoardEventManager';
import type {
  ActiveBoardEvent,
  ActiveChainEventState,
  BoardEventIconId,
  EventParticipant,
  InteractiveEventChoice,
  PartyChallengeState,
  PendingInteractiveEvent,
} from './types/eventTypes';

export type {
  ActiveBoardEvent,
  ActiveChainEventState,
  BoardEventIconId,
  BoardEventResolution,
  EventParticipant,
  InteractiveEventChoice,
  PartyChallengeState,
  PendingInteractiveEvent,
};

export class BoardEventSystem {
  static resolveEventOrLuckyTile<T extends EventParticipant>(params: {
    tile: BoardTileDefinition;
    boardTiles: BoardTileDefinition[];
    players: T[];
    currentPlayerIndex: number;
    round: number;
    maxInventory: number;
    ledger: EconomyTransaction[];
    activeChains: ActiveChainEventState[];
    blockedTileIds: string[];
    recentEventIds: BoardEventIconId[];
    boardId?: string;
  }): BoardEventResolution<T> {
    return BoardEventManager.resolveEventOrLuckyTile(params);
  }

  static resolveInteractiveChoice = EventEffects.resolveInteractiveChoice;
  static createPartyRollChallenge = EventEffects.createPartyRollChallenge;
  static applyPartyChallengeRewards = EventEffects.applyPartyChallengeRewards;
  static activateGoldZoneChain = EventEffects.activateGoldZoneChain;
  static activateBridgeDetourChain = EventEffects.activateBridgeDetourChain;
  static activateDiscountMarketChain = EventEffects.activateDiscountMarketChain;
  static tickAndCleanupChains = EventEffects.tickAndCleanupChains;
}
