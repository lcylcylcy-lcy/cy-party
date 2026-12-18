import type { BoardTileType } from '../board/types';
import type { MinigameId } from '../minigames/core/types';
import type { AiDifficulty, PlayerConfig, PlayerControlType } from './types';

export interface ActiveTurnEffects {
  diceMode: 'normal' | 'double' | 'turbo-ten';
  dicePlus: number;
  luckyClover: boolean;
  starDiscount: boolean;
  /** 糖果盾牌：跨回合保留，抵銷一次被偷/被吸/陷阱/負面格扣金幣後消失。 */
  shield: boolean;
  /** 精準骰：本回合指定步數 1-5（0 = 未生效）。 */
  precisionSteps: number;
  /** 雙倍金幣符：本回合金幣格收益雙倍。 */
  doubleCoinTile: boolean;
}

export interface SpecialTileVisitRecord {
  round: number;
  tileId: string;
  tileType: BoardTileType;
  tileName: string;
}

export interface MinigamePerformanceEntry {
  played: number;
  wins: number;
  totalScore: number;
  bestScore: number;
  coinsEarned: number;
  lastRank: number;
}

export interface PlayerMinigameStats {
  participatedCount: number;
  winsCount: number;
  /** Times finishing in last place (unlucky-award stat). Optional for old saves. */
  lastPlaceCount?: number;
  totalScore: number;
  byMinigame: Partial<Record<MinigameId, MinigamePerformanceEntry>>;
}

export interface PlayerItemUseRecord {
  round: number;
  itemId: string;
  itemName: string;
}

export interface PlayerEconomyStats {
  totalCoinsEarned: number;
  totalCoinsLost: number;
  shopSpent: number;
  starSpent: number;
  eventCoinsGained: number;
  eventCoinsLost: number;
  eventNetCoins: number;
  itemsUsedCount: number;
  itemsUsedLog: PlayerItemUseRecord[];
  /** Coins involuntarily deducted (traps/events/duels/theft), excluding
   *  voluntary shop/star spending. Optional for old saves. */
  coinsDeducted?: number;
}

export interface PlayerRoundPerformance {
  round: number;
  rank: number;
  isTied: boolean;
  stars: number;
  coins: number;
  netCoinChange: number;
  rankChange: number;
  gapToFirstStars: number;
  gapToFirstCoins: number;
}

export interface PlayerBoardStats {
  moveCount: number;
  totalSteps: number;
  specialTileCounts: Partial<Record<BoardTileType, number>>;
  specialTilesVisited: SpecialTileVisitRecord[];
  pearlsCollected?: number;
  mechanicTriggersCount?: number;
  /** Undersea octopus grab: skip this player's next turn (consumed on advance). */
  skipNextTurn?: boolean;
}

export interface PlayerState {
  // Basic profile (authoritative copy mirrored with config)
  playerId: string;
  name: string;
  characterId: string;
  controlType: PlayerControlType;
  aiDifficulty: AiDifficulty;
  config: PlayerConfig;

  // Board position & resources
  currentTileId: string;
  coins: number;
  stars: number;
  inventory: string[];
  activeEffects: ActiveTurnEffects;

  // Board progression & special tiles
  boardStats: PlayerBoardStats;

  // Minigame performance
  minigameStats: PlayerMinigameStats;

  // Detailed economy breakdown
  economyStats: PlayerEconomyStats;

  // Per-round historical snapshots
  roundHistory: PlayerRoundPerformance[];

  // Legacy-compatible summary stats (always derived/synchronized in one place)
  stats: {
    totalSteps: number;
    totalCoinsEarned: number;
    totalCoinsSpent: number;
    starsBought: number;
    minigamesWon: number;
  };
}

export function createEmptyActiveEffects(): ActiveTurnEffects {
  return {
    diceMode: 'normal',
    dicePlus: 0,
    luckyClover: false,
    starDiscount: false,
    shield: false,
    precisionSteps: 0,
    doubleCoinTile: false,
  };
}

