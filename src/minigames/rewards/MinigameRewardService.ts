import { EconomySystem, type EconomyPlayerResources, type EconomyTransaction } from '../../core/EconomySystem';
import type { MinigameRewardTier } from '../../match/MatchData';
import { PartyModeManager } from '../../party/PartyModeManager';
import type {
  MinigameId,
  MinigameRewardEntry,
  MinigameScoreEntry,
  MinigameSessionResult,
} from '../core/types';

export class MinigameRewardService {
  /**
   * Computes fair rankings supporting tied scores & cooperative team challenges:
   * - Competitive: players with equal scores share the same rank & identical coin reward tier.
   * - Cooperative (`isCooperative: true`): whole team shares a team reward based on teamScore
   *   target milestones, plus small MVP bonus (+2 / +1) for top contributors; tied MVP scores share rank.
   */
  static computeRankings(
    minigameId: MinigameId,
    scores: MinigameScoreEntry[],
    rewardTier: MinigameRewardTier = 'standard',
    isCooperative = false,
  ): MinigameSessionResult {
    const rewardTable = PartyModeManager.getMinigameRewardTable(rewardTier);
    const sorted = [...scores].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (b.tieBreaker ?? 0) - (a.tieBreaker ?? 0);
    });

    if (isCooperative) {
      const teamScore = sorted.reduce((acc, s) => acc + Math.max(0, s.score), 0);
      const tierMultiplier = rewardTier === 'rich' ? 1.5 : rewardTier === 'light' ? 0.75 : 1;
      // Team base payout scales smoothly from participation (2) up to stellar clear (10)
      const baseTeamCoins = Math.round(
        (teamScore >= 18 ? 9 : teamScore >= 12 ? 7 : teamScore >= 6 ? 5 : 3) * tierMultiplier,
      );

      const entries: MinigameRewardEntry[] = [];
      for (let i = 0; i < sorted.length; i++) {
        const current = sorted[i];
        const prev = i > 0 ? sorted[i - 1] : null;
        const sameAsPrev =
          prev !== null &&
          prev.score === current.score &&
          (prev.tieBreaker ?? 0) === (current.tieBreaker ?? 0);
        const rank = sameAsPrev ? entries[i - 1].rank : i + 1;
        const mvpBonus = rank === 1 ? 3 : rank === 2 ? 1 : 0;

        entries.push({
          playerId: current.playerId,
          score: current.score,
          rank,
          isTied: false,
          coinsAwarded: Math.max(1, baseTeamCoins + mvpBonus),
        });
      }

      const rankCounts = new Map<number, number>();
      for (const e of entries) rankCounts.set(e.rank, (rankCounts.get(e.rank) ?? 0) + 1);
      for (const e of entries) e.isTied = (rankCounts.get(e.rank) ?? 0) > 1;

      const winnerIds = entries.filter((e) => e.rank === 1).map((e) => e.playerId);
      return {
        minigameId,
        entries,
        winnerIds,
        isCooperative: true,
        teamScore,
      };
    }

    const entries: MinigameRewardEntry[] = [];
    for (let i = 0; i < sorted.length; i++) {
      const current = sorted[i];
      const prev = i > 0 ? sorted[i - 1] : null;
      const sameAsPrev =
        prev !== null &&
        prev.score === current.score &&
        (prev.tieBreaker ?? 0) === (current.tieBreaker ?? 0);

      const rank = sameAsPrev ? entries[i - 1].rank : i + 1;
      const coinsAwarded =
        rewardTable[rank - 1] ?? rewardTable[rewardTable.length - 1] ?? 1;

      entries.push({
        playerId: current.playerId,
        score: current.score,
        rank,
        isTied: false,
        coinsAwarded,
      });
    }

    // Mark tied entries
    const rankCounts = new Map<number, number>();
    for (const e of entries) {
      rankCounts.set(e.rank, (rankCounts.get(e.rank) ?? 0) + 1);
    }
    for (const e of entries) {
      e.isTied = (rankCounts.get(e.rank) ?? 0) > 1;
    }

    const winnerIds = entries.filter((e) => e.rank === 1).map((e) => e.playerId);

    return {
      minigameId,
      entries,
      winnerIds,
      isCooperative: false,
    };
  }

  /**
   * Applies minigame coin payouts exclusively through EconomySystem so all coins & ledgers stay consistent.
   */
  static distributeRewards<T extends EconomyPlayerResources>(
    players: T[],
    result: MinigameSessionResult,
    round: number,
    minigameName: string,
    ledger: EconomyTransaction[],
  ): { players: T[]; ledger: EconomyTransaction[] } {
    let workingPlayers = players;
    let workingLedger = ledger;

    for (const entry of result.entries) {
      if (entry.coinsAwarded > 0) {
        const reason = result.isCooperative
          ? `合作小遊戲「${minigameName}」貢獻第 ${entry.rank} 名`
          : `小遊戲「${minigameName}」第 ${entry.rank} 名`;
        const res = EconomySystem.applyCoinDelta(
          workingPlayers,
          entry.playerId,
          entry.coinsAwarded,
          round,
          reason,
          workingLedger,
        );
        workingPlayers = res.players;
        workingLedger = res.ledger;
      }
    }

    return {
      players: workingPlayers,
      ledger: workingLedger,
    };
  }
}
