import type { BoardTileDefinition } from '../../board/types';
import {
  EconomySystem,
  type EconomyTransaction,
} from '../../core/EconomySystem';
import type {
  ActiveBoardEvent,
  ActiveChainEventState,
  EventParticipant,
  InteractiveEventChoice,
  PartyChallengeParticipantRoll,
  PartyChallengeState,
} from '../types/eventTypes';

export class EventEffects {
  static activateGoldZoneChain(
    boardTiles: BoardTileDefinition[],
    activeChains: ActiveChainEventState[],
  ): {
    boardTiles: BoardTileDefinition[];
    activeChains: ActiveChainEventState[];
    chain: ActiveChainEventState;
  } {
    const candidates = boardTiles.filter(
      (t) => (t.type === 'normal' || t.type === 'coin') && !t.isBridge,
    );
    const picked = candidates.slice(0, 3);
    const snapshots: ActiveChainEventState['previousTileSnapshots'] = {};
    const affectedIds: string[] = [];

    for (const tile of picked) {
      snapshots[tile.id] = {
        type: tile.type,
        coinDelta: tile.coinDelta,
        name: tile.name,
      };
      affectedIds.push(tile.id);
    }

    const updatedTiles = boardTiles.map((t) =>
      affectedIds.includes(t.id)
        ? {
            ...t,
            type: 'coin' as const,
            coinDelta: 12,
            name: `黃金加持・${snapshots[t.id].name}`,
          }
        : t,
    );

    const chain: ActiveChainEventState = {
      id: `chain-gold-${Date.now()}`,
      kind: 'gold-zone',
      title: '黃金雙倍潮汐區',
      badgeText: '黃金格 +12',
      accentHex: '#FFB800',
      remainingRounds: 2,
      totalRounds: 2,
      affectedTileIds: affectedIds,
      previousTileSnapshots: snapshots,
      blockedTileIds: [],
    };

    return {
      boardTiles: updatedTiles,
      activeChains: [...activeChains.filter((c) => c.kind !== 'gold-zone'), chain],
      chain,
    };
  }

  static activateBridgeDetourChain(
    boardTiles: BoardTileDefinition[],
    activeChains: ActiveChainEventState[],
    blockedTileIds: string[],
  ): {
    boardTiles: BoardTileDefinition[];
    activeChains: ActiveChainEventState[];
    blockedTileIds: string[];
    chain: ActiveChainEventState;
  } {
    const forkTile = boardTiles.find((t) => t.nextTileIds.length > 1);
    const safeBranchId = forkTile?.nextTileIds[0] ?? 't06';
    const bridgeBranchId = forkTile?.nextTileIds[1] ?? 't25';
    const detourIds = [bridgeBranchId];
    const bonusSafeTile = boardTiles.find((t) => t.id === safeBranchId);
    const snapshots: ActiveChainEventState['previousTileSnapshots'] = {};
    const affectedIds: string[] = [];

    if (bonusSafeTile) {
      snapshots[bonusSafeTile.id] = {
        type: bonusSafeTile.type,
        coinDelta: bonusSafeTile.coinDelta,
        name: bonusSafeTile.name,
      };
      affectedIds.push(bonusSafeTile.id);
    }

    const updatedTiles = boardTiles.map((t) =>
      t.id === safeBranchId
        ? {
            ...t,
            type: 'coin' as const,
            coinDelta: 10,
            name: `繞道加碼・${t.name}`,
          }
        : t,
    );

    const nextBlocked = Array.from(new Set([...blockedTileIds, ...detourIds]));
    const chain: ActiveChainEventState = {
      id: `chain-detour-${Date.now()}`,
      kind: 'route-detour',
      title: '橋樑路線改道期',
      badgeText: '捷徑暫封・安穩道加碼',
      accentHex: '#14B8A6',
      remainingRounds: 2,
      totalRounds: 2,
      affectedTileIds: affectedIds,
      previousTileSnapshots: snapshots,
      blockedTileIds: detourIds,
    };

    return {
      boardTiles: updatedTiles,
      activeChains: [...activeChains.filter((c) => c.kind !== 'route-detour'), chain],
      blockedTileIds: nextBlocked,
      chain,
    };
  }

  static activateDiscountMarketChain(
    activeChains: ActiveChainEventState[],
  ): {
    activeChains: ActiveChainEventState[];
    chain: ActiveChainEventState;
  } {
    const chain: ActiveChainEventState = {
      id: `chain-discount-${Date.now()}`,
      kind: 'discount-shop',
      title: '糖果閃購派對季',
      badgeText: '商店6折・每輪+3金',
      accentHex: '#0AC470',
      remainingRounds: 2,
      totalRounds: 2,
      affectedTileIds: [],
      previousTileSnapshots: {},
      blockedTileIds: [],
      enablesDiscountShop: true,
      roundStartStipend: 3,
    };

    return {
      activeChains: [...activeChains.filter((c) => c.kind !== 'discount-shop'), chain],
      chain,
    };
  }

