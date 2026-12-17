import { EVENT_CONFIG_LIST } from '../config/eventsConfig';
import type {
  ActiveChainEventKind,
  ActiveChainEventState,
  BoardEventConfig,
} from '../types/eventTypes';

export interface EventDrawParams {
  round: number;
  playerCount: number;
  recentEventIds: string[];
  activeChains: ActiveChainEventState[];
}

const CHAIN_KIND_BY_EVENT: Record<string, ActiveChainEventKind | undefined> = {
  'chain-gold-zone': 'gold-zone',
  'chain-bridge-shift': 'route-detour',
  'chain-discount-market': 'discount-shop',
};

export class EventRegistry {
  static getAllConfigs(): BoardEventConfig[] {
    return EVENT_CONFIG_LIST;
  }

  static getById(id: string): BoardEventConfig | undefined {
    return EVENT_CONFIG_LIST.find((e) => e.id === id);
  }

  static drawWeightedEvent(params: EventDrawParams): BoardEventConfig {
    const { round, playerCount, recentEventIds, activeChains } = params;
    const activeKinds = new Set(activeChains.map((c) => c.kind));
    const cooldownSet = new Set(recentEventIds.slice(-3));

    let candidates = EVENT_CONFIG_LIST.filter((cfg) => {
      if (cfg.minRound && round < cfg.minRound) return false;
      if (cfg.requiresOpponents && playerCount < 2) return false;
      const chainKind = CHAIN_KIND_BY_EVENT[cfg.id];
      if (chainKind && activeKinds.has(chainKind)) return false;
      return !cooldownSet.has(cfg.id);
    });

    if (candidates.length === 0) {
      candidates = EVENT_CONFIG_LIST.filter(
        (cfg) => !(cfg.requiresOpponents && playerCount < 2),
      );
    }

    const totalWeight = candidates.reduce((sum, cfg) => sum + cfg.weight, 0);
    let roll = Math.random() * totalWeight;
    for (const cfg of candidates) {
      roll -= cfg.weight;
      if (roll <= 0) return cfg;
    }
    return candidates[0];
  }
}
