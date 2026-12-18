import { BoardRegistry } from '../board/BoardRegistry';
import { BoardSystem } from '../board/BoardSystem';
import type { BoardDefinition, BoardThemeDefinition } from '../board/types';
import type { MinigameRewardTier, PartyGameRules } from '../match/MatchData';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  normalizePlayerConfig,
} from '../players/PlayerManager';
import type { PlayerConfig } from '../players/types';

export const PARTY_ROUND_OPTIONS = [3, 5, 10, 15, 20] as const;
export const STARTING_COIN_OPTIONS = [10, 15, 20, 30] as const;
export const STAR_PRICE_OPTIONS = [10, 15, 20, 25] as const;

export const MINIGAME_REWARD_TIER_META: Record<
  MinigameRewardTier,
  { label: string; rewards: readonly [number, number, number, number]; summary: string }
> = {
  light: {
    label: '輕量',
    rewards: [6, 4, 2, 1],
    summary: '6 / 4 / 2 / 1 金幣',
  },
  standard: {
    label: '標準',
    rewards: [10, 6, 3, 1],
    summary: '10 / 6 / 3 / 1 金幣',
  },
  rich: {
    label: '豐厚',
    rewards: [15, 9, 5, 2],
    summary: '15 / 9 / 5 / 2 金幣',
  },
};

export const DEFAULT_PARTY_RULES: PartyGameRules = {
  boardId: 'sunny-candy-island',
  totalRounds: 10,
  startingCoins: 15,
  starPrice: 20,
  minigameRewardTier: 'standard',
  specialEventsEnabled: true,
  finalAwardsEnabled: true,
};

export interface PartyMatchLaunchConfig {
  players: PlayerConfig[];
  rules: PartyGameRules;
  board: BoardDefinition;
}

export class PartyModeManager {
  static getAvailableBoards(): BoardThemeDefinition[] {
    return BoardSystem.getPlannedBoards();
  }

  /**
   * Rule update for picking a board in setup. Boards with a
   * `recommendedRounds` (e.g. the big Moonlight Carnival long-match map)
   * raise totalRounds to at least the recommendation at pick time; the
   * player can still lower it afterwards, and the global default is
   * unchanged for other boards.
   */
  static getBoardSelectionRuleUpdate(
    boardId: string,
    currentTotalRounds: number,
  ): Partial<PartyGameRules> {
    const recommended = BoardRegistry.getConfig(boardId).recommendedRounds;
    if (typeof recommended === 'number' && currentTotalRounds < recommended) {
      return { boardId, totalRounds: recommended };
    }
    return { boardId };
  }

  static getMinigameRewardTable(tier: MinigameRewardTier): readonly [number, number, number, number] {
    return MINIGAME_REWARD_TIER_META[tier]?.rewards ?? MINIGAME_REWARD_TIER_META.standard.rewards;
  }

  static normalizeRules(partial?: Partial<PartyGameRules> | null): PartyGameRules {
    const raw = partial ?? {};
    const boards = BoardSystem.getPlannedBoards();
    const selectedBoard = boards.find((b) => b.id === raw.boardId && b.status === 'playable');
    const boardId = selectedBoard ? selectedBoard.id : DEFAULT_PARTY_RULES.boardId;

    const totalRounds =
      typeof raw.totalRounds === 'number' && Number.isFinite(raw.totalRounds)
        ? Math.max(1, Math.min(30, Math.round(raw.totalRounds)))
        : DEFAULT_PARTY_RULES.totalRounds;

    const startingCoins =
      typeof raw.startingCoins === 'number' && Number.isFinite(raw.startingCoins)
        ? Math.max(0, Math.min(100, Math.round(raw.startingCoins)))
        : DEFAULT_PARTY_RULES.startingCoins;

    const starPrice =
      typeof raw.starPrice === 'number' && Number.isFinite(raw.starPrice)
        ? Math.max(5, Math.min(50, Math.round(raw.starPrice)))
        : DEFAULT_PARTY_RULES.starPrice;

    const minigameRewardTier: MinigameRewardTier =
      raw.minigameRewardTier === 'light' || raw.minigameRewardTier === 'rich'
        ? raw.minigameRewardTier
        : 'standard';

    return {
      boardId,
      totalRounds,
      startingCoins,
      starPrice,
      minigameRewardTier,
      specialEventsEnabled:
        typeof raw.specialEventsEnabled === 'boolean'
          ? raw.specialEventsEnabled
          : DEFAULT_PARTY_RULES.specialEventsEnabled,
      finalAwardsEnabled:
        typeof raw.finalAwardsEnabled === 'boolean'
          ? raw.finalAwardsEnabled
          : DEFAULT_PARTY_RULES.finalAwardsEnabled,
    };
  }

  static validatePlayers(players: PlayerConfig[]): PlayerConfig[] {
    const clamped = players.slice(0, MAX_PLAYERS);
    if (clamped.length < MIN_PLAYERS) {
      return [normalizePlayerConfig({}, 0)];
    }
    return clamped.map((p, idx) => normalizePlayerConfig(p, idx));
  }

  static buildLaunchConfig(
    players: PlayerConfig[],
    rules?: Partial<PartyGameRules> | null,
  ): PartyMatchLaunchConfig {
    const normalizedPlayers = PartyModeManager.validatePlayers(players);
    const normalizedRules = PartyModeManager.normalizeRules(rules);
    const baseBoard = BoardSystem.getPlayableBoard(normalizedRules.boardId);
    const board: BoardDefinition = {
      ...baseBoard,
      starPrice: normalizedRules.starPrice,
      tiles: baseBoard.tiles.map((t) => ({
        ...t,
        position: [...t.position] as [number, number, number],
        nextTileIds: [...t.nextTileIds],
        branchLabels: t.branchLabels ? { ...t.branchLabels } : undefined,
      })),
    };

    return {
      players: normalizedPlayers,
      rules: normalizedRules,
      board,
    };
  }
}
