import { BoardRegistry } from '../board/BoardRegistry';
import { MatchEngine, type MatchPhase, type MatchState } from '../core/MatchEngine';
import type { PlayerConfig } from '../players/types';

/**
 * 對局自動存檔（續玩）。
 *
 * 只在「穩定相位」寫檢查點：開局介紹、輪次開始、等待擲骰（某位玩家回合起點）、
 * 小遊戲待開始、輪次結算、頒獎典禮。擲骰/移動/格子結算/商店/事件/決鬥等
 * 進行中相位不覆寫存檔——中途關掉會回到該玩家回合起點（等待擲骰），
 * 不會卡在需要計時器/3D 儀式接續的狀態，也不會重複領獎。
 * 小遊戲進行中同理：回到「小遊戲待開始」，重新打該場小遊戲（獎勵尚未發放）。
 * 若小遊戲獎勵已發放（結果畫面中），存檔直接正規化為輪次結算。
 * 開局順序骰中途關掉則回到開局介紹，順序骰重擲。
 */

const SAVE_KEY = 'dream_party_island_match_save_v1';
const SAVE_VERSION = 1;

const CHECKPOINT_PHASES: ReadonlySet<MatchPhase> = new Set<MatchPhase>([
  'party-intro',
  'round-start',
  'waiting-roll',
  'minigame-intermission',
  'round-results',
  'final-preparation',
]);

export interface SavedMatchSummary {
  boardName: string;
  currentRound: number;
  totalRounds: number;
  playerNames: string[];
  /** 目前輪到的玩家（等待擲骰時）；其他相位為 null */
  currentPlayerName: string | null;
  savedAt: string;
}

interface SavedMatchEnvelope {
  version: number;
  savedAt: string;
  state: MatchState;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** 把進行中狀態正規化成可存的檢查點；回傳 null 表示此相位不寫存檔（保留舊檢查點）。 */
function toCheckpoint(state: MatchState): MatchState | null {
  if (state.phase === 'match-finished') return null;
  if (state.phase === 'turn-order-roll') {
    return {
      ...state,
      phase: 'party-intro',
      turnOrderRolls: {},
      turnOrderPickerIdx: 0,
      turnOrderSpinningIds: [],
      diceValues: [],
    };
  }
  if (state.phase === 'minigame-intermission' && state.minigameSessionResult) {
    // 獎勵已發放：直接存成輪次結算，避免重打小遊戲重複領獎
    return MatchEngine.completeMinigameToRoundResults(state);
  }
  if (!CHECKPOINT_PHASES.has(state.phase)) return null;
  return state;
}

function summarize(state: MatchState, savedAt: string): SavedMatchSummary {
  const current =
    state.phase === 'waiting-roll' ? state.players[state.currentPlayerIndex] : undefined;
  return {
    boardName: state.board.name,
    currentRound: state.currentRound,
    totalRounds: state.totalRounds,
    playerNames: state.players.map((p) => p.config.name),
    currentPlayerName: current?.config.name ?? null,
    savedAt,
  };
}

export class MatchSaveService {
  /**
   * 自動存檔：穩定相位才寫入。回傳摘要（有寫入時）或 null（此相位不存／已結束清除）。
   * match-finished 會清除存檔。
   */
  static autosave(state: MatchState): SavedMatchSummary | null {
    if (state.phase === 'match-finished') {
      MatchSaveService.clear();
      return null;
    }
    const checkpoint = toCheckpoint(state);
    if (!checkpoint) return null;
    try {
      const savedAt = new Date().toISOString();
      // roundSummaries 的 playerSnapshots 沒有任何讀取端，存檔時剝掉省空間
      const slim: MatchState = {
        ...checkpoint,
        matchData: {
          ...checkpoint.matchData,
          roundSummaries: checkpoint.matchData.roundSummaries.map((s) => ({
            ...s,
            playerSnapshots: [],
          })),
        },
      };
      const envelope: SavedMatchEnvelope = { version: SAVE_VERSION, savedAt, state: slim };
      localStorage.setItem(SAVE_KEY, JSON.stringify(envelope));
      return summarize(checkpoint, savedAt);
    } catch {
      // 配額不足等：忽略，不影響對局
      return null;
    }
  }

  static clear(): void {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // ignore
    }
  }