/**
 * 回合結束/落點結算時清除「本回合限定」效果，但保留跨回合的糖果盾牌
 * （盾牌直到抵銷一次扣金幣才消失）。舊存檔缺新欄位時以預設值補齊。
 */
export function clearTurnEffects(prev?: Partial<ActiveTurnEffects> | null): ActiveTurnEffects {
  return {
    ...createEmptyActiveEffects(),
    shield: prev?.shield === true,
  };
}

export function createInitialPlayerState(
  config: PlayerConfig,
  startTileId: string,
  startingCoins: number,
): PlayerState {
  return {
    playerId: config.id,
    name: config.name,
    characterId: config.characterId,
    controlType: config.controlType,
    aiDifficulty: config.aiDifficulty,
    config,
    currentTileId: startTileId,
    coins: startingCoins,
    stars: 0,
    inventory: [],
    activeEffects: createEmptyActiveEffects(),
    boardStats: {
      moveCount: 0,
      totalSteps: 0,
      specialTileCounts: {},
      specialTilesVisited: [],
      pearlsCollected: 0,
      mechanicTriggersCount: 0,
    },
    minigameStats: {
      participatedCount: 0,
      winsCount: 0,
      lastPlaceCount: 0,
      totalScore: 0,
      byMinigame: {},
    },
    economyStats: {
      totalCoinsEarned: 0,
      totalCoinsLost: 0,
      shopSpent: 0,
      starSpent: 0,
      eventCoinsGained: 0,
      eventCoinsLost: 0,
      eventNetCoins: 0,
      itemsUsedCount: 0,
      itemsUsedLog: [],
      coinsDeducted: 0,
    },
    roundHistory: [],
    stats: {
      totalSteps: 0,
      totalCoinsEarned: 0,
      totalCoinsSpent: 0,
      starsBought: 0,
      minigamesWon: 0,
    },
  };
}

export class PlayerStateService {
  static recordMoveStart<T extends PlayerState>(players: T[], playerId: string): T[] {
    return players.map((p) =>
      p.config.id === playerId
        ? {
            ...p,
            boardStats: {
              ...p.boardStats,
              moveCount: p.boardStats.moveCount + 1,
            },
          }
        : p,
    );
  }

  static recordSpecialTileVisit<T extends PlayerState>(
    players: T[],
    playerId: string,
    round: number,
    tileId: string,
    tileType: BoardTileType,
    tileName: string,
  ): T[] {
    if (tileType === 'normal') return players;
    return players.map((p) => {
      if (p.config.id !== playerId) return p;
      const prevCount = p.boardStats.specialTileCounts[tileType] ?? 0;
      return {
        ...p,
        boardStats: {
          ...p.boardStats,
          specialTileCounts: {
            ...p.boardStats.specialTileCounts,
            [tileType]: prevCount + 1,
          },
          specialTilesVisited: [
            ...p.boardStats.specialTilesVisited,
            { round, tileId, tileType, tileName },
          ],
        },
      };
    });
  }

  static recordItemUsage<T extends PlayerState>(
    players: T[],
    playerId: string,
    round: number,
    itemId: string,
    itemName: string,
  ): T[] {
    return players.map((p) =>
      p.config.id === playerId
        ? {
            ...p,
            economyStats: {
              ...p.economyStats,
              itemsUsedCount: p.economyStats.itemsUsedCount + 1,
              itemsUsedLog: [...p.economyStats.itemsUsedLog, { round, itemId, itemName }],
            },
          }
        : p,
    );
  }

  static recordShopPurchase<T extends PlayerState>(
    players: T[],
    playerId: string,
    spentCoins: number,
  ): T[] {
    if (spentCoins <= 0) return players;
    return players.map((p) =>
      p.config.id === playerId
        ? {
            ...p,
            economyStats: {
              ...p.economyStats,
              shopSpent: p.economyStats.shopSpent + spentCoins,
            },
          }
        : p,
    );
  }

