import type { PlayerState } from '../players/PlayerState';

export interface RankablePlayer {
  config: {
    id: string;
    name: string;
    colorHex: string;
    slotIndex: number;
  };
  stars: number;
  coins: number;
}

export interface PlayerRankingEntry {
  playerId: string;
  playerName: string;
  colorHex: string;
  slotIndex: number;
  rank: number;
  isTied: boolean;
  stars: number;
  coins: number;
  gapToFirstStars: number;
  gapToFirstCoins: number;
  rankChange: number;
}

export interface RoundRankingSnapshot {
  round: number;
  recordedAt: string;
  entries: PlayerRankingEntry[];
}

export interface RankChangeHighlight {
  playerId: string;
  playerName: string;
  colorHex: string;
  previousRank: number;
  newRank: number;
  rankChange: number;
}

export class RankingService {
  static comparePlayers(a: RankablePlayer, b: RankablePlayer): number {
    if (b.stars !== a.stars) return b.stars - a.stars;
    if (b.coins !== a.coins) return b.coins - a.coins;
    return a.config.slotIndex - b.config.slotIndex;
  }

  static isTiedPair(a: RankablePlayer, b: RankablePlayer): boolean {
    return a.stars === b.stars && a.coins === b.coins;
  }

  static computeLiveRankings<T extends RankablePlayer>(
    players: T[],
    previousSnapshot?: RoundRankingSnapshot | null,
  ): PlayerRankingEntry[] {
    if (players.length === 0) return [];

    const sorted = [...players].sort(RankingService.comparePlayers);
    const leader = sorted[0];
    const prevRankMap = new Map<string, number>();
    if (previousSnapshot) {
      for (const entry of previousSnapshot.entries) {
        prevRankMap.set(entry.playerId, entry.rank);
      }
    }

    const entries: PlayerRankingEntry[] = [];
    for (let i = 0; i < sorted.length; i += 1) {
      const current = sorted[i];
      const prev = i > 0 ? sorted[i - 1] : null;
      const isSameTierAsPrev = prev !== null && RankingService.isTiedPair(prev, current);
      const rank = isSameTierAsPrev ? entries[i - 1].rank : i + 1;
      const prevRank = prevRankMap.get(current.config.id);

      entries.push({
        playerId: current.config.id,
        playerName: current.config.name,
        colorHex: current.config.colorHex,
        slotIndex: current.config.slotIndex,
        rank,
        isTied: false,
        stars: current.stars,
        coins: current.coins,
        gapToFirstStars: Math.max(0, leader.stars - current.stars),
        gapToFirstCoins: Math.max(0, leader.coins - current.coins),
        rankChange: typeof prevRank === 'number' ? prevRank - rank : 0,
      });
    }

    const rankCounts = new Map<number, number>();
    for (const entry of entries) {
      rankCounts.set(entry.rank, (rankCounts.get(entry.rank) ?? 0) + 1);
    }
    for (const entry of entries) {
      entry.isTied = (rankCounts.get(entry.rank) ?? 0) > 1;
    }

    return entries;
  }

  static createRoundSnapshot<T extends RankablePlayer>(
    round: number,
    players: T[],
    previousSnapshot?: RoundRankingSnapshot | null,
  ): RoundRankingSnapshot {
    return {
      round,
      recordedAt: new Date().toISOString(),
      entries: RankingService.computeLiveRankings(players, previousSnapshot),
    };
  }

  static computeFinalRankings(
    players: PlayerState[],
    roundSnapshots: RoundRankingSnapshot[],
  ): PlayerRankingEntry[] {
    const lastRoundBeforeEnd =
      roundSnapshots.length >= 2 ? roundSnapshots[roundSnapshots.length - 2] : roundSnapshots[0] ?? null;
    return RankingService.computeLiveRankings(players, lastRoundBeforeEnd);
  }

  static detectSignificantRankChanges(
    currentEntries: PlayerRankingEntry[],
    previousEntries?: PlayerRankingEntry[] | null,
  ): RankChangeHighlight[] {
    if (!previousEntries || previousEntries.length === 0) return [];
    const prevMap = new Map(previousEntries.map((e) => [e.playerId, e.rank]));
    const highlights: RankChangeHighlight[] = [];

    for (const entry of currentEntries) {
      const prevRank = prevMap.get(entry.playerId);
      if (typeof prevRank !== 'number') continue;
      const delta = prevRank - entry.rank;
      if (delta > 0 && (entry.rank === 1 || delta >= 1)) {
        highlights.push({
          playerId: entry.playerId,
          playerName: entry.playerName,
          colorHex: entry.colorHex,
          previousRank: prevRank,
          newRank: entry.rank,
          rankChange: delta,
        });
      }
    }

    return highlights.sort((a, b) => a.newRank - b.newRank || b.rankChange - a.rankChange);
  }

  static getLeaderGapSummary(entry: PlayerRankingEntry): string {
    if (entry.rank === 1) {
      return entry.isTied ? '並列第 1 名' : '目前領先';
    }
    if (entry.gapToFirstStars > 0) {
      return `落後第 1 名 ${entry.gapToFirstStars} ★`;
    }
    if (entry.gapToFirstCoins > 0) {
      return `同星・差 ${entry.gapToFirstCoins} 金幣`;
    }
    return '與領先者持平';
  }
}
