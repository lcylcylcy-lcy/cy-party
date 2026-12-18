import type { BoardTileDefinition } from '../types';
import { EconomySystem, type EconomyTransaction } from '../../core/EconomySystem';
import type { ActiveChainEventState } from '../../events/types/eventTypes';
import { ItemSystem } from '../../items/ItemSystem';
import type { PlayerState } from '../../players/PlayerState';
import { resolveMonsterEncounter } from './MapMonsterMechanics';

export interface RoundDynamicStateResult {
  tiles: BoardTileDefinition[];
  blockedTileIds: string[];
  mapStatusBadge: string | null;
  summaryNotice: string | null;
  boardChanged: boolean;
}

export interface TileMechanicResolution {
  handled: boolean;
  players: PlayerState[];
  ledger: EconomyTransaction[];
  extraStepsToMove: number;
  warpedToTileId?: string;
  receivedItemId?: string;
  noticeTitle?: string;
  noticeDescription?: string;
  noticeTone?: 'positive' | 'negative' | 'info' | 'star';
  animationHint?: 'celebrate' | 'fall' | 'idle';
  sfxHint?: 'boost' | 'conveyor' | 'pearl' | 'portal' | 'gear';
}

export class BoardMechanicsEngine {
  /** Moonlight Carnival carousel: spins 1-3 steps depending on the round. */
  static getCarouselSpinSteps(round: number): number {
    return (Math.max(1, round) % 3) + 1;
  }

  /** Moonlight Carnival fireworks jackpot: grows as the long match goes on. */
  static getFireworksJackpotCoins(round: number): number {
    return 6 + Math.min(12, Math.max(1, round));
  }

  /**
   * Computes dynamic board tile transformations and gate closures for a round.
   * Preserves any active chain overlays (`gold-zone`, `route-detour`).
   */
  static computeRoundDynamicState(params: {
    boardId: string;
    baseTiles: BoardTileDefinition[];
    currentTiles: BoardTileDefinition[];
    round: number;
    activeChains: ActiveChainEventState[];
  }): RoundDynamicStateResult {
    const { boardId, baseTiles, currentTiles, round, activeChains } = params;
    const chainAffectedIds = new Set(activeChains.flatMap((c) => c.affectedTileIds));
    const chainBlockedIds = activeChains.flatMap((c) => c.blockedTileIds);

    const dynamicBlockedIds: string[] = [];
    let tilesChanged = false;
    let mapStatusBadge: string | null = null;
    let summaryNotice: string | null = null;

    const nextTiles = currentTiles.map((curTile, idx) => {
      const baseTile = baseTiles[idx] ?? curTile;

      // Cloud Kingdom: odd/even turn-gated sky bridges
      if (baseTile.mechanicTag === 'cloud-gate') {
        const cycle = baseTile.mechanicMeta?.gateCycle ?? 2;
        const openList = baseTile.mechanicMeta?.openOnRemainder ?? [1];
        const isOpen = openList.includes(round % cycle);
        if (!isOpen) {
          dynamicBlockedIds.push(baseTile.id);
        }
      }

      // Candy Factory: rotating gear tiles swap effect each round unless overwritten by chain
      if (baseTile.mechanicTag === 'gear-shift' && !chainAffectedIds.has(baseTile.id)) {
        const meta = baseTile.mechanicMeta;
        const shifted = round % 2 === 0;
        const targetType = shifted && meta?.shiftAlternateType ? meta.shiftAlternateType : baseTile.type;
        const targetCoinDelta =
          shifted && meta?.shiftAlternateType ? meta.shiftAlternateCoinDelta : baseTile.coinDelta;
        const targetName =
          shifted && meta?.shiftAlternateName ? meta.shiftAlternateName : baseTile.name;

        if (
          curTile.type !== targetType ||
          curTile.coinDelta !== targetCoinDelta ||
          curTile.name !== targetName
        ) {
          tilesChanged = true;
          return {
            ...curTile,
            type: targetType,
            coinDelta: targetCoinDelta,
            name: targetName,
          };
        }
      }

      return curTile;
    });

    if (boardId === 'dreamy-cloud-kingdom') {
      const oddOpen = round % 2 === 1;
      mapStatusBadge = oddOpen ? '奇數輪 · 東虹橋開啟' : '偶數輪 · 西虹橋開啟';
      summaryNotice = oddOpen
        ? '雲橋切換：高空彩虹橋（東側）開放通行！'
        : '雲橋切換：星際虹橋捷徑（西側）開放通行！';
    } else if (boardId === 'mystery-candy-factory') {
      const shifted = round % 2 === 0;
      mapStatusBadge = shifted ? '齒輪超頻 · 雙面轉換' : '齒輪標準 · 穩定運轉';
      summaryNotice = shifted
        ? '工廠齒輪轉動：場上齒輪變換格已切換效果！'
        : '工廠齒輪復位：齒輪變換格恢復初始狀態！';
    } else if (boardId === 'undersea-pearl-kingdom') {
      const highTide = round % 2 === 0;
      mapStatusBadge = highTide ? '發光滿潮 · 珍珠加成' : '暖流湧動 · 順流加速';
      summaryNotice = highTide
        ? '深海滿潮降臨：珍珠貝與水晶洞窟閃耀共鳴！'
        : '暖流湧動：乘著洋流可加速推進奪取星星！';
    } else if (boardId === 'moonlight-carnival') {
      const carouselSteps = BoardMechanicsEngine.getCarouselSpinSteps(round);
      const jackpot = BoardMechanicsEngine.getFireworksJackpotCoins(round);
      mapStatusBadge = `旋轉木馬推進 ${carouselSteps} 步 · 煙火獎池 ${jackpot} 金幣`;
      summaryNotice = `嘉年華夜市開演：本輪旋轉木馬轉 ${carouselSteps} 步，煙火獎池累積到 ${jackpot} 金幣！`;
    }

    const mergedBlocked = Array.from(new Set([...chainBlockedIds, ...dynamicBlockedIds]));
    return {
      tiles: nextTiles,
      blockedTileIds: mergedBlocked,
      mapStatusBadge,
      summaryNotice,
      boardChanged: tilesChanged || dynamicBlockedIds.length > 0,
    };
  }