  static recordEventCoinImpact<T extends PlayerState>(
    players: T[],
    playerId: string,
    delta: number,
  ): T[] {
    if (delta === 0) return players;
    return players.map((p) => {
      if (p.config.id !== playerId) return p;
      const gained = Math.max(0, delta);
      const lost = Math.max(0, -delta);
      return {
        ...p,
        economyStats: {
          ...p.economyStats,
          eventCoinsGained: p.economyStats.eventCoinsGained + gained,
          eventCoinsLost: p.economyStats.eventCoinsLost + lost,
          eventNetCoins: p.economyStats.eventNetCoins + delta,
        },
      };
    });
  }

  static recordMinigameOutcome<T extends PlayerState>(
    players: T[],
    minigameId: MinigameId,
    entries: { playerId: string; score: number; rank: number; coinsAwarded: number }[],
    winnerIds: string[],
    isTeamMode = false,
  ): T[] {
    const winnerSet = new Set(winnerIds);
    const entryMap = new Map(entries.map((e) => [e.playerId, e]));
    const lastRank = entries.length > 1 ? Math.max(...entries.map((e) => e.rank)) : -1;
    const lastRankCount = entries.filter((e) => e.rank === lastRank).length;
    // 團隊戰輸隊不算個人墊底（倒楣獎公平）；只有 1v3 王者獨自落敗才算。
    const countsAsLastPlace = (rank: number, won: boolean) =>
      rank === lastRank && !won && (!isTeamMode || lastRankCount === 1);

    return players.map((p) => {
      const entry = entryMap.get(p.config.id);
      if (!entry) return p;

      const won = winnerSet.has(p.config.id);
      const prevMg = p.minigameStats.byMinigame[minigameId] ?? {
        played: 0,
        wins: 0,
        totalScore: 0,
        bestScore: 0,
        coinsEarned: 0,
        lastRank: entry.rank,
      };

      const nextMg: MinigamePerformanceEntry = {
        played: prevMg.played + 1,
        wins: prevMg.wins + (won ? 1 : 0),
        totalScore: prevMg.totalScore + entry.score,
        bestScore: Math.max(prevMg.bestScore, entry.score),
        coinsEarned: prevMg.coinsEarned + entry.coinsAwarded,
        lastRank: entry.rank,
      };

      return {
        ...p,
        minigameStats: {
          participatedCount: p.minigameStats.participatedCount + 1,
          winsCount: p.minigameStats.winsCount + (won ? 1 : 0),
          lastPlaceCount:
            (p.minigameStats.lastPlaceCount ?? 0) +
            (countsAsLastPlace(entry.rank, won) ? 1 : 0),
          totalScore: p.minigameStats.totalScore + entry.score,
          byMinigame: {
            ...p.minigameStats.byMinigame,
            [minigameId]: nextMg,
          },
        },
        stats: {
          ...p.stats,
          minigamesWon: p.stats.minigamesWon + (won ? 1 : 0),
        },
      };
    });
  }

  static appendRoundHistory<T extends PlayerState>(
    players: T[],
    roundPerformances: Map<string, PlayerRoundPerformance>,
  ): T[] {
    return players.map((p) => {
      const perf = roundPerformances.get(p.config.id);
      if (!perf) return p;
      const filtered = p.roundHistory.filter((h) => h.round !== perf.round);
      return {
        ...p,
        roundHistory: [...filtered, perf],
      };
    });
  }

  static cloneSnapshot(player: PlayerState): PlayerState {
    return {
      ...player,
      config: {
        ...player.config,
        cosmeticIds: { ...player.config.cosmeticIds },
      },
      inventory: [...player.inventory],
      activeEffects: { ...player.activeEffects },
      boardStats: {
        ...player.boardStats,
        specialTileCounts: { ...player.boardStats.specialTileCounts },
        specialTilesVisited: player.boardStats.specialTilesVisited.map((v) => ({ ...v })),
      },
      minigameStats: {
        ...player.minigameStats,
        byMinigame: { ...player.minigameStats.byMinigame },
      },
      economyStats: {
        ...player.economyStats,
        itemsUsedLog: player.economyStats.itemsUsedLog.map((l) => ({ ...l })),
      },
      roundHistory: player.roundHistory.map((h) => ({ ...h })),
      stats: { ...player.stats },
    };
  }
}
