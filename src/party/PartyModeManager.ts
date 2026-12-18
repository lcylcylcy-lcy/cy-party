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

// totalRounds / startingCoins / starPrice mirror sunny-candy-island's fixed
// board settings; normalizeRules always re-derives them from the board config.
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
   * Rule update for picking a board in setup. Every board has fixed
   * rounds / starting coins / star price (li: 每個地圖固定輪數那些東西),
   * so picking a board locks those three values to the board's settings.
   */
  static getBoardSelectionRuleUpdate(boardId: string): Partial<PartyGameRules> {
    const cfg = BoardRegistry.getConfig(boardId);
    return {
      boardId,
      totalRounds: cfg.fixedRounds,
      startingCoins: cfg.startingCoins,
      starPrice: cfg.starPrice,
    };
  }

  /** Fixed per-board settings, for display in board select / setup. */
  static getBoardFixedSettings(boardId: string): {
    totalRounds: number;
    startingCoins: number;
    starPrice: number;
  } {
    const cfg = BoardRegistry.getConfig(boardId);
    return {
      totalRounds: cfg.fixedRounds,
      startingCoins: cfg.startingCoins,
      starPrice: cfg.starPrice,
    };
  }

  static getMinigameRewardTable(tier: MinigameRewardTier): readonly [number, number, number, number] {
    return MINIGAME_REWARD_TIER_META[tier]?.rewards ?? MINIGAME_REWARD_TIER_META.standard.rewards;
  }

  static normalizeRules(partial?: Partial<PartyGameRules> | null): PartyGameRules {
    const raw = partial ?? {};
    const boards = BoardSystem.getPlannedBoards();
    const selectedBoard = boards.find((b) => b.id === raw.boardId && b.status === 'playable');
    const boardId = selectedBoard ? selectedBoard.id : DEFAULT_PARTY_RULES.boardId;

    // Rounds / starting coins / star price are fixed per board and cannot
    // be adjusted by the player; ignore any stored/legacy values.
    const fixed = PartyModeManager.getBoardFixedSettings(boardId);
    const totalRounds = fixed.totalRounds;
    const startingCoins = fixed.startingCoins;
    const starPrice = fixed.starPrice;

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