  static tickAndCleanupChains(params: {
    boardTiles: BoardTileDefinition[];
    activeChains: ActiveChainEventState[];
    blockedTileIds: string[];
  }): {
    boardTiles: BoardTileDefinition[];
    activeChains: ActiveChainEventState[];
    blockedTileIds: string[];
    discountShopActive: boolean;
    roundStartStipend: number;
    expiredTitles: string[];
  } {
    let tiles = [...params.boardTiles];
    const remaining: ActiveChainEventState[] = [];
    const expiredTitles: string[] = [];

    for (const chain of params.activeChains) {
      const nextRemaining = chain.remainingRounds - 1;
      if (nextRemaining > 0) {
        remaining.push({ ...chain, remainingRounds: nextRemaining });
      } else {
        expiredTitles.push(chain.title);
        // Restore every modified tile back to its original pre-chain snapshot
        tiles = tiles.map((t) => {
          const snap = chain.previousTileSnapshots[t.id];
          if (!snap) return t;
          return {
            ...t,
            type: snap.type,
            coinDelta: snap.coinDelta,
            name: snap.name,
          };
        });
      }
    }

    const nextBlocked = Array.from(
      new Set(remaining.flatMap((c) => c.blockedTileIds)),
    );
    const discountShopActive = remaining.some((c) => c.enablesDiscountShop);
    const roundStartStipend = remaining.reduce(
      (sum, c) => sum + (c.roundStartStipend ?? 0),
      0,
    );

    return {
      boardTiles: tiles,
      activeChains: remaining,
      blockedTileIds: nextBlocked,
      discountShopActive,
      roundStartStipend,
      expiredTitles,
    };
  }

