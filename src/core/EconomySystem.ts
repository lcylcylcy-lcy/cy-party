import type { PlayerConfig } from '../players/types';

export interface EconomyPlayerResources {
  config: PlayerConfig;
  coins: number;
  stars: number;
  stats: {
    totalSteps: number;
    totalCoinsEarned: number;
    totalCoinsSpent: number;
    starsBought: number;
    minigamesWon: number;
  };
  economyStats?: {
    totalCoinsEarned: number;
    totalCoinsLost: number;
    shopSpent: number;
    starSpent: number;
    eventCoinsGained: number;
    eventCoinsLost: number;
    eventNetCoins: number;
    itemsUsedCount: number;
    itemsUsedLog: { round: number; itemId: string; itemName: string }[];
    coinsDeducted?: number;
  };
}

export interface EconomyTransaction {
  id: string;
  round: number;
  playerId: string;
  playerName: string;
  currency: 'coins' | 'stars';
  delta: number;
  balanceAfter: number;
  source: string;
}

export class EconomySystem {
  private static txSeq = 0;

  private static nextTxId(): string {
    EconomySystem.txSeq += 1;
    return `tx-${EconomySystem.txSeq}`;
  }

  static applyCoinDelta<T extends EconomyPlayerResources>(
    players: T[],
    playerId: string,
    requestedDelta: number,
    round: number,
    source: string,
    ledger: EconomyTransaction[],
  ): { players: T[]; actualDelta: number; ledger: EconomyTransaction[] } {
    if (requestedDelta === 0) {
      return { players, actualDelta: 0, ledger };
    }

    let actualDelta = 0;
    let newBalance = 0;
    let playerName = '';

    const updatedPlayers = players.map((p) => {
      if (p.config.id !== playerId) return p;
      playerName = p.config.name;
      const nextCoins = Math.max(0, p.coins + requestedDelta);
      actualDelta = nextCoins - p.coins;
      newBalance = nextCoins;
      const gained = Math.max(0, actualDelta);
      const lost = Math.max(0, -actualDelta);
      return {
        ...p,
        coins: nextCoins,
        stats: {
          ...p.stats,
          totalCoinsEarned: p.stats.totalCoinsEarned + gained,
          totalCoinsSpent: p.stats.totalCoinsSpent + lost,
        },
        ...(p.economyStats
          ? {
              economyStats: {
                ...p.economyStats,
                totalCoinsEarned: p.economyStats.totalCoinsEarned + gained,
                totalCoinsLost: p.economyStats.totalCoinsLost + lost,
                coinsDeducted:
                  (p.economyStats.coinsDeducted ?? 0) +
                  (source.includes('商店購買') || source.includes('購買星星') ? 0 : lost),
              },
            }
          : {}),
      };
    });

    if (!playerName || actualDelta === 0) {
      return { players: updatedPlayers, actualDelta, ledger };
    }

    const tx: EconomyTransaction = {
      id: EconomySystem.nextTxId(),
      round,
      playerId,
      playerName,
      currency: 'coins',
      delta: actualDelta,
      balanceAfter: newBalance,
      source,
    };

    return {
      players: updatedPlayers,
      actualDelta,
      ledger: [tx, ...ledger].slice(0, 200),
    };
  }

  static transferCoins<T extends EconomyPlayerResources>(
    players: T[],
    fromPlayerId: string,
    toPlayerId: string,
    maxAmount: number,
    round: number,
    source: string,
    ledger: EconomyTransaction[],
  ): { players: T[]; transferred: number; ledger: EconomyTransaction[] } {
    if (maxAmount <= 0 || fromPlayerId === toPlayerId) {
      return { players, transferred: 0, ledger };
    }
    const donor = players.find((p) => p.config.id === fromPlayerId);
    if (!donor || donor.coins <= 0) {
      return { players, transferred: 0, ledger };
    }

    const amount = Math.min(donor.coins, maxAmount);
    const step1 = EconomySystem.applyCoinDelta(
      players,
      fromPlayerId,
      -amount,
      round,
      `${source}（轉出）`,
      ledger,
    );
    const step2 = EconomySystem.applyCoinDelta(
      step1.players,
      toPlayerId,
      Math.abs(step1.actualDelta),
      round,
      `${source}（獲得）`,
      step1.ledger,
    );

    return {
      players: step2.players,
      transferred: Math.abs(step1.actualDelta),
      ledger: step2.ledger,
    };
  }

  static spendCoinsForStar<T extends EconomyPlayerResources>(
    players: T[],
    playerId: string,
    starPrice: number,
    round: number,
    ledger: EconomyTransaction[],
  ): {
    success: boolean;
    players: T[];
    ledger: EconomyTransaction[];
  } {
    const target = players.find((p) => p.config.id === playerId);
    if (!target || starPrice < 0 || target.coins < starPrice) {
      return { success: false, players, ledger };
    }

    const coinStep = EconomySystem.applyCoinDelta(
      players,
      playerId,
      -starPrice,
      round,
      '購買星星',
      ledger,
    );

    let nextStarsBalance = 0;
    const updatedPlayers = coinStep.players.map((p) => {
      if (p.config.id !== playerId) return p;
      nextStarsBalance = p.stars + 1;
      return {
        ...p,
        stars: nextStarsBalance,
        stats: {
          ...p.stats,
          starsBought: p.stats.starsBought + 1,
        },
        ...(p.economyStats
          ? {
              economyStats: {
                ...p.economyStats,
                starSpent: p.economyStats.starSpent + starPrice,
              },
            }
          : {}),
      };
    });

    const starTx: EconomyTransaction = {
      id: EconomySystem.nextTxId(),
      round,
      playerId,
      playerName: target.config.name,
      currency: 'stars',
      delta: 1,
      balanceAfter: nextStarsBalance,
      source: '星星商店兌換',
    };

    return {
      success: true,
      players: updatedPlayers,
      ledger: [starTx, ...coinStep.ledger].slice(0, 200),
    };
  }
}
