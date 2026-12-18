import { AwardSystem, type ComputedBonusAward } from '../awards/AwardSystem';
import { BoardSystem } from '../board/BoardSystem';
import { BoardMechanicsEngine } from '../board/mechanics/BoardMechanicsEngine';
import type {
  BoardDefinition,
  BoardTileDefinition,
  BranchPreviewOption,
} from '../board/types';
import type { GameRecordEntry } from '../core/types';
import {
  BoardEventSystem,
  type ActiveBoardEvent,
  type ActiveChainEventState,
  type BoardEventIconId,
  type PartyChallengeState,
  type PendingInteractiveEvent,
} from '../events/BoardEventSystem';
import { ItemSystem, type GameItemDefinition } from '../items/ItemSystem';
import type { MatchData, PartyGameRules } from '../match/MatchData';
import { MatchRecorder } from '../match/MatchRecorder';
import type {
  MinigameCategory,
  MinigameId,
  MinigameSessionResult,
  MinigameTeamMode,
} from '../minigames/core/types';
import { MinigameSystem, type MinigameBonusResult } from '../minigames/MinigameSystem';
import { assignTeams, rollTeamMode } from '../minigames/core/teamMode';
import { MinigameRewardService } from '../minigames/rewards/MinigameRewardService';
import { PartyModeManager } from '../party/PartyModeManager';
import { AiController, type AiMatchContext } from '../players/AiController';
import {
  PlayerStateService,
  clearTurnEffects,
  createInitialPlayerState,
  type ActiveTurnEffects,
  type PlayerRoundPerformance,
  type PlayerState,
} from '../players/PlayerState';
import type { PlayerConfig } from '../players/types';
import {
  RankingService,
  type RankChangeHighlight,
  type RoundRankingSnapshot,
} from '../ranking/RankingService';
import {
  EconomySystem,
  type EconomyTransaction,
} from './EconomySystem';

export type MatchPhase =
  | 'party-intro'
  | 'turn-order-roll'
  | 'round-start'
  | 'turn-intro'
  | 'waiting-roll'
  | 'dice-spinning'
  | 'rolling-dice'
  | 'dice-result'
  | 'moving'
  | 'choosing-branch'
  | 'star-shop-prompt'
  | 'tile-resolving'
  | 'item-shop'
  | 'thief-shop'
  | 'event-modal'
  | 'battle-duel'
  | 'minigame-intermission'
  | 'round-results'
  | 'final-preparation'
  | 'match-finished';

export interface RoundThemeMeta {
  label: string;
  badge: string;
  accentHex: string;
  coinBonus: number;
}

export type { ActiveTurnEffects };

export type MatchPlayerState = PlayerState;

export interface BananaTrap {
  tileId: string;
  ownerId: string;
}

export interface BattleDuelState {
  challengerId: string;
  opponentId: string | null;
  opponentName: string;
  potCoins: number;
  challengerRoll: number;
  opponentRoll: number;
  winnerId: string | null;
  resolved: boolean;
}

export type CeremonyPhase = 'grounded' | 'stars' | 'award-reveal' | 'crowned';

export interface MatchOutcomeNotice {
  title: string;
  description: string;
  tone: 'positive' | 'negative' | 'info' | 'star';
}

export interface MatchState {
  matchId: string;
  rules: PartyGameRules;
  board: BoardDefinition;
  baseBoardTiles: BoardTileDefinition[];
  players: MatchPlayerState[];
  totalRounds: number;
  currentRound: number;
  currentPlayerIndex: number;
  phase: MatchPhase;
  turnOrderRolls: Record<string, number>;
  turnOrderPickerIdx: number;
  turnOrderSpinningIds: string[];
  activeStarTileId: string;
  diceValues: number[];
  diceBonus: number;
  totalRolledSteps: number;
  remainingSteps: number;
  usedItemThisTurn: boolean;
  shopStock: string[];
  activeEvent: ActiveBoardEvent | null;
  pendingInteractiveEvent: PendingInteractiveEvent | null;
  partyChallenge: PartyChallengeState | null;
  activeChains: ActiveChainEventState[];
  blockedTileIds: string[];
  recentEventIds: BoardEventIconId[];
  discountShopActive: boolean;
  chainStreakCount: number;
  roundThemeMeta: RoundThemeMeta;
  mapMechanicBadge: string | null;
  branchOptions: BoardTileDefinition[];
  branchPreviews: BranchPreviewOption[];
  resolvedStarThisStep: boolean;
  /**
   * True once the current player has bought a star during this turn.
   * Hard per-turn purchase limit: even if the relocated star (or a warp /
   * extra-steps chain) is reached again with steps to spare, no second
   * star-shop prompt opens until the next player's turn.
   */
  starBoughtThisTurn: boolean;
  battleDuel: BattleDuelState | null;
  /** 香蕉皮陷阱（棋盤狀態）：對手經過該格時觸發，舊存檔缺欄位時預設空陣列。 */
  bananaTraps: BananaTrap[];
  lastMinigameId: MinigameId | null;
  pendingMinigameId: MinigameId | null;
  /** 4 人時抽中的團隊模式（2v2/1v3），null = 全員亂鬥。 */
  pendingMinigameTeamMode: MinigameTeamMode | null;
  /** playerId -> teamIndex（0 紅隊/王者，1 藍隊/挑戰者）。 */
  pendingMinigameTeams: Record<string, 0 | 1> | null;
  playedMinigameIds: MinigameId[];
  minigameCategoryHistory: MinigameCategory[];
  awardedMinigameRounds: number[];
  minigameSessionResult: MinigameSessionResult | null;
  minigameBonuses: MinigameBonusResult[];
  latestRankingSnapshot: RoundRankingSnapshot | null;
  lastRankChanges: RankChangeHighlight[];
  roundStartPlayerCoins: Record<string, number>;
  ceremonyPhase: CeremonyPhase;
  ceremonyAwards: ComputedBonusAward[];
  revealedAwardIndex: number;
  matchData: MatchData;
  lastNotice: MatchOutcomeNotice | null;
  ledger: EconomyTransaction[];
  logs: string[];
}

export interface RankedMatchResult {
  rank: number;
  isTied: boolean;
  gapToFirstStars: number;
  gapToFirstCoins: number;
  rankChange: number;
  player: MatchPlayerState;
}

const MAX_INVENTORY = 3;

/** Thief shop （神秘糖果工廠黑市）: coin steal is free, star steal costs 40. */
export const THIEF_STAR_PRICE = 40;
export const THIEF_COIN_MIN = 5;
export const THIEF_COIN_MAX = 15;
const PASS_START_BONUS = 5;

/**
 * Star-shop relocation spacing rules (see pickRelocatedStarTile).
 *
 * The old rule picked uniformly at random among the other candidate tiles,
 * and several candidate pairs sit 1-3 tiles apart (e.g. factory f30->f12 is
 * a single directed step), so a bought star routinely respawned right in
 * front of the buyer or the next player and two stars were bought back to
 * back. The replacement guarantees, whenever the board data allows it:
 *
 * 1. Previous-segment separation (hard): the new star is at least
 *    STAR_RELOCATION_MIN_PREVIOUS_SEGMENT_TILES undirected tiles from the
 *    tile it just left, so it never reappears in the same board segment.
 *    Every current map has at least two such candidates from any star tile.
 * 2. Player spacing (target): at least STAR_RELOCATION_MIN_PLAYER_STEPS
 *    directed steps (the walk each player still needs) and at least
 *    STAR_RELOCATION_MIN_PLAYER_SEGMENT_TILES undirected tiles from every
 *    player's current tile. On a ~30-tile board with 4 players spread out
 *    this is not always attainable from the 5 candidate tiles, so when no
 *    candidate meets both minima the farthest-from-the-nearest-player
 *    candidate wins (maximin) instead of a random nearby one.
 * 3. Among candidates within one directed step of the best achievable
 *    spacing, the pick is random so the star does not always land on the
 *    same far corner.
 *
 * Independently, starBoughtThisTurn caps purchases at one per player turn,
 * so a same-turn second purchase is impossible regardless of dice, warps
 * or extra-step tiles.
 */
export const STAR_RELOCATION_MIN_PLAYER_STEPS = 8;
export const STAR_RELOCATION_MIN_PLAYER_SEGMENT_TILES = 5;
export const STAR_RELOCATION_MIN_PREVIOUS_SEGMENT_TILES = 6;

export interface StarRelocationCandidateScore {
  tileId: string;
  /** Directed steps from the closest player to this candidate. */
  minPlayerSteps: number;
  /** Undirected tiles from the closest player to this candidate. */
  minPlayerSegmentTiles: number;
  /** Undirected tiles from the previous star tile to this candidate. */
  previousSegmentTiles: number;
  /** Meets both player-spacing minima above. */
  meetsPlayerMinimums: boolean;
}

function cloneTiles(tiles: BoardTileDefinition[]): BoardTileDefinition[] {
  return tiles.map((t) => ({
    ...t,
    position: [...t.position] as [number, number, number],
    nextTileIds: [...t.nextTileIds],
    branchLabels: t.branchLabels ? { ...t.branchLabels } : undefined,
  }));
}

function captureCoinBaseline(players: MatchPlayerState[]): Record<string, number> {
  const baseline: Record<string, number> = {};
  for (const p of players) {
    baseline[p.config.id] = p.coins;
  }
  return baseline;
}

export class MatchEngine {
  private static syncEconomyAndRankChanges(
    prevState: MatchState,
    nextState: MatchState,
  ): MatchState {
    const syncedMatchData = MatchRecorder.appendEconomyTransactions(
      nextState.matchData,
      nextState.ledger,
    );
    const prevRankings = RankingService.computeLiveRankings(
      prevState.players,
      prevState.latestRankingSnapshot,
    );
    const nextRankings = RankingService.computeLiveRankings(
      nextState.players,
      nextState.latestRankingSnapshot,
    );
    const rankChanges = RankingService.detectSignificantRankChanges(
      nextRankings,
      prevRankings,
    );
    return {
      ...nextState,
      matchData: syncedMatchData,
      lastRankChanges: rankChanges,
    };
  }
  static getRoundThemeMeta(round: number, totalRounds: number): RoundThemeMeta {
    const progress = totalRounds > 1 ? (round - 1) / (totalRounds - 1) : 0;
    if (round >= totalRounds && totalRounds >= 3) {
      return {
        label: '最終星光狂熱',
        badge: '星光狂熱・金幣+5',
        accentHex: '#F43F5E',
        coinBonus: 5,
      };
    }
    if (progress >= 0.6) {
      return {
        label: '彩虹嘉年華夜',
        badge: '嘉年華・金幣+3',
        accentHex: '#8B5CF6',
        coinBonus: 3,
      };
    }
    if (progress >= 0.3) {
      return {
        label: '黃金漲潮季',
        badge: '黃金潮・金幣+2',
        accentHex: '#F59E0B',
        coinBonus: 2,
      };
    }
    return {
      label: '微風晨光',
      badge: '微風晨光',
      accentHex: '#0EA5E9',
      coinBonus: 0,
    };
  }

  static getEffectiveItemPrice(state: MatchState, item: GameItemDefinition): number {
    return state.discountShopActive ? Math.max(1, Math.ceil(item.price * 0.6)) : item.price;
  }

  static createInitialState(
    playerConfigs: PlayerConfig[],
    totalRoundsOrRules: number | Partial<PartyGameRules> = 10,
    boardId = 'sunny-candy-island',
    rulesOverride?: Partial<PartyGameRules>,
  ): MatchState {
    const rawRules: Partial<PartyGameRules> =
      typeof totalRoundsOrRules === 'number'
        ? {
            boardId,
            totalRounds: totalRoundsOrRules,
            ...rulesOverride,
          }
        : {
            boardId,
            ...totalRoundsOrRules,
            ...rulesOverride,
          };

    const launch = PartyModeManager.buildLaunchConfig(playerConfigs, rawRules);
    const board = launch.board;
    const baseTiles = cloneTiles(board.tiles);
    const rules = launch.rules;
    const matchId = MatchRecorder.generateMatchId();

    const players: MatchPlayerState[] = launch.players.map((config) =>
      createInitialPlayerState(config, board.startTileId, rules.startingCoins),
    );

    const matchData = MatchRecorder.createInitialMatchData({
      matchId,
      boardId: board.id,
      boardName: board.name,
      rules,
      roster: launch.players,
    });

    const roundThemeMeta = MatchEngine.getRoundThemeMeta(1, rules.totalRounds);
    const initialDynamic = BoardMechanicsEngine.computeRoundDynamicState({
      boardId: board.id,
      baseTiles,
      currentTiles: board.tiles,
      round: 1,
      activeChains: [],
    });

    return {
      matchId,
      rules,
      board: { ...board, tiles: initialDynamic.tiles },
      baseBoardTiles: baseTiles,
      players,
      totalRounds: rules.totalRounds,
      currentRound: 1,
      currentPlayerIndex: 0,
      phase: 'party-intro',
      turnOrderRolls: {},
      turnOrderPickerIdx: 0,
      turnOrderSpinningIds: [],
      activeStarTileId: board.starCandidateTileIds[0] ?? 't11',
      diceValues: [],
      diceBonus: 0,
      totalRolledSteps: 0,
      remainingSteps: 0,
      usedItemThisTurn: false,
      shopStock: ItemSystem.rollShopStock(4, 1),
      activeEvent: null,
      pendingInteractiveEvent: null,
      partyChallenge: null,
      activeChains: [],
      blockedTileIds: initialDynamic.blockedTileIds,
      recentEventIds: [],
      discountShopActive: false,
      chainStreakCount: 0,
      roundThemeMeta,
      mapMechanicBadge: initialDynamic.mapStatusBadge,
      branchOptions: [],
      branchPreviews: [],
      resolvedStarThisStep: false,
      starBoughtThisTurn: false,
      battleDuel: null,
      bananaTraps: [],
      lastMinigameId: null,
      pendingMinigameId: null,
      pendingMinigameTeamMode: null,
      pendingMinigameTeams: null,
      playedMinigameIds: [],
      minigameCategoryHistory: [],
      awardedMinigameRounds: [],
      minigameSessionResult: null,
      minigameBonuses: [],
      latestRankingSnapshot: null,
      lastRankChanges: [],
      roundStartPlayerCoins: captureCoinBaseline(players),
      ceremonyPhase: 'grounded',
      ceremonyAwards: [],
      revealedAwardIndex: -1,
      matchData,
      lastNotice: {
        title: `歡迎來到 ${board.name}！`,
        description: `共 ${rules.totalRounds} 輪 · 起始 ${rules.startingCoins} 金幣 · 星星 ${rules.starPrice} 金幣`,
        tone: 'star',
      },
      ledger: [],
      logs: [`對局 ${matchId} 建立完成：${board.name}（${rules.totalRounds} 輪）`],
    };
  }