  /**
   * 讀取並驗證存檔。損壞/版本不符/關鍵欄位不合法 → 清除並回傳 null（不崩潰）。
   * 還原方式：以同陣容同規則建一局全新狀態為底，疊上存檔欄位，
   * 缺漏的新欄位自動有預設值；玩家位置/金幣/星星/道具/統計等逐項夾限合法範圍。
   */
  static load(): { state: MatchState; summary: SavedMatchSummary } | null {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(SAVE_KEY);
    } catch {
      return null;
    }
    if (!raw) return null;

    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isRecord(parsed) || parsed.version !== SAVE_VERSION || !isRecord(parsed.state)) {
        MatchSaveService.clear();
        return null;
      }
      const saved = parsed.state as unknown as MatchState;
      const savedAt = typeof parsed.savedAt === 'string' ? parsed.savedAt : '';

      if (
        typeof saved.matchId !== 'string' ||
        !CHECKPOINT_PHASES.has(saved.phase) ||
        !Array.isArray(saved.players) ||
        saved.players.length < 1 ||
        saved.players.length > 4 ||
        !isRecord(saved.rules) ||
        typeof saved.rules.boardId !== 'string' ||
        !BoardRegistry.hasBoard(saved.rules.boardId)
      ) {
        MatchSaveService.clear();
        return null;
      }

      const configs: PlayerConfig[] = [];
      for (const p of saved.players) {
        if (!isRecord(p) || !isRecord(p.config)) throw new Error('bad player');
        const c = p.config as unknown as PlayerConfig;
        if (typeof c.id !== 'string' || typeof c.name !== 'string' || !isRecord(c.cosmeticIds)) {
          throw new Error('bad player config');
        }
        configs.push(c);
      }
      if (new Set(configs.map((c) => c.id)).size !== configs.length) {
        throw new Error('duplicate player ids');
      }

      // 全新狀態為底（保證結構完整），再疊存檔
      const base = MatchEngine.createInitialState(configs, saved.rules, saved.rules.boardId);
      const board =
        isRecord(saved.board) &&
        saved.board.id === base.board.id &&
        Array.isArray(saved.board.tiles) &&
        saved.board.tiles.length === base.board.tiles.length &&
        saved.board.tiles.every(
          (t) => isRecord(t) && typeof t.id === 'string' && Array.isArray(t.nextTileIds),
        )
          ? saved.board
          : base.board;
      const tileIds = new Set(board.tiles.map((t) => t.id));

      const players = saved.players.map((p, idx) => {
        const fresh = base.players[idx];
        return {
          ...fresh,
          ...p,
          config: configs[idx],
          playerId: configs[idx].id,
          name: configs[idx].name,
          characterId: configs[idx].characterId,
          controlType: configs[idx].controlType,
          aiDifficulty: configs[idx].aiDifficulty,
          currentTileId: tileIds.has(p.currentTileId) ? p.currentTileId : board.startTileId,
          coins: Math.max(0, Math.round(finiteOr(p.coins, fresh.coins))),
          stars: Math.max(0, Math.round(finiteOr(p.stars, 0))),
          inventory: Array.isArray(p.inventory)
            ? p.inventory.filter((i): i is string => typeof i === 'string').slice(0, 3)
            : [],
          activeEffects: (() => {
            const raw: Record<string, unknown> = isRecord(p.activeEffects) ? p.activeEffects : {};
            const merged = { ...fresh.activeEffects, ...raw };
            return {
              ...merged,
              // 新道具欄位型別清洗（舊存檔缺欄位時用 fresh 預設）
              shield: raw.shield === true,
              precisionSteps: Math.min(
                5,
                Math.max(0, Math.round(finiteOr(raw.precisionSteps, 0))),
              ),
              doubleCoinTile: raw.doubleCoinTile === true,
              dicePlus: Math.max(0, Math.round(finiteOr(merged.dicePlus, 0))),
              luckyClover: merged.luckyClover === true,
              starDiscount: merged.starDiscount === true,
              diceMode: (merged.diceMode === 'double' || merged.diceMode === 'turbo-ten'
                ? merged.diceMode
                : 'normal') as 'normal' | 'double' | 'turbo-ten',
            };
          })(),
          boardStats: { ...fresh.boardStats, ...(isRecord(p.boardStats) ? p.boardStats : {}) },
          minigameStats: {
            ...fresh.minigameStats,
            ...(isRecord(p.minigameStats) ? p.minigameStats : {}),
          },
          economyStats: {
            ...fresh.economyStats,
            ...(isRecord(p.economyStats) ? p.economyStats : {}),
          },
          roundHistory: Array.isArray(p.roundHistory) ? p.roundHistory : [],
          stats: { ...fresh.stats, ...(isRecord(p.stats) ? p.stats : {}) },
        };
      });

      const totalRounds = Math.max(1, Math.round(finiteOr(saved.totalRounds, base.totalRounds)));
      // 存檔相容：進行中的舊局保留開局當下的輪數/起始金幣/星星價格，
      // 不被新版「地圖固定規則」覆蓋（新局才套固定值）。
      const savedRules = {
        ...base.rules,
        totalRounds,
        startingCoins: Math.max(
          0,
          Math.round(finiteOr(saved.rules.startingCoins, base.rules.startingCoins)),
        ),
        starPrice: Math.max(
          1,
          Math.round(finiteOr(saved.rules.starPrice, base.rules.starPrice)),
        ),
      };
      const state: MatchState = {
        ...base,
        ...saved,
        board: { ...board, starPrice: savedRules.starPrice },
        baseBoardTiles:
          Array.isArray(saved.baseBoardTiles) &&
          saved.baseBoardTiles.length === base.baseBoardTiles.length
            ? saved.baseBoardTiles
            : base.baseBoardTiles,
        players,
        rules: savedRules,
        totalRounds,
        currentRound: Math.min(
          totalRounds,
          Math.max(1, Math.round(finiteOr(saved.currentRound, 1))),
        ),
        currentPlayerIndex: Math.min(
          players.length - 1,
          Math.max(0, Math.round(finiteOr(saved.currentPlayerIndex, 0))),
        ),
        activeStarTileId: tileIds.has(saved.activeStarTileId)
          ? saved.activeStarTileId
          : base.activeStarTileId,
        // 香蕉皮陷阱：舊存檔無此欄位 → 空陣列；只保留格子/主人合法的陷阱
        bananaTraps: Array.isArray(saved.bananaTraps)
          ? saved.bananaTraps.filter(
              (t) =>
                isRecord(t) &&
                typeof t.tileId === 'string' &&
                tileIds.has(t.tileId) &&
                typeof t.ownerId === 'string' &&
                configs.some((c) => c.id === t.ownerId),
            )
          : [],
        // 檢查點相位不應帶著進行中的暫態
        turnOrderSpinningIds: [],
        branchOptions: [],
        branchPreviews: [],
        battleDuel: null,
        activeEvent: null,
        pendingInteractiveEvent: null,
        pendingMinigameTeamMode:
          saved.pendingMinigameTeamMode === '2v2' || saved.pendingMinigameTeamMode === '1v3'
            ? saved.pendingMinigameTeamMode
            : null,
        pendingMinigameTeams: isRecord(saved.pendingMinigameTeams)
          ? (saved.pendingMinigameTeams as Record<string, 0 | 1>)
          : null,
        ceremonyAwards: Array.isArray(saved.ceremonyAwards)
          ? saved.ceremonyAwards.filter(
              (a) =>
                isRecord(a) &&
                typeof a.id === 'string' &&
                Array.isArray(a.winnerIds) &&
                Array.isArray(a.winnerNames),
            )
          : [],
        revealedAwardIndex: Math.max(
          -1,
          Math.round(finiteOr(saved.revealedAwardIndex, -1)),
        ),
        matchData: { ...base.matchData, ...(isRecord(saved.matchData) ? saved.matchData : {}) },
        logs: Array.isArray(saved.logs) ? saved.logs.filter((l) => typeof l === 'string') : base.logs,
      };

      return { state, summary: summarize(state, savedAt) };
    } catch {
      MatchSaveService.clear();
      return null;
    }
  }

  /** 只取摘要（主畫面「繼續遊戲」按鈕用）；存檔不合法時回傳 null 並清除。 */
  static peekSummary(): SavedMatchSummary | null {
    return MatchSaveService.load()?.summary ?? null;
  }
}
