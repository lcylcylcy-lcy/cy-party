import type { MinigameRewardTier } from '../../match/MatchData';
import type { PlayerConfig } from '../../players/types';
import type {
  MinigameDefinition,
  MinigameId,
  MinigameParticipant,
  MinigameScoreEntry,
  MinigameSelectionContext,
  MinigameSessionResult,
  MinigameTeamMode,
} from '../core/types';
import { detectTeamMode, toTeamScoreEntries } from '../core/teamMode';
import { MinigameSystem } from '../MinigameSystem';
import { MinigameRegistry } from '../registry/MinigameRegistry';
import { MinigameRewardService } from '../rewards/MinigameRewardService';

export class MinigameManager {
  static buildParticipants(configs: PlayerConfig[]): MinigameParticipant[] {
    return MinigameSystem.toParticipants(configs);
  }

  static selectRoundMinigame(
    lastMinigameIdOrContext?: MinigameId | MinigameSelectionContext | null,
  ): MinigameDefinition {
    return MinigameSystem.pickNextMinigame(lastMinigameIdOrContext);
  }

  static getEntry(minigameId: MinigameId) {
    return MinigameRegistry.getEntry(minigameId);
  }

  static computeSessionResult(
    minigameId: MinigameId,
    scores: MinigameScoreEntry[],
    rewardTier: MinigameRewardTier = 'standard',
    participants?: MinigameParticipant[],
  ): MinigameSessionResult {
    const def = MinigameRegistry.getDefinition(minigameId);
    const teamMode: MinigameTeamMode | null = participants
      ? detectTeamMode(participants)
      : null;
    if (teamMode && participants) {
      return MinigameRewardService.computeRankings(
        minigameId,
        toTeamScoreEntries(participants, scores),
        rewardTier,
        false,
        { mode: teamMode, participants },
      );
    }
    return MinigameRewardService.computeRankings(
      minigameId,
      scores,
      rewardTier,
      Boolean(def.isCooperative),
    );
  }
}