  static beginOrderRoll(state: MatchState): MatchState {
    if (state.phase !== 'party-intro') return state;
    return {
      ...state,
      phase: 'turn-order-roll',
      turnOrderSpinningIds: [],
      lastRankChanges: [],
      lastNotice: {
        title: '開局順序骰',
        description: '點擊角色擲骰後按停！',
        tone: 'info',
      },
      logs: MatchEngine.appendLog(state, '進行開局出手順序擲骰！'),
    };
  }

  static getTurnOrderPlayer(state: MatchState): MatchPlayerState {
    return state.players[state.turnOrderPickerIdx] ?? state.players[0];
  }

  static rollUniqueTurnOrderValue(existingRolls: Record<string, number>): number {
    const used = new Set(Object.values(existingRolls));
    const available: number[] = [];
    for (let v = 1; v <= 10; v += 1) {
      if (!used.has(v)) available.push(v);
    }
    if (available.length === 0) return MatchEngine.rollSingleDie();
    return available[Math.floor(Math.random() * available.length)];
  }

  static rollTurnOrderDieForCurrent(state: MatchState): {
    nextState: MatchState;
    rolledValue: number;
    allRolled: boolean;
  } {
    if (state.phase !== 'turn-order-roll') {
      return { nextState: state, rolledValue: 0, allRolled: false };
    }
    const player = MatchEngine.getTurnOrderPlayer(state);
    if (!player) {
      return { nextState: state, rolledValue: 0, allRolled: true };
    }
    if (typeof state.turnOrderRolls[player.config.id] === 'number') {
      const nextIdx = Math.min(state.players.length, state.turnOrderPickerIdx + 1);
      return {
        nextState: { ...state, turnOrderPickerIdx: nextIdx },
        rolledValue: state.turnOrderRolls[player.config.id],
        allRolled: nextIdx >= state.players.length,
      };
    }

    const rolledValue = MatchEngine.rollUniqueTurnOrderValue(state.turnOrderRolls);
    const nextRolls = {
      ...state.turnOrderRolls,
      [player.config.id]: rolledValue,
    };
    const nextIdx = state.turnOrderPickerIdx + 1;
    const allRolled = nextIdx >= state.players.length;

    return {
      rolledValue,
      allRolled,
      nextState: {
        ...state,
        turnOrderRolls: nextRolls,
        turnOrderPickerIdx: nextIdx,
        diceValues: [rolledValue],
        lastNotice: {
          title: `${player.config.name} 擲出 ${rolledValue} 點！`,
          description: allRolled
            ? '全員順序骰完成！點擊確認依點數排序出發！'
            : `下一位：${state.players[nextIdx]?.config.name ?? ''} 準備擲骰決定順位`,
          tone: 'positive',
        },
        logs: MatchEngine.appendLog(state, `順序骰：${player.config.name} 擲出 ${rolledValue} 點`),
      },
    };
  }

  static startTurnOrderSpinForPlayer(state: MatchState, playerId: string): MatchState {
    if (state.phase !== 'turn-order-roll') return state;
    if (typeof state.turnOrderRolls[playerId] === 'number') return state;
    if (state.turnOrderSpinningIds.includes(playerId)) return state;
    return {
      ...state,
      turnOrderSpinningIds: [...state.turnOrderSpinningIds, playerId],
    };
  }

  static stopTurnOrderDieForPlayer(
    state: MatchState,
    playerId: string,
  ): {
    nextState: MatchState;
    rolledValue: number;
    allRolled: boolean;
  } {
    if (state.phase !== 'turn-order-roll') {
      return { nextState: state, rolledValue: 0, allRolled: false };
    }
    const player = state.players.find((p) => p.config.id === playerId);
    if (!player) {
      return { nextState: state, rolledValue: 0, allRolled: false };
    }
    if (typeof state.turnOrderRolls[playerId] === 'number') {
      const rolledCount = Object.keys(state.turnOrderRolls).length;
      return {
        nextState: {
          ...state,
          turnOrderSpinningIds: state.turnOrderSpinningIds.filter((id) => id !== playerId),
          turnOrderPickerIdx: rolledCount,
        },
        rolledValue: state.turnOrderRolls[playerId],
        allRolled: rolledCount >= state.players.length,
      };
    }

    const rolledValue = MatchEngine.rollUniqueTurnOrderValue(state.turnOrderRolls);
    const nextRolls = {
      ...state.turnOrderRolls,
      [playerId]: rolledValue,
    };
    const nextSpinning = state.turnOrderSpinningIds.filter((id) => id !== playerId);
    const rolledCount = state.players.filter((p) => typeof nextRolls[p.config.id] === 'number').length;
    const allRolled = rolledCount >= state.players.length;

    return {
      rolledValue,
      allRolled,
      nextState: {
        ...state,
        turnOrderRolls: nextRolls,
        turnOrderSpinningIds: nextSpinning,
        turnOrderPickerIdx: rolledCount,
        diceValues: [rolledValue],
        lastNotice: {
          title: `${player.config.name} 擲出 ${rolledValue} 點！`,
          description: allRolled ? '全員完成！' : '繼續擲骰',
          tone: 'positive',
        },
        logs: MatchEngine.appendLog(state, `順序骰：${player.config.name} 擲出 ${rolledValue} 點`),
      },
    };
  }

  static finalizeTurnOrder(state: MatchState): MatchState {
    if (state.phase !== 'turn-order-roll') return state;
    const completedRolls: Record<string, number> = { ...state.turnOrderRolls };
    for (const p of state.players) {
      if (typeof completedRolls[p.config.id] !== 'number') {
        completedRolls[p.config.id] = MatchEngine.rollUniqueTurnOrderValue(completedRolls);
      }
    }

    const sortedPlayers = [...state.players].sort(
      (a, b) => (completedRolls[b.config.id] ?? 0) - (completedRolls[a.config.id] ?? 0),
    );
    const first = sortedPlayers[0];
    const orderSummary = sortedPlayers
      .map((p, idx) => `${idx + 1}.${p.config.name}(${completedRolls[p.config.id]})`)
      .join(' → ');

    const nextMatchData = MatchRecorder.recordTurnOrder(
      state.matchData,
      sortedPlayers,
      completedRolls,
    );

    return {
      ...state,
      players: sortedPlayers,
      turnOrderRolls: completedRolls,
      turnOrderPickerIdx: sortedPlayers.length,
      turnOrderSpinningIds: [],
      currentPlayerIndex: 0,
      phase: 'round-start',
      diceValues: [],
      diceBonus: 0,
      totalRolledSteps: 0,
      remainingSteps: 0,
      roundStartPlayerCoins: captureCoinBaseline(sortedPlayers),
      matchData: nextMatchData,
      lastRankChanges: [],
      lastNotice: {
        title: `順位確定！由 ${first?.config.name ?? '玩家 1'} 先攻`,
        description: orderSummary,
        tone: 'star',
      },
      logs: MatchEngine.appendLog(state, `第 1 輪出手順序：${orderSummary}`),
    };
  }

  static beginRoundTurns(state: MatchState): MatchState {
    if (state.phase !== 'round-start') return state;
    // Respect the opening index chosen in advanceFromRoundResults (octopus
    // grab may have skipped the leading player(s)); round 1 starts at 0.
    const first = state.players[state.currentPlayerIndex] ?? state.players[0];
    return {
      ...state,
      currentPlayerIndex: state.currentPlayerIndex,
      phase: 'waiting-roll',
      lastRankChanges: [],
      lastNotice: {
        title: `第 ${state.currentRound} / ${state.totalRounds} 輪 · 輪到 ${first?.config.name ?? '玩家 1'}`,
        description:
          first?.config.controlType === 'ai'
            ? '電腦玩家思考準備擲骰中...'
            : '可使用 1 件道具或直接點擊「擲骰子」開始移動！',
        tone: state.roundThemeMeta.coinBonus >= 5 ? 'star' : 'info',
      },
    };
  }

  static getCurrentPlayer(state: MatchState): MatchPlayerState {
    return state.players[state.currentPlayerIndex];
  }

  static getEffectiveStarPrice(state: MatchState, player?: MatchPlayerState): number {
    const target = player ?? MatchEngine.getCurrentPlayer(state);
    return target?.activeEffects.starDiscount
      ? Math.ceil(state.board.starPrice / 2)
      : state.board.starPrice;
  }

