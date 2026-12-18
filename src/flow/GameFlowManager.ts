import type { MatchPhase } from '../core/MatchEngine';
import type { ScreenId } from '../core/types';
import type { MinigameFlowPhase } from '../minigames/core/types';

export type GameFlowState =
  | 'MENU'
  | 'PARTY_SETUP'
  | 'BOARD_SELECTION'
  | 'INTRO'
  | 'ORDER_ROLL'
  | 'ROUND_START'
  | 'PLAYER_TURN'
  | 'PLAYER_MOVEMENT'
  | 'SPACE_EVENT'
  | 'TURN_END'
  | 'MINIGAME_PREPARATION'
  | 'MINIGAME_PLAYING'
  | 'MINIGAME_RESULTS'
  | 'ROUND_RESULTS'
  | 'FINAL_PREPARATION'
  | 'FINAL_AWARDS'
  | 'FINAL_RESULTS';

export interface FlowTransitionContext {
  currentRound?: number;
  totalRounds?: number;
  finalAwardsEnabled?: boolean;
  reason?: string;
}

export interface FlowHistoryEntry {
  seq: number;
  from: GameFlowState;
  to: GameFlowState;
  reason?: string;
  timestamp: string;
}

export interface FlowTransitionResult {
  allowed: boolean;
  from: GameFlowState;
  to: GameFlowState;
  error?: string;
}

const ALLOWED_TRANSITIONS: Record<GameFlowState, readonly GameFlowState[]> = {
  MENU: ['PARTY_SETUP', 'BOARD_SELECTION'],
  PARTY_SETUP: ['MENU', 'BOARD_SELECTION', 'INTRO'],
  BOARD_SELECTION: ['MENU', 'PARTY_SETUP', 'INTRO'],
  INTRO: ['ORDER_ROLL', 'MENU'],
  ORDER_ROLL: ['ROUND_START', 'MENU'],
  ROUND_START: ['PLAYER_TURN', 'MENU'],
  PLAYER_TURN: ['PLAYER_MOVEMENT', 'MENU'],
  PLAYER_MOVEMENT: ['SPACE_EVENT', 'TURN_END', 'MENU'],
  SPACE_EVENT: ['TURN_END', 'MENU'],
  TURN_END: ['PLAYER_TURN', 'MINIGAME_PREPARATION', 'MENU'],
  MINIGAME_PREPARATION: ['MINIGAME_PLAYING', 'MENU'],
  MINIGAME_PLAYING: ['MINIGAME_RESULTS', 'MENU'],
  MINIGAME_RESULTS: ['ROUND_RESULTS', 'MENU'],
  ROUND_RESULTS: ['ROUND_START', 'FINAL_PREPARATION', 'MENU'],
  FINAL_PREPARATION: ['FINAL_AWARDS', 'FINAL_RESULTS', 'MENU'],
  FINAL_AWARDS: ['FINAL_RESULTS', 'MENU'],
  FINAL_RESULTS: ['INTRO', 'PARTY_SETUP', 'MENU'],
};

export class GameFlowManager {
  private currentState: GameFlowState;
  private matchId: string | null = null;
  private transitionSeq = 0;
  private activeLockKey: string | null = null;
  private history: FlowHistoryEntry[] = [];

  constructor(initialState: GameFlowState = 'MENU') {
    this.currentState = initialState;
  }

  getState(): GameFlowState {
    return this.currentState;
  }

  getMatchId(): string | null {
    return this.matchId;
  }

  getHistory(): readonly FlowHistoryEntry[] {
    return this.history;
  }

  isLocked(): boolean {
    return this.activeLockKey !== null;
  }

  acquireLock(key: string): boolean {
    if (this.activeLockKey !== null) {
      return false;
    }
    this.activeLockKey = key;
    return true;
  }

  releaseLock(key?: string): void {
    if (!key || this.activeLockKey === key) {
      this.activeLockKey = null;
    }
  }

  startMatchSession(matchId: string): void {
    this.matchId = matchId;
    this.activeLockKey = null;
  }

