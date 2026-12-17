import { BoardRegistry } from '../board/BoardRegistry';
import type { BoardUnlockCondition } from '../board/types';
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
    rewardHint: '解鎖「神秘糖果工廠」棋盤',
    targetValue: 1,
    metric: 'matches',
  },
  {
    id: 'minigame-champ',
    title: '小遊戲新星',
    description: '在派對或試玩中贏得 1 次小遊戲',
    rewardHint: '解鎖「神秘糖果工廠」棋盤',
    targetValue: 1,
    metric: 'minigameWins',
  },
  {
    id: 'star-hunter',
    title: '閃亮摘星手',
    description: '在派對對局中累積獲得 2 顆星星',
    rewardHint: '解鎖「海底珍珠王國」棋盤',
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
  const defaultUnlocked = BoardRegistry.getAllConfigs()
    .filter((cfg) => cfg.unlockCondition.unlockedByDefault)
    .map((cfg) => cfg.id);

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

function evaluateUnlockCondition(
  cond: BoardUnlockCondition,
  data: PlayerProgressionData,
): { unlocked: boolean; progressText: string; progressRatio: number } {
  if (cond.unlockedByDefault || data.unlockedBoardIds.includes(cond.id)) {
    return { unlocked: true, progressText: '已解鎖', progressRatio: 1 };
  }

  const checks: { current: number; target: number; unit: string }[] = [];
  if (typeof cond.minMatchesCompleted === 'number') {
    checks.push({
      current: data.matchesCompleted,
      target: cond.minMatchesCompleted,
      unit: '場對局',
    });
  }
  if (typeof cond.minMinigameWins === 'number') {
    checks.push({
      current: data.minigamesWonTotal,
      target: cond.minMinigameWins,
      unit: '勝小遊戲',
    });
  }
  if (typeof cond.minTotalStars === 'number') {
    checks.push({
      current: data.starsEarnedTotal,
      target: cond.minTotalStars,
      unit: '顆星星',
    });
  }
  if (typeof cond.minUniqueBoardsPlayed === 'number') {
    checks.push({
      current: data.boardsCompletedIds.length,
      target: cond.minUniqueBoardsPlayed,
      unit: '張地圖',
    });
  }

  const unlocked = checks.some((c) => c.current >= c.target);
  if (unlocked) {
    return { unlocked: true, progressText: '已達成條件', progressRatio: 1 };
  }

  const best = checks
    .map((c) => ({ ...c, ratio: c.target > 0 ? Math.min(1, c.current / c.target) : 0 }))
    .sort((a, b) => b.ratio - a.ratio)[0];

  if (!best) {
    return { unlocked: false, progressText: cond.requirementLabel, progressRatio: 0 };
  }

  return {
    unlocked: false,
    progressText: `${best.current}/${best.target} ${best.unit}`,
    progressRatio: best.ratio,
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
    const unlockedBoards = new Set<string>(data.unlockedBoardIds);
    for (const cfg of BoardRegistry.getAllConfigs()) {
      if (cfg.unlockCondition.unlockedByDefault) {
        unlockedBoards.add(cfg.id);
        continue;
      }
      const status = evaluateUnlockCondition(cfg.unlockCondition, {
        ...data,
        unlockedBoardIds: Array.from(unlockedBoards),
      });
      if (status.unlocked) {
        unlockedBoards.add(cfg.id);
      }
    }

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

  static isBoardUnlocked(boardId: string, data?: PlayerProgressionData): boolean {
    const prog = data ?? BoardProgressionService.loadProgression();
    if (prog.unlockedBoardIds.includes(boardId)) return true;
    const cfg = BoardRegistry.getConfig(boardId);
    return cfg.unlockCondition.unlockedByDefault;
  }

  static getBoardUnlockStatus(
    boardId: string,
    data?: PlayerProgressionData,
  ): BoardUnlockStatus {
    const prog = data ?? BoardProgressionService.loadProgression();
    const cfg = BoardRegistry.getConfig(boardId);
    if (prog.unlockedBoardIds.includes(boardId) || cfg.unlockCondition.unlockedByDefault) {
      return {
        boardId,
        unlocked: true,
        requirementLabel: cfg.unlockCondition.requirementLabel,
        progressText: '已解鎖',
        progressRatio: 1,
      };
    }
    const evalRes = evaluateUnlockCondition(cfg.unlockCondition, prog);
    return {
      boardId,
      unlocked: evalRes.unlocked,
      requirementLabel: cfg.unlockCondition.requirementLabel,
      progressText: evalRes.progressText,
      progressRatio: evalRes.progressRatio,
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
    const prog = data ?? BoardProgressionService.loadProgression();
    const unlocked = BoardRegistry.getAllConfigs()
      .filter((cfg) => BoardProgressionService.isBoardUnlocked(cfg.id, prog))
      .map((cfg) => cfg.id);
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
