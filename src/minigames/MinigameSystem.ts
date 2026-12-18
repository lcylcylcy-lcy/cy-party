import type { PlayerConfig } from '../players/types';
import type {
  MinigameDefinition,
  MinigameId,
  MinigameParticipant,
  MinigameSelectionContext,
} from './core/types';
import { MinigameRegistry } from './registry/MinigameRegistry';

export interface MinigameBonusResult {
  playerId: string;
  coinsAwarded: number;
  rank: number;
  score?: number;
  isTied?: boolean;
}

export class MinigameSystem {
  static getCatalog(): MinigameDefinition[] {
    return MinigameRegistry.getDefinitions();
  }

  static getById(id: MinigameId): MinigameDefinition {
    return MinigameRegistry.getDefinition(id);
  }

  static pickNextMinigame(
    excludeIdOrContext?: MinigameId | MinigameSelectionContext | null,
  ): MinigameDefinition {
    const context: MinigameSelectionContext =
      typeof excludeIdOrContext === 'string'
        ? { lastMinigameId: excludeIdOrContext }
        : excludeIdOrContext ?? {};
    return MinigameSystem.pickSmartMinigame(context);
  }

  static pickSmartMinigame(context: MinigameSelectionContext = {}): MinigameDefinition {
    const all = MinigameRegistry.getDefinitions();
    const playerCount = context.playerCount ?? 4;
    const recentCategories = context.recentCategoryHistory ?? [];
    const lastCategory = recentCategories[recentCategories.length - 1] ?? null;
    const prevCategory = recentCategories[recentCategories.length - 2] ?? null;
    const playedSet = new Set(context.playedMinigameIds ?? []);
    const lastPlayedWasCoop = lastCategory === 'cooperative';

    // 1. Player-count compatibility
    let pool = all.filter((m) => playerCount >= m.minPlayers && playerCount <= m.maxPlayers);
    if (pool.length === 0) pool = all;

    // 2. Never repeat the exact last minigame back-to-back
    if (context.lastMinigameId && pool.length > 1) {
      const noRepeat = pool.filter((m) => m.id !== context.lastMinigameId);
      if (noRepeat.length > 0) pool = noRepeat;
    }

    // 3. Avoid consecutive identical category or back-to-back cooperative pacing
    const categoryFiltered = pool.filter((m) => {
      if (lastCategory && m.category === lastCategory) return false;
      if (prevCategory && m.category === prevCategory && pool.length > 4) return false;
      if (lastPlayedWasCoop && m.isCooperative) return false;
      return true;
    });
    if (categoryFiltered.length > 0) {
      pool = categoryFiltered;
    }

    // 4. Strongly prioritize unplayed minigames until the match cycles through the catalog
    const unplayed = pool.filter((m) => !playedSet.has(m.id));
    const finalPool = unplayed.length > 0 ? unplayed : pool;

    // 5. Weighted selection
    const weights = finalPool.map((m) => Math.max(0.2, m.selectionWeight ?? 1));
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    let roll = Math.random() * totalWeight;
    for (let i = 0; i < finalPool.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return finalPool[i];
    }
    return finalPool[finalPool.length - 1] ?? all[0];
  }

  static toParticipants(configs: PlayerConfig[]): MinigameParticipant[] {
    // Seat order, NOT array order: after the turn-order roll match.players
    // is sorted by roll value, so array index != seat. Participants must be
    // keyed by config.slotIndex (joystick corner / spawn / online routing),
    // otherwise online players control someone else's character.
    return [...configs]
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((c) => ({
      playerId: c.id,
      slotIndex: c.slotIndex,
      name: c.name,
      colorHex: c.colorHex,
      controlType: c.controlType,
      aiDifficulty: c.aiDifficulty,
      cosmeticIds: c.cosmeticIds,
    }));
  }
}