  static resolveInteractiveChoice<T extends EventParticipant>(params: {
    choice: InteractiveEventChoice;
    players: T[];
    currentPlayerIndex: number;
    round: number;
    ledger: EconomyTransaction[];
  }): {
    players: T[];
    ledger: EconomyTransaction[];
    event: ActiveBoardEvent;
    animationHint: 'celebrate' | 'wave' | 'fall' | 'idle';
  } {
    const { choice, players, currentPlayerIndex, round, ledger } = params;
    const actor = players[currentPlayerIndex];
    const target = players.find((p) => p.config.id === choice.targetPlayerId);

    switch (choice.kind) {
      case 'accept-swap': {
        if (!target || target.config.id === actor.config.id) {
          const res = EconomySystem.applyCoinDelta(
            players,
            actor.config.id,
            4,
            round,
            '互動事件：契約紅利',
            ledger,
          );
          return {
            players: res.players,
            ledger: res.ledger,
            animationHint: 'celebrate',
            event: {
              id: 'interactive-swap-duel',
              title: '金幣契約啟動',
              subtitle: '獲得小額獎金',
              description: `${actor.config.name} 簽署契約並獲得 +${res.actualDelta} 枚金幣！`,
              tone: 'positive',
              coinsDelta: res.actualDelta,
              isMajor: true,
            },
          };
        }

        const diff = target.coins - actor.coins;
        if (diff >= 0) {
          const takeAmount = Math.min(target.coins, Math.max(3, Math.ceil(diff / 2)));
          if (takeAmount <= 0) {
            const bonus = EconomySystem.applyCoinDelta(
              players,
              actor.config.id,
              3,
              round,
              '互動事件：雙方空手加碼',
              ledger,
            );
            return {
              players: bonus.players,
              ledger: bonus.ledger,
              animationHint: 'celebrate',
              event: {
                id: 'interactive-swap-duel',
                title: '契約均衡奇蹟',
                subtitle: '雙方都有好運',
                description: `契約發現對手金幣不多，改為派對贈予 ${actor.config.name} +${bonus.actualDelta} 金幣！`,
                tone: 'positive',
                coinsDelta: bonus.actualDelta,
                otherPlayerName: target.config.name,
                isMajor: true,
              },
            };
          }
          const tx = EconomySystem.transferCoins(
            players,
            target.config.id,
            actor.config.id,
            takeAmount,
            round,
            `金幣交換契約：${target.config.name} -> ${actor.config.name}`,
            ledger,
          );
          return {
            players: tx.players,
            ledger: tx.ledger,
            animationHint: 'celebrate',
            event: {
              id: 'interactive-swap-duel',
              title: '金幣對調契約成交！',
              subtitle: `與 ${target.config.name} 交換財富`,
              description: `${actor.config.name} 接受契約，從 ${target.config.name} 交換得 +${tx.transferred} 枚金幣！`,
              tone: 'star',
              coinsDelta: tx.transferred,
              otherPlayerName: target.config.name,
              isMajor: true,
            },
          };
        } else {
          const giveAmount = Math.min(actor.coins, Math.max(2, Math.floor(Math.abs(diff) / 2)));
          const tx = EconomySystem.transferCoins(
            players,
            actor.config.id,
            target.config.id,
            giveAmount,
            round,
            `金幣交換契約：${actor.config.name} -> ${target.config.name}`,
            ledger,
          );
          return {
            players: tx.players,
            ledger: tx.ledger,
            animationHint: 'wave',
            event: {
              id: 'interactive-swap-duel',
              title: '金幣均富分享！',
              subtitle: `支援了 ${target.config.name}`,
              description: `契約均衡了雙方差距，${actor.config.name} 分出 ${tx.transferred} 枚金幣給 ${target.config.name}！`,
              tone: 'info',
              coinsDelta: -tx.transferred,
              otherPlayerName: target.config.name,
              isMajor: true,
            },
          };
        }
      }

      case 'decline-swap': {
        const res = EconomySystem.applyCoinDelta(
          players,
          actor.config.id,
          2,
          round,
          '互動事件：婉拒契約獎勵',
          ledger,
        );
        return {
          players: res.players,
          ledger: res.ledger,
          animationHint: 'wave',
          event: {
            id: 'interactive-swap-duel',
            title: '穩健守護金幣',
            subtitle: '婉拒對調契約',
            description: `${actor.config.name} 選擇保留現有金幣，並獲贈 +${res.actualDelta} 枚安穩紅利！`,
            tone: 'info',
            coinsDelta: res.actualDelta,
          },
        };
      }

      case 'help-lagging': {
        let nextPlayers = players;
        let nextLedger = ledger;
        if (target && target.config.id !== actor.config.id) {
          const gift = EconomySystem.applyCoinDelta(
            nextPlayers,
            target.config.id,
            6,
            round,
            `愛心應援：來自 ${actor.config.name}`,
            nextLedger,
          );
          nextPlayers = gift.players;
          nextLedger = gift.ledger;
        }
        const goodwill = EconomySystem.applyCoinDelta(
          nextPlayers,
          actor.config.id,
          3,
          round,
          '善良祝福回禮',
          nextLedger,
        );
        return {
          players: goodwill.players,
          ledger: goodwill.ledger,
          animationHint: 'celebrate',
          event: {
            id: 'interactive-gift-or-tease',
            title: '糖果天使暖心應援！',
            subtitle: `幫助了 ${target?.config.name ?? '夥伴'}`,
            description: `${actor.config.name} 贈送 ${target?.config.name ?? '夥伴'} +6 金幣，自己也獲得 +${goodwill.actualDelta} 好人回饋！`,
            tone: 'positive',
            coinsDelta: goodwill.actualDelta,
            otherPlayerName: target?.config.name,
            isMajor: true,
          },
        };
      }

      case 'disrupt-leader': {
        if (target && target.config.id !== actor.config.id) {
          if (target.activeEffects.luckyClover) {
            return {
              players,
              ledger,
              animationHint: 'idle',
              event: {
                id: 'interactive-gift-or-tease',
                title: '小惡魔惡作劇被擋下！',
                subtitle: `${target.config.name} 四葉草護體`,
                description: `${target.config.name} 身上的幸運四葉草反彈了干擾，金幣安然無恙！`,
                tone: 'info',
                coinsDelta: 0,
                otherPlayerName: target.config.name,
              },
            };
          }
          const steal = EconomySystem.transferCoins(
            players,
            target.config.id,
            actor.config.id,
            Math.min(5, target.coins),
            round,
            `小惡魔干擾領先者：${target.config.name} -> ${actor.config.name}`,
            ledger,
          );
          return {
            players: steal.players,
            ledger: steal.ledger,
            animationHint: 'celebrate',
            event: {
              id: 'interactive-gift-or-tease',
              title: '小惡魔突襲領先者！',
              subtitle: `干擾 ${target.config.name}`,
              description: `${actor.config.name} 派出糖果小惡魔，從領先的 ${target.config.name} 奪得 +${steal.transferred} 枚金幣！`,
              tone: 'star',
              coinsDelta: steal.transferred,
              otherPlayerName: target.config.name,
              isMajor: true,
            },
          };
        }
        const fallback = EconomySystem.applyCoinDelta(
          players,
          actor.config.id,
          4,
          round,
          '小惡魔零錢獎勵',
          ledger,
        );
        return {
          players: fallback.players,
          ledger: fallback.ledger,
          animationHint: 'celebrate',
          event: {
            id: 'interactive-gift-or-tease',
            title: '小惡魔搬運金幣！',
            subtitle: '意外驚喜',
            description: `${actor.config.name} 獲得 +${fallback.actualDelta} 枚金幣！`,
            tone: 'positive',
            coinsDelta: fallback.actualDelta,
          },
        };
      }

      case 'safe-caramel': {
        const res = EconomySystem.applyCoinDelta(
          players,
          actor.config.id,
          4,
          round,
          '工廠機械：安全糖漿閥門',
          ledger,
        );
        return {
          players: res.players,
          ledger: res.ledger,
          animationHint: 'celebrate',
          event: {
            id: 'candy-fireworks',
            title: '平穩釋放糖漿壓力！',
            subtitle: '工廠機械安全收益',
            description: `${actor.config.name} 選擇安全操作閥門，穩穩收下 +${res.actualDelta} 枚金幣！`,
            tone: 'positive',
            coinsDelta: res.actualDelta,
          },
        };
      }

      case 'risk-overdrive': {
        const success = Math.random() < 0.58;
        const delta = success ? 14 : -5;
        const res = EconomySystem.applyCoinDelta(
          players,
          actor.config.id,
          delta,
          round,
          success ? '工廠機械：高壓鍋爐超頻成功' : '工廠機械：高壓蒸汽反彈',
          ledger,
        );
        return {
          players: res.players,
          ledger: res.ledger,
          animationHint: success ? 'celebrate' : 'fall',
          event: {
            id: success ? 'candy-fireworks' : 'sea-breeze-tax',
            title: success ? '焦糖超頻大成功！' : '鍋爐過熱噴發蒸汽！',
            subtitle: success ? '黃金糖漿噴湧而出' : '高風險操作失手',
            description: success
              ? `壓力指針完美命中紅心！${actor.config.name} 一舉獲得 +${res.actualDelta} 枚金幣！`
              : `鍋爐壓力過高彈飛零錢，遺失了 ${Math.abs(res.actualDelta)} 枚金幣...`,
            tone: success ? 'star' : 'negative',
            coinsDelta: res.actualDelta,
            isMajor: success,
          },
        };
      }
    }
  }