  static rollSingleDie(): number {
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
      const buf = new Uint8Array(1);
      while (true) {
        globalThis.crypto.getRandomValues(buf);
        if (buf[0] < 250) {
          return (buf[0] % 10) + 1;
        }
      }
    }
    return Math.floor(Math.random() * 10) + 1;
  }

  static rollHighDie(): number {
    // Unbiased uniform integer in [6, 10]
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
      const buf = new Uint8Array(1);
      while (true) {
        globalThis.crypto.getRandomValues(buf);
        if (buf[0] < 255) {
          return (buf[0] % 5) + 6;
        }
      }
    }
    return Math.floor(Math.random() * 5) + 6;
  }

  private static rollDiceValuesForPlayer(player: MatchPlayerState): number[] {
    const precision = player.activeEffects.precisionSteps ?? 0;
    if (precision >= 1 && precision <= 5) {
      return [precision];
    }
    if (player.activeEffects.diceMode === 'double') {
      return [MatchEngine.rollSingleDie(), MatchEngine.rollSingleDie()];
    }
    if (player.activeEffects.diceMode === 'turbo-ten') {
      return [MatchEngine.rollHighDie()];
    }
    return [MatchEngine.rollSingleDie()];
  }

  static appendLog(state: MatchState, entry: string): string[] {
    return [entry, ...state.logs].slice(0, 16);
  }

  static useItemBeforeRoll(
    state: MatchState,
    itemId: string,
    targetPlayerId?: string,
    precisionSteps?: number,
  ): {
    nextState: MatchState;
    teleportedToTileId?: string;
    /** position-swap: the opponent whose tile was swapped with */
    swappedWithPlayerId?: string;
    swappedToTileId?: string;
  } {
    if (state.phase !== 'waiting-roll') return { nextState: state };
    const player = MatchEngine.getCurrentPlayer(state);
    const idx = player.inventory.indexOf(itemId);
    if (idx === -1) return { nextState: state };
    const itemDef = ItemSystem.getById(itemId);
    if (!itemDef) return { nextState: state };

    const check = ItemSystem.canUseItem(itemId, {
      usedItemThisTurn: state.usedItemThisTurn,
      hasDoubleDice: player.activeEffects.diceMode === 'double',
      hasTurboTenDice: player.activeEffects.diceMode === 'turbo-ten',
      hasLuckyClover: player.activeEffects.luckyClover,
      hasStarDiscount: player.activeEffects.starDiscount,
      opponentCount: Math.max(0, state.players.length - 1),
      hasShield: player.activeEffects.shield === true,
      hasPrecisionDice: (player.activeEffects.precisionSteps ?? 0) > 0,
      hasDoubleCoinTile: player.activeEffects.doubleCoinTile === true,
      currentTileHasTrap: (state.bananaTraps ?? []).some(
        (t) => t.tileId === player.currentTileId,
      ),
    });

    if (!check.allowed) {
      return {
        nextState: {
          ...state,
          lastNotice: {
            title: '暫時無法使用此道具',
            description: check.reason ?? '目前不符使用條件。',
            tone: 'info',
          },
        },
      };
    }

    const nextInventory = [...player.inventory];
    nextInventory.splice(idx, 1);

    let workingPlayers = state.players.map((p, i) =>
      i === state.currentPlayerIndex
        ? {
            ...p,
            inventory: nextInventory,
          }
        : p,
    );
    let workingLedger = state.ledger;
    const nextEffects: ActiveTurnEffects = { ...player.activeEffects };
    let nextTileId = player.currentTileId;
    let notice: MatchOutcomeNotice;
    let teleportedToTileId: string | undefined;
    let swappedWithPlayerId: string | undefined;
    let swappedToTileId: string | undefined;
    let workingTraps: BananaTrap[] = state.bananaTraps ?? [];

    if (itemId === 'double-dice') {
      nextEffects.diceMode = 'double';
      notice = {
        title: `使用道具：${itemDef.name}`,
        description: '本次將改擲兩顆 1～10 骰子，點數相加前進！',
        tone: 'positive',
      };
    } else if (itemId === 'turbo-ten-dice') {
      nextEffects.diceMode = 'turbo-ten';
      notice = {
        title: `使用道具：${itemDef.name}`,
        description: '黃金高點魔骰準備就緒！本回合擲出點數保證落在 6～10！',
        tone: 'star',
      };
    } else if (itemId === 'dice-plus') {
      nextEffects.dicePlus += 3;
      notice = {
        title: `使用道具：${itemDef.name}`,
        description: '本回合擲骰總點數額外 +3 步！',
        tone: 'positive',
      };
    } else if (itemId === 'dash-boots') {
      nextEffects.dicePlus += 5;
      const coinRes = EconomySystem.applyCoinDelta(
        workingPlayers,
        player.config.id,
        2,
        state.currentRound,
        `道具：${itemDef.name}`,
        workingLedger,
      );
      workingPlayers = coinRes.players;
      workingLedger = coinRes.ledger;
      notice = {
        title: `使用道具：${itemDef.name}`,
        description: '穿上彈跳衝刺靴！本回合步數 +5，並立刻獲得 +2 枚金幣！',
        tone: 'positive',
      };
    } else if (itemId === 'golden-coin-bag') {
      const coinRes = EconomySystem.applyCoinDelta(
        workingPlayers,
        player.config.id,
        8,
        state.currentRound,
        `道具：${itemDef.name}`,
        workingLedger,
      );
      workingPlayers = coinRes.players;
      workingLedger = coinRes.ledger;
      notice = {
        title: `使用道具：${itemDef.name}`,
        description: `打開閃亮金幣袋，立刻獲得 +${coinRes.actualDelta} 枚金幣！`,
        tone: 'positive',
      };
    } else if (itemId === 'lucky-clover') {
      nextEffects.luckyClover = true;
      notice = {
        title: `使用道具：${itemDef.name}`,
        description: '本回合免疫負面格扣錢，踩到金幣格額外 +5 金幣！',
        tone: 'positive',
      };
    } else if (itemId === 'star-discount-ticket') {
      nextEffects.starDiscount = true;
      const discountedPrice = Math.ceil(state.board.starPrice / 2);
      notice = {
        title: `使用道具：${itemDef.name}`,
        description: `本回合享有星願半價優惠！買星只需 ${discountedPrice} 金幣！`,
        tone: 'star',
      };
    } else if (itemId === 'coin-magnet') {
      const opponents = workingPlayers.filter((p) => p.config.id !== player.config.id);
      const richest = [...opponents].sort((a, b) => b.coins - a.coins)[0];
      if (richest && richest.coins > 0 && richest.activeEffects.shield) {
        workingPlayers = workingPlayers.map((p) =>
          p.config.id === richest.config.id
            ? { ...p, activeEffects: { ...p.activeEffects, shield: false } }
            : p,
        );
        notice = {
          title: `使用道具：${itemDef.name}`,
          description: `${richest.config.name} 的糖果盾牌擋下了吸金磁鐵！盾牌消失，你一枚金幣也沒吸到。`,
          tone: 'info',
        };
      } else if (richest && richest.coins > 0) {
        const tx = EconomySystem.transferCoins(
          workingPlayers,
          richest.config.id,
          player.config.id,
          5,
          state.currentRound,
          `道具：${itemDef.name}`,
          workingLedger,
        );
        workingPlayers = tx.players;
        workingLedger = tx.ledger;
        notice = {
          title: `使用道具：${itemDef.name}`,
          description: `啟動吸金磁鐵！從 ${richest.config.name} 吸取了 +${tx.transferred} 枚金幣！`,
          tone: 'positive',
        };
      } else {
        const coinRes = EconomySystem.applyCoinDelta(
          workingPlayers,
          player.config.id,
          6,
          state.currentRound,
          `道具：${itemDef.name}（尋寶）`,
          workingLedger,
        );
        workingPlayers = coinRes.players;
        workingLedger = coinRes.ledger;
        notice = {
          title: `使用道具：${itemDef.name}`,
          description: `從島嶼地下吸出閃亮零錢，獲得 +${coinRes.actualDelta} 枚金幣！`,
          tone: 'positive',
        };
      }
    } else if (itemId === 'warp-feather') {
      const candidates = state.board.tiles
        .map((t) => ({
          id: t.id,
          dist: BoardSystem.getDistanceBetweenTiles(state.board, t.id, state.activeStarTileId),
        }))
        .filter((x) => x.dist >= 2 && x.dist <= 5)
        .sort((a, b) => a.dist - b.dist);

      nextTileId = candidates[0]?.id ?? state.activeStarTileId;
      teleportedToTileId = nextTileId;
      const destTile = state.board.tiles.find((t) => t.id === nextTileId);
      notice = {
        title: `使用道具：${itemDef.name}`,
        description: `乘著星光飛往距離星星商店更近的「${destTile?.name ?? '目的地'}」！`,
        tone: 'star',
      };
    } else if (itemId === 'position-swap') {
      const opponents = workingPlayers.filter((p) => p.config.id !== player.config.id);
      // Explicit target wins; otherwise swap with the leader
      // (most stars, then most coins) — the classic comeback play.
      const target =
        opponents.find((p) => p.config.id === targetPlayerId) ??
        [...opponents].sort((a, b) => b.stars - a.stars || b.coins - a.coins)[0];
      if (target) {
        const myTileId = player.currentTileId;
        nextTileId = target.currentTileId;
        swappedWithPlayerId = target.config.id;
        swappedToTileId = target.currentTileId;
        workingPlayers = workingPlayers.map((p) =>
          p.config.id === target.config.id ? { ...p, currentTileId: myTileId } : p,
        );
        const destTile = state.board.tiles.find((t) => t.id === nextTileId);
        notice = {
          title: `使用道具：${itemDef.name}`,
          description: `與 ${target.config.name} 交換位置！你站上了「${destTile?.name ?? '他的位置'}」，${target.config.name} 被換到你原本的位置！`,
          tone: 'star',
        };
      } else {
        notice = {
          title: `使用道具：${itemDef.name}`,
          description: '沒有對手可以交換位置。',
          tone: 'info',
        };
      }
    } else if (itemId === 'banana-peel') {
      workingTraps = [
        ...workingTraps.filter((t) => t.tileId !== player.currentTileId),
        { tileId: player.currentTileId, ownerId: player.config.id },
      ];
      const tileName =
        state.board.tiles.find((t) => t.id === player.currentTileId)?.name ?? '目前格子';
      notice = {
        title: `使用道具：${itemDef.name}`,
        description: `在「${tileName}」悄悄放下香蕉皮！下一個經過的對手會滑倒掉 5 金幣給你。`,
        tone: 'positive',
      };
    } else if (itemId === 'candy-shield') {
      nextEffects.shield = true;
      notice = {
        title: `使用道具：${itemDef.name}`,
        description: '裝備糖果盾牌！跨回合保留，抵銷一次被偷/被吸/陷阱/負面格扣錢。',
        tone: 'positive',
      };
    } else if (itemId === 'precision-dice') {
      const steps = Math.min(5, Math.max(1, Math.round(precisionSteps ?? 3)));
      nextEffects.precisionSteps = steps;
      notice = {
        title: `使用道具：${itemDef.name}`,
        description: `精準骰鎖定 ${steps} 步！本回合就走 ${steps} 步，不多不少。`,
        tone: 'positive',
      };
    } else if (itemId === 'double-coin-charm') {
      nextEffects.doubleCoinTile = true;
      notice = {
        title: `使用道具：${itemDef.name}`,
        description: '雙倍金幣符啟動！本回合若停在金幣格，領到的金幣直接雙倍！',
        tone: 'positive',
      };
    } else if (itemId === 'coin-rain') {
      const selfRes = EconomySystem.applyCoinDelta(
        workingPlayers,
        player.config.id,
        12,
        state.currentRound,
        `道具：${itemDef.name}`,
        workingLedger,
      );
      workingPlayers = selfRes.players;
      workingLedger = selfRes.ledger;
      let opponentTotal = 0;
      for (const opp of workingPlayers.filter((p) => p.config.id !== player.config.id)) {
        const res = EconomySystem.applyCoinDelta(
          workingPlayers,
          opp.config.id,
          4,
          state.currentRound,
          `道具：${itemDef.name}（紅包分享）`,
          workingLedger,
        );
        workingPlayers = res.players;
        workingLedger = res.ledger;
        opponentTotal += res.actualDelta;
      }
      notice = {
        title: `使用道具：${itemDef.name}`,
        description:
          opponentTotal > 0
            ? `金幣雨紅包灑下！你 +${selfRes.actualDelta} 金幣，對手們也各分到 +4 金幣。`
            : `金幣雨紅包灑下！你獨得 +${selfRes.actualDelta} 金幣！`,
        tone: 'star',
      };
    } else {
      notice = {
        title: `使用道具：${itemDef.name}`,
        description: itemDef.effectSummary,
        tone: 'info',
      };
    }

    let updatedPlayers = workingPlayers.map((p, i) =>
      i === state.currentPlayerIndex
        ? {
            ...p,
            currentTileId: nextTileId,
            activeEffects: nextEffects,
          }
        : p,
    );
    updatedPlayers = PlayerStateService.recordItemUsage(
      updatedPlayers,
      player.config.id,
      state.currentRound,
      itemId,
      itemDef.name,
    );

    const rawNext: MatchState = {
      ...state,
      players: updatedPlayers,
      usedItemThisTurn: true,
      ledger: workingLedger,
      bananaTraps: workingTraps,
      lastNotice: notice,
      logs: MatchEngine.appendLog(state, `${player.config.name} 使用了「${itemDef.name}」`),
    };

    return {
      teleportedToTileId,
      swappedWithPlayerId,
      swappedToTileId,
      nextState: MatchEngine.syncEconomyAndRankChanges(state, rawNext),
    };
  }

  static startInteractiveDiceSpin(state: MatchState): MatchState {
    if (state.phase !== 'waiting-roll') return state;
    return {
      ...state,
      phase: 'dice-spinning',
      diceValues: [],
      diceBonus: 0,
      totalRolledSteps: 0,
      remainingSteps: 0,
      resolvedStarThisStep: false,
      starBoughtThisTurn: false,
      lastNotice: {
        title: '骰子高速旋轉中！',
        description: '隨時點擊「按停骰子」，點數將於按停瞬間完全隨機決定！',
        tone: 'info',
      },
    };
  }

  static stopInteractiveDiceRoll(state: MatchState): MatchState {
    if (state.phase !== 'dice-spinning') return state;
    const player = MatchEngine.getCurrentPlayer(state);
    const diceValues = MatchEngine.rollDiceValuesForPlayer(player);
    const diceSum = diceValues.reduce((acc, v) => acc + v, 0);
    const diceBonus = player.activeEffects.dicePlus;
    const totalSteps = diceSum + diceBonus;

    return {
      ...state,
      phase: 'rolling-dice',
      diceValues,
      diceBonus,
      totalRolledSteps: totalSteps,
      remainingSteps: totalSteps,
      resolvedStarThisStep: false,
      lastNotice: {
        title: '鎖定點數！骰子減速停靠中...',
        description: '即將顯示本次擲出的隨機點數',
        tone: 'info',
      },
      logs: MatchEngine.appendLog(
        state,
        `${player.config.name} 按停骰子，隨機擲出 ${diceValues.join(' + ')}${diceBonus > 0 ? ` (+${diceBonus})` : ''} = ${totalSteps} 步`,
      ),
    };
  }

  static startDiceRoll(state: MatchState): MatchState {
    if (state.phase !== 'waiting-roll') return state;
    const player = MatchEngine.getCurrentPlayer(state);
    const diceValues = MatchEngine.rollDiceValuesForPlayer(player);
    const diceSum = diceValues.reduce((acc, v) => acc + v, 0);
    const diceBonus = player.activeEffects.dicePlus;
    const totalSteps = diceSum + diceBonus;

    return {
      ...state,
      phase: 'rolling-dice',
      diceValues,
      diceBonus,
      totalRolledSteps: totalSteps,
      remainingSteps: totalSteps,
      resolvedStarThisStep: false,
      starBoughtThisTurn: false,
      lastNotice: null,
      logs: MatchEngine.appendLog(
        state,
        `${player.config.name} 擲出了 ${diceValues.join(' + ')}${diceBonus > 0 ? ` (+${diceBonus})` : ''} = ${totalSteps} 步`,
      ),
    };
  }

  static finishDiceAnimation(state: MatchState, requireHumanConfirm = false): MatchState {
    if (state.phase !== 'rolling-dice') return state;
    const player = MatchEngine.getCurrentPlayer(state);
    if (requireHumanConfirm && player.config.controlType === 'human') {
      return {
        ...state,
        phase: 'dice-result',
        lastNotice: {
          title: `擲出 ${state.totalRolledSteps} 步！`,
          description: `${state.diceValues.join(' + ')}${state.diceBonus > 0 ? ` (+${state.diceBonus} 道具)` : ''}，點擊「確認並前進」開始移動！`,
          tone: 'positive',
        },
      };
    }
    return {
      ...state,
      players: PlayerStateService.recordMoveStart(state.players, player.config.id),
      phase: 'moving',
      lastNotice: {
        title: `${player.config.name} 開始前進！`,
        description: `擲出 ${state.totalRolledSteps} 步，正朝${state.board.name}向前跳躍移動中...`,
        tone: 'info',
      },
    };
  }

  static confirmDiceResult(state: MatchState): MatchState {
    if (state.phase !== 'dice-result') return state;
    const player = MatchEngine.getCurrentPlayer(state);
    return {
      ...state,
      players: PlayerStateService.recordMoveStart(state.players, player.config.id),
      phase: 'moving',
      lastNotice: {
        title: `${player.config.name} 開始前進！`,
        description: `擲出 ${state.totalRolledSteps} 步，正朝${state.board.name}向前跳躍移動中...`,
        tone: 'info',
      },
    };
  }

  static getNextStepPlan(state: MatchState): {
    action: 'step' | 'choose-branch' | 'landed';
    nextTileId?: string;
    branchOptions?: BoardTileDefinition[];
  } {
    if (state.remainingSteps <= 0) {
      return { action: 'landed' };
    }
    const player = MatchEngine.getCurrentPlayer(state);
    const tileMap = BoardSystem.getTileMap(state.board);
    const currentTile = tileMap.get(player.currentTileId);
    if (!currentTile || currentTile.nextTileIds.length === 0) {
      return { action: 'landed' };
    }

    const blockedSet = new Set(state.blockedTileIds);
    const openNextIds = currentTile.nextTileIds.filter((id) => !blockedSet.has(id));
    const candidateIds = openNextIds.length > 0 ? openNextIds : currentTile.nextTileIds;

    if (candidateIds.length > 1) {
      const options = candidateIds
        .map((id) => tileMap.get(id))
        .filter((t): t is BoardTileDefinition => Boolean(t));
      return {
        action: 'choose-branch',
        branchOptions: options,
      };
    }
    return {
      action: 'step',
      nextTileId: candidateIds[0],
    };
  }

  static enterBranchChoice(state: MatchState, options: BoardTileDefinition[]): MatchState {
    const player = MatchEngine.getCurrentPlayer(state);
    const tileMap = BoardSystem.getTileMap(state.board);
    const currentTile = tileMap.get(player.currentTileId);
    const branchPreviews = BoardSystem.evaluateBranchPreviews(
      state.board,
      options.map((o) => o.id),
      currentTile?.branchLabels,
      state.remainingSteps,
      state.activeStarTileId,
      state.blockedTileIds,
    );
    return {
      ...state,
      phase: 'choosing-branch',
      branchOptions: options,
      branchPreviews,
    };
  }

  static applySingleStepArrival(state: MatchState, arrivedTileId: string): MatchState {
    const player = MatchEngine.getCurrentPlayer(state);
    const nextRemaining = Math.max(0, state.remainingSteps - 1);

    let notice = state.lastNotice;
    let logs = state.logs;
    let workingPlayers = state.players.map((p, i) =>
      i === state.currentPlayerIndex
        ? {
            ...p,
            currentTileId: arrivedTileId,
            boardStats: {
              ...p.boardStats,
              totalSteps: p.boardStats.totalSteps + 1,
            },
            stats: {
              ...p.stats,
              totalSteps: p.stats.totalSteps + 1,
            },
          }
        : p,
    );
    let workingLedger = state.ledger;
    let workingTraps: BananaTrap[] = state.bananaTraps ?? [];

    // 香蕉皮陷阱：對手經過（或停在）該格時觸發一次；主人自己經過沒事。
    const trap = workingTraps.find(
      (t) => t.tileId === arrivedTileId && t.ownerId !== player.config.id,
    );
    if (trap) {
      workingTraps = workingTraps.filter((t) => t !== trap);
      const owner = workingPlayers.find((p) => p.config.id === trap.ownerId);
      const mover = workingPlayers[state.currentPlayerIndex];
      if (mover?.activeEffects.shield) {
        workingPlayers = workingPlayers.map((p, i) =>
          i === state.currentPlayerIndex
            ? { ...p, activeEffects: { ...p.activeEffects, shield: false } }
            : p,
        );
        notice = {
          title: '糖果盾牌擋下香蕉皮！',
          description: `${player.config.name} 踩到 ${owner?.config.name ?? '對手'} 的香蕉皮，盾牌抵銷了滑倒，盾牌消失。`,
          tone: 'positive',
        };
        logs = MatchEngine.appendLog(
          state,
          `${player.config.name} 的糖果盾牌抵銷了香蕉皮陷阱`,
        );
      } else if (owner) {
        const tx = EconomySystem.transferCoins(
          workingPlayers,
          player.config.id,
          owner.config.id,
          5,
          state.currentRound,
          '道具：香蕉皮陷阱',
          workingLedger,
        );
        workingPlayers = tx.players;
        workingLedger = tx.ledger;
        notice = {
          title: '踩到香蕉皮滑倒了！',
          description:
            tx.transferred > 0
              ? `${player.config.name} 踩到 ${owner.config.name} 放的香蕉皮，滑倒掉 ${tx.transferred} 金幣給 ${owner.config.name}！`
              : `${player.config.name} 踩到 ${owner.config.name} 放的香蕉皮滑倒，但身上沒有金幣可掉。`,
          tone: 'negative',
        };
        logs = MatchEngine.appendLog(
          state,
          `${player.config.name} 踩中香蕉皮，掉 ${tx.transferred} 金幣給 ${owner.config.name}`,
        );
      }
    }

    if (arrivedTileId === state.board.startTileId) {
      const passRes = EconomySystem.applyCoinDelta(
        workingPlayers,
        player.config.id,
        PASS_START_BONUS,
        state.currentRound,
        '經過起點紅利',
        workingLedger,
      );
      workingPlayers = passRes.players;
      workingLedger = passRes.ledger;
      if (trap) {
        // 香蕉皮通知優先，起點紅利併入說明，避免滑倒訊息被蓋掉
        notice = notice
          ? { ...notice, description: `${notice.description}（經過起點另得 +${PASS_START_BONUS} 金幣）` }
          : notice;
        logs = [`${player.config.name} 經過起點獲得 +${PASS_START_BONUS} 金幣`, ...logs].slice(0, 16);
      } else {
        notice = {
          title: '經過派對起點！',
          description: `${player.config.name} 獲得補給 +${PASS_START_BONUS} 金幣！`,
          tone: 'positive',
        };
        logs = MatchEngine.appendLog(state, `${player.config.name} 經過起點獲得 +${PASS_START_BONUS} 金幣`);
      }
    }

    const updatedPlayer = workingPlayers[state.currentPlayerIndex];
    const effectivePrice = MatchEngine.getEffectiveStarPrice(state, updatedPlayer);

    // One star purchase per player turn: reaching the (relocated) star
    // again with steps to spare passes through without a second prompt.
    if (arrivedTileId === state.activeStarTileId && !state.starBoughtThisTurn) {
      const rawStarPrompt: MatchState = {
        ...state,
        players: workingPlayers,
        ledger: workingLedger,
        bananaTraps: workingTraps,
        remainingSteps: nextRemaining,
        branchOptions: [],
        branchPreviews: [],
        resolvedStarThisStep: true,
        phase: 'star-shop-prompt',
        lastNotice: {
          title: updatedPlayer.activeEffects.starDiscount
            ? '遇見星星商店（半價特權生效中）！'
            : '遇見星星商店！',
          description: `閃亮星星本回合售價 ${effectivePrice} 金幣（目前持有 ${updatedPlayer.coins} 金幣）`,
          tone: 'star',
        },
        logs,
      };
      return MatchEngine.syncEconomyAndRankChanges(state, rawStarPrompt);
    }

    const rawMoving: MatchState = {
      ...state,
      players: workingPlayers,
      ledger: workingLedger,
      bananaTraps: workingTraps,
      remainingSteps: nextRemaining,
      branchOptions: [],
      branchPreviews: [],
      resolvedStarThisStep: false,
      phase: 'moving',
      lastNotice: notice,
      logs,
    };
    return MatchEngine.syncEconomyAndRankChanges(state, rawMoving);
  }

  /**
   * Spacing score for every relocation candidate (see the
   * STAR_RELOCATION_MIN_* rules above). Exposed so the spacing of a pick
   * can be verified without depending on the random tie-break.
   */
  static scoreStarRelocationCandidates(
    board: BoardDefinition,
    currentStarTileId: string,
    playerTileIds: string[],
  ): StarRelocationCandidateScore[] {
    return board.starCandidateTileIds
      .filter((id) => id !== currentStarTileId)
      .map((tileId) => {
        let minPlayerSteps = 99;
        let minPlayerSegmentTiles = 99;
        for (const playerTileId of playerTileIds) {
          minPlayerSteps = Math.min(
            minPlayerSteps,
            BoardSystem.getDistanceBetweenTiles(board, playerTileId, tileId),
          );
          minPlayerSegmentTiles = Math.min(
            minPlayerSegmentTiles,
            BoardSystem.getUndirectedDistanceBetweenTiles(board, playerTileId, tileId),
          );
        }
        return {
          tileId,
          minPlayerSteps,
          minPlayerSegmentTiles,
          previousSegmentTiles: BoardSystem.getUndirectedDistanceBetweenTiles(
            board,
            currentStarTileId,
            tileId,
          ),
          meetsPlayerMinimums:
            minPlayerSteps >= STAR_RELOCATION_MIN_PLAYER_STEPS &&
            minPlayerSegmentTiles >= STAR_RELOCATION_MIN_PLAYER_SEGMENT_TILES,
        };
      });
  }

  static pickRelocatedStarTile(
    board: BoardDefinition,
    currentStarTileId: string,
    playerTileIds: string[] = [],
  ): string {
    const scored = MatchEngine.scoreStarRelocationCandidates(
      board,
      currentStarTileId,
      playerTileIds,
    );
    if (scored.length === 0) return currentStarTileId;

    // Hard rule: never respawn in the same segment as the previous star.
    // (Falls back to all candidates only if board data ever leaves none.)
    const separated = scored.filter(
      (s) => s.previousSegmentTiles >= STAR_RELOCATION_MIN_PREVIOUS_SEGMENT_TILES,
    );
    let pool = separated.length > 0 ? separated : scored;

    // Never respawn on a tile a player is standing on when any separated
    // candidate is unoccupied.
    const unoccupied = pool.filter((s) => s.minPlayerSegmentTiles > 0);
    if (unoccupied.length > 0) pool = unoccupied;

    // Prefer candidates meeting both player-spacing minima; otherwise the
    // maximin candidate (farthest from the nearest player, proportionally
    // to the two minima) is the best attainable spacing.
    const eligible = pool.filter((s) => s.meetsPlayerMinimums);
    const base = eligible.length > 0 ? eligible : pool;
    const spacingRatio = (s: StarRelocationCandidateScore): number =>
      Math.min(
        s.minPlayerSteps / STAR_RELOCATION_MIN_PLAYER_STEPS,
        s.minPlayerSegmentTiles / STAR_RELOCATION_MIN_PLAYER_SEGMENT_TILES,
      );
    const bestRatio = Math.max(...base.map(spacingRatio));
    // Random among candidates within one directed step of the best spacing,
    // so the star varies without ever landing noticeably closer than the
    // farthest option.
    const nearBest = base.filter(
      (s) => spacingRatio(s) >= bestRatio - 1 / STAR_RELOCATION_MIN_PLAYER_STEPS,
    );
    return nearBest[Math.floor(Math.random() * nearBest.length)].tileId;
  }

  static resolveStarShopDecision(
    state: MatchState,
    buyStar: boolean,
  ): { nextState: MatchState; boughtStar: boolean; relocatedToTileId: string } {
    if (state.phase !== 'star-shop-prompt') {
      return {
        nextState: state,
        boughtStar: false,
        relocatedToTileId: state.activeStarTileId,
      };
    }

    const player = MatchEngine.getCurrentPlayer(state);
    const effectivePrice = MatchEngine.getEffectiveStarPrice(state, player);
    const canAfford = player.coins >= effectivePrice;

    let workingPlayers = state.players;
    let workingLedger = state.ledger;
    let didBuy = false;

    // Per-turn purchase limit (defensive: prompts are already gated on
    // starBoughtThisTurn, so a second prompt should never reach here).
    if (buyStar && canAfford && !state.starBoughtThisTurn) {
      const starRes = EconomySystem.spendCoinsForStar(
        workingPlayers,
        player.config.id,
        effectivePrice,
        state.currentRound,
        workingLedger,
      );
      if (starRes.success) {
        didBuy = true;
        workingPlayers = starRes.players.map((p, idx) =>
          idx === state.currentPlayerIndex
            ? {
                ...p,
                activeEffects: {
                  ...p.activeEffects,
                  starDiscount: false,
                },
              }
            : p,
        );
        workingLedger = starRes.ledger;
      }
    }

    let nextStarTileId = state.activeStarTileId;
    let notice: MatchOutcomeNotice;
    let logs = state.logs;

    if (didBuy) {
      // A purchase always moves the shop, spaced away from every player's
      // current tile (buyer included) and from the segment it just left.
      nextStarTileId = MatchEngine.pickRelocatedStarTile(
        state.board,
        state.activeStarTileId,
        workingPlayers.map((p) => p.currentTileId),
      );
      const nextTileName =
        state.board.tiles.find((t) => t.id === nextStarTileId)?.name ?? '新地點';
      notice = {
        title: `${player.config.name} 獲得閃亮星星！`,
        description: `花費 ${effectivePrice} 金幣買下星星！星星商店已移動至「${nextTileName}」。`,
        tone: 'star',
      };
      logs = MatchEngine.appendLog(
        state,
        `${player.config.name} 花費 ${effectivePrice} 金幣購得 1 顆星星！`,
      );
    } else {
      notice = {
        title: canAfford ? '暫時跳過購買星星' : '金幣不足無法買星',
        description: canAfford
          ? `${player.config.name} 保留金幣繼續前進。`
          : `購買星星需要 ${effectivePrice} 金幣，再努力存錢吧！`,
        tone: 'info',
      };
    }

    const nextPhase: MatchPhase = state.remainingSteps > 0 ? 'moving' : 'tile-resolving';
    let nextMatchData = state.matchData;
    if (didBuy) {
      nextMatchData = MatchRecorder.recordBoardEvent(nextMatchData, {
        round: state.currentRound,
        playerId: player.config.id,
        playerName: player.config.name,
        tileId: player.currentTileId,
        tileType: 'star',
        tileName: '星星商店',
        eventId: 'star-shop-purchase',
        title: `花費 ${effectivePrice} 金幣購得星星`,
        coinsDelta: -effectivePrice,
      });
    }

    const rawNext: MatchState = {
      ...state,
      players: workingPlayers,
      ledger: workingLedger,
      activeStarTileId: nextStarTileId,
      resolvedStarThisStep: true,
      starBoughtThisTurn: state.starBoughtThisTurn || didBuy,
      matchData: nextMatchData,
      phase: nextPhase,
      lastNotice: notice,
      logs,
    };

    return {
      boughtStar: didBuy,
      relocatedToTileId: nextStarTileId,
      nextState: MatchEngine.syncEconomyAndRankChanges(state, rawNext),
    };
  }

  static resolveLandingTile(state: MatchState): {
    nextState: MatchState;
    warpedToTileId?: string;
    receivedItemId?: string;
    extraStepsToMove?: number;
    sfxHint?: 'boost' | 'conveyor' | 'pearl' | 'portal' | 'gear';
    animationHint: 'celebrate' | 'fall' | 'idle';
    boardTilesChanged?: boolean;
  } {
    const player = MatchEngine.getCurrentPlayer(state);
    const tileMap = BoardSystem.getTileMap(state.board);
    const tile = tileMap.get(player.currentTileId);

    if (!tile) {
      return {
        nextState: { ...state, phase: 'tile-resolving' },
        animationHint: 'idle',
      };
    }

    // Record landing on special tile before resolving effect
    let basePlayers = PlayerStateService.recordSpecialTileVisit(
      state.players,
      player.config.id,
      state.currentRound,
      tile.id,
      tile.type,
      tile.name,
    );

    // Map-specific physical tile mechanics (Cloud Boost, Factory Conveyor, Undersea Current & Pearl Shell)
    const mechRes = BoardMechanicsEngine.resolveTileMechanic({
      boardId: state.board.id,
      tile,
      players: basePlayers,
      currentPlayerIndex: state.currentPlayerIndex,
      round: state.currentRound,
      maxInventory: MAX_INVENTORY,
      ledger: state.ledger,
      boardTiles: state.board.tiles,
    });
    if (mechRes.handled) {
      const cleanedPlayers =
        mechRes.extraStepsToMove > 0
          ? mechRes.players
          : mechRes.players.map((p, idx) =>
              idx === state.currentPlayerIndex
                ? { ...p, activeEffects: clearTurnEffects(p.activeEffects) }
                : p,
            );
      const coinDiff =
        (cleanedPlayers[state.currentPlayerIndex]?.coins ?? player.coins) - player.coins;
      const nextMatchData = MatchRecorder.recordBoardEvent(state.matchData, {
        round: state.currentRound,
        playerId: player.config.id,
        playerName: player.config.name,
        tileId: tile.id,
        tileType: tile.type,
        tileName: tile.name,
        eventId: `mechanic-${tile.mechanicTag ?? 'map'}`,
        title: mechRes.noticeTitle ?? tile.name,
        coinsDelta: coinDiff,
        itemId: mechRes.receivedItemId,
      });

      const rawNext: MatchState = {
        ...state,
        players: cleanedPlayers,
        ledger: mechRes.ledger,
        matchData: nextMatchData,
        remainingSteps: mechRes.extraStepsToMove,
        phase: mechRes.extraStepsToMove > 0 ? 'moving' : 'tile-resolving',
        lastNotice: {
          title: mechRes.noticeTitle ?? tile.name,
          description: mechRes.noticeDescription ?? '',
          tone: mechRes.noticeTone ?? 'positive',
        },
        logs: MatchEngine.appendLog(
          state,
          `${player.config.name}：${mechRes.noticeTitle ?? tile.name}`,
        ),
      };

      return {
        nextState: MatchEngine.syncEconomyAndRankChanges(state, rawNext),
        // Monster bounce/blowback/claw-swap displacement: App plays the
        // teleport ritual to this tile (player state already moved there).
        warpedToTileId: mechRes.warpedToTileId,
        receivedItemId: mechRes.receivedItemId,
        extraStepsToMove: mechRes.extraStepsToMove > 0 ? mechRes.extraStepsToMove : undefined,
        sfxHint: mechRes.sfxHint,
        animationHint: mechRes.animationHint ?? 'celebrate',
      };
    }

    // Respect Special Events rule toggle: when disabled, convert special/random events into mild coin stops
    if (
      !state.rules.specialEventsEnabled &&
      (tile.type === 'lucky' ||
        tile.type === 'event' ||
        tile.type === 'route-shift' ||
        tile.type === 'coin-swap' ||
        tile.type === 'party-challenge')
    ) {
      const calmBonus =
        tile.type === 'lucky' ? 5 : tile.type === 'party-challenge' ? 3 : 2;
      const coinRes = EconomySystem.applyCoinDelta(
        basePlayers,
        player.config.id,
        calmBonus,
        state.currentRound,
        `平靜格獎勵（${tile.name}）`,
        state.ledger,
      );
      const cleanedPlayers = coinRes.players.map((p, idx) =>
        idx === state.currentPlayerIndex
          ? { ...p, activeEffects: clearTurnEffects(p.activeEffects) }
          : p,
      );
      const nextMatchData = MatchRecorder.recordBoardEvent(state.matchData, {
        round: state.currentRound,
        playerId: player.config.id,
        playerName: player.config.name,
        tileId: tile.id,
        tileType: tile.type,
        tileName: tile.name,
        eventId: 'calm-tile-bonus',
        title: `${tile.name}平靜獎賞 +${coinRes.actualDelta}`,
        coinsDelta: coinRes.actualDelta,
      });
      const rawNext: MatchState = {
        ...state,
        players: cleanedPlayers,
        ledger: coinRes.ledger,
        matchData: nextMatchData,
        phase: 'tile-resolving',
        lastNotice: {
          title: `${tile.name}（特殊事件已關閉）`,
          description: `領取安穩糖果獎賞 +${coinRes.actualDelta} 金幣！`,
          tone: 'positive',
        },
        logs: MatchEngine.appendLog(
          state,
          `${player.config.name} 停留「${tile.name}」領取 +${coinRes.actualDelta} 金幣`,
        ),
      };
      return {
        nextState: MatchEngine.syncEconomyAndRankChanges(state, rawNext),
        animationHint: 'celebrate',
      };
    }

    // Event & Lucky tiles (and factory-risk interactive valves) delegate cleanly to BoardEventSystem
    if (tile.type === 'lucky' || tile.type === 'event' || tile.mechanicTag === 'factory-risk') {
      const coinsBeforeById = captureCoinBaseline(basePlayers);
      const eventRes = BoardEventSystem.resolveEventOrLuckyTile({
        tile,
        boardTiles: state.board.tiles,
        players: basePlayers,
        currentPlayerIndex: state.currentPlayerIndex,
        round: state.currentRound,
        maxInventory: MAX_INVENTORY,
        ledger: state.ledger,
        activeChains: state.activeChains,
        blockedTileIds: state.blockedTileIds,
        recentEventIds: state.recentEventIds,
        boardId: state.board.id,
      });

      let cleanedPlayers = eventRes.players.map((p, idx) =>
        idx === state.currentPlayerIndex
          ? { ...p, activeEffects: clearTurnEffects(p.activeEffects) }
          : p,
      );
      for (const p of cleanedPlayers) {
        const diff = p.coins - (coinsBeforeById[p.config.id] ?? p.coins);
        if (diff !== 0) {
          cleanedPlayers = PlayerStateService.recordEventCoinImpact(
            cleanedPlayers,
            p.config.id,
            diff,
          );
        }
      }

      const nextMatchData = MatchRecorder.recordBoardEvent(state.matchData, {
        round: state.currentRound,
        playerId: player.config.id,
        playerName: player.config.name,
        tileId: tile.id,
        tileType: tile.type,
        tileName: tile.name,
        eventId: eventRes.event.id,
        title: eventRes.event.title,
        coinsDelta: eventRes.event.coinsDelta,
        itemId: eventRes.event.receivedItemId,
      });

      const boardChanged =
        eventRes.boardTiles !== state.board.tiles ||
        eventRes.blockedTileIds !== state.blockedTileIds;

      const animHint: 'celebrate' | 'fall' | 'idle' =
        eventRes.animationHint === 'fall'
          ? 'fall'
          : eventRes.animationHint === 'idle'
            ? 'idle'
            : 'celebrate';

      const rawNext: MatchState = {
        ...state,
        board: { ...state.board, tiles: eventRes.boardTiles },
        players: cleanedPlayers,
        ledger: eventRes.ledger,
        activeChains: eventRes.activeChains,
        blockedTileIds: eventRes.blockedTileIds,
        recentEventIds: eventRes.recentEventIds,
        discountShopActive: eventRes.activeChains.some((c) => c.enablesDiscountShop),
        activeEvent: eventRes.event,
        pendingInteractiveEvent: eventRes.interactivePrompt ?? null,
        partyChallenge: eventRes.partyChallenge ?? null,
        matchData: nextMatchData,
        phase: 'event-modal',
        lastNotice: {
          title: eventRes.event.title,
          description: eventRes.event.description,
          tone: eventRes.event.tone,
        },
        logs: MatchEngine.appendLog(state, `${player.config.name}：${eventRes.event.title}`),
      };

      return {
        warpedToTileId: eventRes.warpedToTileId,
        receivedItemId: eventRes.event.receivedItemId,
        animationHint: animHint,
        boardTilesChanged: boardChanged,
        nextState: MatchEngine.syncEconomyAndRankChanges(state, rawNext),
      };
    }

    let workingPlayers = basePlayers;
    const coinsBeforeById = captureCoinBaseline(workingPlayers);
    let workingLedger = state.ledger;
    let workingTiles = state.board.tiles;
    let workingChains = state.activeChains;
    let workingBlocked = state.blockedTileIds;
    let nextChainStreak = state.chainStreakCount;
    let nextActiveEvent: ActiveBoardEvent | null = null;
    let nextInteractiveEvent: PendingInteractiveEvent | null = null;
    let nextPartyChallenge: PartyChallengeState | null = null;
    let boardTilesChanged = false;
    let newItemId: string | null = null;
    let nextTileId = player.currentTileId;
    let warpedToTileId: string | undefined;
    let nextPhase: MatchPhase = 'tile-resolving';
    let battleDuel: BattleDuelState | null = null;
    let shopStock = state.shopStock;
    let animationHint: 'celebrate' | 'fall' | 'idle' = 'idle';
    let notice: MatchOutcomeNotice;

    switch (tile.type) {
      case 'start': {
        const res = EconomySystem.applyCoinDelta(
          workingPlayers,
          player.config.id,
          5,
          state.currentRound,
          '停留起點廣場紅利',
          workingLedger,
        );
        workingPlayers = res.players;
        workingLedger = res.ledger;
        animationHint = 'celebrate';
        notice = {
          title: '停留在起點廣場！',
          description: '額外獲得起點紅利 +5 金幣！',
          tone: 'positive',
        };
        break;
      }
      case 'normal': {
        notice = {
          title: tile.name,
          description: '安全度過本回合，稍作休息吧！',
          tone: 'info',
        };
        break;
      }
      case 'coin': {
        const base = tile.coinDelta ?? 5;
        const roundBonus = state.roundThemeMeta.coinBonus;
        const cloverBonus = player.activeEffects.luckyClover ? 5 : 0;
        const doubleCoin = player.activeEffects.doubleCoinTile === true;
        const total = (base + roundBonus + cloverBonus) * (doubleCoin ? 2 : 1);
        const res = EconomySystem.applyCoinDelta(
          workingPlayers,
          player.config.id,
          total,
          state.currentRound,
          `踩到${tile.name}`,
          workingLedger,
        );
        workingPlayers = res.players;
        workingLedger = res.ledger;
        animationHint = 'celebrate';
        notice = {
          title: `${tile.name}！`,
          description:
            roundBonus > 0 || cloverBonus > 0 || doubleCoin
              ? `基礎 +${base} 金幣${roundBonus > 0 ? `、${state.roundThemeMeta.label} +${roundBonus}` : ''}${cloverBonus > 0 ? `、幸運四葉草 +${cloverBonus}` : ''}${doubleCoin ? '、雙倍金幣符 ×2' : ''}，共領取 +${res.actualDelta} 金幣！`
              : `獲得 +${res.actualDelta} 枚閃亮金幣！`,
          tone: 'positive',
        };
        break;
      }
      case 'chain-bonus': {
        nextChainStreak = (state.chainStreakCount % 4) + 1;
        const bonus = 4 + (nextChainStreak - 1) * 3;
        const res = EconomySystem.applyCoinDelta(
          workingPlayers,
          player.config.id,
          bonus,
          state.currentRound,
          `連鎖站第 ${nextChainStreak} 段加成`,
          workingLedger,
        );
        workingPlayers = res.players;
        workingLedger = res.ledger;
        animationHint = 'celebrate';
        notice = {
          title: `糖果連鎖第 ${nextChainStreak} 段！`,
          description: `連鎖能量累積成功，一口氣獲得 +${res.actualDelta} 枚連鎖金幣！`,
          tone: 'star',
        };
        break;
      }
      case 'minus': {
        if (player.activeEffects.luckyClover) {
          animationHint = 'celebrate';
          notice = {
            title: '幸運四葉草守護成功！',
            description: `抵銷了「${tile.name}」的負面扣錢效果！`,
            tone: 'positive',
          };
        } else if (player.activeEffects.shield) {
          workingPlayers = workingPlayers.map((p, i) =>
            i === state.currentPlayerIndex
              ? { ...p, activeEffects: { ...p.activeEffects, shield: false } }
              : p,
          );
          animationHint = 'celebrate';
          notice = {
            title: '糖果盾牌守護成功！',
            description: `盾牌抵銷了「${tile.name}」的扣錢，盾牌消失。`,
            tone: 'positive',
          };
        } else {
          const lossAmount = Math.abs(tile.coinDelta ?? 5);
          const res = EconomySystem.applyCoinDelta(
            workingPlayers,
            player.config.id,
            -lossAmount,
            state.currentRound,
            `踩中${tile.name}`,
            workingLedger,
          );
          workingPlayers = res.players;
          workingLedger = res.ledger;
          const actualLoss = Math.abs(res.actualDelta);
          animationHint = actualLoss > 0 ? 'fall' : 'idle';
          notice = {
            title: `踩中${tile.name}！`,
            description: actualLoss > 0 ? `不小心遺失了 ${actualLoss} 枚金幣...` : '身上剛好沒有金幣可以扣。',
            tone: 'negative',
          };
        }
        break;
      }
      case 'item': {
        if (player.inventory.length < MAX_INVENTORY) {
          const picked = ItemSystem.pickRandomItem();
          newItemId = picked.id;
          animationHint = 'celebrate';
          notice = {
            title: '獲得派對道具！',
            description: `從道具箱抽出了「${picked.name}」：${picked.effectSummary}`,
            tone: 'positive',
          };
        } else {
          const res = EconomySystem.applyCoinDelta(
            workingPlayers,
            player.config.id,
            4,
            state.currentRound,
            '道具袋已滿兌換金幣',
            workingLedger,
          );
          workingPlayers = res.players;
          workingLedger = res.ledger;
          notice = {
            title: '道具袋已滿',
            description: '道具欄已滿（最多 3 件），改為領取 +4 金幣獎勵！',
            tone: 'info',
          };
        }
        break;
      }
      case 'item-boost': {
        const highTierPool = ['turbo-ten-dice', 'star-discount-ticket', 'warp-feather', 'double-dice', 'position-swap', 'coin-rain'];
        if (player.inventory.length < MAX_INVENTORY) {
          const pickedId = highTierPool[Math.floor(Math.random() * highTierPool.length)];
          const picked = ItemSystem.getById(pickedId) ?? ItemSystem.pickRandomItem();
          newItemId = picked.id;
          animationHint = 'celebrate';
          notice = {
            title: '獲得強化稀有道具！',
            description: `天空強化禮盒開出了稀有道具「${picked.name}」！`,
            tone: 'star',
          };
        } else {
          const res = EconomySystem.applyCoinDelta(
            workingPlayers,
            player.config.id,
            10,
            state.currentRound,
            '強化禮盒滿袋兌換',
            workingLedger,
          );
          workingPlayers = res.players;
          workingLedger = res.ledger;
          animationHint = 'celebrate';
          notice = {
            title: '強化禮盒金幣兌現！',
            description: `道具袋已滿，改為獲得高階回饋 +${res.actualDelta} 枚金幣！`,
            tone: 'positive',
          };
        }
        break;
      }
      case 'shop': {
        nextPhase = 'item-shop';
        shopStock = ItemSystem.rollShopStock(
          4,
          state.currentRound * 31 + player.stats.totalSteps + state.currentPlayerIndex,
        );
        notice = {
          title: state.discountShopActive ? '歡迎光臨糖果商店（全場 6 折）' : '歡迎光臨糖果道具店',
          description: state.discountShopActive
            ? '派對閃購特賣生效中，所有上架道具通通 6 折優惠！'
            : '挑選今日精選上架道具來強化下一輪攻勢吧！',
          tone: state.discountShopActive ? 'star' : 'info',
        };
        break;
      }
      case 'thief-shop': {
        nextPhase = 'thief-shop';
        animationHint = 'celebrate';
        notice = {
          title: '黑市偷竊商店',
          description: `免費偷一位對手 ${THIEF_COIN_MIN}–${THIEF_COIN_MAX} 金幣，或花 ${THIEF_STAR_PRICE} 金幣偷 1 顆星星！`,
          tone: 'star',
        };
        break;
      }
      case 'star': {
        // The fixed star tile only sells while it is the active (moved)
        // star shop, and only once per player turn. Previously landing
        // here always opened the shop even after it had relocated, which
        // allowed buying here and at the active star back to back.
        if (
          !state.resolvedStarThisStep &&
          !state.starBoughtThisTurn &&
          tile.id === state.activeStarTileId
        ) {
          const effectivePrice = MatchEngine.getEffectiveStarPrice(state, player);
          nextPhase = 'star-shop-prompt';
          notice = {
            title: `抵達${tile.name}！`,
            description: `可花費 ${effectivePrice} 金幣購買 1 顆星星！`,
            tone: 'star',
          };
        } else if (state.starBoughtThisTurn && tile.id === state.activeStarTileId) {
          notice = {
            title: tile.name,
            description: '本回合已購買 1 顆星星，星星商店下回合再來！',
            tone: 'info',
          };
        } else if (tile.id !== state.activeStarTileId) {
          const activeTileName =
            state.board.tiles.find((t) => t.id === state.activeStarTileId)?.name ?? '新地點';
          notice = {
            title: tile.name,
            description: `星星商店已移動至「${activeTileName}」，這裡暫時沒有星星出售。`,
            tone: 'info',
          };
        } else {
          notice = {
            title: tile.name,
            description: '已完成星星商店訪問！',
            tone: 'info',
          };
        }
        break;
      }
      case 'warp': {
        const destId =
          tile.warpTargetId ?? tile.mechanicMeta?.portalTargetId ?? state.board.startTileId;
        const destTile = tileMap.get(destId);
        nextTileId = destId;
        warpedToTileId = destId;
        animationHint = 'celebrate';
        notice = {
          title:
            tile.mechanicTag === 'sea-portal'
              ? '海底珊瑚傳送門啟動！'
              : '彩虹傳送門啟動！',
          description: `咻一聲傳送到「${destTile?.name ?? '新區域'}」！`,
          tone: 'star',
        };
        break;
      }
      case 'random-warp': {
        const candidates = workingTiles.filter(
          (t) =>
            t.id !== tile.id &&
            !workingBlocked.includes(t.id) &&
            (t.type === 'lucky' ||
              t.type === 'shop' ||
              t.type === 'item-boost' ||
              t.type === 'party-challenge' ||
              t.type === 'star' ||
              t.type === 'coin'),
        );
        const destTile =
          candidates.length > 0
            ? candidates[Math.floor(Math.random() * candidates.length)]
            : tileMap.get(state.board.startTileId);
        const destId = destTile?.id ?? state.board.startTileId;
        nextTileId = destId;
        warpedToTileId = destId;
        animationHint = 'celebrate';
        notice = {
          title: '海灣奇幻漩渦隨機傳送！',
          description: `被奇幻水渦帶往「${destTile?.name ?? '隨機地點'}」！`,
          tone: 'star',
        };
        break;
      }
      case 'coin-swap': {
        const others = workingPlayers.filter((p) => p.config.id !== player.config.id);
        if (others.length > 0) {
          const target = others[Math.floor(Math.random() * others.length)];
          const diff = target.coins - player.coins;
          const estAmount =
            diff >= 0
              ? Math.min(target.coins, Math.max(3, Math.ceil(diff / 2)))
              : Math.min(player.coins, Math.max(2, Math.floor(Math.abs(diff) / 2)));

          nextPhase = 'event-modal';
          animationHint = 'celebrate';
          nextActiveEvent = {
            id: 'interactive-swap-duel',
            title: '海風金幣天秤交換',
            subtitle: `對手：${target.config.name}`,
            description: `海風天秤邀請 ${player.config.name} 與 ${target.config.name}（${target.coins} 金幣）對調差額，要接受契約嗎？`,
            tone: 'star',
            coinsDelta: 0,
            otherPlayerName: target.config.name,
            isMajor: true,
          };
          nextInteractiveEvent = {
            eventId: 'interactive-swap-duel',
            title: '海風金幣天秤交換',
            subtitle: `對手：${target.config.name}（持有 ${target.coins} 金幣）`,
            description: `是否與 ${target.config.name} 簽署金幣差額對調契約？`,
            targetPlayerId: target.config.id,
            targetPlayerName: target.config.name,
            amount: estAmount,
            options: [
              {
                id: 'accept-swap',
                label:
                  diff >= 0
                    ? `接受對調（約 +${estAmount} 金幣）`
                    : `接受均分（約 -${estAmount} 金幣）`,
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
            ],
          };
          notice = {
            title: '觸發海風金幣天秤！',
            description: nextActiveEvent.description,
            tone: 'star',
          };
        } else {
          notice = {
            title: tile.name,
            description: '沒有其他對手，平安通過！',
            tone: 'info',
          };
        }
        break;
      }
      case 'route-shift': {
        const hasGold = workingChains.some((c) => c.kind === 'gold-zone');
        const hasDetour = workingChains.some((c) => c.kind === 'route-detour');
        if (!hasGold) {
          const chainRes = BoardEventSystem.activateGoldZoneChain(workingTiles, workingChains);
          workingTiles = chainRes.boardTiles;
          workingChains = chainRes.activeChains;
          boardTilesChanged = true;
          nextActiveEvent = {
            id: 'chain-gold-zone',
            title: '黃金雙倍潮汐區啟動！',
            subtitle: '持續 2 輪 · 棋盤變換',
            description: `島上 ${chainRes.chain.affectedTileIds.length} 個棋盤格變為「+12 金幣黃金格」並持續 2 輪！`,
            tone: 'star',
            coinsDelta: 0,
            isMajor: true,
            chainBadge: chainRes.chain.badgeText,
          };
        } else if (!hasDetour) {
          const chainRes = BoardEventSystem.activateBridgeDetourChain(
            workingTiles,
            workingChains,
            workingBlocked,
          );
          workingTiles = chainRes.boardTiles;
          workingChains = chainRes.activeChains;
          workingBlocked = chainRes.blockedTileIds;
          boardTilesChanged = true;
          nextActiveEvent = {
            id: 'chain-bridge-shift',
            title: '威化雲橋改道啟動！',
            subtitle: '持續 2 輪 · 路線變化',
            description: '威化雲橋暫時封閉整修 2 輪，甜心大道升級為 +10 金幣加碼格！',
            tone: 'info',
            coinsDelta: 0,
            isMajor: true,
            chainBadge: chainRes.chain.badgeText,
          };
        } else {
          const chainRes = BoardEventSystem.activateDiscountMarketChain(workingChains);
          workingChains = chainRes.activeChains;
          nextActiveEvent = {
            id: 'chain-discount-market',
            title: '糖果閃購派對季啟動！',
            subtitle: '持續 2 輪 · 全體福利',
            description: '接下來 2 輪全島商店 6 折優惠，每輪開局全體再領 +3 金幣！',
            tone: 'star',
            coinsDelta: 0,
            isMajor: true,
            chainBadge: chainRes.chain.badgeText,
          };
        }
        nextPhase = 'event-modal';
        animationHint = 'celebrate';
        notice = {
          title: nextActiveEvent.title,
          description: nextActiveEvent.description,
          tone: nextActiveEvent.tone,
        };
        break;
      }
      case 'party-challenge': {
        const challenge = BoardEventSystem.createPartyRollChallenge(workingPlayers);
        const rewarded = BoardEventSystem.applyPartyChallengeRewards({
          challenge,
          players: workingPlayers,
          round: state.currentRound,
          ledger: workingLedger,
        });
        workingPlayers = rewarded.players;
        workingLedger = rewarded.ledger;
        nextPartyChallenge = challenge;
        const winnerNames = challenge.winnerIds
          .map((id) => workingPlayers.find((p) => p.config.id === id)?.config.name)
          .filter(Boolean)
          .join('、');
        nextActiveEvent = {
          id: 'party-roll-challenge',
          title: challenge.title,
          subtitle: `冠軍：${winnerNames}`,
          description: `全體同步擲骰！${winnerNames} 奪下最高點數贏得 +${challenge.prizeFirst} 金幣！`,
          tone: 'star',
          coinsDelta:
            challenge.rolls.find((r) => r.playerId === player.config.id)?.bonusCoins ?? 0,
          isMajor: true,
        };
        nextPhase = 'event-modal';
        animationHint = 'celebrate';
        notice = {
          title: challenge.title,
          description: nextActiveEvent.description,
          tone: 'star',
        };
        break;
      }
      case 'battle': {
        const others = workingPlayers.filter((p) => p.config.id !== player.config.id);
        if (others.length > 0) {
          const sortedOthers = [...others].sort((a, b) => b.coins - a.coins);
          const opponent = sortedOthers[0];
          const cAnte = Math.min(player.coins, 4);
          const oAnte = Math.min(opponent.coins, 4);
          const pot = Math.max(4, cAnte + oAnte);
          nextPhase = 'battle-duel';
          battleDuel = {
            challengerId: player.config.id,
            opponentId: opponent.config.id,
            opponentName: opponent.config.name,
            potCoins: pot,
            challengerRoll: 0,
            opponentRoll: 0,
            winnerId: null,
            resolved: false,
          };
          notice = {
            title: '對戰格：骰子決鬥！',
            description: `${player.config.name} 與 ${opponent.config.name} 展開 1 對 1 比大小爭奪 ${pot} 金幣！`,
            tone: 'info',
          };
        } else {
          nextPhase = 'battle-duel';
          battleDuel = {
            challengerId: player.config.id,
            opponentId: null,
            opponentName: '糖果城堡守衛',
            potCoins: 8,
            challengerRoll: 0,
            opponentRoll: 0,
            winnerId: null,
            resolved: false,
          };
          notice = {
            title: '對戰格：挑戰城堡守衛！',
            description: '擲出比守衛更高的點數即可贏得 +8 金幣獎金！',
            tone: 'info',
          };
        }
        break;
      }
      default: {
        notice = {
          title: tile.name,
          description: '安全度過本回合！',
          tone: 'info',
        };
        break;
      }
    }

    let updatedPlayers = workingPlayers.map((p, i) => {
      if (i !== state.currentPlayerIndex) return p;
      return {
        ...p,
        currentTileId: nextTileId,
        inventory: newItemId ? [...p.inventory, newItemId] : p.inventory,
        activeEffects: clearTurnEffects(p.activeEffects),
      };
    });

    if (tile.type === 'party-challenge' || tile.type === 'minus') {
      for (const p of updatedPlayers) {
        const diff = p.coins - (coinsBeforeById[p.config.id] ?? p.coins);
        if (diff !== 0) {
          updatedPlayers = PlayerStateService.recordEventCoinImpact(
            updatedPlayers,
            p.config.id,
            diff,
          );
        }
      }
    }

    let nextMatchData = state.matchData;
    if (tile.type !== 'normal' && tile.type !== 'shop' && tile.type !== 'thief-shop' && tile.type !== 'star') {
      const playerCoinDiff =
        (updatedPlayers[state.currentPlayerIndex]?.coins ?? player.coins) -
        (coinsBeforeById[player.config.id] ?? player.coins);
      nextMatchData = MatchRecorder.recordBoardEvent(nextMatchData, {
        round: state.currentRound,
        playerId: player.config.id,
        playerName: player.config.name,
        tileId: tile.id,
        tileType: tile.type,
        tileName: tile.name,
        eventId: nextActiveEvent?.id ?? `tile-${tile.type}`,
        title: nextActiveEvent?.title ?? notice.title,
        coinsDelta: playerCoinDiff,
        itemId: newItemId ?? undefined,
      });
    }

    const rawNext: MatchState = {
      ...state,
      board: { ...state.board, tiles: workingTiles },
      players: updatedPlayers,
      ledger: workingLedger,
      shopStock,
      activeChains: workingChains,
      blockedTileIds: workingBlocked,
      discountShopActive: workingChains.some((c) => c.enablesDiscountShop),
      chainStreakCount: nextChainStreak,
      activeEvent: nextActiveEvent,
      pendingInteractiveEvent: nextInteractiveEvent,
      partyChallenge: nextPartyChallenge,
      matchData: nextMatchData,
      phase: nextPhase,
      battleDuel,
      lastNotice: notice,
      logs: MatchEngine.appendLog(state, `${player.config.name}：${notice.title}`),
    };

    return {
      warpedToTileId,
      receivedItemId: newItemId ?? undefined,
      animationHint,
      boardTilesChanged,
      nextState: MatchEngine.syncEconomyAndRankChanges(state, rawNext),
    };
  }

  static resolveInteractiveEventChoice(
    state: MatchState,
    choiceId: string,
  ): { nextState: MatchState; animationHint: 'celebrate' | 'wave' | 'fall' | 'idle' } {
    if (state.phase !== 'event-modal' || !state.pendingInteractiveEvent) {
      return { nextState: state, animationHint: 'idle' };
    }
    const choice = state.pendingInteractiveEvent.options.find((o) => o.id === choiceId);
    if (!choice) {
      return { nextState: state, animationHint: 'idle' };
    }

    const coinsBeforeById = captureCoinBaseline(state.players);
    const res = BoardEventSystem.resolveInteractiveChoice({
      choice,
      players: state.players,
      currentPlayerIndex: state.currentPlayerIndex,
      round: state.currentRound,
      ledger: state.ledger,
    });

    let updatedPlayers = res.players;
    for (const p of updatedPlayers) {
      const diff = p.coins - (coinsBeforeById[p.config.id] ?? p.coins);
      if (diff !== 0) {
        updatedPlayers = PlayerStateService.recordEventCoinImpact(
          updatedPlayers,
          p.config.id,
          diff,
        );
      }
    }

    const activeP = updatedPlayers[state.currentPlayerIndex];
    const nextMatchData = MatchRecorder.recordBoardEvent(state.matchData, {
      round: state.currentRound,
      playerId: activeP.config.id,
      playerName: activeP.config.name,
      tileId: activeP.currentTileId,
      tileType: 'event',
      tileName: state.pendingInteractiveEvent.title,
      eventId: res.event.id,
      title: res.event.title,
      coinsDelta: res.event.coinsDelta,
    });

    const rawNext: MatchState = {
      ...state,
      players: updatedPlayers,
      ledger: res.ledger,
      pendingInteractiveEvent: null,
      activeEvent: res.event,
      matchData: nextMatchData,
      lastNotice: {
        title: res.event.title,
        description: res.event.description,
        tone: res.event.tone,
      },
      logs: MatchEngine.appendLog(state, res.event.title),
    };

    return {
      animationHint: res.animationHint,
      nextState: MatchEngine.syncEconomyAndRankChanges(state, rawNext),
    };
  }

  static finishEventModal(state: MatchState): MatchState {
    if (state.phase !== 'event-modal') return state;
    return {
      ...state,
      activeEvent: null,
      pendingInteractiveEvent: null,
      partyChallenge: null,
      phase: 'tile-resolving',
    };
  }

  static buyItemInShop(state: MatchState, itemId: string): MatchState {
    if (state.phase !== 'item-shop') return state;
    if (state.shopStock.length > 0 && !state.shopStock.includes(itemId)) {
      return state;
    }

    const item = ItemSystem.getById(itemId);
    const player = MatchEngine.getCurrentPlayer(state);
    if (!item) return state;
    const effectivePrice = MatchEngine.getEffectiveItemPrice(state, item);
    if (player.coins < effectivePrice || player.inventory.length >= MAX_INVENTORY) {
      return state;
    }

    const coinRes = EconomySystem.applyCoinDelta(
      state.players,
      player.config.id,
      -effectivePrice,
      state.currentRound,
      `商店購買：${item.name}`,
      state.ledger,
    );

    let updatedPlayers = coinRes.players.map((p, i) =>
      i === state.currentPlayerIndex
        ? {
            ...p,
            inventory: [...p.inventory, item.id],
          }
        : p,
    );
    updatedPlayers = PlayerStateService.recordShopPurchase(
      updatedPlayers,
      player.config.id,
      effectivePrice,
    );

    const rawNext: MatchState = {
      ...state,
      players: updatedPlayers,
      ledger: coinRes.ledger,
      phase: 'tile-resolving',
      lastNotice: {
        title: `購買道具：${item.name}`,
        description: `花費 ${effectivePrice} 金幣購入「${item.name}」！`,
        tone: 'positive',
      },
      logs: MatchEngine.appendLog(
        state,
        `${player.config.name} 在商店花費 ${effectivePrice} 金幣購買了「${item.name}」`,
      ),
    };
    return MatchEngine.syncEconomyAndRankChanges(state, rawNext);
  }

  static skipItemShop(state: MatchState): MatchState {
    if (state.phase !== 'item-shop') return state;
    return {
      ...state,
      phase: 'tile-resolving',
    };
  }

  /**
   * Thief shop resolution. One action per landing, then the turn ends.
   * - coins: free, steal a random 5–15 from the target (capped by what
   *   they hold).
   * - star: pay THIEF_STAR_PRICE (40) to the shop, take 1 star from the
   *   target. Invalid when the player cannot pay or the target has no
   *   star — returns the state unchanged so the modal stays open.
   * - leave: walk away.
   * Default target: richest opponent for coins, star leader for stars.
   */
  static resolveThiefShop(
    state: MatchState,
    action: 'coins' | 'star' | 'leave',
    targetPlayerId?: string,
  ): {
    nextState: MatchState;
    victimId?: string;
    stolenCoins?: number;
    stoleStar?: boolean;
  } {
    if (state.phase !== 'thief-shop') return { nextState: state };
    const player = MatchEngine.getCurrentPlayer(state);
    const opponents = state.players.filter((p) => p.config.id !== player.config.id);

    if (action === 'leave' || opponents.length === 0) {
      const rawNext: MatchState = {
        ...state,
        phase: 'tile-resolving',
        lastNotice: {
          title: '黑市偷竊商店',
          description:
            opponents.length === 0
              ? '沒有對手可以下手，平安離開黑市。'
              : `${player.config.name} 決定不下手，離開黑市。`,
          tone: 'info',
        },
        logs: MatchEngine.appendLog(state, `${player.config.name} 離開黑市偷竊商店`),
      };
      return { nextState: MatchEngine.syncEconomyAndRankChanges(state, rawNext) };
    }

    const target =
      opponents.find((p) => p.config.id === targetPlayerId) ??
      (action === 'star'
        ? [...opponents].sort((a, b) => b.stars - a.stars || b.coins - a.coins)[0]
        : [...opponents].sort((a, b) => b.coins - a.coins)[0]);

    if (action === 'star' && (player.coins < THIEF_STAR_PRICE || target.stars < 1)) {
      return { nextState: state };
    }

    let workingPlayers = state.players;
    let workingLedger = state.ledger;
    let stolenCoins = 0;
    let stoleStar = false;
    let notice: MatchOutcomeNotice;

    if (action === 'coins' && target.activeEffects.shield) {
      workingPlayers = workingPlayers.map((p) =>
        p.config.id === target.config.id
          ? { ...p, activeEffects: { ...p.activeEffects, shield: false } }
          : p,
      );
      notice = {
        title: '糖果盾牌擋下偷竊！',
        description: `${target.config.name} 的糖果盾牌擋下了 ${player.config.name} 的黑市偷竊，盾牌消失，金幣一枚不少。`,
        tone: 'info',
      };
    } else if (action === 'coins') {
      const amount =
        THIEF_COIN_MIN +
        Math.floor(Math.random() * (THIEF_COIN_MAX - THIEF_COIN_MIN + 1));
      const tx = EconomySystem.transferCoins(
        workingPlayers,
        target.config.id,
        player.config.id,
        amount,
        state.currentRound,
        '黑市偷竊商店：偷金幣',
        workingLedger,
      );
      workingPlayers = tx.players;
      workingLedger = tx.ledger;
      stolenCoins = tx.transferred;
      notice = {
        title: '偷竊成功！',
        description:
          stolenCoins > 0
            ? `${player.config.name} 從 ${target.config.name} 身上偷走了 ${stolenCoins} 枚金幣！`
            : `${target.config.name} 身上沒有金幣，${player.config.name} 空手而回。`,
        tone: stolenCoins > 0 ? 'positive' : 'info',
      };
    } else {
      const payRes = EconomySystem.applyCoinDelta(
        workingPlayers,
        player.config.id,
        -THIEF_STAR_PRICE,
        state.currentRound,
        '黑市偷竊商店：偷星星費用',
        workingLedger,
      );
      workingPlayers = payRes.players.map((p) => {
        if (p.config.id === target.config.id) return { ...p, stars: Math.max(0, p.stars - 1) };
        if (p.config.id === player.config.id) return { ...p, stars: p.stars + 1 };
        return p;
      });
      workingLedger = payRes.ledger;
      stoleStar = true;
      notice = {
        title: '星星被偷走了！',
        description: `${player.config.name} 花 ${THIEF_STAR_PRICE} 金幣雇黑市高手，從 ${target.config.name} 身上偷走 1 顆星星！`,
        tone: 'star',
      };
    }

    const nextMatchData = MatchRecorder.recordBoardEvent(state.matchData, {
      round: state.currentRound,
      playerId: player.config.id,
      playerName: player.config.name,
      tileId: player.currentTileId,
      tileType: 'thief-shop',
      tileName: '黑市偷竊商店',
      eventId: stoleStar ? 'thief-shop-star' : 'thief-shop-coins',
      title: notice.title,
      coinsDelta: stoleStar ? -THIEF_STAR_PRICE : stolenCoins,
    });

    const rawNext: MatchState = {
      ...state,
      players: workingPlayers,
      ledger: workingLedger,
      matchData: nextMatchData,
      phase: 'tile-resolving',
      lastNotice: notice,
      logs: MatchEngine.appendLog(state, notice.description),
    };
    return {
      victimId: target.config.id,
      stolenCoins,
      stoleStar,
      nextState: MatchEngine.syncEconomyAndRankChanges(state, rawNext),
    };
  }

  static resolveBattleDuel(state: MatchState): MatchState {
    if (state.phase !== 'battle-duel' || !state.battleDuel || state.battleDuel.resolved) {
      return state;
    }
    const duel = state.battleDuel;
    let cRoll = MatchEngine.rollSingleDie();
    let oRoll = MatchEngine.rollSingleDie();
    while (cRoll === oRoll) {
      cRoll = MatchEngine.rollSingleDie();
      oRoll = MatchEngine.rollSingleDie();
    }

    const challengerWon = cRoll > oRoll;
    const winnerId = challengerWon ? duel.challengerId : duel.opponentId;
    const challenger = state.players.find((p) => p.config.id === duel.challengerId);

    let workingPlayers = state.players;
    let workingLedger = state.ledger;

    if (duel.opponentId === null) {
      const guardDelta = challengerWon ? 8 : -4;
      const res = EconomySystem.applyCoinDelta(
        workingPlayers,
        duel.challengerId,
        guardDelta,
        state.currentRound,
        challengerWon ? '對戰城堡守衛勝利' : '對戰城堡守衛落敗',
        workingLedger,
      );
      workingPlayers = res.players;
      workingLedger = res.ledger;
    } else if (challenger) {
      const loserId = challengerWon ? duel.opponentId : duel.challengerId;
      const victorId = challengerWon ? duel.challengerId : duel.opponentId;
      const loserAnte = Math.min(4, Math.floor(duel.potCoins / 2));
      const tx = EconomySystem.transferCoins(
        workingPlayers,
        loserId,
        victorId,
        loserAnte,
        state.currentRound,
        '骰子對戰格賭注',
        workingLedger,
      );
      workingPlayers = tx.players;
      workingLedger = tx.ledger;

      // Extra arena prize bonus from island pot if pot exceeded transferred stakes
      const bonus = Math.max(0, Math.floor(duel.potCoins / 2) - tx.transferred + 2);
      if (bonus > 0) {
        const bonusRes = EconomySystem.applyCoinDelta(
          workingPlayers,
          victorId,
          bonus,
          state.currentRound,
          '骰子對戰勝方獎池',
          workingLedger,
        );
        workingPlayers = bonusRes.players;
        workingLedger = bonusRes.ledger;
      }
    }

    const winnerName = challengerWon
      ? challenger?.config.name ?? '挑戰者'
      : duel.opponentName;

    const nextMatchData = MatchRecorder.recordBoardEvent(state.matchData, {
      round: state.currentRound,
      playerId: duel.challengerId,
      playerName: challenger?.config.name ?? '挑戰者',
      tileId: challenger?.currentTileId ?? state.board.startTileId,
      tileType: 'battle',
      tileName: '對戰決鬥格',
      eventId: 'battle-duel',
      title: `骰子決鬥由 ${winnerName} 勝出`,
      coinsDelta: challengerWon ? duel.potCoins : -4,
    });

    const rawNext: MatchState = {
      ...state,
      players: workingPlayers,
      ledger: workingLedger,
      matchData: nextMatchData,
      battleDuel: {
        ...duel,
        challengerRoll: cRoll,
        opponentRoll: oRoll,
        winnerId,
        resolved: true,
      },
      lastNotice: {
        title: `對戰結果：${winnerName} 獲勝！`,
        description: `${challenger?.config.name ?? '挑戰者'} (${cRoll}) vs ${duel.opponentName} (${oRoll})，贏得 ${duel.potCoins} 金幣！`,
        tone: challengerWon ? 'positive' : 'info',
      },
      logs: MatchEngine.appendLog(state, `骰子對戰由 ${winnerName} 勝出！`),
    };

    return MatchEngine.syncEconomyAndRankChanges(state, rawNext);
  }

  static finishBattleDuelModal(state: MatchState): MatchState {
    if (state.phase !== 'battle-duel') return state;
    return {
      ...state,
      battleDuel: null,
      phase: 'tile-resolving',
    };
  }

  static endPlayerTurn(state: MatchState): MatchState {
    // Ensure current player's turn-only effects cannot leak
    let workingPlayers = state.players.map((p, idx) =>
      idx === state.currentPlayerIndex
        ? { ...p, activeEffects: clearTurnEffects(p.activeEffects) }
        : p,
    );
    let workingLedger = state.ledger;

    // Octopus grab (undersea monster): flagged players skip this turn.
    let nextIdx = state.currentPlayerIndex + 1;
    const skippedNames: string[] = [];
    while (nextIdx < workingPlayers.length && workingPlayers[nextIdx].boardStats.skipNextTurn) {
      skippedNames.push(workingPlayers[nextIdx].config.name);
      workingPlayers = workingPlayers.map((p, idx) =>
        idx === nextIdx
          ? { ...p, boardStats: { ...p.boardStats, skipNextTurn: false } }
          : p,
      );
      nextIdx++;
    }
    const skippedNote =
      skippedNames.length > 0
        ? `（${skippedNames.join('、')} 被章魚怪纏住，停一回合）`
        : '';

    if (nextIdx < workingPlayers.length) {
      const nextPlayer = workingPlayers[nextIdx];
      return {
        ...state,
        players: workingPlayers,
        currentPlayerIndex: nextIdx,
        phase: 'waiting-roll',
        diceValues: [],
        diceBonus: 0,
        totalRolledSteps: 0,
        remainingSteps: 0,
        usedItemThisTurn: false,
        activeEvent: null,
        branchOptions: [],
        branchPreviews: [],
        resolvedStarThisStep: false,
        starBoughtThisTurn: false,
        battleDuel: null,
        lastNotice: {
          title: `輪到 ${nextPlayer.config.name}`,
          description:
            (nextPlayer.config.controlType === 'ai'
              ? '電腦玩家思考準備擲骰中...'
              : '可使用 1 件道具或直接點擊「擲骰子」開始移動！') + skippedNote,
          tone: 'info',
        },
        logs: MatchEngine.appendLog(
          state,
          `第 ${state.currentRound} 輪 · 輪到 ${nextPlayer.config.name}${skippedNote}`,
        ),
      };
    }

    const humanCount = workingPlayers.filter((p) => p.config.controlType === 'human').length;
    const pickedMinigame = MinigameSystem.pickSmartMinigame({
      lastMinigameId: state.lastMinigameId,
      recentCategoryHistory: state.minigameCategoryHistory,
      playedMinigameIds: state.playedMinigameIds,
      playerCount: workingPlayers.length,
      humanCount,
      round: state.currentRound,
    });

    // 抽中專屬團隊遊戲時（4 人限定）：2v2 依排名 1+4 vs 2+3 平衡分隊，
    // 1v3 由領先者當王者（反逆平衡，王者在場景內有實質優勢）。
    const teamMode = rollTeamMode(pickedMinigame, workingPlayers.length);
    const rankedIds = [...workingPlayers]
      .sort((a, b) => b.stars - a.stars || b.coins - a.coins)
      .map((p) => p.config.id);
    const pendingTeams = teamMode ? assignTeams(teamMode, rankedIds) : null;

    return {
      ...state,
      players: workingPlayers,
      ledger: workingLedger,
      phase: 'minigame-intermission',
      usedItemThisTurn: false,
      activeEvent: null,
      pendingMinigameId: pickedMinigame.id,
      pendingMinigameTeamMode: teamMode,
      pendingMinigameTeams: pendingTeams,
      minigameSessionResult: null,
      minigameBonuses: [],
      lastNotice: {
        title: `第 ${state.currentRound} 輪結束！派對小遊戲`,
        description: `即將進入「${pickedMinigame.name}」${teamMode ? `（${teamMode} 團隊戰）` : ''}！`,
        tone: 'info',
      },
      logs: MatchEngine.appendLog(
        state,
        `第 ${state.currentRound} 輪結束，抽中小遊戲「${pickedMinigame.name}」`,
      ),
    };
  }

  static applyMinigameSessionResult(
    state: MatchState,
    sessionResult: MinigameSessionResult,
  ): MatchState {
    if (
      state.phase !== 'minigame-intermission' ||
      state.minigameSessionResult ||
      state.awardedMinigameRounds.includes(state.currentRound)
    ) {
      return state;
    }

    const mgDef = MinigameSystem.getById(sessionResult.minigameId);
    const rewardDist = MinigameRewardService.distributeRewards(
      state.players,
      sessionResult,
      state.currentRound,
      mgDef.name,
      state.ledger,
    );

    const updatedPlayers = PlayerStateService.recordMinigameOutcome(
      rewardDist.players,
      sessionResult.minigameId,
      sessionResult.entries,
      sessionResult.winnerIds,
      Boolean(sessionResult.teamMode),
    );

    const winnerSet = new Set(sessionResult.winnerIds);
    const bonuses: MinigameBonusResult[] = sessionResult.entries.map((e) => ({
      playerId: e.playerId,
      rank: e.rank,
      coinsAwarded: e.coinsAwarded,
      score: e.score,
      isTied: e.isTied,
    }));

    const winnerNames = updatedPlayers
      .filter((p) => winnerSet.has(p.config.id))
      .map((p) => p.config.name)
      .join('、');

    const nextMatchData = MatchRecorder.recordMinigameResult(state.matchData, {
      round: state.currentRound,
      minigameName: mgDef.name,
      result: sessionResult,
    });

    const totalGames = MinigameSystem.getCatalog().length;
    const nextPlayed = state.playedMinigameIds.includes(sessionResult.minigameId)
      ? state.playedMinigameIds
      : [...state.playedMinigameIds, sessionResult.minigameId];
    const wrappedPlayed = nextPlayed.length >= totalGames ? [sessionResult.minigameId] : nextPlayed;

    const rawNext: MatchState = {
      ...state,
      players: updatedPlayers,
      ledger: rewardDist.ledger,
      lastMinigameId: sessionResult.minigameId,
      playedMinigameIds: wrappedPlayed,
      minigameCategoryHistory: [...state.minigameCategoryHistory, mgDef.category].slice(-6),
      awardedMinigameRounds: [...state.awardedMinigameRounds, state.currentRound],
      minigameSessionResult: sessionResult,
      minigameBonuses: bonuses,
      matchData: nextMatchData,
      lastNotice: {
        title: sessionResult.teamMode
          ? `${mgDef.name}（${sessionResult.teamMode}）${winnerNames || '派對之星'} 獲勝`
          : sessionResult.isCooperative
            ? `${mgDef.name} 合作通關 · 總分 ${sessionResult.teamScore ?? 0}`
            : `${mgDef.name} 冠軍：${winnerNames || '派對之星'}`,
        description: `第 ${state.currentRound} 輪小遊戲金幣已發放！`,
        tone: 'positive',
      },
      logs: MatchEngine.appendLog(
        state,
        sessionResult.isCooperative
          ? `合作小遊戲「${mgDef.name}」總分 ${sessionResult.teamScore ?? 0}，已發放團隊獎勵`
          : `小遊戲「${mgDef.name}」由 ${winnerNames || '玩家'} 奪冠，已發放金幣獎勵`,
      ),
    };

    return MatchEngine.syncEconomyAndRankChanges(state, rawNext);
  }

  static completeMinigameToRoundResults(state: MatchState): MatchState {
    if (state.phase !== 'minigame-intermission') return state;

    const snapshot = RankingService.createRoundSnapshot(
      state.currentRound,
      state.players,
      state.latestRankingSnapshot,
    );

    const perfMap = new Map<string, PlayerRoundPerformance>();
    for (const entry of snapshot.entries) {
      const playerObj = state.players.find((p) => p.config.id === entry.playerId);
      const baselineCoins =
        state.roundStartPlayerCoins[entry.playerId] ?? (playerObj?.coins ?? entry.coins);
      perfMap.set(entry.playerId, {
        round: state.currentRound,
        rank: entry.rank,
        isTied: entry.isTied,
        stars: entry.stars,
        coins: entry.coins,
        netCoinChange: entry.coins - baselineCoins,
        rankChange: entry.rankChange,
        gapToFirstStars: entry.gapToFirstStars,
        gapToFirstCoins: entry.gapToFirstCoins,
      });
    }

    const updatedPlayers = PlayerStateService.appendRoundHistory(state.players, perfMap);
    const syncedMatchData = MatchRecorder.appendEconomyTransactions(
      state.matchData,
      state.ledger,
    );
    const nextMatchData = MatchRecorder.recordRoundCompletion(syncedMatchData, {
      round: state.currentRound,
      themeLabel: state.roundThemeMeta.label,
      players: updatedPlayers,
      rankingSnapshot: snapshot,
    });

    const rankChanges = RankingService.detectSignificantRankChanges(
      snapshot.entries,
      state.latestRankingSnapshot?.entries,
    );

    const leader = snapshot.entries[0];
    return {
      ...state,
      players: updatedPlayers,
      phase: 'round-results',
      pendingMinigameId: null,
      pendingMinigameTeamMode: null,
      pendingMinigameTeams: null,
      minigameSessionResult: null,
      minigameBonuses: [],
      latestRankingSnapshot: snapshot,
      lastRankChanges: rankChanges,
      matchData: nextMatchData,
      lastNotice: {
        title: `第 ${state.currentRound} / ${state.totalRounds} 輪結算完成`,
        description: leader
          ? `目前領先：${leader.playerName}（${leader.stars} ★ · ${leader.coins} 金幣）`
          : '準備進入下一階段',
        tone: 'info',
      },
      logs: MatchEngine.appendLog(
        state,
        `第 ${state.currentRound} 輪結算完成，排名快照已記錄`,
      ),
    };
  }

  static advanceFromRoundResults(state: MatchState): MatchState {
    if (state.phase !== 'round-results') return state;

    if (state.currentRound >= state.totalRounds) {
      const seed =
        state.matchId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) +
        state.totalRounds * 17;
      const awards = state.rules.finalAwardsEnabled
        ? AwardSystem.computeRandomMatchAwards(state.players, seed, 3)
        : [];
      return {
        ...state,
        phase: 'final-preparation',
        ceremonyPhase: 'grounded',
        ceremonyAwards: awards,
        revealedAwardIndex: -1,
        lastRankChanges: [],
        lastNotice: {
          title: '派對頒獎典禮',
          description: '',
          tone: 'star',
        },
        logs: MatchEngine.appendLog(state, '所有輪次已完成，進入 3D 頒獎典禮！'),
      };
    }

    const nextRound = state.currentRound + 1;
    const nextThemeMeta = MatchEngine.getRoundThemeMeta(nextRound, state.totalRounds);
    const coinBaseline = captureCoinBaseline(state.players);

    const chainTick = BoardEventSystem.tickAndCleanupChains({
      boardTiles: state.board.tiles,
      activeChains: state.activeChains,
      blockedTileIds: state.blockedTileIds,
    });

    const dynamicState = BoardMechanicsEngine.computeRoundDynamicState({
      boardId: state.board.id,
      baseTiles: state.baseBoardTiles,
      currentTiles: chainTick.boardTiles,
      round: nextRound,
      activeChains: chainTick.activeChains,
    });

    const roundBonusAll =
      chainTick.roundStartStipend + (nextThemeMeta.coinBonus >= 5 ? 5 : 0);

    let nextPlayers = state.players;
    let nextLedger = state.ledger;
    if (roundBonusAll > 0) {
      for (const p of nextPlayers) {
        const res = EconomySystem.applyCoinDelta(
          nextPlayers,
          p.config.id,
          roundBonusAll,
          nextRound,
          `第 ${nextRound} 輪開局派對紅利`,
          nextLedger,
        );
        nextPlayers = res.players;
        nextLedger = res.ledger;
      }
    }

    // Octopus grab: leading flagged players skip the opening turn(s) of the
    // new round (later slots are consumed in endPlayerTurn). If everyone is
    // flagged, free everyone instead of stalling the round.
    let firstIdx = 0;
    const openingSkippedNames: string[] = [];
    while (firstIdx < nextPlayers.length && nextPlayers[firstIdx].boardStats.skipNextTurn) {
      openingSkippedNames.push(nextPlayers[firstIdx].config.name);
      firstIdx++;
    }
    if (firstIdx >= nextPlayers.length) {
      firstIdx = 0;
      openingSkippedNames.length = 0;
      nextPlayers = nextPlayers.map((p) => ({
        ...p,
        boardStats: { ...p.boardStats, skipNextTurn: false },
      }));
    } else if (firstIdx > 0) {
      nextPlayers = nextPlayers.map((p, idx) =>
        idx < firstIdx
          ? { ...p, boardStats: { ...p.boardStats, skipNextTurn: false } }
          : p,
      );
    }
    const openingSkippedNote =
      openingSkippedNames.length > 0
        ? `（${openingSkippedNames.join('、')} 被章魚怪纏住，停一回合）`
        : '';

    const firstPlayer = nextPlayers[firstIdx];
    const expiredDesc =
      chainTick.expiredTitles.length > 0
        ? `（${chainTick.expiredTitles.join('、')}已結束）`
        : '';
    const mapNoticeSuffix = dynamicState.summaryNotice ? ` · ${dynamicState.summaryNotice}` : '';

    const rawNext: MatchState = {
      ...state,
      board: { ...state.board, tiles: dynamicState.tiles },
      players: nextPlayers,
      ledger: nextLedger,
      currentRound: nextRound,
      currentPlayerIndex: firstIdx,
      phase: 'round-start',
      diceValues: [],
      diceBonus: 0,
      totalRolledSteps: 0,
      remainingSteps: 0,
      usedItemThisTurn: false,
      shopStock: ItemSystem.rollShopStock(4, nextRound * 37),
      activeEvent: null,
      pendingInteractiveEvent: null,
      partyChallenge: null,
      activeChains: chainTick.activeChains,
      blockedTileIds: dynamicState.blockedTileIds,
      discountShopActive: chainTick.discountShopActive,
      roundThemeMeta: nextThemeMeta,
      mapMechanicBadge: dynamicState.mapStatusBadge,
      branchOptions: [],
      branchPreviews: [],
      resolvedStarThisStep: false,
      starBoughtThisTurn: false,
      battleDuel: null,
      pendingMinigameId: null,
      pendingMinigameTeamMode: null,
      pendingMinigameTeams: null,
      minigameSessionResult: null,
      minigameBonuses: [],
      roundStartPlayerCoins: coinBaseline,
      lastNotice: {
        title: `第 ${nextRound} / ${state.totalRounds} 輪 · ${nextThemeMeta.label}`,
        description:
          roundBonusAll > 0
            ? `全員開局獲 +${roundBonusAll} 金幣！由 ${firstPlayer.config.name} 先發擲骰${openingSkippedNote}${expiredDesc}${mapNoticeSuffix}`
            : `準備由 ${firstPlayer.config.name} 展開第 ${nextRound} 輪！${openingSkippedNote}${expiredDesc}${mapNoticeSuffix}`,
        tone: nextThemeMeta.coinBonus >= 5 ? 'star' : 'info',
      },
      logs: MatchEngine.appendLog(
        state,
        `第 ${nextRound} 輪（${nextThemeMeta.label}）${dynamicState.summaryNotice ?? '準備開始！'}`,
      ),
    };

    return MatchEngine.syncEconomyAndRankChanges(state, rawNext);
  }

  static advanceCeremonyStep(state: MatchState): {
    nextState: MatchState;
    newlyAwarded?: ComputedBonusAward;
  } {
    if (state.phase !== 'final-preparation') {
      return { nextState: state };
    }

    if (state.ceremonyPhase === 'grounded') {
      return {
        nextState: {
          ...state,
          ceremonyPhase: 'stars',
          lastNotice: {
            title: '依星星數升起',
            description: '',
            tone: 'star',
          },
        },
      };
    }

    const applyAwardAt = (awardIdx: number): {
      nextState: MatchState;
      newlyAwarded: ComputedBonusAward;
    } => {
      const award = state.ceremonyAwards[awardIdx];
      const winnerSet = new Set(award.winnerIds);
      const updatedPlayers = state.players.map((p) =>
        winnerSet.has(p.config.id)
          ? {
              ...p,
              stars: p.stars + 1,
            }
          : p,
      );
      const rawNext: MatchState = {
        ...state,
        players: updatedPlayers,
        ceremonyPhase: 'award-reveal',
        revealedAwardIndex: awardIdx,
        lastNotice: {
          title: `${award.title}：${award.winnerNames.join('、')}`,
          description: '+1 ★',
          tone: 'star',
        },
        logs: MatchEngine.appendLog(
          state,
          `頒獎典禮「${award.title}」：${award.winnerNames.join('、')} 獲得 +1 ★`,
        ),
      };
      return {
        newlyAwarded: award,
        nextState: MatchEngine.syncEconomyAndRankChanges(state, rawNext),
      };
    };

    if (state.ceremonyPhase === 'stars') {
      if (state.ceremonyAwards.length > 0) {
        return applyAwardAt(0);
      }
      return {
        nextState: {
          ...state,
          ceremonyPhase: 'crowned',
          lastNotice: {
            title: '最終冠軍加冕！',
            description: '',
            tone: 'star',
          },
        },
      };
    }

    if (state.ceremonyPhase === 'award-reveal') {
      const nextIdx = state.revealedAwardIndex + 1;
      if (nextIdx < state.ceremonyAwards.length) {
        return applyAwardAt(nextIdx);
      }
      const rankings = MatchEngine.getRankings(state);
      const champions = rankings.filter((r) => r.rank === 1).map((r) => r.player.config.name);
      return {
        nextState: {
          ...state,
          ceremonyPhase: 'crowned',
          lastNotice: {
            title: `冠軍誕生：${champions.join('、')}`,
            description: '',
            tone: 'star',
          },
        },
      };
    }

    return { nextState: state };
  }

  static finalizeMatchResults(state: MatchState): MatchState {
    if (state.phase !== 'final-preparation' && state.phase !== 'round-results') {
      return state;
    }
    const finalizedData = MatchRecorder.finalizeMatch(state.matchData, state.players);
    const rankings = MatchEngine.getRankings({
      ...state,
      matchData: finalizedData,
    });
    const champion = rankings[0]?.player;
    const isTied = rankings[0]?.isTied ?? false;

    return {
      ...state,
      phase: 'match-finished',
      matchData: finalizedData,
      lastRankChanges: [],
      lastNotice: {
        title: isTied
          ? `派對結束！並列冠軍：${rankings
              .filter((r) => r.rank === 1)
              .map((r) => r.player.config.name)
              .join('、')}`
          : `派對結束！冠軍：${champion?.config.name ?? '玩家'}`,
        description: `以 ${champion?.stars ?? 0} 顆星星、${champion?.coins ?? 0} 枚金幣奪下派對優勝！`,
        tone: 'star',
      },
      logs: MatchEngine.appendLog(
        state,
        `對局 ${state.matchId} 完成最終結算！`,
      ),
    };
  }

  static continueAfterMinigame(state: MatchState): MatchState {
    return MatchEngine.completeMinigameToRoundResults(state);
  }

  static getRankings(state: MatchState): RankedMatchResult[] {
    const entries = RankingService.computeLiveRankings(
      state.players,
      state.latestRankingSnapshot,
    );
    const playerById = new Map(state.players.map((p) => [p.config.id, p]));
    return entries
      .map((entry) => {
        const player = playerById.get(entry.playerId);
        if (!player) return null;
        return {
          rank: entry.rank,
          isTied: entry.isTied,
          gapToFirstStars: entry.gapToFirstStars,
          gapToFirstCoins: entry.gapToFirstCoins,
          rankChange: entry.rankChange,
          player,
        };
      })
      .filter((r): r is RankedMatchResult => r !== null);
  }

  static buildRecordEntry(state: MatchState): GameRecordEntry {
    const rankings = MatchEngine.getRankings(state);
    const winner = rankings[0]?.player ?? state.players[0];
    const now = new Date();
    const playedAt = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(
      now.getDate(),
    ).padStart(2, '0')}`;

    return {
      id: state.matchId,
      playedAt,
      boardName: state.board.name,
      winnerName: winner.config.name,
      winnerColor: winner.config.colorHex,
      playerCount: state.players.length,
      turns: state.totalRounds,
    };
  }

  static buildAiContext(state: MatchState, player: MatchPlayerState): AiMatchContext {
    const opponents = state.players.filter((p) => p.config.id !== player.config.id);
    const leaderStars = Math.max(0, ...opponents.map((o) => o.stars));
    const richestOpponentCoins = Math.max(0, ...opponents.map((o) => o.coins));
    const opponentCoinsById: Record<string, number> = {};
    opponents.forEach((o) => {
      opponentCoinsById[o.config.id] = o.coins;
    });

    return {
      board: state.board,
      activeStarTileId: state.activeStarTileId,
      currentTileId: player.currentTileId,
      coins: player.coins,
      stars: player.stars,
      inventory: player.inventory,
      difficulty: player.config.aiDifficulty,
      remainingSteps: state.remainingSteps,
      currentRound: state.currentRound,
      hasLuckyClover: player.activeEffects.luckyClover,
      starDiscountActive: player.activeEffects.starDiscount,
      hasShield: player.activeEffects.shield === true,
      usedItemThisTurn: state.usedItemThisTurn,
      leaderStars,
      richestOpponentCoins,
      shopStockIds: state.shopStock,
      blockedTileIds: state.blockedTileIds,
      opponentCoinsById,
      opponents: opponents.map((o) => ({
        id: o.config.id,
        stars: o.stars,
        coins: o.coins,
        currentTileId: o.currentTileId,
        distToStar: BoardSystem.getDistanceBetweenTiles(
          state.board,
          o.currentTileId,
          state.activeStarTileId,
        ),
      })),
    };
  }

  static runAiHelpers = AiController;
}
