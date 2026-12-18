import type { PlayerState } from '../players/PlayerState';

export interface BonusStarAward {
  id: string;
  title: string;
  criteria: string;
  status: 'upcoming';
}

export type AwardKind = 'positive' | 'unlucky';

export interface ComputedBonusAward {
  id: string;
  title: string;
  badgeLabel: string;
  /** 正面獎 or 倒楣獎（反逆） */
  kind: AwardKind;
  /** Human-readable criteria shown at the ceremony, e.g. 小遊戲勝場最多 */
  criteria: string;
  /** Unit for metricValue, e.g. 勝 / 步 / 金幣 / 次 */
  metricUnit: string;
  winnerIds: string[];
  winnerNames: string[];
  metricValue: number;
}

interface AwardDefinition {
  id: string;
  title: string;
  badgeLabel: string;
  kind: AwardKind;
  criteria: string;
  metricUnit: string;
  metric: (player: PlayerState) => number;
}

const AWARD_POOL: AwardDefinition[] = [
  // ---- 正面獎 ----
  {
    id: 'rich-star',
    title: '金幣富豪獎',
    badgeLabel: '金幣王',
    kind: 'positive',
    criteria: '全場賺到的金幣最多',
    metricUnit: '金幣',
    metric: (p) => p.economyStats.totalCoinsEarned,
  },
  {
    id: 'minigame-ace',
    title: '小遊戲之王',
    badgeLabel: '勝場王',
    kind: 'positive',
    criteria: '小遊戲勝場最多',
    metricUnit: '勝',
    metric: (p) => p.minigameStats.winsCount,
  },
  {
    id: 'lucky-walker',
    title: '冒險步數王',
    badgeLabel: '步數王',
    kind: 'positive',
    criteria: '在棋盤上走的步數最多',
    metricUnit: '步',
    metric: (p) => p.boardStats.totalSteps,
  },
  {
    id: 'item-master',
    title: '道具達人獎',
    badgeLabel: '道具王',
    kind: 'positive',
    criteria: '使用的道具最多',
    metricUnit: '件',
    metric: (p) => p.economyStats.itemsUsedCount,
  },
  {
    id: 'shop-vip',
    title: '商店街貴賓',
    badgeLabel: '採購王',
    kind: 'positive',
    criteria: '在商店花的金幣最多',
    metricUnit: '金幣',
    metric: (p) => p.economyStats.shopSpent,
  },
  {
    id: 'event-explorer',
    title: '奇遇探索王',
    badgeLabel: '探索王',
    kind: 'positive',
    criteria: '踩到的特殊格最多',
    metricUnit: '格',
    metric: (p) => p.boardStats.specialTilesVisited.length,
  },
  // ---- 倒楣獎（反逆）----
  {
    id: 'minigame-unlucky',
    title: '小遊戲倒楣王',
    badgeLabel: '墊底王',
    kind: 'unlucky',
    criteria: '小遊戲墊底次數最多',
    metricUnit: '次',
    metric: (p) =>
      p.minigameStats.lastPlaceCount ??
      Math.max(0, p.minigameStats.participatedCount - p.minigameStats.winsCount),
  },
  {
    id: 'coin-deducted',
    title: '被扣錢冠軍',
    badgeLabel: '扣錢王',
    kind: 'unlucky',
    criteria: '被陷阱/事件/對手扣掉的金幣最多',
    metricUnit: '金幣',
    metric: (p) => p.economyStats.coinsDeducted ?? p.economyStats.eventCoinsLost,
  },
  {
    id: 'trap-magnet',
    title: '陷阱磁鐵獎',
    badgeLabel: '踩陷阱王',
    kind: 'unlucky',
    criteria: '踩中負面格次數最多',
    metricUnit: '次',
    metric: (p) => p.boardStats.specialTileCounts.minus ?? 0,
  },
];

export class AwardSystem {
  static getPlannedAwards(): BonusStarAward[] {
    return AWARD_POOL.map((a) => ({
      id: a.id,
      title: a.title,
      criteria: a.criteria,
      status: 'upcoming',
    }));
  }

  /**
   * Pick the match's bonus-star awards (default 3, each worth +1 star).
   *
   * Balance rules so the ceremony can reverse the result without
   * overturning the whole match:
   * - Awards with no activity (max metric 0) or a full-field tie are
   *   skipped — nobody gets a free star for doing nothing, and a tie
   *   among everyone changes nothing.
   * - When both kinds are available, at least one positive award and at
   *   least one unlucky （反逆） award are included; the rest are drawn
   *   by seeded shuffle, so each match awards a different mix.
   */
  static computeRandomMatchAwards(
    players: PlayerState[],
    seed = 1,
    count = 3,
  ): ComputedBonusAward[] {
    if (players.length === 0 || count <= 0) return [];

    const eligible = AWARD_POOL.map((def, i) => {
      const scores = players.map((p) => def.metric(p));
      const maxVal = Math.max(0, ...scores);
      const winnerCount = scores.filter((v) => v === maxVal).length;
      const hash = Math.abs((seed + 13) * (i + 7) * 2654435761) % 997;
      return { def, maxVal, winnerCount, hash };
    }).filter((e) => e.maxVal > 0 && e.winnerCount < players.length);

    eligible.sort((a, b) => a.hash - b.hash);

    const picked: typeof eligible = [];
    const takeFirstOfKind = (kind: AwardKind) => {
      const found = eligible.find(
        (e) => e.def.kind === kind && !picked.includes(e),
      );
      if (found && picked.length < count) picked.push(found);
    };
    if (count >= 2) {
      takeFirstOfKind('positive');
      takeFirstOfKind('unlucky');
    }
    for (const entry of eligible) {
      if (picked.length >= count) break;
      if (!picked.includes(entry)) picked.push(entry);
    }
    // Reveal order stays shuffled (not positive-first) for suspense.
    picked.sort((a, b) => a.hash - b.hash);

    return picked.map(({ def, maxVal }) => {
      const winners = players.filter((p) => def.metric(p) === maxVal);
      return {
        id: def.id,
        title: def.title,
        badgeLabel: def.badgeLabel,
        kind: def.kind,
        criteria: def.criteria,
        metricUnit: def.metricUnit,
        winnerIds: winners.map((w) => w.config.id),
        winnerNames: winners.map((w) => w.config.name),
        metricValue: maxVal,
      };
    });
  }
}
