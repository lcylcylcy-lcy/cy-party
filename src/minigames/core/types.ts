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
  | 'spin-platform'
  | 'cooking-rush'
  | 'treasure-hunt';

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
  | 'exploration';

export type MinigameControlKind = 'joystick-action' | 'rhythm-pads' | 'card-tap';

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
}

export interface MinigameSceneHandle {
  startPlay: () => void;
  resumeAfterHandoff: () => void;
  setHumanInput: (playerId: string, input: MinigameControlInput) => void;
  triggerRhythmPad?: (playerId: string, lane: RhythmLane) => void;
  dispose: () => void;
}

export type MinigameSceneFactory = (options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}) => MinigameSceneHandle;
