import { BoardRegistry } from '../board/BoardRegistry';
import type { MatchState } from '../core/MatchEngine';
import type { GameRecordEntry } from '../core/types';
import type { MinigameId } from '../minigames/core/types';

const PROGRESSION_STORAGE_KEY = 'dream_party_island_progression_v1';

export interface PartyAchievementDefinition {
  id: string;
  title: string;
  description: string;
  rewardHint: string;
  targetValue: number;
  metric: 'matches' | 'minigameWins' | 'stars' | 'boards';
}

export interface PartyAchievementStatus extends PartyAchievementDefinition {
  currentValue: number;
  unlocked: boolean;
}

export interface BoardUnlockStatus {
  boardId: string;
  unlocked: boolean;
  requirementLabel: string;
  progressText: string;
  progressRatio: number;
}

export interface PlayerProgressionData {
  matchesCompleted: number;
  minigamesWonTotal: number;
  starsEarnedTotal: number;
  boardsCompletedIds: string[];
  unlockedBoardIds: string[];
  unlockedAchievementIds: string[];
  lastUpdatedAt: string;
}

export const PARTY_ACHIEVEMENTS: PartyAchievementDefinition[] = [
  {
    id: 'first-party',
    title: '派對啟程！',
    description: '完成第 1 場派對島嶼對局',
    rewardHint: '派對啟程紀念徽章',
    targetValue: 1,
    metric: 'matches',
  },
  {
    id: 'minigame-champ',
    title: '小遊戲新星',
    description: '在派對或試玩中贏得 1 次小遊戲',
    rewardHint: '小遊戲新星紀念徽章',
    targetValue: 1,
    metric: 'minigameWins',
  },
  {
    id: 'star-hunter',
    title: '閃亮摘星手',
    description: '在派對對局中累積獲得 2 顆星星',
    rewardHint: '閃亮摘星手紀念徽章',
    targetValue: 2,
    metric: 'stars',
  },
  {
    id: 'world-traveler',
    title: '群島探索家',
    description: '於至少 3 張不同棋盤完成派對對局',
    rewardHint: '榮譽群島旅人勳章',
    targetValue: 3,
    metric: 'boards',
  },
];

function createDefaultProgression(): PlayerProgressionData {
  // All maps are open to everyone (no unlock gating).
  const defaultUnlocked = BoardRegistry.getAllConfigs().map((cfg) => cfg.id);

  return {
    matchesCompleted: 0,
    minigamesWonTotal: 0,
    starsEarnedTotal: 0,
    boardsCompletedIds: [],
    unlockedBoardIds: defaultUnlocked,
    unlockedAchievementIds: [],
    lastUpdatedAt: new Date().toISOString(),
  };
}