  canTransition(
    to: GameFlowState,
    context?: FlowTransitionContext,
  ): FlowTransitionResult {
    const from = this.currentState;

    if (from === to) {
      return {
        allowed: false,
        from,
        to,
        error: `Duplicate transition to active state ${to}`,
      };
    }

    const allowedTargets = ALLOWED_TRANSITIONS[from];
    if (!allowedTargets.includes(to)) {
      return {
        allowed: false,
        from,
        to,
        error: `Illegal transition from ${from} to ${to}`,
      };
    }

    if (from === 'ROUND_RESULTS' && to === 'ROUND_START') {
      if (
        typeof context?.currentRound === 'number' &&
        typeof context?.totalRounds === 'number' &&
        context.currentRound >= context.totalRounds
      ) {
        return {
          allowed: false,
          from,
          to,
          error: `Cannot enter ROUND_START after final round (${context.currentRound}/${context.totalRounds})`,
        };
      }
    }

    if (from === 'ROUND_RESULTS' && to === 'FINAL_PREPARATION') {
      if (
        typeof context?.currentRound === 'number' &&
        typeof context?.totalRounds === 'number' &&
        context.currentRound < context.totalRounds
      ) {
        return {
          allowed: false,
          from,
          to,
          error: `Cannot enter FINAL_PREPARATION before final round (${context.currentRound}/${context.totalRounds})`,
        };
      }
    }

    if (from === 'FINAL_PREPARATION' && to === 'FINAL_AWARDS' && context?.finalAwardsEnabled === false) {
      return {
        allowed: false,
        from,
        to,
        error: 'FINAL_AWARDS is disabled by match rules',
      };
    }

    return { allowed: true, from, to };
  }

  transition(
    to: GameFlowState,
    context?: FlowTransitionContext,
  ): FlowTransitionResult {
    const check = this.canTransition(to, context);
    if (!check.allowed) {
      return check;
    }

    this.transitionSeq += 1;
    this.history.push({
      seq: this.transitionSeq,
      from: this.currentState,
      to,
      reason: context?.reason,
      timestamp: new Date().toISOString(),
    });
    if (this.history.length > 120) {
      this.history = this.history.slice(-120);
    }

    this.currentState = to;
    if (to === 'MENU') {
      this.matchId = null;
      this.activeLockKey = null;
    }

    return check;
  }

  forceSync(state: GameFlowState, reason?: string): void {
    if (this.currentState === state) return;
    this.transitionSeq += 1;
    this.history.push({
      seq: this.transitionSeq,
      from: this.currentState,
      to: state,
      reason: reason ?? 'sync',
      timestamp: new Date().toISOString(),
    });
    this.currentState = state;
  }

  resetToMenu(): void {
    this.activeLockKey = null;
    this.matchId = null;
    this.forceSync('MENU', 'reset-to-menu');
  }

  static deriveFlowState(params: {
    screen: ScreenId;
    matchPhase?: MatchPhase | null;
    minigamePhase?: MinigameFlowPhase | null;
  }): GameFlowState {
    const { screen, matchPhase, minigamePhase } = params;

    if (minigamePhase) {
      if (minigamePhase === 'playing' || minigamePhase === 'handoff') {
        return 'MINIGAME_PLAYING';
      }
      if (minigamePhase === 'result') {
        return 'MINIGAME_RESULTS';
      }
      return 'MINIGAME_PREPARATION';
    }

    if (screen === 'player-setup') return 'PARTY_SETUP';
    if (screen === 'board-select') return 'BOARD_SELECTION';
    if (screen !== 'board-game' || !matchPhase) return 'MENU';

    switch (matchPhase) {
      case 'party-intro':
        return 'INTRO';
      case 'turn-order-roll':
        return 'ORDER_ROLL';
      case 'round-start':
        return 'ROUND_START';
      case 'turn-intro':
      case 'waiting-roll':
      case 'dice-spinning':
      case 'rolling-dice':
      case 'dice-result':
        return 'PLAYER_TURN';
      case 'moving':
      case 'choosing-branch':
      case 'star-shop-prompt':
        return 'PLAYER_MOVEMENT';
      case 'tile-resolving':
      case 'item-shop':
      case 'thief-shop':
      case 'event-modal':
      case 'battle-duel':
        return 'SPACE_EVENT';
      case 'minigame-intermission':
        return 'MINIGAME_PREPARATION';
      case 'round-results':
        return 'ROUND_RESULTS';
      case 'final-preparation':
        return 'FINAL_PREPARATION';
      case 'match-finished':
        return 'FINAL_RESULTS';
      default:
        return 'MENU';
    }
  }
}