  static createPartyRollChallenge(players: EventParticipant[]): PartyChallengeState {
    const rolls: PartyChallengeParticipantRoll[] = players.map((p) => ({
      playerId: p.config.id,
      roll: Math.floor(Math.random() * 10) + 1,
      bonusCoins: 0,
    }));

    const maxRoll = Math.max(...rolls.map((r) => r.roll));
    const winnerIds = rolls.filter((r) => r.roll === maxRoll).map((r) => r.playerId);
    const secondPool = rolls.filter((r) => !winnerIds.includes(r.playerId));
    const secondMax =
      secondPool.length > 0 ? Math.max(...secondPool.map((r) => r.roll)) : -1;

    const firstPrize = winnerIds.length > 1 ? 7 : 10;
    const secondPrize = 4;

    const resolvedRolls = rolls.map((r) => ({
      ...r,
      bonusCoins: winnerIds.includes(r.playerId)
        ? firstPrize
        : secondPool.length > 0 && r.roll === secondMax
          ? secondPrize
          : 1,
    }));

    return {
      title: '全體派對骰子大挑戰！',
      subtitle: '全員同時擲骰搶金幣',
      description: `最高點數獨享 +10 金幣，亞軍 +4 金幣，其餘玩家也可獲得 +1 參加獎！`,
      prizeFirst: firstPrize,
      prizeSecond: secondPrize,
      rolls: resolvedRolls,
      resolved: true,
      winnerIds,
    };
  }

  static applyPartyChallengeRewards<T extends EventParticipant>(params: {
    challenge: PartyChallengeState;
    players: T[];
    round: number;
    ledger: EconomyTransaction[];
  }): {
    players: T[];
    ledger: EconomyTransaction[];
  } {
    let nextPlayers = params.players;
    let nextLedger = params.ledger;
    for (const r of params.challenge.rolls) {
      if (r.bonusCoins <= 0) continue;
      const res = EconomySystem.applyCoinDelta(
        nextPlayers,
        r.playerId,
        r.bonusCoins,
        params.round,
        '全體骰子爭霸挑戰獎勵',
        nextLedger,
      );
      nextPlayers = res.players;
      nextLedger = res.ledger;
    }
    return {
      players: nextPlayers,
      ledger: nextLedger,
    };
  }
}
