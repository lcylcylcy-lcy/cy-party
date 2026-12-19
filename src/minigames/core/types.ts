import type { GameSettings } from '../../core/types';
import type { PlayerConfig } from '../../players/types';

export type MinigameId =
  | 'coin-rush'
  | 'obstacle-dodge'
  | 'rhythm-reaction'
  | 'memory-flip'
  | 'bump-arena'
  | 'candy-kart-rush'
  | 'balloon-battle'
  | 'candy-tower-defense'
  | 'snow-slide'
  | 'rescue-rush'
  | 'color-splash'
  | 'memory-maze'
  | 'spin-platform' // 已移除（與躲避障礙重複），保留 id 相容舊存檔，抽選池不再出現
  | 'cooking-rush'
  | 'treasure-hunt'
  | 'team-soccer'
  | 'team-carry'
  | 'king-hunt'
  | 'king-stomp'
  | 'pin-pull' // 已移除（拉針救寶不好玩），保留 id 相容舊存檔，抽選池不再出現
  | 'fruit-slice'
  | 'stack-tower'
  | 'dubai-qmochi';

export type MinigameCategory =
  | 'all-vs-all'
  | 'racing'
  | 'competition'
  | 'survival'
  | 'rhythm'
  | 'memory'
  | 'brawl'
  | 'strategy'
  | 'cooperative'
  | 'exploration'
  | 'team-2v2'
  | 'team-1v3';

export type MinigameControlKind =
  | 'joystick-action'
  | 'joystick-only'
  | 'rhythm-pads'
  | 'card-tap'
  /** No joystick: one action button per player (e.g. timing drop). */
  | 'button-only'
  /** Swipe anywhere on screen (fruit blade). */
  | 'swipe-touch'
  /** Full touch gestures on own station, no joystick (Dubai Q餅 maker). */
  | 'touch-maker'
  /** Split-axis buttons only: one teammate ◀▶, the other ▲▼ (face crane). */
  | 'axis-buttons';

export type MinigameTeamMode = '2v2' | '1v3';

export type MinigameFlowPhase =
  | 'selecting'
  | 'cover-intro'
  | 'countdown'
  | 'handoff'
  | 'playing'
  | 'result';

export type RhythmLane = 'up' | 'left' | 'down' | 'right';

export interface MinigameParticipant {
  playerId: string;
  slotIndex: number;
  name: string;
  colorHex: string;
  controlType: PlayerConfig['controlType'];
  aiDifficulty: PlayerConfig['aiDifficulty'];
  cosmeticIds: PlayerConfig['cosmeticIds'];
  /** 團隊模式才有：0 = 紅隊/王者，1 = 藍隊/挑戰者。undefined = 全員亂鬥。 */
  teamIndex?: 0 | 1;
  /** 1v3 的那個「1」（領先者），場景給實質優勢補償。 */
  isSolo?: boolean;
}

export interface MinigameDefinition {
  id: MinigameId;
  name: string;
  category: MinigameCategory;
  categoryLabel: string;
  minPlayers: number;
  maxPlayers: number;
  durationSeconds: number;
  controlKind: MinigameControlKind;
  shortControlHint: string;
  actionLabel?: string;
  previewTag?: string;
  isCooperative?: boolean;
  /** 專為團隊設計的遊戲才有：固定 2v2 或 1v3，只在 4 人時出現（見 core/teamMode.ts）。 */
  teamMode?: MinigameTeamMode;
  selectionWeight?: number;
  accentHex: string;
  secondaryHex: string;
  badgeText: string;
}

export interface MinigameLiveHudState {
  timeRemainingSec: number;
  scores: Record<string, number>;
  eliminatedIds?: string[];
  activeTurnPlayerId?: string | null;
  comboCount?: number;
  comboByPlayer?: Record<string, number>;
  memoryTargetIconId?: string | null;
  statusTag?: string | null;
  teamScore?: number;
  objectiveLabel?: string | null;
}

export interface MinigameHandoffRequest {
  nextPlayerId: string;
  heatIndex: number;
  totalHeats: number;
}

export interface MinigameScoreEntry {
  playerId: string;
  score: number;
  tieBreaker?: number;
}

export interface MinigameRewardEntry {
  playerId: string;
  score: number;
  rank: number;
  isTied: boolean;
  coinsAwarded: number;
}

export interface MinigameSessionResult {
  minigameId: MinigameId;
  entries: MinigameRewardEntry[];
  winnerIds: string[];
  isCooperative?: boolean;
  teamScore?: number;
  teamMode?: MinigameTeamMode | null;
  /** [紅隊/王者, 藍隊/挑戰者] 隊伍總分。 */
  teamScores?: [number, number];
}

export interface MinigameSelectionContext {
  lastMinigameId?: MinigameId | null;
  recentCategoryHistory?: MinigameCategory[];
  playedMinigameIds?: MinigameId[];
  playerCount?: number;
  humanCount?: number;
  round?: number;
}

export interface MinigameControlInput {
  moveX: number;
  moveY: number;
  actionTriggerCount: number;
}

export interface MinigameSceneCallbacks {
  onHudUpdate: (hud: MinigameLiveHudState) => void;
  onRequestHandoff?: (req: MinigameHandoffRequest) => void;
  onFinish: (scores: MinigameScoreEntry[]) => void;
  /** Card-tap games: local human tapped card index (online guest -> host). */
  onCardTap?: (cardIndex: number) => void;
}

export interface MinigameSceneHandle {
  startPlay: () => void;
  resumeAfterHandoff: () => void;
  setHumanInput: (playerId: string, input: MinigameControlInput) => void;
  triggerRhythmPad?: (playerId: string, lane: RhythmLane) => void;
  /** Card-tap games: apply a remote human's card tap (host side). */
  tapCard?: (cardIndex: number, playerId?: string) => void;
  dispose: () => void;
}

export type MinigameSceneFactory = (options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
  /** Deterministic layout seed (online: same deck/board on every device). */
  seed?: number;
  /** Online: this device's player; card taps only count on their turn. */
  localPlayerId?: string | null;
}) => MinigameSceneHandle;