export class BoardProgressionService {
  static loadProgression(existingRecords: GameRecordEntry[] = []): PlayerProgressionData {
    let data = createDefaultProgression();
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(PROGRESSION_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PlayerProgressionData>;
          data = {
            ...data,
            ...parsed,
            boardsCompletedIds: Array.isArray(parsed.boardsCompletedIds)
              ? parsed.boardsCompletedIds
              : [],
            unlockedBoardIds: Array.isArray(parsed.unlockedBoardIds)
              ? parsed.unlockedBoardIds
              : data.unlockedBoardIds,
            unlockedAchievementIds: Array.isArray(parsed.unlockedAchievementIds)
              ? parsed.unlockedAchievementIds
              : [],
          };
        }
      }
    } catch {
      // Fallback cleanly to defaults
    }

    // Retroactively honor existing records if storage was upgraded
    if (existingRecords.length > data.matchesCompleted) {
      data.matchesCompleted = existingRecords.length;
      const configs = BoardRegistry.getAllConfigs();
      for (const rec of existingRecords) {
        const matched = configs.find((c) => c.name === rec.boardName);
        if (matched && !data.boardsCompletedIds.includes(matched.id)) {
          data.boardsCompletedIds.push(matched.id);
        }
      }
    }

    return BoardProgressionService.recomputeUnlocks(data);
  }

  static saveProgression(data: PlayerProgressionData): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(PROGRESSION_STORAGE_KEY, JSON.stringify(data));
      }
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  static recomputeUnlocks(data: PlayerProgressionData): PlayerProgressionData {
    // All maps are open: every board counts as unlocked, including old saves.
    const unlockedBoards = new Set<string>(
      BoardRegistry.getAllConfigs().map((cfg) => cfg.id),
    );

    const unlockedAch = new Set<string>(data.unlockedAchievementIds);
    for (const ach of PARTY_ACHIEVEMENTS) {
      const val = BoardProgressionService.getAchievementMetricValue(ach, data);
      if (val >= ach.targetValue) {
        unlockedAch.add(ach.id);
      }
    }

    return {
      ...data,
      unlockedBoardIds: Array.from(unlockedBoards),
      unlockedAchievementIds: Array.from(unlockedAch),
      lastUpdatedAt: new Date().toISOString(),
    };
  }

  static recordMatchCompleted(
    match: MatchState,
    existingData?: PlayerProgressionData,
  ): {
    nextProgression: PlayerProgressionData;
    newlyUnlockedBoardIds: string[];
    newlyUnlockedAchievementIds: string[];
  } {
    const base = existingData ?? BoardProgressionService.loadProgression();
    const prevBoards = new Set(base.unlockedBoardIds);
    const prevAch = new Set(base.unlockedAchievementIds);

    const humanStars = match.players
      .filter((p) => p.config.controlType === 'human')
      .reduce((sum, p) => sum + p.stars, 0);
    const totalStarsAll = match.players.reduce((sum, p) => sum + p.stars, 0);
    const earnedStars = Math.max(humanStars, totalStarsAll > 0 ? 1 : 0);

    const humanMgWins = match.players
      .filter((p) => p.config.controlType === 'human')
      .reduce((sum, p) => sum + p.minigameStats.winsCount, 0);

    const completedBoards = Array.from(
      new Set([...base.boardsCompletedIds, match.board.id]),
    );

    const updated = BoardProgressionService.recomputeUnlocks({
      ...base,
      matchesCompleted: base.matchesCompleted + 1,
      starsEarnedTotal: base.starsEarnedTotal + earnedStars,
      minigamesWonTotal: base.minigamesWonTotal + humanMgWins,
      boardsCompletedIds: completedBoards,
    });

    BoardProgressionService.saveProgression(updated);

    return {
      nextProgression: updated,
      newlyUnlockedBoardIds: updated.unlockedBoardIds.filter((id) => !prevBoards.has(id)),
      newlyUnlockedAchievementIds: updated.unlockedAchievementIds.filter((id) => !prevAch.has(id)),
    };
  }

  static recordPracticeMinigameWin(
    _minigameId: MinigameId,
    existingData?: PlayerProgressionData,
  ): {
    nextProgression: PlayerProgressionData;
    newlyUnlockedBoardIds: string[];
  } {
    const base = existingData ?? BoardProgressionService.loadProgression();
    const prevBoards = new Set(base.unlockedBoardIds);
    const updated = BoardProgressionService.recomputeUnlocks({
      ...base,
      minigamesWonTotal: base.minigamesWonTotal + 1,
    });
    BoardProgressionService.saveProgression(updated);
    return {
      nextProgression: updated,
      newlyUnlockedBoardIds: updated.unlockedBoardIds.filter((id) => !prevBoards.has(id)),
    };
  }

  static isBoardUnlocked(_boardId: string, _data?: PlayerProgressionData): boolean {
    return true;
  }

  static getBoardUnlockStatus(
    boardId: string,
    _data?: PlayerProgressionData,
  ): BoardUnlockStatus {
    const cfg = BoardRegistry.getConfig(boardId);
    return {
      boardId,
      unlocked: true,
      requirementLabel: cfg.unlockCondition.requirementLabel,
      progressText: '全部開放',
      progressRatio: 1,
    };
  }

  static getAchievements(data?: PlayerProgressionData): PartyAchievementStatus[] {
    const prog = data ?? BoardProgressionService.loadProgression();
    return PARTY_ACHIEVEMENTS.map((ach) => {
      const currentValue = BoardProgressionService.getAchievementMetricValue(ach, prog);
      return {
        ...ach,
        currentValue,
        unlocked:
          prog.unlockedAchievementIds.includes(ach.id) || currentValue >= ach.targetValue,
      };
    });
  }

  static pickRandomUnlockedBoardId(
    excludeId?: string,
    data?: PlayerProgressionData,
  ): string {
    void data;
    const unlocked = BoardRegistry.getAllConfigs().map((cfg) => cfg.id);
    const pool = unlocked.filter((id) => id !== excludeId);
    const targetPool = pool.length > 0 ? pool : unlocked;
    return targetPool[Math.floor(Math.random() * targetPool.length)] ?? 'sunny-candy-island';
  }

  private static getAchievementMetricValue(
    ach: PartyAchievementDefinition,
    data: PlayerProgressionData,
  ): number {
    switch (ach.metric) {
      case 'matches':
        return data.matchesCompleted;
      case 'minigameWins':
        return data.minigamesWonTotal;
      case 'stars':
        return data.starsEarnedTotal;
      case 'boards':
        return data.boardsCompletedIds.length;
    }
  }
}
