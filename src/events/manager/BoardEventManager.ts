import type { BoardTileDefinition } from '../../board/types';
import { ItemSystem } from '../../items/ItemSystem';
import {
  EconomySystem,
  type EconomyTransaction,
} from '../../core/EconomySystem';
import { EventVisualCues } from '../animations/EventVisualCues';
import { EventEffects } from '../effects/EventEffects';
import { EventRegistry } from '../registry/EventRegistry';
import type {
  ActiveBoardEvent,
  ActiveChainEventState,
  BoardEventIconId,
  EventParticipant,
  InteractiveEventChoice,
  PartyChallengeState,
  PendingInteractiveEvent,
} from '../types/eventTypes';

export interface BoardEventResolution<T extends EventParticipant> {
  players: T[];
  ledger: EconomyTransaction[];
  boardTiles: BoardTileDefinition[];
  activeChains: ActiveChainEventState[];
  blockedTileIds: string[];
  recentEventIds: BoardEventIconId[];
  event: ActiveBoardEvent;
  interactivePrompt?: PendingInteractiveEvent;
  partyChallenge?: PartyChallengeState;
  animationHint: 'celebrate' | 'wave' | 'jump' | 'fall' | 'idle';
  burstHex: string;
  warpedToTileId?: string;
}

export class BoardEventManager {
  static resolveEventOrLuckyTile<T extends EventParticipant>(params: {
    tile: BoardTileDefinition;
    boardTiles: BoardTileDefinition[];
    players: T[];
    currentPlayerIndex: number;
    round: number;
    maxInventory: number;
    ledger: EconomyTransaction[];
    activeChains: ActiveChainEventState[];
    blockedTileIds: string[];
    recentEventIds: BoardEventIconId[];
    boardId?: string;
  }): BoardEventResolution<T> {
    const {
      tile,
      boardTiles,
      players,
      currentPlayerIndex,
      round,
      maxInventory,
      ledger,
      activeChains,
      blockedTileIds,
      recentEventIds,
      boardId = 'sunny-candy-island',
    } = params;
    const player = players[currentPlayerIndex];

    const baseMeta = {
      boardTiles,
      activeChains,
      blockedTileIds,
      recentEventIds,
      burstHex: '#FFD21F',
    };

    // Factory Risk Valve (`factory-risk`): interactive safe vs overdrive risk-reward event
    if (tile.mechanicTag === 'factory-risk') {
      return {
        ...baseMeta,
        players,
        ledger,
        animationHint: 'wave',
        burstHex: '#F59E0B',
        event: {
          id: 'candy-fireworks',
          title: `${tile.name}・壓力選擇！`,
          subtitle: '工廠高風險機械事件',
          description: '選擇安全閥門穩定領取 +4 金幣，或啟動高壓超頻挑戰 +14 金幣（失敗會噴散 5 金幣）！',
          tone: 'star',
          coinsDelta: 0,
          isMajor: true,
        },
        interactivePrompt: {
          eventId: 'candy-fireworks',
          title: `${tile.name}・高壓閥門`,
          subtitle: '神秘糖果工廠專屬機械',
          description: `${player.config.name} 要安全採收焦糖，還是拉下高壓超頻拉桿？`,
          amount: 14,
          options: [
            {
              id: 'safe-caramel',
              label: '安全閥門（穩拿 +4 金幣）',
              badgeText: '保守穩定',
              tone: 'positive',
              kind: 'safe-caramel',
            },
            {
              id: 'risk-overdrive',
              label: '高壓超頻（58% 獲得 +14 / 失敗 -5）',
              badgeText: '高風險賭注',
              tone: 'star',
              kind: 'risk-overdrive',
            },
          ],
        },
      };
    }

    // Lucky tile uses blessed positive rewards
    if (tile.type === 'lucky') {
      const roll = Math.random();
      if (roll < 0.42) {
        const res = EconomySystem.applyCoinDelta(
          players,
          player.config.id,
          10,
          round,
          '幸運星祝福',
          ledger,
        );
        return {
          ...baseMeta,
          players: res.players,
          ledger: res.ledger,
          animationHint: 'celebrate',
          burstHex: '#10B981',
          event: {
            id: 'seagull-treasure',
            title: '幸運星大驚喜！',
            subtitle: '閃亮寶箱降臨',
            description: `${player.config.name} 開啟糖果寶箱，獲得 +${res.actualDelta} 枚金幣！`,
            tone: 'positive',
            coinsDelta: res.actualDelta,
          },
        };
      }

      if (roll < 0.78 && player.inventory.length < maxInventory) {
        const rareItem = ItemSystem.getById('double-dice') ?? ItemSystem.pickRandomItem();
        const updated = players.map((p, idx) =>
          idx === currentPlayerIndex ? { ...p, inventory: [...p.inventory, rareItem.id] } : p,
        );
        return {
          ...baseMeta,
          players: updated,
          ledger,
          animationHint: 'celebrate',
          burstHex: '#3B82F6',
          event: {
            id: 'drift-bottle-item',
            title: '幸運好禮道具！',
            subtitle: '獲得稀有派對道具',
            description: `${player.config.name} 在幸運草叢中拾獲「${rareItem.name}」！`,
            tone: 'positive',
            coinsDelta: 0,
            receivedItemId: rareItem.id,
          },
        };
      }

      const res = EconomySystem.applyCoinDelta(
        players,
        player.config.id,
        12,
        round,
        '幸運大爆發',
        ledger,
      );
      return {
        ...baseMeta,
        players: res.players,
        ledger: res.ledger,
        animationHint: 'celebrate',
        burstHex: '#FFD21F',
        event: {
          id: 'candy-fireworks',
          title: '幸運大爆發！',
          subtitle: '派對星光祝福',
          description: `${player.config.name} 獲得滿滿 +${res.actualDelta} 枚派對金幣！`,
          tone: 'star',
          coinsDelta: res.actualDelta,
        },
      };
    }

    // Event tile: draw from weighted registry with cooldown & minRound validation
    const picked = EventRegistry.drawWeightedEvent({
      round,
      playerCount: players.length,
      recentEventIds,
      activeChains,
    });
    const nextRecent = [...recentEventIds.slice(-4), picked.id];
    const cue = EventVisualCues.getCue(picked.category, 'positive', picked.isMajor);

    switch (picked.id) {
      case 'candy-fireworks': {
        const res = EconomySystem.applyCoinDelta(
          players,
          player.config.id,
          8,
          round,
          '事件：糖果嘉年華煙火',
          ledger,
        );
        const mapCelebrationTitle =
          boardId === 'dreamy-cloud-kingdom'
            ? '雲端星雨慶典！'
            : boardId === 'mystery-candy-factory'
              ? '黃金糖漿大豐收！'
              : boardId === 'undersea-pearl-kingdom'
                ? '人魚夜光極光秀！'
                : boardId === 'moonlight-carnival'
                  ? '月光嘉年華煙火秀！'
                  : picked.title;
        return {
          ...baseMeta,
          recentEventIds: nextRecent,
          players: res.players,
          ledger: res.ledger,
          animationHint: cue.animationHint,
          burstHex: cue.burstHex,
          event: {
            id: 'candy-fireworks',
            title: mapCelebrationTitle,
            subtitle: picked.subtitle,
            description: `舞台綻放專屬光彩，${player.config.name} 獲得慶典紅利 +${res.actualDelta} 枚金幣！`,
            tone: 'positive',
            coinsDelta: res.actualDelta,
          },
        };
      }

      case 'sea-breeze-tax': {
        if (player.activeEffects.luckyClover) {
          return {
            ...baseMeta,
            recentEventIds: nextRecent,
            players,
            ledger,
            animationHint: 'celebrate',
            burstHex: '#10B981',
            event: {
              id: 'sea-breeze-tax',
              title: '幸運四葉草護體！',
              subtitle: '成功擋下海風扣幣',
              description: '一陣海風原本要吹走金幣，但幸運四葉草幫忙守住了所有財產！',
              tone: 'positive',
              coinsDelta: 0,
            },
          };
        }
        const res = EconomySystem.applyCoinDelta(
          players,
          player.config.id,
          -4,
          round,
          '事件：海風吹散零錢',
          ledger,
        );
        return {
          ...baseMeta,
          recentEventIds: nextRecent,
          players: res.players,
          ledger: res.ledger,
          animationHint: res.actualDelta < 0 ? 'fall' : 'idle',
          burstHex: '#7C3AED',
          event: {
            id: 'sea-breeze-tax',
            title: picked.title,
            subtitle: picked.subtitle,
            description:
              res.actualDelta < 0
                ? `突如其來的海風吹走了 ${Math.abs(res.actualDelta)} 枚金幣！`
                : '身上剛好空空如也，海風什麼也沒吹走！',
            tone: 'negative',
            coinsDelta: res.actualDelta,
          },
        };
      }

      case 'drift-bottle-item': {
        if (player.inventory.length < maxInventory) {
          const pickedItem = ItemSystem.pickRandomItem();
          const updated = players.map((p, idx) =>
            idx === currentPlayerIndex
              ? { ...p, inventory: [...p.inventory, pickedItem.id] }
              : p,
          );
          return {
            ...baseMeta,
            recentEventIds: nextRecent,
            players: updated,
            ledger,
            animationHint: 'celebrate',
            burstHex: '#3B82F6',
            event: {
              id: 'drift-bottle-item',
              title: picked.title,
              subtitle: picked.subtitle,
              description: `${player.config.name} 在岸邊拾獲漂流瓶，得到「${pickedItem.name}」！`,
              tone: 'positive',
              coinsDelta: 0,
              receivedItemId: pickedItem.id,
            },
          };
        }
        const res = EconomySystem.applyCoinDelta(
          players,
          player.config.id,
          6,
          round,
          '事件：補給瓶滿袋兌換',
          ledger,
        );
        return {
          ...baseMeta,
          recentEventIds: nextRecent,
          players: res.players,
          ledger: res.ledger,
          animationHint: 'celebrate',
          burstHex: '#FFB800',
          event: {
            id: 'drift-bottle-item',
            title: picked.title,
            subtitle: '道具袋已滿自動兌現',
            description: `道具袋已滿，瓶中的補給改為 +${res.actualDelta} 枚金幣獎勵！`,
            tone: 'positive',
            coinsDelta: res.actualDelta,
          },
        };
      }

      case 'party-stipend': {
        let nextPlayers = players;
        let nextLedger = ledger;
        for (const p of players) {
          const r = EconomySystem.applyCoinDelta(
            nextPlayers,
            p.config.id,
            4,
            round,
            '事件：陽光派對全員大放送',
            nextLedger,
          );
          nextPlayers = r.players;
          nextLedger = r.ledger;
        }
        return {
          ...baseMeta,
          recentEventIds: nextRecent,
          players: nextPlayers,
          ledger: nextLedger,
          animationHint: 'celebrate',
          burstHex: '#FFD21F',
          event: {
            id: 'party-stipend',
            title: picked.title,
            subtitle: picked.subtitle,
            description: `糖果雨灑落整座島嶼！全體玩家每人獲得 +4 枚派對金幣！`,
            tone: 'star',
            coinsDelta: 4,
            isMajor: true,
          },
        };
      }

      case 'seagull-treasure': {
        const target = players[Math.floor(Math.random() * players.length)];
        const bonus = target.stars === Math.min(...players.map((p) => p.stars)) ? 8 : 6;
        const res = EconomySystem.applyCoinDelta(
          players,
          target.config.id,
          bonus,
          round,
          '事件：幸運海鷗送寶箱',
          ledger,
        );
        return {
          ...baseMeta,
          recentEventIds: nextRecent,
          players: res.players,
          ledger: res.ledger,
          animationHint: 'celebrate',
          burstHex: '#10B981',
          event: {
            id: 'seagull-treasure',
            title: picked.title,
            subtitle: `${target.config.name} 成為幸運兒`,
            description: `閃亮海鷗將寶箱投遞給 ${target.config.name}，獲得 +${res.actualDelta} 枚金幣！`,
            tone: 'positive',
            coinsDelta: target.config.id === player.config.id ? res.actualDelta : 0,
            otherPlayerName: target.config.name,
          },
        };
      }

      case 'boost-wind': {
        // Warp player to a random beneficial special tile (lucky/coin/shop)
        const candidates = boardTiles.filter(
          (t) =>
            t.id !== tile.id &&
            !blockedTileIds.includes(t.id) &&
            (t.type === 'lucky' || t.type === 'coin' || t.type === 'item' || t.type === 'chain-bonus'),
        );
        const destTile =
          candidates.length > 0
            ? candidates[Math.floor(Math.random() * candidates.length)]
            : boardTiles.find((t) => t.id === tile.nextTileIds[0]);

        const res = EconomySystem.applyCoinDelta(
          players,
          player.config.id,
          4,
          round,
          '事件：彩虹奇幻傳送風',
          ledger,
        );
        const movedPlayers = destTile
          ? res.players.map((p, idx) =>
              idx === currentPlayerIndex ? { ...p, currentTileId: destTile.id } : p,
            )
          : res.players;

        return {
          ...baseMeta,
          recentEventIds: nextRecent,
          players: movedPlayers,
          ledger: res.ledger,
          animationHint: 'jump',
          burstHex: '#06B6D4',
          warpedToTileId: destTile?.id,
          event: {
            id: 'boost-wind',
            title: picked.title,
            subtitle: destTile ? `飛躍至「${destTile.name}」` : picked.subtitle,
            description: destTile
              ? `彩虹順風將 ${player.config.name} 送往「${destTile.name}」，並獲得 +${res.actualDelta} 金幣！`
              : `彩虹氣流帶來 +${res.actualDelta} 枚金幣！`,
            tone: 'positive',
            coinsDelta: res.actualDelta,
          },
        };
      }

      case 'interactive-swap-duel': {
        const opponents = players.filter((p) => p.config.id !== player.config.id);
        const target =
          opponents[Math.floor(Math.random() * opponents.length)] ?? player;
        const diff = target.coins - player.coins;
        const estAmount =
          diff >= 0
            ? Math.min(target.coins, Math.max(3, Math.ceil(diff / 2)))
            : Math.min(player.coins, Math.max(2, Math.floor(Math.abs(diff) / 2)));

        const options: InteractiveEventChoice[] = [
          {
            id: 'accept-swap',
            label: diff >= 0 ? `接受對調（約 +${estAmount} 金幣）` : `接受均分（約 -${estAmount} 金幣）`,
            badgeText: '接受契約',
            tone: diff >= 0 ? 'star' : 'negative',
            kind: 'accept-swap',
            targetPlayerId: target.config.id,
          },
          {
            id: 'decline-swap',
            label: '婉拒契約（穩拿 +2 金幣）',
            badgeText: '維持現狀',
            tone: 'positive',
            kind: 'decline-swap',
            targetPlayerId: target.config.id,
          },
        ];

        return {
          ...baseMeta,
          recentEventIds: nextRecent,
          players,
          ledger,
          animationHint: 'wave',
          burstHex: '#EC4899',
          event: {
            id: 'interactive-swap-duel',
            title: picked.title,
            subtitle: `對手：${target.config.name}`,
            description: `神秘商人提議讓 ${player.config.name} 與 ${target.config.name}（${target.coins} 枚）執行金幣差額對調，要接受嗎？`,
            tone: 'star',
            coinsDelta: 0,
            otherPlayerName: target.config.name,
            isMajor: true,
          },
          interactivePrompt: {
            eventId: 'interactive-swap-duel',
            title: picked.title,
            subtitle: `對手：${target.config.name}（持有 ${target.coins} 金幣）`,
            description: `是否與 ${target.config.name} 簽署金幣差額對調契約？`,
            targetPlayerId: target.config.id,
            targetPlayerName: target.config.name,
            amount: estAmount,
            options,
          },
        };
      }

      case 'interactive-gift-or-tease': {
        const opponents = players.filter((p) => p.config.id !== player.config.id);
        const sortedAsc = [...opponents].sort(
          (a, b) => a.stars * 100 + a.coins - (b.stars * 100 + b.coins),
        );
        const lagging = sortedAsc[0] ?? opponents[0] ?? player;
        const leader = sortedAsc[sortedAsc.length - 1] ?? opponents[0] ?? player;

        const options: InteractiveEventChoice[] = [
          {
            id: 'help-lagging',
            label: `幫助 ${lagging.config.name}（對方 +6 / 自己 +3）`,
            badgeText: '天使應援',
            tone: 'positive',
            kind: 'help-lagging',
            targetPlayerId: lagging.config.id,
          },
          {
            id: 'disrupt-leader',
            label: `干擾 ${leader.config.name}（奪取最多 5 金幣）`,
            badgeText: '惡魔突襲',
            tone: 'star',
            kind: 'disrupt-leader',
            targetPlayerId: leader.config.id,
          },
        ];

        return {
          ...baseMeta,
          recentEventIds: nextRecent,
          players,
          ledger,
          animationHint: 'wave',
          burstHex: '#D946EF',
          event: {
            id: 'interactive-gift-or-tease',
            title: picked.title,
            subtitle: '幫助夥伴或干擾強敵',
            description: `${player.config.name} 遇見了糖果天使與小惡魔！要伸出援手還是突襲領先者？`,
            tone: 'info',
            coinsDelta: 0,
            isMajor: true,
          },
          interactivePrompt: {
            eventId: 'interactive-gift-or-tease',
            title: picked.title,
            subtitle: '派對互動抉擇',
            description: `選擇幫助落後的 ${lagging.config.name}，或是干擾領先的 ${leader.config.name}！`,
            targetPlayerId: leader.config.id,
            targetPlayerName: leader.config.name,
            amount: 5,
            options,
          },
        };
      }

      case 'chain-gold-zone': {
        const chainRes = EventEffects.activateGoldZoneChain(boardTiles, activeChains);
        return {
          ...baseMeta,
          recentEventIds: nextRecent,
          boardTiles: chainRes.boardTiles,
          activeChains: chainRes.activeChains,
          players,
          ledger,
          animationHint: 'celebrate',
          burstHex: '#FFB800',
          event: {
            id: 'chain-gold-zone',
            title: picked.title,
            subtitle: '持續 2 輪 · 連鎖效應啟動',
            description: `島上 ${chainRes.chain.affectedTileIds.length} 個棋盤格化身為「+12 金幣黃金格」，將持續 2 輪！`,
            tone: 'star',
            coinsDelta: 0,
            isMajor: true,
            chainBadge: chainRes.chain.badgeText,
          },
        };
      }

      case 'chain-bridge-shift': {
        const chainRes = EventEffects.activateBridgeDetourChain(
          boardTiles,
          activeChains,
          blockedTileIds,
        );
        return {
          ...baseMeta,
          recentEventIds: nextRecent,
          boardTiles: chainRes.boardTiles,
          activeChains: chainRes.activeChains,
          blockedTileIds: chainRes.blockedTileIds,
          players,
          ledger,
          animationHint: 'celebrate',
          burstHex: '#14B8A6',
          event: {
            id: 'chain-bridge-shift',
            title: picked.title,
            subtitle: '持續 2 輪 · 路線狀態改變',
            description: `威化雲橋入口暫時封閉整修 2 輪，安全甜心大道已加碼為 +10 金幣豪華路線！`,
            tone: 'info',
            coinsDelta: 0,
            isMajor: true,
            chainBadge: chainRes.chain.badgeText,
          },
        };
      }

      case 'chain-discount-market': {
        const chainRes = EventEffects.activateDiscountMarketChain(activeChains);
        return {
          ...baseMeta,
          recentEventIds: nextRecent,
          activeChains: chainRes.activeChains,
          players,
          ledger,
          animationHint: 'celebrate',
          burstHex: '#0AC470',
          event: {
            id: 'chain-discount-market',
            title: picked.title,
            subtitle: '持續 2 輪 · 商店 6 折特賣',
            description: `接下來 2 輪全島商店道具 6 折優惠，且每輪開始全體玩家額外領取 +3 金幣津貼！`,
            tone: 'star',
            coinsDelta: 0,
            isMajor: true,
            chainBadge: chainRes.chain.badgeText,
          },
        };
      }

      case 'party-roll-challenge':
      default: {
        const challenge = EventEffects.createPartyRollChallenge(players);
        const rewarded = EventEffects.applyPartyChallengeRewards({
          challenge,
          players,
          round,
          ledger,
        });
        const winnerNames = challenge.winnerIds
          .map((id) => players.find((p) => p.config.id === id)?.config.name)
          .filter(Boolean)
          .join('、');

        return {
          ...baseMeta,
          recentEventIds: nextRecent,
          players: rewarded.players,
          ledger: rewarded.ledger,
          animationHint: 'celebrate',
          burstHex: '#F43F5E',
          partyChallenge: challenge,
          event: {
            id: 'party-roll-challenge',
            title: challenge.title,
            subtitle: `冠軍：${winnerNames}`,
            description: `全員同步擲骰競逐！${winnerNames} 拔得頭籌贏得 +${challenge.prizeFirst} 枚金幣！`,
            tone: 'star',
            coinsDelta:
              challenge.rolls.find((r) => r.playerId === player.config.id)?.bonusCoins ?? 0,
            isMajor: true,
          },
        };
      }
    }
  }
}
