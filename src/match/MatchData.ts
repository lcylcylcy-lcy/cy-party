import type { BoardTileType } from '../board/types';
import type { EconomyTransaction } from '../core/EconomySystem';
import type { MinigameId, MinigameSessionResult } from '../minigames/core/types';
import type { PlayerState } from '../players/PlayerState';
import type { PlayerConfig } from '../players/types';
import type { PlayerRankingEntry, RoundRankingSnapshot } from '../ranking/RankingService';

export type MinigameRewardTier = 'light' | 'standard' | 'rich';

export interface PartyGameRules {
  boardId: string;
  totalRounds: number;
  startingCoins: number;
  starPrice: number;
  minigameRewardTier: MinigameRewardTier;
  specialEventsEnabled: boolean;
  finalAwardsEnabled: boolean;
}

export interface TurnOrderRecord {
  playerId: string;
  playerName: string;
  roll: number;
  orderIndex: number;
}

export interface BoardEventLogEntry {
  id: string;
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
  timestamp: string;
}

export interface MinigameMatchRecord {
  round: number;
  minigameId: MinigameId;
  minigameName: string;
  rewardTier: MinigameRewardTier;
  winnerIds: string[];
  entries: MinigameSessionResult['entries'];
  recordedAt: string;
}

export interface RoundSummaryRecord {
  round: number;
  themeLabel: string;
  rankingSnapshot: RoundRankingSnapshot;
  minigameRecord: MinigameMatchRecord | null;
  playerSnapshots: PlayerState[];
}

export interface MatchData {
  matchId: string;
  startedAt: string;
  finishedAt: string | null;
  boardId: string;
  boardName: string;
  rules: PartyGameRules;
  totalRounds: number;
  roster: PlayerConfig[];
  turnOrder: TurnOrderRecord[];
  roundSummaries: RoundSummaryRecord[];
  minigameRecords: MinigameMatchRecord[];
  economyHistory: EconomyTransaction[];
  boardEvents: BoardEventLogEntry[];
  finalPlayers: PlayerState[];
  finalRankings: PlayerRankingEntry[];
  finalAwardsPending: boolean;
}
