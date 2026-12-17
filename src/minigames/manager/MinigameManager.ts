import type { MinigameRewardTier } from '../../match/MatchData';
import type { PlayerConfig } from '../../players/types';
import type {
  MinigameDefinition,
  MinigameId,
  MinigameParticipant,
  MinigameScoreEntry,
  MinigameSelectionContext,
  MinigameSessionResult,
} from '../core/types';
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
  ): MinigameSessionResult {
    const def = MinigameRegistry.getDefinition(minigameId);
    return MinigameRewardService.computeRankings(
      minigameId,
      scores,
      rewardTier,
      Boolean(def.isCooperative),
    );
  }
}