  /**
   * Resolves special map-specific tile mechanics (`cloud-boost`, `conveyor-forward`,
   * `current-boost`, `pearl-shell`) after standard tile coin/item effects or instead of normal idle.
   */
  static resolveTileMechanic(params: {
    boardId: string;
    tile: BoardTileDefinition;
    players: PlayerState[];
    currentPlayerIndex: number;
    round: number;
    maxInventory: number;
    ledger: EconomyTransaction[];
    /** Full tile list, needed for roaming-monster patrol/backtrack/swap. */
    boardTiles?: BoardTileDefinition[];
  }): TileMechanicResolution {
    const { boardId, tile, players, currentPlayerIndex, round, maxInventory, ledger } = params;
    const player = players[currentPlayerIndex];

    // Roaming map monster pre-empts the tile's own effect on its danger tiles.
    if (params.boardTiles) {
      const monsterRes = resolveMonsterEncounter({
        boardId,
        tile,
        boardTiles: params.boardTiles,
        players,
        currentPlayerIndex,
        round,
        ledger,
      });
      if (monsterRes) return monsterRes;
    }
    const tag = tile.mechanicTag;
    if (!tag) {
      return { handled: false, players, ledger, extraStepsToMove: 0 };
    }

    if (tag === 'cloud-boost') {
      const boostSteps = tile.mechanicMeta?.boostSteps ?? 2;
      const coinRes = EconomySystem.applyCoinDelta(
        players,
        player.config.id,
        3,
        round,
        `雲島機制：${tile.name}彈跳獎勵`,
        ledger,
      );
      const updated = BoardMechanicsEngine.incrementMechanicTrigger(coinRes.players, player.config.id);
      return {
        handled: true,
        players: updated,
        ledger: coinRes.ledger,
        extraStepsToMove: boostSteps,
        noticeTitle: `${tile.name}・雲朵彈跳！`,
        noticeDescription: `${player.config.name} 獲得 +${coinRes.actualDelta} 金幣並乘風再前進 ${boostSteps} 步！`,
        noticeTone: 'positive',
        animationHint: 'celebrate',
        sfxHint: 'boost',
      };
    }

    if (tag === 'conveyor-forward') {
      const boostSteps = tile.mechanicMeta?.boostSteps ?? 2;
      const bonus = tile.coinDelta ?? 4;
      const coinRes = EconomySystem.applyCoinDelta(
        players,
        player.config.id,
        bonus,
        round,
        `工廠機制：${tile.name}輸送加速`,
        ledger,
      );
      const updated = BoardMechanicsEngine.incrementMechanicTrigger(coinRes.players, player.config.id);
      return {
        handled: true,
        players: updated,
        ledger: coinRes.ledger,
        extraStepsToMove: boostSteps,
        noticeTitle: `${tile.name}・輸送帶加速！`,
        noticeDescription: `領取 +${coinRes.actualDelta} 金幣，高速輸送帶推動再前進 ${boostSteps} 步！`,
        noticeTone: 'positive',
        animationHint: 'celebrate',
        sfxHint: 'conveyor',
      };
    }

    if (tag === 'current-boost') {
      const boostSteps = tile.mechanicMeta?.boostSteps ?? 2;
      const tideBonus = boardId === 'undersea-pearl-kingdom' && round % 2 === 1 ? 4 : 3;
      const coinRes = EconomySystem.applyCoinDelta(
        players,
        player.config.id,
        tideBonus,
        round,
        `海底機制：${tile.name}暖流推進`,
        ledger,
      );
      const updated = BoardMechanicsEngine.incrementMechanicTrigger(coinRes.players, player.config.id);
      return {
        handled: true,
        players: updated,
        ledger: coinRes.ledger,
        extraStepsToMove: boostSteps,
        noticeTitle: `${tile.name}・海流加速！`,
        noticeDescription: `獲得 +${coinRes.actualDelta} 水花金幣並順著洋流再前進 ${boostSteps} 步！`,
        noticeTone: 'positive',
        animationHint: 'celebrate',
        sfxHint: 'boost',
      };
    }

    if (tag === 'pearl-shell') {
      const prevPearls = player.boardStats.pearlsCollected ?? 0;
      const nextPearls = prevPearls + 1;
      const basePearlCoins = tile.mechanicMeta?.pearlCoins ?? 6;
      const stackBonus = Math.min(9, (nextPearls - 1) * 3);
      const highTideExtra = round % 2 === 0 ? 2 : 0;
      const totalCoins = basePearlCoins + stackBonus + highTideExtra;

      const coinRes = EconomySystem.applyCoinDelta(
        players,
        player.config.id,
        totalCoins,
        round,
        `海底機制：收集第 ${nextPearls} 顆海珍珠`,
        ledger,
      );

      let receivedItemId: string | undefined;
      let updatedPlayers = coinRes.players.map((p, idx) => {
        if (idx !== currentPlayerIndex) return p;
        let nextInv = p.inventory;
        if (nextPearls % 2 === 0 && p.inventory.length < maxInventory) {
          const item = ItemSystem.pickRandomItem();
          receivedItemId = item.id;
          nextInv = [...p.inventory, item.id];
        }
        return {
          ...p,
          inventory: nextInv,
          boardStats: {
            ...p.boardStats,
            pearlsCollected: nextPearls,
            mechanicTriggersCount: (p.boardStats.mechanicTriggersCount ?? 0) + 1,
          },
        };
      });

      if (!receivedItemId) {
        updatedPlayers = BoardMechanicsEngine.incrementMechanicTrigger(
          updatedPlayers,
          player.config.id,
          false,
        );
      }

      const itemNote = receivedItemId
        ? `並額外獲贈道具「${ItemSystem.getById(receivedItemId)?.name ?? ''}」！`
        : '';

      return {
        handled: true,
        players: updatedPlayers,
        ledger: coinRes.ledger,
        extraStepsToMove: 0,
        receivedItemId,
        noticeTitle: `採集第 ${nextPearls} 顆海珍珠！`,
        noticeDescription: `${tile.name}綻放珍珠光輝！獲得 +${coinRes.actualDelta} 金幣${itemNote}`,
        noticeTone: 'star',
        animationHint: 'celebrate',
        sfxHint: 'pearl',
      };
    }

    if (tag === 'carousel-spin') {
      const spinSteps = BoardMechanicsEngine.getCarouselSpinSteps(round);
      const coinRes = EconomySystem.applyCoinDelta(
        players,
        player.config.id,
        spinSteps * 2,
        round,
        `嘉年華機制：${tile.name}旋轉獎勵`,
        ledger,
      );
      const updated = BoardMechanicsEngine.incrementMechanicTrigger(coinRes.players, player.config.id);
      return {
        handled: true,
        players: updated,
        ledger: coinRes.ledger,
        extraStepsToMove: spinSteps,
        noticeTitle: `${tile.name}・旋轉木馬轉圈！`,
        noticeDescription: `${player.config.name} 乘上旋轉木馬轉了 ${spinSteps} 步，領取 +${coinRes.actualDelta} 金幣並繼續前進！`,
        noticeTone: 'positive',
        animationHint: 'celebrate',
        sfxHint: 'boost',
      };
    }

    if (tag === 'fireworks-jackpot') {
      const jackpot = BoardMechanicsEngine.getFireworksJackpotCoins(round);
      const coinRes = EconomySystem.applyCoinDelta(
        players,
        player.config.id,
        jackpot,
        round,
        `嘉年華機制：${tile.name}第 ${round} 輪獎池`,
        ledger,
      );
      const updated = BoardMechanicsEngine.incrementMechanicTrigger(coinRes.players, player.config.id);
      return {
        handled: true,
        players: updated,
        ledger: coinRes.ledger,
        extraStepsToMove: 0,
        noticeTitle: `${tile.name}・煙火綻放！`,
        noticeDescription: `第 ${round} 輪的煙火獎池開獎，${player.config.name} 獲得 +${coinRes.actualDelta} 金幣！獎池每輪都會再長大。`,
        noticeTone: 'star',
        animationHint: 'celebrate',
        sfxHint: 'pearl',
      };
    }

    return { handled: false, players, ledger, extraStepsToMove: 0 };
  }

  private static incrementMechanicTrigger(
    players: PlayerState[],
    playerId: string,
    increment = true,
  ): PlayerState[] {
    if (!increment) return players;
    return players.map((p) =>
      p.config.id === playerId
        ? {
            ...p,
            boardStats: {
              ...p.boardStats,
              mechanicTriggersCount: (p.boardStats.mechanicTriggersCount ?? 0) + 1,
            },
          }
        : p,
    );
  }
}
