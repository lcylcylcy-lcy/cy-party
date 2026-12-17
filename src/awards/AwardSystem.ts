import type { PlayerState } from '../players/PlayerState';

export interface BonusStarAward {
  id: string;
  title: string;
  criteria: string;
  status: 'upcoming';
}

export interface ComputedBonusAward {
  id: string;
  title: string;
  badgeLabel: string;
  winnerIds: string[];
  winnerNames: string[];
  metricValue: number;
}

interface AwardDefinition {
  id: string;
  title: string;
  badgeLabel: string;
  metric: (player: PlayerState) => number;
}

const AWARD_POOL: AwardDefinition[] = [
  {
    id: 'rich-star',
    title: '金幣富豪獎',
    badgeLabel: '金幣王',
    metric: (p) => p.economyStats.totalCoinsEarned,
  },
  {
    id: 'minigame-ace',
    title: '小遊戲之王',
    badgeLabel: '勝場王',
    metric: (p) => p.minigameStats.winsCount,
  },
  {
    id: 'lucky-walker',
    title: '冒險步數王',
    badgeLabel: '步數王',
    metric: (p) => p.boardStats.totalSteps,
  },
  {
    id: 'item-master',
    title: '道具達人獎',
    badgeLabel: '道具王',
    metric: (p) => p.economyStats.itemsUsedCount,
  },
  {
    id: 'shop-vip',
    title: '商店街貴賓',
    badgeLabel: '採購王',
    metric: (p) => p.economyStats.shopSpent,
  },
  {
    id: 'event-explorer',
    title: '奇遇探索王',
    badgeLabel: '探索王',
    metric: (p) => p.boardStats.specialTilesVisited.length,
  },
];

export class AwardSystem {
  static getPlannedAwards(): BonusStarAward[] {
    return AWARD_POOL.map((a) => ({
      id: a.id,
      title: a.title,
      criteria: a.badgeLabel,
      status: 'upcoming',
    }));
  }

  static computeRandomMatchAwards(
    players: PlayerState[],
    seed = 1,
    count = 3,
  ): ComputedBonusAward[] {
    if (players.length === 0 || count <= 0) return [];

    // Deterministic seeded shuffle of AWARD_POOL, prioritizing categories with non-zero activity
    const indexed = AWARD_POOL.map((def, i) => {
      const scores = players.map((p) => def.metric(p));
      const maxVal = Math.max(0, ...scores);
      const hash = Math.abs((seed + 13) * (i + 7) * 2654435761) % 997;
      return { def, maxVal, hash };
    });

    indexed.sort((a, b) => {
      const aActive = a.maxVal > 0 ? 1 : 0;
      const bActive = b.maxVal > 0 ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      return a.hash - b.hash;
    });

    return indexed.slice(0, Math.min(count, indexed.length)).map(({ def, maxVal }) => {
      const winners = players.filter((p) => def.metric(p) === maxVal);
      return {
        id: def.id,
        title: def.title,
        badgeLabel: def.badgeLabel,
        winnerIds: winners.map((w) => w.config.id),
        winnerNames: winners.map((w) => w.config.name),
        metricValue: maxVal,
      };
    });
  }
}
