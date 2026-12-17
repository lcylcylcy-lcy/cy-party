import type { BoardTileType } from '../board/types';
import type { EconomyTransaction } from '../core/EconomySystem';
import type { MinigameSessionResult } from '../minigames/core/types';
import { PlayerStateService, type PlayerState } from '../players/PlayerState';
import type { PlayerConfig } from '../players/types';
import {
  RankingService,
  type PlayerRankingEntry,
  type RoundRankingSnapshot,
} from '../ranking/RankingService';
import type {
  BoardEventLogEntry,
  MatchData,
  MinigameMatchRecord,
  PartyGameRules,
  RoundSummaryRecord,
  TurnOrderRecord,
} from './MatchData';

export class MatchRecorder {
  private static seq = 0;

  static generateMatchId(): string {
    MatchRecorder.seq += 1;
    const rand = Math.random().toString(36).slice(2, 6);
    return `match-${Date.now().toString(36)}-${MatchRecorder.seq}-${rand}`;
  }

  static createInitialMatchData(params: {
    matchId: string;
    boardId: string;
    boardName: string;
    rules: PartyGameRules;
    roster: PlayerConfig[];
  }): MatchData {
    return {
      matchId: params.matchId,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      boardId: params.boardId,
      boardName: params.boardName,
      rules: { ...params.rules },
      totalRounds: params.rules.totalRounds,
      roster: params.roster.map((p) => ({
        ...p,
        cosmeticIds: { ...p.cosmeticIds },
      })),
      turnOrder: [],
      roundSummaries: [],
      minigameRecords: [],
      economyHistory: [],
      boardEvents: [],
      finalPlayers: [],
      finalRankings: [],
      finalAwardsPending: params.rules.finalAwardsEnabled,
    };
  }

  static recordTurnOrder(
    data: MatchData,
    orderedPlayers: PlayerState[],
    rolls: Record<string, number>,
  ): MatchData {
    const turnOrder: TurnOrderRecord[] = orderedPlayers.map((p, idx) => ({
      playerId: p.config.id,
      playerName: p.config.name,
      roll: rolls[p.config.id] ?? 0,
      orderIndex: idx,
    }));
    return {
      ...data,
      turnOrder,
    };
  }

  static appendEconomyTransactions(
    data: MatchData,
    newTransactions: EconomyTransaction[],
  ): MatchData {
    if (newTransactions.length === 0) return data;
    const existingIds = new Set(data.economyHistory.map((t) => t.id));
    const fresh = newTransactions.filter((t) => !existingIds.has(t.id));
    if (fresh.length === 0) return data;
    return {
      ...data,
      economyHistory: [...data.economyHistory, ...fresh],
    };
  }

  static recordBoardEvent(
    data: MatchData,
    entry: {
      round: number;
      playerId: string;
      playerName: string;
      tileId: string;
      tileType: BoardTileType;
      tileName: string;
      eventId: string;
      title: string;
      coinsDelta: number;
      itemId?: string;
    },
  ): MatchData {
    MatchRecorder.seq += 1;
    const record: BoardEventLogEntry = {
      ...entry,
      id: `evt-${MatchRecorder.seq}`,
      timestamp: new Date().toISOString(),
    };
    return {
      ...data,
      boardEvents: [...data.boardEvents, record],
    };
  }

  static recordMinigameResult(
    data: MatchData,
    params: {
      round: number;
      minigameName: string;
      result: MinigameSessionResult;
    },
  ): MatchData {
    const alreadyRecorded = data.minigameRecords.some((r) => r.round === params.round);
    if (alreadyRecorded) return data;

    const record: MinigameMatchRecord = {
      round: params.round,
      minigameId: params.result.minigameId,
      minigameName: params.minigameName,
      rewardTier: data.rules.minigameRewardTier,
      winnerIds: [...params.result.winnerIds],
      entries: params.result.entries.map((e) => ({ ...e })),
      recordedAt: new Date().toISOString(),
    };

    return {
      ...data,
      minigameRecords: [...data.minigameRecords, record],
    };
  }

  static recordRoundCompletion(
    data: MatchData,
    params: {
      round: number;
      themeLabel: string;
      players: PlayerState[];
      rankingSnapshot: RoundRankingSnapshot;
    },
  ): MatchData {
    if (data.roundSummaries.some((s) => s.round === params.round)) {
      return data;
    }

    const minigameRecord =
      data.minigameRecords.find((m) => m.round === params.round) ?? null;

    const summary: RoundSummaryRecord = {
      round: params.round,
      themeLabel: params.themeLabel,
      rankingSnapshot: params.rankingSnapshot,
      minigameRecord,
      playerSnapshots: params.players.map((p) => PlayerStateService.cloneSnapshot(p)),
    };

    return {
      ...data,
      roundSummaries: [...data.roundSummaries, summary],
    };
  }

  static finalizeMatch(
    data: MatchData,
    players: PlayerState[],
    finalRankings?: PlayerRankingEntry[],
  ): MatchData {
    const snapshots = data.roundSummaries.map((s) => s.rankingSnapshot);
    const computedRankings =
      finalRankings ?? RankingService.computeFinalRankings(players, snapshots);

    return {
      ...data,
      finishedAt: new Date().toISOString(),
      finalPlayers: players.map((p) => PlayerStateService.cloneSnapshot(p)),
      finalRankings: computedRankings,
      finalAwardsPending: data.rules.finalAwardsEnabled,
    };
  }
}
