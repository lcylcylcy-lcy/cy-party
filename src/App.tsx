import { useCallback, useEffect, useRef, useState } from 'react';
import { audioManager } from './audio/AudioManager';
import type { MusicSceneKey } from './audio/BGMManager';
import { BoardRegistry } from './board/BoardRegistry';
import type { BranchPreviewOption } from './board/types';
import { GameCore } from './core/GameCore';
import { MatchEngine, type MatchState } from './core/MatchEngine';
import type {
  CharacterAnimationId,
  GameRecordEntry,
  GameSettings,
  ScreenId,
} from './core/types';
import { GameFlowManager } from './flow/GameFlowManager';
import { ItemSystem } from './items/ItemSystem';
import type { PartyGameRules } from './match/MatchData';
import type {
  MinigameControlInput,
  MinigameFlowPhase,
  MinigameHandoffRequest,
  MinigameId,
  MinigameLiveHudState,
  MinigameParticipant,
  MinigameSceneHandle,
  MinigameSessionResult,
  MinigameTeamMode,
  RhythmLane,
} from './minigames/core/types';
import { MinigameManager } from './minigames/manager/MinigameManager';
import {
  MinigameArenaBase,
  type ActorSnapshot,
} from './minigames/scenes/MinigameArenaBase';
import { MinigameSystem } from './minigames/MinigameSystem';
import { MinigameFlowOverlay } from './minigames/results/MinigameFlowOverlay';
import {
  applyTeamAssignment,
  assignTeams,
  rollTeamMode,
} from './minigames/core/teamMode';
import { PartyModeManager } from './party/PartyModeManager';
import { AiController } from './players/AiController';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  createPlayerSlot,
  getColorOption,
  pickNextUnusedColor,
} from './players/PlayerManager';
import type { AiDifficulty, PlayerConfig, PlayerControlType, PlayerCosmetics } from './players/types';
import {
  BoardProgressionService,
  type PlayerProgressionData,
} from './progression/BoardProgressionService';
import { BoardGameScene, type BoardCameraMode } from './scene/BoardGameScene';
import { BoardPreviewScene } from './scene/BoardPreviewScene';
import { SceneManager } from './scene/SceneManager';
import { MatchSaveService, type SavedMatchSummary } from './storage/MatchSaveService';
import { StorageService } from './storage/StorageService';
import {
  BoardEffectsOverlay,
  type CoinBurstEvent,
  type ItemBurstEvent,
  type RankChangeBannerEvent,
  type StarBurstEvent,
  type TileEventBannerEvent,
  type TurnBannerEvent,
} from './ui/BoardEffectsOverlay';
import { BoardHud } from './ui/BoardHud';
import { BoardModals } from './ui/BoardModals';
import { BoardSelectScreen } from './ui/BoardSelectScreen';
import { LogoCrownStarIcon3D } from './ui/GameIcons';
import { MainMenu } from './ui/MainMenu';
import { MenuSubModal } from './ui/MenuSubModal';
import { OrientationHint } from './ui/OrientationHint';
import { type PartySetupStep, PlayerSetupScreen } from './ui/PlayerSetupScreen';
import { WardrobeScreen } from './ui/WardrobeScreen';
import {
  OnlineSession,
  generateRoomCode,
  type OnlineMessage,
} from './online/OnlineSession';
import {
  INPUT_DELAY_MS,
  scheduleInput,
  seedSimRandom,
  setSimRandomActive,
  withSimRandom,
} from './online/Lockstep';
import {
  OnlineLobbyScreen,
  type OnlineLobbyState,
} from './ui/OnlineLobbyScreen';
import {
  OnlineChatDanmaku,
  type ChatDanmakuItem,
} from './ui/OnlineChatDanmaku';
import type { RoomInteractionKind } from './scene/OnlineRoomScene';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneManagerRef = useRef<SceneManager | null>(null);
  const boardSceneRef = useRef<BoardGameScene | null>(null);
  const boardPreviewSceneRef = useRef<BoardPreviewScene | null>(null);
  const gameCoreRef = useRef<GameCore | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => StorageService.loadSettings());
  const [players, setPlayers] = useState<PlayerConfig[]>(() => StorageService.loadPlayers());
  const [records, setRecords] = useState<GameRecordEntry[]>(() => StorageService.loadRecords());
  const [screen, setScreen] = useState<ScreenId>('main-menu');
  const [activeAnimation, setActiveAnimation] = useState<CharacterAnimationId>('idle');
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number>(0);
  const [partyRules, setPartyRules] = useState<PartyGameRules>(() => StorageService.loadPartyRules());
  const partyRulesRef = useRef<PartyGameRules>(partyRules);
  partyRulesRef.current = partyRules;
  const [progression, setProgression] = useState<PlayerProgressionData>(() =>
    BoardProgressionService.loadProgression(records),
  );
  const progressionRef = useRef<PlayerProgressionData>(progression);
  progressionRef.current = progression;
  const [inspectedBoardId, setInspectedBoardId] = useState<string>(() => partyRules.boardId);
  const [partySetupStep, setPartySetupStep] = useState<PartySetupStep>('players');

  const [contextLost, setContextLost] = useState<boolean>(false);

  // Active Board Match state & GameFlowManager
  const [match, setMatch] = useState<MatchState | null>(null);
  const [savedMatchSummary, setSavedMatchSummary] = useState<SavedMatchSummary | null>(() =>
    MatchSaveService.peekSummary(),
  );
  const matchRef = useRef<MatchState | null>(null);
  const flowManagerRef = useRef<GameFlowManager>(new GameFlowManager('MENU'));
  const boardSessionIdRef = useRef<number>(0);
  const timersRef = useRef<number[]>([]);
  const recordSavedForSessionRef = useRef<number>(0);

  const [itemBagOpen, setItemBagOpen] = useState<boolean>(false);
  const diceStoppingRef = useRef<boolean>(false);
  const [stopButtonLocked, setStopButtonLocked] = useState<boolean>(false);
  const [isRitualBusy, setIsRitualBusy] = useState<boolean>(false);
  const isRitualBusyRef = useRef<boolean>(false);
  const podiumInitializedRef = useRef<string | null>(null);
  const [turnOrderStoppingIds, setTurnOrderStoppingIds] = useState<string[]>([]);
  const orderAiTriggeredRef = useRef<Set<string>>(new Set());

  // Visual FX states for Board Gameplay
  const fxIdRef = useRef<number>(0);
  const [turnBanner, setTurnBanner] = useState<TurnBannerEvent | null>(null);
  const [coinBurst, setCoinBurst] = useState<CoinBurstEvent | null>(null);
  const [starBurst, setStarBurst] = useState<StarBurstEvent | null>(null);
  const [itemBurst, setItemBurst] = useState<ItemBurstEvent | null>(null);
  const [rankChangeBanner, setRankChangeBanner] = useState<RankChangeBannerEvent | null>(null);
  const [tileEventBanner, setTileEventBanner] = useState<TileEventBannerEvent | null>(null);

  // Active Minigame Flow state (Round-end or Practice from Menu)
  interface ActiveMinigameSession {
    runKey: number;
    minigameId: MinigameId;
    phase: MinigameFlowPhase;
    practiceMode: boolean;
    participants: MinigameParticipant[];
    rouletteHighlightId: MinigameId;
    countdownValue: number;
    handoffRequest: MinigameHandoffRequest | null;
    result: MinigameSessionResult | null;
  }

  const [minigameSession, setMinigameSession] = useState<ActiveMinigameSession | null>(null);
  const minigameSessionRef = useRef<ActiveMinigameSession | null>(null);
  const minigameHandleRef = useRef<MinigameSceneHandle | null>(null);
  const minigameMountedKeyRef = useRef<number>(0);
  const minigameRunCounterRef = useRef<number>(0);
  const [minigameHudState, setMinigameHudState] = useState<MinigameLiveHudState>({
    timeRemainingSec: 22,
    scores: {},
  });

  // --- Online prototype (host-authoritative, PeerJS) ---
  const [onlineLobby, setOnlineLobby] = useState<OnlineLobbyState | null>(null);
  const [onlineNotice, setOnlineNotice] = useState<string | null>(null);
  const [chatDanmaku, setChatDanmaku] = useState<ChatDanmakuItem[]>([]);
  const chatLaneRef = useRef(0);
  const chatSeenIdsRef = useRef<Set<string>>(new Set());
  const chatLastSentAtRef = useRef(0);
  const chatLastBySlotRef = useRef<Map<number, number>>(new Map());
  const roomInteractSeenRef = useRef<Set<string>>(new Set());
  const roomInteractLastRef = useRef(0);
  const roomInteractLastBySlotRef = useRef<Map<number, number>>(new Map());
  const onlineSessionRef = useRef<OnlineSession | null>(null);
  const onlineRef = useRef<{
    role: 'host' | 'guest';
    roomCode: string;
    mySlot: number;
    started: boolean;
  } | null>(null);
  const onlineHostPlayersRef = useRef<PlayerConfig[]>([]);
  const onlinePeerSlotRef = useRef<Map<string, number>>(new Map());
  const onlineHudSentAtRef = useRef<number>(0);
  const onlineGuestTileRef = useRef<Record<string, string>>({});
  const onlineGuestPhaseRef = useRef<string>('');
  const onlineGuestFxKeyRef = useRef<string>('');
  const onlineGuestDiceKeyRef = useRef<string>('');
  const onlineGuestOrderStopRef = useRef<Set<string>>(new Set());
  const onlineGuestOrderSpinRef = useRef<Set<string>>(new Set());
  const onlineGuestLineupRef = useRef(false);
  const onlineGuestPrevRef = useRef<MatchState | null>(null);
  const onlineLobbyReadyRef = useRef<boolean[]>([true]);
  const onlineMinigameReadyRef = useRef<Set<number>>(new Set());
  const [onlineReadyVersion, setOnlineReadyVersion] = useState(0);
  const onlineDisconnectedRef = useRef<Set<number>>(new Set());
  const onlineTokenSlotRef = useRef<Map<string, number>>(new Map());
  const onlineMatchTimerRef = useRef<number | null>(null);
  const onlineMatchPendingRef = useRef<MatchState | null>(null);
  const onlineJoystickSentRef = useRef<{ at: number; action: number }>({ at: 0, action: -1 });
  const onlineJoystickTimerRef = useRef<number | null>(null);
  const onlineHostRelaySentRef = useRef<{ at: number; action: number }>({ at: 0, action: -1 });
  const onlineHostRelayTimerRef = useRef<number | null>(null);
  /** Latest authoritative HUD from host; guest merges it over local prediction. */
  const onlineHostHudRef = useRef<MinigameLiveHudState | null>(null);
  /** Guest: silence timers that zero a remote player's relayed input. */
  const onlineRemoteInputTimersRef = useRef<Map<string, number>>(new Map());
  /** runKey whose scene already got startPlay() (exactly once per minigame). */
  const minigameStartedKeyRef = useRef<number>(0);
  /** Guest: host position snapshots, rendered ~120ms behind for interpolation. */
  const onlineSnapshotBufferRef = useRef<{ at: number; pos: ActorSnapshot }[]>([]);
  const onlineBoardIdRef = useRef<string>('sunny-candy-island');
  const onlineReadyToggleRef = useRef<((kind: 'intro' | 'result') => boolean) | null>(null);
  const isOnlineGuest = () => onlineRef.current?.role === 'guest';
  const isOnlineHost = () => onlineRef.current?.role === 'host';

  const updateMinigameSession = useCallback(
    (
      updater:
        | ActiveMinigameSession
        | null
        | ((prev: ActiveMinigameSession | null) => ActiveMinigameSession | null),
    ) => {
      const next =
        typeof updater === 'function' ? updater(minigameSessionRef.current) : updater;
      minigameSessionRef.current = next;
      setMinigameSession(next);
      if (onlineRef.current?.role === 'host' && onlineRef.current.started) {
        onlineSessionRef.current?.broadcast({ type: 'minigame-session', session: next });
      }
    },
    [],
  );

  const triggerTurnBanner = useCallback((state: MatchState) => {
    const player = MatchEngine.getCurrentPlayer(state);
    if (!player) return;
    fxIdRef.current += 1;
    const id = fxIdRef.current;
    setTurnBanner({
      id,
      playerName: player.config.name,
      colorHex: player.config.colorHex,
      hatId: player.config.cosmeticIds.hatId,
      slotNumber: state.currentPlayerIndex + 1,
      isAi: player.config.controlType === 'ai',
      round: state.currentRound,
      totalRounds: state.totalRounds,
    });
    window.setTimeout(() => {
      setTurnBanner((prev) => (prev?.id === id ? null : prev));
    }, 1550);
  }, []);

  const triggerCoinBurst = useCallback((delta: number, label = '金幣') => {
    if (delta === 0) return;
    fxIdRef.current += 1;
    const id = fxIdRef.current;
    setCoinBurst({ id, delta, label });
    window.setTimeout(() => {
      setCoinBurst((prev) => (prev?.id === id ? null : prev));
    }, 1300);
  }, []);

  const triggerStarBurst = useCallback((playerName: string, colorHex: string) => {
    fxIdRef.current += 1;
    const id = fxIdRef.current;
    setStarBurst({ id, playerName, colorHex });
    window.setTimeout(() => {
      setStarBurst((prev) => (prev?.id === id ? null : prev));
    }, 1800);
  }, []);

  const triggerItemBurst = useCallback((itemId: string, actionLabel: string) => {
    const def = ItemSystem.getById(itemId);
    if (!def) return;
    fxIdRef.current += 1;
    const id = fxIdRef.current;
    setItemBurst({ id, itemId, actionLabel, itemName: def.name });
    window.setTimeout(() => {
      setItemBurst((prev) => (prev?.id === id ? null : prev));
    }, 1600);
  }, []);

  const triggerRankChangeBanner = useCallback((state: MatchState) => {
    const climber = state.lastRankChanges.find((c) => c.rankChange > 0);
    if (!climber) return;
    fxIdRef.current += 1;
    const id = fxIdRef.current;
    setRankChangeBanner({
      id,
      playerName: climber.playerName,
      colorHex: climber.colorHex,
      previousRank: climber.previousRank,
      newRank: climber.newRank,
    });
    window.setTimeout(() => {
      setRankChangeBanner((prev) => (prev?.id === id ? null : prev));
    }, 2200);
  }, []);

  // Non-choice tile results: scene animation (TileEffectAnimations, via
  // triggerTilePulse) + this floating banner instead of a blocking modal.
  // Returns how long the banner stays up so callers can auto-advance after it.
  const triggerTileEventBanner = useCallback(
    (banner: Omit<TileEventBannerEvent, 'id'>, durationMs: number): number => {
      fxIdRef.current += 1;
      const id = fxIdRef.current;
      setTileEventBanner({ ...banner, id });
      window.setTimeout(() => {
        setTileEventBanner((prev) => (prev?.id === id ? null : prev));
      }, durationMs);
      return durationMs;
    },
    [],
  );

  /** Banner for an event-modal state (event/lucky/chain/party-challenge…). */
  const triggerActiveEventBanner = useCallback(
    (state: MatchState): number => {
      const ev = state.activeEvent;
      if (!ev) return 0;
      const challenge = state.partyChallenge;
      return triggerTileEventBanner(
        {
          title: ev.title,
          subtitle: ev.subtitle,
          description: ev.description,
          tone: ev.tone,
          coinsDelta: ev.coinsDelta,
          receivedItemId: ev.receivedItemId,
          receivedItemName: ev.receivedItemId
            ? ItemSystem.getById(ev.receivedItemId)?.name
            : undefined,
          chainBadge: ev.chainBadge,
          eventId: ev.id,
          rolls: challenge?.rolls.map((r) => {
            const p = state.players.find((pl) => pl.config.id === r.playerId);
            return {
              playerName: p?.config.name ?? '',
              colorHex: p?.config.colorHex ?? '#94a3b8',
              hatId: p?.config.cosmeticIds.hatId,
              slotNumber: (p?.config.slotIndex ?? 0) + 1,
              roll: r.roll,
              bonusCoins: r.bonusCoins,
              isWinner: challenge.winnerIds.includes(r.playerId),
            };
          }),
        },
        // Party-challenge rolls for everyone need a beat longer to read.
        challenge ? 3200 : 2400,
      );
    },
    [triggerTileEventBanner],
  );

  /** Banner for a plain landing notice (coin/minus/item/warp/mechanic…). */
  const triggerNoticeBanner = useCallback(
    (state: MatchState, durationMs = 1800): number => {
      const notice = state.lastNotice;
      if (!notice) return 0;
      return triggerTileEventBanner(
        {
          title: notice.title,
          description: notice.description,
          tone: notice.tone,
        },
        durationMs,
      );
    },
    [triggerTileEventBanner],
  );

  const applyPartyCamera = useCallback(
    (
      boardScene: BoardGameScene | null,
      playerId: string | null,
      stage: 'turn-start' | 'dice' | 'moving' | 'event' | 'overview',
    ) => {
      if (!boardScene) return;
      const modeMap: Record<typeof stage, BoardCameraMode> = {
        'turn-start': 'turn-focus',
        dice: 'dice-closeup',
        moving: 'follow-player',
        event: 'event-focus',
        overview: 'overview',
      };
      const targetMode = modeMap[stage];
      boardScene.setCameraMode(targetMode, targetMode === 'overview' ? null : playerId);
    },
    [],
  );

  const clearScheduledTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const scheduleBoardTimer = useCallback((sessionId: number, fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (boardSessionIdRef.current !== sessionId) return;
      fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  const updateMatch = useCallback((next: MatchState | null) => {
    matchRef.current = next;
    setMatch(next);
    if (next && onlineRef.current?.role === 'host' && onlineRef.current.started) {
      // Coalesce bursts (movement steps etc.) into <=12.5 broadcasts/sec,
      // always sending the latest authoritative state.
      onlineMatchPendingRef.current = next;
      if (onlineMatchTimerRef.current === null) {
        onlineMatchTimerRef.current = window.setTimeout(() => {
          onlineMatchTimerRef.current = null;
          const pending = onlineMatchPendingRef.current;
          onlineMatchPendingRef.current = null;
          if (pending) onlineSessionRef.current?.broadcast({ type: 'match', state: pending });
        }, 80);
      }
    }
  }, []);

  // Autosave match checkpoint (stable phases only; finished clears the save)
  useEffect(() => {
    if (!match || onlineRef.current) return;
    const summary = MatchSaveService.autosave(match);
    if (summary) {
      setSavedMatchSummary(summary);
    } else if (match.phase === 'match-finished') {
      setSavedMatchSummary(null);
    }
  }, [match]);

  const syncBoardSceneVisuals = useCallback((state: MatchState) => {
    const bs = boardSceneRef.current;
    if (!bs) return;
    bs.setRoundTheme(state.currentRound, state.totalRounds);
    const boostedIds = state.activeChains.flatMap((c) => c.affectedTileIds);
    bs.refreshBoardTiles(state.board.tiles, state.blockedTileIds, boostedIds);
    bs.setDynamicMechanicState(state.blockedTileIds, state.currentRound);
    bs.setBananaTraps(state.bananaTraps ?? []);
  }, []);

  // 香蕉皮陷阱標記隨放置/觸發即時同步到棋盤
  useEffect(() => {
    boardSceneRef.current?.setBananaTraps(match?.bananaTraps ?? []);
  }, [match?.bananaTraps]);

  // Sync audio & haptics manager with full settings
  useEffect(() => {
    audioManager.configure(settings);
  }, [settings]);

  // Dynamic per-scene / per-board / per-minigame crossfading BGM lifecycle
  useEffect(() => {
    if (minigameSession) {
      if (minigameSession.phase === 'result') {
        audioManager.setSceneMusic('ceremony');
        return;
      }
      if (
        minigameSession.phase === 'cover-intro' ||
        minigameSession.phase === 'countdown' ||
        minigameSession.phase === 'handoff' ||
        minigameSession.phase === 'playing'
      ) {
        const def = MinigameSystem.getById(minigameSession.minigameId);
        let mgKey: MusicSceneKey = 'minigame-action';
        if (def.category === 'racing') mgKey = 'minigame-racing';
        else if (def.category === 'survival' || def.category === 'brawl') mgKey = 'minigame-survival';
        else if (def.category === 'memory') mgKey = 'minigame-memory';
        else if (def.category === 'cooperative') mgKey = 'minigame-coop';
        audioManager.setSceneMusic(mgKey);
        return;
      }
    }

    if (screen === 'board-game' && match) {
      if (match.phase === 'final-preparation') {
        audioManager.setSceneMusic('ceremony');
      } else if (match.phase === 'match-finished') {
        audioManager.setSceneMusic('champion');
      } else {
        audioManager.setSceneMusic('board', match.board.id);
      }
      return;
    }

    if (screen === 'wardrobe') {
      audioManager.setSceneMusic('wardrobe');
    } else if (screen === 'board-select') {
      audioManager.setSceneMusic('board-select');
    } else if (screen === 'player-setup') {
      audioManager.setSceneMusic('player-setup');
    } else {
      audioManager.setSceneMusic('main-menu');
    }
  }, [screen, match?.board.id, match?.phase, minigameSession?.phase, minigameSession?.minigameId]);

  // Keep GameFlowManager synchronized with active screen / match / minigame phases
  useEffect(() => {
    const derived = GameFlowManager.deriveFlowState({
      screen,
      matchPhase: match?.phase ?? null,
      minigamePhase: minigameSession?.phase ?? null,
    });
    flowManagerRef.current.forceSync(derived, 'state-sync');
  }, [screen, match?.phase, minigameSession?.phase]);

  // Helper to preview a given player's outfit & highlight on PartyStageScene
  const previewPlayerOnStage = useCallback((player: PlayerConfig) => {
    const outfitColor = getColorOption(player.cosmeticIds.outfitColorId ?? player.colorId);
    sceneManagerRef.current?.setHighlightColor(player.colorHex);
    sceneManagerRef.current?.setPlayerOutfit(player.cosmeticIds, outfitColor.hex);
  }, []);

  const is3dMinigameMounted = Boolean(
    minigameSession &&
      (minigameSession.phase === 'countdown' ||
        minigameSession.phase === 'handoff' ||
        minigameSession.phase === 'playing' ||
        minigameSession.phase === 'result'),
  );

  // Manage single active WebGLRenderer: PartyStageScene OR BoardPreviewScene OR BoardGameScene OR Active 3D Minigame
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    if (is3dMinigameMounted && minigameSession) {
      if (boardSceneRef.current) {
        boardSceneRef.current.dispose();
        boardSceneRef.current = null;
      }
      if (boardPreviewSceneRef.current) {
        boardPreviewSceneRef.current.dispose();
        boardPreviewSceneRef.current = null;
      }
      if (sceneManagerRef.current) {
        sceneManagerRef.current.unmount();
        sceneManagerRef.current = null;
      }

      if (minigameMountedKeyRef.current !== minigameSession.runKey) {
        minigameHandleRef.current?.dispose();
        minigameHandleRef.current = null;

        const entry = MinigameManager.getEntry(minigameSession.minigameId);
        if (entry) {
          minigameMountedKeyRef.current = minigameSession.runKey;
          const initialScores: Record<string, number> = {};
          minigameSession.participants.forEach((p) => {
            initialScores[p.playerId] = 0;
          });
          setMinigameHudState({
            timeRemainingSec: entry.definition.durationSeconds,
            scores: initialScores,
          });

          const myOnlineId =
            onlineRef.current && matchRef.current
              ? (matchRef.current.players.find(
                  (pl) => pl.config.slotIndex === onlineRef.current!.mySlot,
                )?.config.id ?? null)
              : null;
          // Scene-local participants: remote humans stay human on every
          // device — the host relays everyone's input (minigame-input), so a
          // guest sees the other players actually move instead of AI fakes.
          // Only disconnected seats on the host are AI-driven.
          const sceneParticipants = onlineRef.current
            ? minigameSession.participants.map((pp) =>
                pp.controlType === 'human' &&
                onlineRef.current!.role === 'host' &&
                onlineDisconnectedRef.current.has(pp.slotIndex)
                  ? { ...pp, controlType: 'ai' as const, aiDifficulty: 'normal' as const }
                  : pp,
              )
            : minigameSession.participants;
          onlineHostHudRef.current = null;
          onlineSnapshotBufferRef.current = [];
          // Lockstep: identical seed on every device (host included) so
          // spawns/AI/effects match; sim RNG only swaps in during scene code.
          if (onlineRef.current) {
            seedSimRandom(minigameSession.runKey * 7919 + 104729);
            setSimRandomActive(true);
          }
          const handle = withSimRandom(() => entry.createScene({
            container,
            participants: sceneParticipants,
            settings,
            seed: minigameSession.runKey * 7919 + 104729,
            localPlayerId: myOnlineId,
            callbacks: {
              onCardTap: (cardIndex) => {
                const sentAt = Date.now();
                if (onlineRef.current?.role === 'guest') {
                  onlineSessionRef.current?.sendToHost({
                    type: 'action', name: 'minigameCardTap', args: [cardIndex, sentAt],
                  });
                } else if (onlineRef.current?.role === 'host' && myOnlineId) {
                  onlineSessionRef.current?.broadcast({
                    type: 'minigame-card', cardIndex, playerId: myOnlineId, sentAt,
                  });
                }
              },
              onHudUpdate: (hud) => {
                if (onlineRef.current?.role === 'guest') {
                  // Lockstep: our local simulation IS the same world as the
                  // host's (same seed/inputs), so show it directly — no
                  // host correction, no score rollback.
                  setMinigameHudState(hud);
                  return;
                }
                setMinigameHudState(hud);
                if (onlineRef.current?.role === 'host') {
                  const now = Date.now();
                  if (now - onlineHudSentAtRef.current > 100) {
                    onlineHudSentAtRef.current = now;
                    onlineSessionRef.current?.broadcast({ type: 'minigame-hud', hud });
                  }
                }
              },
              onRequestHandoff: (req) => {
                audioManager.play('tap');
                updateMinigameSession((prev) =>
                  prev ? { ...prev, phase: 'handoff', handoffRequest: req } : null,
                );
              },
              onFinish: (scores) => {
                if (onlineRef.current?.role === 'guest') return;
                const activeSession = minigameSessionRef.current;
                if (!activeSession) return;
                const result = MinigameManager.computeSessionResult(
                  activeSession.minigameId,
                  scores,
                  matchRef.current?.rules.minigameRewardTier ?? partyRulesRef.current.minigameRewardTier,
                  activeSession.participants,
                );
                audioManager.play('win');
                audioManager.haptic('medium');
                if (activeSession.practiceMode) {
                  const humanWon = activeSession.participants.some(
                    (p) => p.controlType === 'human' && result.winnerIds.includes(p.playerId),
                  );
                  if (humanWon) {
                    const progRes = BoardProgressionService.recordPracticeMinigameWin(
                      activeSession.minigameId,
                      progressionRef.current,
                    );
                    setProgression(progRes.nextProgression);
                  }
                } else if (matchRef.current?.phase === 'minigame-intermission') {
                  const updatedMatch = MatchEngine.applyMinigameSessionResult(
                    matchRef.current,
                    result,
                  );
                  updateMatch(updatedMatch);
                }
                updateMinigameSession((prev) =>
                  prev ? { ...prev, phase: 'result', result } : null,
                );
              },
            },
          }));
          minigameHandleRef.current = handle;
          // Guest may first see the session already in 'playing' (host's
          // countdown finished before our copy arrived): start immediately
          // instead of waiting for a countdown that will never run.
          if (
            minigameSession.phase === 'playing' &&
            minigameStartedKeyRef.current !== minigameSession.runKey
          ) {
            minigameStartedKeyRef.current = minigameSession.runKey;
            handle.startPlay();
          }
        }
      }
      return;
    }

    // Dispose any prior minigame WebGL renderer before restoring active scene
    if (minigameHandleRef.current) {
      minigameHandleRef.current.dispose();
      minigameHandleRef.current = null;
      minigameMountedKeyRef.current = 0;
      setSimRandomActive(false);
    }

    if (screen === 'board-select') {
      if (boardSceneRef.current) {
        boardSceneRef.current.dispose();
        boardSceneRef.current = null;
      }
      if (sceneManagerRef.current) {
        sceneManagerRef.current.unmount();
        sceneManagerRef.current = null;
      }

      const previewBoard = BoardRegistry.getBoard(inspectedBoardId);
      if (!boardPreviewSceneRef.current) {
        boardPreviewSceneRef.current = new BoardPreviewScene({
          container,
          board: previewBoard,
          settings,
        });
      } else {
        boardPreviewSceneRef.current.switchBoard(previewBoard);
      }
      return;
    }

    if (boardPreviewSceneRef.current) {
      boardPreviewSceneRef.current.dispose();
      boardPreviewSceneRef.current = null;
    }

    if (screen !== 'board-game') {
      if (boardSceneRef.current) {
        boardSceneRef.current.dispose();
        boardSceneRef.current = null;
      }

      if (!sceneManagerRef.current) {
        const core = gameCoreRef.current ?? new GameCore(settings);
        gameCoreRef.current = core;
        const manager = new SceneManager();
        sceneManagerRef.current = manager;

        manager.mount(container, settings, {
          onContextLost: () => setContextLost(true),
          onContextRestored: () => setContextLost(false),
        });

        const activePlayer = players[selectedSlotIndex] ?? players[0];
        if (activePlayer) {
          const outfitColor = getColorOption(
            activePlayer.cosmeticIds.outfitColorId ?? activePlayer.colorId,
          );
          manager.setHighlightColor(activePlayer.colorHex);
          manager.setPlayerOutfit(activePlayer.cosmeticIds, outfitColor.hex);
        }
      }
      sceneManagerRef.current.setScreen(screen);
    } else {
      // Entering board-game: cleanly dispose PartyStageScene before creating BoardGameScene
      if (sceneManagerRef.current) {
        sceneManagerRef.current.unmount();
        sceneManagerRef.current = null;
      }

      const activeMatch = matchRef.current;
      if (activeMatch && !boardSceneRef.current) {
        const initialTilePositions: Record<string, string> = {};
        activeMatch.players.forEach((p) => {
          initialTilePositions[p.config.id] = p.currentTileId;
        });

        const boardScene = new BoardGameScene({
          container,
          board: activeMatch.board,
          players: activeMatch.players.map((p) => p.config),
          initialTilePositions,
          initialSettings: settings,
        });
        boardScene.setActiveStarTile(activeMatch.activeStarTileId);
        boardScene.setRoundTheme(activeMatch.currentRound, activeMatch.totalRounds);
        const boostedIds = activeMatch.activeChains.flatMap((c) => c.affectedTileIds);
        boardScene.refreshBoardTiles(
          activeMatch.board.tiles,
          activeMatch.blockedTileIds,
          boostedIds,
        );
        boardScene.setDynamicMechanicState(
          activeMatch.blockedTileIds,
          activeMatch.currentRound,
        );
        boardScene.setBananaTraps(activeMatch.bananaTraps ?? []);
        const firstPlayer = MatchEngine.getCurrentPlayer(activeMatch);
        if (activeMatch.phase === 'turn-order-roll') {
          boardScene.enterTurnOrderLineup(activeMatch.players.map((p) => p.config));
        } else if (
          activeMatch.phase === 'final-preparation' ||
          activeMatch.phase === 'match-finished'
        ) {
          const rankings = MatchEngine.getRankings(activeMatch);
          const rankById = new Map(rankings.map((r) => [r.player.config.id, r.rank]));
          const stage =
            activeMatch.phase === 'match-finished' ? 'crowned' : activeMatch.ceremonyPhase;
          boardScene.enterPodiumCeremony(
            activeMatch.players.map((p) => ({
              playerId: p.config.id,
              stars: p.stars,
              rank: rankById.get(p.config.id) ?? 1,
            })),
            stage,
          );
          podiumInitializedRef.current = activeMatch.matchId;
        } else {
          const overviewAtMount =
            activeMatch.phase === 'party-intro' ||
            activeMatch.phase === 'round-start' ||
            activeMatch.phase === 'round-results';
          applyPartyCamera(
            boardScene,
            firstPlayer?.config.id ?? null,
            overviewAtMount ? 'overview' : 'turn-start',
          );
          if (activeMatch.phase === 'waiting-roll' && firstPlayer?.config.controlType === 'human') {
            boardScene.showReadyDice(
              firstPlayer.config.id,
              firstPlayer.activeEffects.diceMode === 'double' ? 2 : 1,
            );
          }
        }
        boardSceneRef.current = boardScene;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, inspectedBoardId, is3dMinigameMounted, minigameSession?.runKey, match?.matchId]);

  // Minigame Roulette Selection Animation -> Cover Intro
  useEffect(() => {
    if (!minigameSession || minigameSession.phase !== 'selecting') return;
    const catalog = MinigameSystem.getCatalog().filter(
      (g) =>
        minigameSession.participants.length >= g.minPlayers &&
        minigameSession.participants.length <= g.maxPlayers,
    );
    let tick = 0;
    const totalTicks = 9;

    const intervalId = window.setInterval(() => {
      tick += 1;
      audioManager.play('roulette-tick');
      const highlight =
        tick >= totalTicks
          ? minigameSession.minigameId
          : catalog[tick % catalog.length].id;

      updateMinigameSession((prev) =>
        prev && prev.phase === 'selecting'
          ? { ...prev, rouletteHighlightId: highlight }
          : prev,
      );

      if (tick >= totalTicks) {
        window.clearInterval(intervalId);
        window.setTimeout(() => {
          audioManager.play('roulette-win');
          audioManager.haptic('light');
          updateMinigameSession((prev) =>
            prev && prev.phase === 'selecting'
              ? { ...prev, phase: 'cover-intro', rouletteHighlightId: prev.minigameId }
              : prev,
          );
        }, 380);
      }
    }, 130);

    return () => window.clearInterval(intervalId);
  }, [minigameSession?.phase, minigameSession?.runKey, updateMinigameSession]);

  // Minigame 3-2-1-GO Countdown -> startPlay()
  useEffect(() => {
    if (!minigameSession || minigameSession.phase !== 'countdown') return;
    audioManager.play('countdown');
    let currentCount = 3;

    const timer = window.setInterval(() => {
      currentCount -= 1;
      if (currentCount > 0) {
        audioManager.play('countdown');
        updateMinigameSession((prev) =>
          prev && prev.phase === 'countdown'
            ? { ...prev, countdownValue: currentCount }
            : prev,
        );
      } else if (currentCount === 0) {
        audioManager.play('mg-start');
        audioManager.haptic('medium');
        updateMinigameSession((prev) =>
          prev && prev.phase === 'countdown' ? { ...prev, countdownValue: 0 } : prev,
        );
      } else {
        window.clearInterval(timer);
        updateMinigameSession((prev) =>
          prev && prev.phase === 'countdown' ? { ...prev, phase: 'playing' } : prev,
        );
        // Local prediction: start at our own GO, don't wait for the host's
        // 'playing' broadcast to come back through the broker.
        if (minigameStartedKeyRef.current !== minigameSession.runKey) {
          minigameStartedKeyRef.current = minigameSession.runKey;
          minigameHandleRef.current?.startPlay();
        }
      }
    }, 640);

    return () => window.clearInterval(timer);
  }, [minigameSession?.phase, minigameSession?.runKey, updateMinigameSession]);

  // Authoritative phase correction: if the host's 'playing' arrives before
  // our local countdown ends (broker race), the countdown interval above is
  // cleaned up — this guarantees startPlay() still fires exactly once.
  // (Previously that race left the guest scene frozen for the whole game.)
  useEffect(() => {
    if (!minigameSession || minigameSession.phase !== 'playing') return;
    if (minigameStartedKeyRef.current === minigameSession.runKey) return;
    if (!minigameHandleRef.current) return;
    minigameStartedKeyRef.current = minigameSession.runKey;
    minigameHandleRef.current.startPlay();
  }, [minigameSession?.phase, minigameSession?.runKey]);

  // Online minigame position sync: host broadcasts actor snapshots at 10Hz;
  // guests render remote players ~120ms behind, interpolating between the
  // two bracketing snapshots so 10Hz updates look smooth. Own player is
  // pure local prediction (never corrected), scores stay host-authoritative.
  useEffect(() => {
    if (!minigameSession || minigameSession.phase !== 'playing') return;
    const online = onlineRef.current;
    if (!online) return;
    if (online.role === 'host') {
      const timer = window.setInterval(() => {
        const arena = MinigameArenaBase.active;
        if (arena) {
          onlineSessionRef.current?.broadcast({
            type: 'minigame-pos',
            pos: arena.snapshotActors(),
          });
        }
      }, 100);
      return () => window.clearInterval(timer);
    }
    const timer = window.setInterval(() => {
      const arena = MinigameArenaBase.active;
      const buffer = onlineSnapshotBufferRef.current;
      if (!arena || buffer.length === 0) return;
      const renderAt = Date.now() - 120;
      while (buffer.length > 2 && buffer[1].at <= renderAt) buffer.shift();
      const [a, b] = buffer;
      let target: ActorSnapshot = a.pos;
      if (b && b.at > a.at && renderAt > a.at) {
        const t = Math.min(1, (renderAt - a.at) / (b.at - a.at));
        target = {};
        for (const pid of Object.keys(b.pos)) {
          const pa = a.pos[pid] ?? b.pos[pid];
          const pb = b.pos[pid];
          target[pid] = [
            pa[0] + (pb[0] - pa[0]) * t,
            pa[1] + (pb[1] - pa[1]) * t,
            pa[2] + (pb[2] - pa[2]) * t,
            pb[3],
          ];
        }
      }
      const myId = matchRef.current?.players.find(
        (pl) => pl.config.slotIndex === online.mySlot,
      )?.config.id;
      // Lockstep: local sim is authoritative on this device too — applying
      // host snapshots caused the rollback guests felt. Only rescue a
      // truly diverged actor (>4 units away) to avoid a broken game.
      const diverged = arena.actors.some((a) => {
        const t = target[a.participant.playerId];
        if (!t || a.participant.playerId === myId) return false;
        const dx = a.group.position.x - t[0];
        const dz = a.group.position.z - t[2];
        return dx * dx + dz * dz > 16;
      });
      if (diverged) arena.applyRemoteSnapshot(target, myId ?? null, 1);
    }, 33);
    return () => window.clearInterval(timer);
  }, [minigameSession?.phase, minigameSession?.runKey]);

  // Sync 3D Multi-Character Lobby state & raycast selection whenever in player-setup
  useEffect(() => {
    const manager = sceneManagerRef.current;
    if (!manager) return;

    if (screen === 'player-setup') {
      manager.setLobbyPlayers(players, selectedSlotIndex);
      manager.setOnSelectLobbyPlayer((slotIdx) => {
        audioManager.play('tap');
        setSelectedSlotIndex(slotIdx);
      });
    } else {
      manager.setOnSelectLobbyPlayer(null);
    }
  }, [screen, players, selectedSlotIndex]);

  // Sync 3D online room: seated players with synced cosmetics/nameplates.
  useEffect(() => {
    const manager = sceneManagerRef.current;
    if (!manager || screen !== 'online') return;
    const roomPlayers =
      onlineLobby && onlineLobby.players.length > 0
        ? onlineLobby.players
        : players[0]
          ? [{ ...players[0], slotIndex: 0 }]
          : [];
    manager.setOnlineRoomPlayers(roomPlayers, onlineLobby?.readySlots ?? [true]);
  }, [screen, onlineLobby, players]);

  // Cleanup everything on App unmount
  useEffect(() => {
    return () => {
      clearScheduledTimers();
      audioManager.stopBoardMusic();
      minigameHandleRef.current?.dispose();
      minigameHandleRef.current = null;
      boardSceneRef.current?.dispose();
      boardSceneRef.current = null;
      boardPreviewSceneRef.current?.dispose();
      boardPreviewSceneRef.current = null;
      sceneManagerRef.current?.unmount();
      sceneManagerRef.current = null;
    };
  }, [clearScheduledTimers]);

  // Enter & update Ground-Up 3D Podium Ceremony + save record/progression once when match finishes
  useEffect(() => {
    if (!match || screen !== 'board-game') return;
    const bs = boardSceneRef.current;
    const rankings = MatchEngine.getRankings(match);
    const rankById = new Map(rankings.map((r) => [r.player.config.id, r.rank]));
    const columnPlayers = match.players.map((p) => ({
      playerId: p.config.id,
      stars: p.stars,
      rank: rankById.get(p.config.id) ?? 1,
    }));

    if (match.phase === 'final-preparation' && bs) {
      if (podiumInitializedRef.current !== match.matchId) {
        podiumInitializedRef.current = match.matchId;
        bs.enterPodiumCeremony(columnPlayers, match.ceremonyPhase);
        audioManager.play('award-announce');
      } else {
        const awardedIds =
          match.ceremonyPhase === 'award-reveal' && match.revealedAwardIndex >= 0
            ? match.ceremonyAwards[match.revealedAwardIndex]?.winnerIds ?? []
            : [];
        bs.updateCeremonyElevations(columnPlayers, match.ceremonyPhase, awardedIds);
      }
      return;
    }

    if (match.phase === 'match-finished') {
      if (bs) {
        if (podiumInitializedRef.current !== match.matchId) {
          podiumInitializedRef.current = match.matchId;
          bs.enterPodiumCeremony(columnPlayers, 'crowned');
        } else {
          bs.updateCeremonyElevations(columnPlayers, 'crowned', []);
        }
      }
      if (recordSavedForSessionRef.current !== boardSessionIdRef.current) {
        recordSavedForSessionRef.current = boardSessionIdRef.current;
        const entry = MatchEngine.buildRecordEntry(match);
        setRecords((prev) => {
          const next = [entry, ...prev].slice(0, 20);
          StorageService.saveRecords(next);
          return next;
        });
        const progRes = BoardProgressionService.recordMatchCompleted(
          match,
          progressionRef.current,
        );
        setProgression(progRes.nextProgression);
        audioManager.play('champion-reveal');
        audioManager.haptic('heavy');
      }
    }
  }, [match, screen, is3dMinigameMounted]);

  const handlePreviewBranchOption = useCallback((preview: BranchPreviewOption | null) => {
    const boardScene = boardSceneRef.current;
    const latest = matchRef.current;
    if (!boardScene || !latest || latest.phase !== 'choosing-branch') return;

    if (!preview) {
      boardScene.setPreviewPath([], []);
      return;
    }
    const endingIds = preview.possibleEndings.map((e) => e.id);
    boardScene.setPreviewPath(preview.pathTileIds, endingIds);
    const currentPlayer = MatchEngine.getCurrentPlayer(latest);
    boardScene.focusBranchRoute([currentPlayer.currentTileId, ...preview.pathTileIds]);
  }, []);

  // Advance step-by-step board movement recursively
  const runMovementStep = useCallback(
    (sessionId: number, currentMatch: MatchState) => {
      if (boardSessionIdRef.current !== sessionId) return;
      const boardScene = boardSceneRef.current;
      if (!boardScene) return;

      const currentPlayer = MatchEngine.getCurrentPlayer(currentMatch);
      const plan = MatchEngine.getNextStepPlan(currentMatch);

      if (plan.action === 'choose-branch' && plan.branchOptions) {
        boardScene.setBranchIndicators(plan.branchOptions.map((b) => b.id));
        const branchState = MatchEngine.enterBranchChoice(currentMatch, plan.branchOptions);
        updateMatch(branchState);

        // Focus 3D preview on first branch path immediately
        const firstPreview = branchState.branchPreviews[0];
        if (firstPreview) {
          boardScene.setPreviewPath(
            firstPreview.pathTileIds,
            firstPreview.possibleEndings.map((e) => e.id),
          );
          boardScene.focusBranchRoute([currentPlayer.currentTileId, ...firstPreview.pathTileIds]);
        }

        if (currentPlayer.config.controlType === 'ai') {
          scheduleBoardTimer(
            sessionId,
            () => {
              const latest = matchRef.current;
              if (!latest || latest.phase !== 'choosing-branch') return;
              const chosenId = AiController.chooseBranch(
                MatchEngine.buildAiContext(latest, MatchEngine.getCurrentPlayer(latest)),
                plan.branchOptions!.map((o) => o.id),
              );
              boardScene.setBranchIndicators([]);
              boardScene.setPreviewPath([], []);
              audioManager.play('tap');
              executeSingleHop(sessionId, latest, chosenId);
            },
            650,
          );
        }
        return;
      }

      if (plan.action === 'step' && plan.nextTileId) {
        executeSingleHop(sessionId, currentMatch, plan.nextTileId);
        return;
      }

      // Landed cleanly -> resolve tile effects
      finishLandingResolution(sessionId, currentMatch);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scheduleBoardTimer, updateMatch],
  );

  const executeSingleHop = useCallback(
    (sessionId: number, currentMatch: MatchState, targetTileId: string) => {
      if (boardSessionIdRef.current !== sessionId) return;
      const boardScene = boardSceneRef.current;
      if (!boardScene) return;

      const player = MatchEngine.getCurrentPlayer(currentMatch);
      const playerId = player.config.id;

      applyPartyCamera(boardScene, playerId, 'moving');
      audioManager.play('jump');

      boardScene.stepPlayerToTile(playerId, targetTileId, () => {
        if (boardSessionIdRef.current !== sessionId) return;
        const prevCoins = player.coins;
        const afterArrival = MatchEngine.applySingleStepArrival(currentMatch, targetTileId);
        updateMatch(afterArrival);

        const nextPlayer = MatchEngine.getCurrentPlayer(afterArrival);
        const coinDiff = nextPlayer.coins - prevCoins;
        if (coinDiff > 0) {
          audioManager.play('coin');
          triggerCoinBurst(coinDiff, '起點補給');
        }

        if (targetTileId === afterArrival.board.startTileId) {
          audioManager.play('color');
          boardScene.triggerTilePulse(targetTileId, '#FF2E54');
        }

        if (afterArrival.phase === 'star-shop-prompt') {
          audioManager.play('celebrate');
          boardScene.triggerTilePulse(targetTileId, '#FFD21F');
          applyPartyCamera(boardScene, playerId, 'event');

          if (player.config.controlType === 'ai') {
            scheduleBoardTimer(
              sessionId,
              () => {
                const latest = matchRef.current;
                if (!latest || latest.phase !== 'star-shop-prompt') return;
                const shouldBuy = AiController.shouldBuyStar(
                  MatchEngine.buildAiContext(latest, MatchEngine.getCurrentPlayer(latest)),
                );
                handleStarDecisionInternal(sessionId, latest, shouldBuy);
              },
              700,
            );
          }
          return;
        }

        scheduleBoardTimer(
          sessionId,
          () => runMovementStep(sessionId, afterArrival),
          90,
        );
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [applyPartyCamera, runMovementStep, scheduleBoardTimer, triggerCoinBurst, updateMatch],
  );

  const startRoundMinigameFlow = useCallback(
    (
      minigameId: MinigameId,
      playerConfigs: PlayerConfig[],
      teamMode: MinigameTeamMode | null = null,
      teams: Record<string, 0 | 1> | null = null,
    ) => {
      minigameRunCounterRef.current += 1;
      const participants = applyTeamAssignment(
        MinigameManager.buildParticipants(playerConfigs),
        teamMode,
        teams,
      );
      updateMinigameSession({
        runKey: minigameRunCounterRef.current,
        minigameId,
        phase: 'selecting',
        practiceMode: false,
        participants,
        rouletteHighlightId: MinigameSystem.getCatalog()[0].id,
        countdownValue: 3,
        handoffRequest: null,
        result: null,
      });
    },
    [updateMinigameSession],
  );

  const launchPracticeMinigame = useCallback(
    (minigameId: MinigameId) => {
      minigameRunCounterRef.current += 1;
      const practiceDef = MinigameSystem.getById(minigameId);
      // 試玩自動補 AI 到該遊戲需要的最少人數（2v2/1v3 專屬團隊遊戲要 4 人）：
      // 真人照原座位，缺的人用 AI 補滿，按試玩一定進介紹畫面，不再靜默沒反應。
      const requiredPlayers = Math.min(
        practiceDef.maxPlayers,
        Math.max(practiceDef.minPlayers, practiceDef.teamMode ? 4 : 0),
      );
      const practiceConfigs = [...players];
      while (practiceConfigs.length < requiredPlayers) {
        const slotIndex = practiceConfigs.length;
        practiceConfigs.push(
          createPlayerSlot(
            slotIndex,
            `AI 玩家 ${slotIndex + 1}`,
            pickNextUnusedColor(practiceConfigs),
            'ai',
            'normal',
          ),
        );
      }
      const baseParticipants = MinigameManager.buildParticipants(practiceConfigs);
      // 專屬團隊遊戲（2v2/1v3）分隊依座位（1+4 vs 2+3 / P1 當王者）。
      const practiceTeamMode = rollTeamMode(
        MinigameSystem.getById(minigameId),
        baseParticipants.length,
      );
      const participants = applyTeamAssignment(
        baseParticipants,
        practiceTeamMode,
        practiceTeamMode
          ? assignTeams(practiceTeamMode, baseParticipants.map((p) => p.playerId))
          : null,
      );
      updateMinigameSession({
        runKey: minigameRunCounterRef.current,
        minigameId,
        phase: 'cover-intro',
        practiceMode: true,
        participants,
        rouletteHighlightId: minigameId,
        countdownValue: 3,
        handoffRequest: null,
        result: null,
      });
    },
    [players, updateMinigameSession],
  );

  const concludeTurnAfterDelay = useCallback(
    (sessionId: number, stateAfterTile: MatchState, delayMs = 1150) => {
      const boardScene = boardSceneRef.current;
      const player = MatchEngine.getCurrentPlayer(stateAfterTile);
      scheduleBoardTimer(
        sessionId,
        () => {
          boardScene?.setPlayerAnimation(player.config.id, 'idle');
          const nextTurnState = MatchEngine.endPlayerTurn(stateAfterTile);
          updateMatch(nextTurnState);
          if (nextTurnState.phase === 'minigame-intermission') {
            audioManager.play('celebrate');
            applyPartyCamera(boardScene, null, 'overview');
            const targetId = nextTurnState.pendingMinigameId ?? 'coin-rush';
            scheduleBoardTimer(
              sessionId,
              () => {
                startRoundMinigameFlow(
                  targetId,
                  nextTurnState.players.map((p) => p.config),
                  nextTurnState.pendingMinigameTeamMode,
                  nextTurnState.pendingMinigameTeams,
                );
              },
              750,
            );
          } else {
            triggerTurnBanner(nextTurnState);
            const nextP = MatchEngine.getCurrentPlayer(nextTurnState);
            applyPartyCamera(boardScene, nextP.config.id, 'turn-start');
          }
        },
        delayMs,
      );
    },
    [applyPartyCamera, scheduleBoardTimer, startRoundMinigameFlow, triggerTurnBanner, updateMatch],
  );

  const finishLandingResolution = useCallback(
    (sessionId: number, currentMatch: MatchState) => {
      if (boardSessionIdRef.current !== sessionId) return;
      const boardScene = boardSceneRef.current;
      const player = MatchEngine.getCurrentPlayer(currentMatch);
      const prevCoins = player.coins;
      const {
        nextState,
        warpedToTileId,
        receivedItemId,
        extraStepsToMove,
        sfxHint,
        animationHint,
        boardTilesChanged,
      } = MatchEngine.resolveLandingTile(currentMatch);
      updateMatch(nextState);

      if (boardTilesChanged) {
        syncBoardSceneVisuals(nextState);
      }

      if (sfxHint) {
        audioManager.play(sfxHint);
      }

      const updatedPlayer = MatchEngine.getCurrentPlayer(nextState);
      const coinDiff = updatedPlayer.coins - prevCoins;
      if (coinDiff !== 0) {
        if (coinDiff > 0) {
          audioManager.play('coin');
          boardScene?.emitEffect('coin-gain', player.config.id);
        } else {
          audioManager.play('coin-loss');
          boardScene?.emitEffect('coin-loss', player.config.id);
        }
        triggerCoinBurst(coinDiff, '金幣');
      }
      if (receivedItemId) {
        audioManager.play('item');
        boardScene?.emitEffect('item-use', player.config.id);
        triggerItemBurst(receivedItemId, '獲得道具');
      }

      boardScene?.triggerTilePulse(
        player.currentTileId,
        nextState.activeEvent?.isMajor ? '#FFD21F' : player.config.colorHex,
      );
      if (nextState.activeEvent?.isMajor) {
        boardScene?.emitEffect('event-trigger', player.config.id);
        boardScene?.triggerCameraShake(0.32, 0.28);
      }

      if (animationHint === 'celebrate') {
        audioManager.play('celebrate');
        boardScene?.playActorOneShot(player.config.id, 'celebrate');
      } else if (animationHint === 'fall') {
        audioManager.play('fall');
        boardScene?.playActorOneShot(player.config.id, 'fall');
        boardScene?.triggerCameraShake(0.28, 0.26);
      }

      if (nextState.lastRankChanges.length > 0) {
        triggerRankChangeBanner(nextState);
      }

      if (warpedToTileId && boardScene) {
        // Teleport ritual is the animation; banner carries destination/result.
        if (nextState.activeEvent) triggerActiveEventBanner(nextState);
        else triggerNoticeBanner(nextState, 2200);
        setIsRitualBusy(true);
        isRitualBusyRef.current = true;
        audioManager.play('portal');
        boardScene.playTeleportRitual(
          player.config.id,
          warpedToTileId,
          () => {
            audioManager.play('color');
          },
          () => {
            if (boardSessionIdRef.current !== sessionId) return;
            setIsRitualBusy(false);
            isRitualBusyRef.current = false;
            concludeTurnAfterDelay(sessionId, nextState, 520);
          },
        );
        return;
      }
      if (warpedToTileId) {
        audioManager.play('portal');
      }

      if (extraStepsToMove && extraStepsToMove > 0 && nextState.phase === 'moving') {
        triggerNoticeBanner(nextState, 1600);
        scheduleBoardTimer(
          sessionId,
          () => {
            boardScene?.setPlayerAnimation(player.config.id, 'idle');
            runMovementStep(sessionId, nextState);
          },
          450,
        );
        return;
      }

      if (nextState.phase === 'item-shop') {
        applyPartyCamera(boardScene ?? null, player.config.id, 'event');
        if (player.config.controlType === 'ai') {
          scheduleBoardTimer(
            sessionId,
            () => {
              const latest = matchRef.current;
              if (!latest || latest.phase !== 'item-shop') return;
              const buyItemId = AiController.chooseShopPurchase(
                MatchEngine.buildAiContext(latest, MatchEngine.getCurrentPlayer(latest)),
              );
              const afterShop = buyItemId
                ? MatchEngine.buyItemInShop(latest, buyItemId)
                : MatchEngine.skipItemShop(latest);
              if (buyItemId) {
                audioManager.play('shop');
                triggerItemBurst(buyItemId, '購得道具');
              }
              updateMatch(afterShop);
              if (buyItemId) {
                triggerNoticeBanner(afterShop, 2000);
              } else {
                triggerTileEventBanner(
                  {
                    title: '糖果商店',
                    description: `${player.config.name} 沒有購買道具，繼續前進。`,
                    tone: 'info',
                  },
                  1500,
                );
              }
              concludeTurnAfterDelay(sessionId, afterShop, 850);
            },
            700,
          );
        }
        return;
      }

      if (nextState.phase === 'thief-shop') {
        applyPartyCamera(boardScene ?? null, player.config.id, 'event');
        triggerNoticeBanner(nextState, 1800);
        if (player.config.controlType === 'ai') {
          scheduleBoardTimer(
            sessionId,
            () => {
              const latest = matchRef.current;
              if (!latest || latest.phase !== 'thief-shop') return;
              const choice = AiController.chooseThiefAction(
                MatchEngine.buildAiContext(latest, MatchEngine.getCurrentPlayer(latest)),
              );
              applyThiefShopResult(sessionId, latest, choice.action, choice.targetPlayerId);
            },
            1100,
          );
        }
        return;
      }

      if (nextState.phase === 'event-modal') {
        applyPartyCamera(boardScene ?? null, player.config.id, 'event');
        if (nextState.pendingInteractiveEvent) {
          // Real player choice (swap / gift-or-tease / factory valve):
          // humans keep the choice modal; AI picks, then the result is a banner.
          if (player.config.controlType === 'ai') {
            scheduleBoardTimer(
              sessionId,
              () => {
                const latest = matchRef.current;
                if (!latest || latest.phase !== 'event-modal' || !latest.pendingInteractiveEvent) return;
                const aiChoice = AiController.chooseInteractiveEventOption(
                  MatchEngine.buildAiContext(
                    latest,
                    MatchEngine.getCurrentPlayer(latest),
                  ),
                  latest.pendingInteractiveEvent.options,
                );
                const prevC = MatchEngine.getCurrentPlayer(latest).coins;
                const choiceRes = MatchEngine.resolveInteractiveEventChoice(
                  latest,
                  aiChoice.id,
                );
                const workingState = choiceRes.nextState;
                updateMatch(workingState);
                const newC = MatchEngine.getCurrentPlayer(workingState).coins;
                if (newC !== prevC) {
                  if (newC > prevC) audioManager.play('coin');
                  triggerCoinBurst(newC - prevC, '互動事件');
                }
                if (choiceRes.animationHint === 'celebrate' || choiceRes.animationHint === 'fall') {
                  boardScene?.playActorOneShot(player.config.id, choiceRes.animationHint);
                }
                const bannerMs = triggerActiveEventBanner(workingState) || 2000;
                scheduleBoardTimer(
                  sessionId,
                  () => {
                    const currentLatest = matchRef.current;
                    if (!currentLatest || currentLatest.phase !== 'event-modal') return;
                    const afterEvent = MatchEngine.finishEventModal(currentLatest);
                    updateMatch(afterEvent);
                    concludeTurnAfterDelay(sessionId, afterEvent, 350);
                  },
                  bannerMs,
                );
              },
              1050,
            );
          }
          return;
        }

        // No choice to make (event / lucky / chain / party-challenge result):
        // tile scene animation + result banner, then auto-advance. Same for AI.
        const bannerMs = triggerActiveEventBanner(nextState) || 2000;
        scheduleBoardTimer(
          sessionId,
          () => {
            const latest = matchRef.current;
            if (!latest || latest.phase !== 'event-modal' || latest.pendingInteractiveEvent) return;
            const afterEvent = MatchEngine.finishEventModal(latest);
            updateMatch(afterEvent);
            concludeTurnAfterDelay(sessionId, afterEvent, 350);
          },
          bannerMs,
        );
        return;
      }

      if (nextState.phase === 'star-shop-prompt') {
        applyPartyCamera(boardScene ?? null, player.config.id, 'event');
        if (player.config.controlType === 'ai') {
          scheduleBoardTimer(
            sessionId,
            () => {
              const latest = matchRef.current;
              if (!latest || latest.phase !== 'star-shop-prompt') return;
              const shouldBuy = AiController.shouldBuyStar(
                MatchEngine.buildAiContext(latest, MatchEngine.getCurrentPlayer(latest)),
              );
              handleStarDecisionInternal(sessionId, latest, shouldBuy);
            },
            700,
          );
        }
        return;
      }

      if (nextState.phase === 'battle-duel' && nextState.battleDuel) {
        // Not a choice: the duel ceremony is the show. Intro banner (VS + pot),
        // twin-dice ceremony, result banner, then auto-advance for everyone.
        const duelInfo = nextState.battleDuel;
        boardScene?.startBattleDuelCeremony(duelInfo.challengerId, duelInfo.opponentId);
        triggerTileEventBanner(
          {
            title: '對戰格：骰子決鬥！',
            subtitle: `${player.config.name} VS ${duelInfo.opponentName}`,
            description: nextState.lastNotice?.description ?? '',
            tone: 'info',
          },
          1700,
        );
        scheduleBoardTimer(
          sessionId,
          () => {
            const latest = matchRef.current;
            if (!latest || latest.phase !== 'battle-duel' || latest.battleDuel?.resolved) return;
            const resolved = MatchEngine.resolveBattleDuel(latest);
            const duelRes = resolved.battleDuel;
            if (!duelRes) return;
            audioManager.play('dice-spin');
            const finishDuel = () => {
              if (boardSessionIdRef.current !== sessionId) return;
              audioManager.play('dice-stop');
              audioManager.play(
                duelRes.winnerId === duelRes.challengerId ? 'coin' : 'confirm',
              );
              updateMatch(resolved);
              triggerNoticeBanner(resolved, 2200);
              if (resolved.lastRankChanges.length > 0) {
                triggerRankChangeBanner(resolved);
              }
              scheduleBoardTimer(
                sessionId,
                () => {
                  boardScene?.endBattleDuelCeremony(true);
                  const afterModal = MatchEngine.finishBattleDuelModal(resolved);
                  updateMatch(afterModal);
                  concludeTurnAfterDelay(sessionId, afterModal, 350);
                },
                1500,
              );
            };
            if (boardScene) {
              boardScene.rollBattleDuelCeremony(
                duelRes.challengerRoll,
                duelRes.opponentRoll,
                duelRes.winnerId,
                finishDuel,
              );
            } else {
              scheduleBoardTimer(sessionId, finishDuel, 850);
            }
          },
          1150,
        );
        return;
      }

      triggerNoticeBanner(nextState, 1900);
      concludeTurnAfterDelay(sessionId, nextState, 1150);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [applyPartyCamera, concludeTurnAfterDelay, scheduleBoardTimer, triggerCoinBurst, triggerItemBurst, updateMatch],
  );

  const handleStarDecisionInternal = useCallback(
    (sessionId: number, currentMatch: MatchState, buyStar: boolean) => {
      if (boardSessionIdRef.current !== sessionId) return;
      const boardScene = boardSceneRef.current;
      const player = MatchEngine.getCurrentPlayer(currentMatch);
      const { nextState, boughtStar, relocatedToTileId } =
        MatchEngine.resolveStarShopDecision(currentMatch, buyStar);

      if (boughtStar) {
        audioManager.playEventStinger('star');
        audioManager.haptic('heavy');
        boardScene?.setActiveStarTile(relocatedToTileId);
        boardScene?.triggerTilePulse(relocatedToTileId, '#FFD21F');
        boardScene?.triggerStarCelebration(player.config.id);
        triggerStarBurst(player.config.name, player.config.colorHex);
      } else {
        audioManager.play('tap');
      }

      updateMatch(nextState);
      triggerNoticeBanner(nextState, boughtStar ? 2400 : 1800);
      if (nextState.lastRankChanges.length > 0) {
        triggerRankChangeBanner(nextState);
      }

      if (nextState.phase === 'moving') {
        scheduleBoardTimer(
          sessionId,
          () => {
            boardScene?.setPlayerAnimation(player.config.id, 'idle');
            runMovementStep(sessionId, nextState);
          },
          boughtStar ? 1050 : 300,
        );
      } else {
        scheduleBoardTimer(
          sessionId,
          () => {
            boardScene?.setPlayerAnimation(player.config.id, 'idle');
            finishLandingResolution(sessionId, nextState);
          },
          boughtStar ? 1050 : 300,
        );
      }
    },
    [finishLandingResolution, runMovementStep, scheduleBoardTimer, triggerStarBurst, updateMatch],
  );

  // AI dice roll (automated uniform 1..10)
  const triggerAiDiceRoll = useCallback(
    (sessionId: number, currentMatch: MatchState) => {
      if (boardSessionIdRef.current !== sessionId) return;
      const boardScene = boardSceneRef.current;
      if (!boardScene) return;

      const rollingState = MatchEngine.startDiceRoll(currentMatch);
      if (rollingState === currentMatch) return;

      setItemBagOpen(false);
      updateMatch(rollingState);
      const player = MatchEngine.getCurrentPlayer(rollingState);
      audioManager.play('confirm');
      applyPartyCamera(boardScene, player.config.id, 'dice');

      boardScene.rollDiceForPlayer(player.config.id, rollingState.diceValues, () => {
        if (boardSessionIdRef.current !== sessionId) return;
        const movingState = MatchEngine.finishDiceAnimation(rollingState, false);
        updateMatch(movingState);

        scheduleBoardTimer(
          sessionId,
          () => {
            boardScene.hideDice();
            applyPartyCamera(boardScene, player.config.id, 'moving');
            runMovementStep(sessionId, movingState);
          },
          420,
        );
      });
    },
    [applyPartyCamera, runMovementStep, scheduleBoardTimer, updateMatch],
  );

  // Opening Turn-Order Lineup Dice Roll automation for AI slots (same spin -> stop motion)
  useEffect(() => {
    if (
      screen !== 'board-game' ||
      !match ||
      match.phase !== 'turn-order-roll' ||
      onlineRef.current?.role === 'guest'
    ) {
      orderAiTriggeredRef.current.clear();
      return;
    }

    const sessionId = boardSessionIdRef.current;
    match.players.forEach((p, idx) => {
      if (p.config.controlType !== 'ai') return;
      if (typeof match.turnOrderRolls[p.config.id] === 'number') return;
      if (orderAiTriggeredRef.current.has(p.config.id)) return;
      orderAiTriggeredRef.current.add(p.config.id);

      const playerId = p.config.id;
      const startDelay = 520 + idx * 420;
      scheduleBoardTimer(
        sessionId,
        () => {
          const latest = matchRef.current;
          if (!latest || latest.phase !== 'turn-order-roll') return;
          if (typeof latest.turnOrderRolls[playerId] === 'number') return;

          const spinningState = MatchEngine.startTurnOrderSpinForPlayer(latest, playerId);
          updateMatch(spinningState);
          audioManager.play('tap');
          boardSceneRef.current?.startTurnOrderSpin(playerId);

          scheduleBoardTimer(
            sessionId,
            () => {
              const latestStop = matchRef.current;
              if (!latestStop || latestStop.phase !== 'turn-order-roll') return;
              if (typeof latestStop.turnOrderRolls[playerId] === 'number') return;

              setTurnOrderStoppingIds((prev) =>
                prev.includes(playerId) ? prev : [...prev, playerId],
              );
              const res = MatchEngine.stopTurnOrderDieForPlayer(latestStop, playerId);
              audioManager.play('confirm');
              updateMatch(res.nextState);
              const bs = boardSceneRef.current;
              if (bs && res.rolledValue > 0) {
                bs.stopTurnOrderRoll(playerId, res.rolledValue, () => {
                  setTurnOrderStoppingIds((prev) => prev.filter((id) => id !== playerId));
                  audioManager.play('color');
                });
              } else {
                setTurnOrderStoppingIds((prev) => prev.filter((id) => id !== playerId));
              }
            },
            760,
          );
        },
        startDelay,
      );
    });
  }, [screen, match?.phase, match?.matchId, scheduleBoardTimer, updateMatch]);

  // Show ready 3D D10 whenever human turn is waiting to roll
  useEffect(() => {
    if (screen !== 'board-game' || !match) return;
    if (onlineRef.current?.role === 'guest') return;
    const boardScene = boardSceneRef.current;
    if (!boardScene) return;
    const cp = MatchEngine.getCurrentPlayer(match);
    if (match.phase === 'waiting-roll' && cp.config.controlType === 'human') {
      diceStoppingRef.current = false;
      setStopButtonLocked(false);
      boardScene.showReadyDice(cp.config.id, cp.activeEffects.diceMode === 'double' ? 2 : 1);
    }
  }, [
    screen,
    match?.phase,
    match?.currentPlayerIndex,
    match?.currentRound,
    match?.players,
  ]);

  // Automatic AI turn trigger whenever phase enters 'waiting-roll' for an AI player
  useEffect(() => {
    if (screen !== 'board-game' || !match || match.phase !== 'waiting-roll') return;
    if (onlineRef.current?.role === 'guest') return;
    const currentPlayer = MatchEngine.getCurrentPlayer(match);
    if (currentPlayer.config.controlType !== 'ai') return;

    const sessionId = boardSessionIdRef.current;
    scheduleBoardTimer(
      sessionId,
      () => {
        const latest = matchRef.current;
        if (!latest || latest.phase !== 'waiting-roll') return;
        const aiPlayer = MatchEngine.getCurrentPlayer(latest);
        if (aiPlayer.config.controlType !== 'ai') return;

        const aiCtx = MatchEngine.buildAiContext(latest, aiPlayer);
        const itemToUse = AiController.chooseItemBeforeRoll(aiCtx);

        if (itemToUse) {
          const prevCoins = aiPlayer.coins;
          const { nextState, teleportedToTileId, swappedWithPlayerId } =
            MatchEngine.useItemBeforeRoll(
              latest,
              itemToUse,
              undefined,
              itemToUse === 'precision-dice'
                ? (AiController.choosePrecisionSteps(aiCtx) ?? 3)
                : undefined,
            );
          audioManager.play('item');
          boardSceneRef.current?.playItemUsageRitual(aiPlayer.config.id, itemToUse);
          triggerItemBurst(itemToUse, '使用道具');
          updateMatch(nextState);
          const afterPlayer = MatchEngine.getCurrentPlayer(nextState);
          if (afterPlayer.coins > prevCoins) {
            audioManager.play('coin');
            boardSceneRef.current?.emitEffect('coin-gain', aiPlayer.config.id);
            triggerCoinBurst(afterPlayer.coins - prevCoins, '金幣紅利');
          }
          if (swappedWithPlayerId && boardSceneRef.current) {
            audioManager.play('portal');
            triggerNoticeBanner(nextState, 2400);
            boardSceneRef.current.playPositionSwapRitual(
              aiPlayer.config.id,
              swappedWithPlayerId,
              () => {
                const afterItem = matchRef.current;
                if (afterItem && afterItem.phase === 'waiting-roll') {
                  triggerAiDiceRoll(sessionId, afterItem);
                }
              },
            );
          } else if (teleportedToTileId && boardSceneRef.current) {
            audioManager.play('portal');
            boardSceneRef.current.playTeleportRitual(
              aiPlayer.config.id,
              teleportedToTileId,
              () => audioManager.play('color'),
              () => {
                const afterItem = matchRef.current;
                if (afterItem && afterItem.phase === 'waiting-roll') {
                  triggerAiDiceRoll(sessionId, afterItem);
                }
              },
            );
          } else {
            scheduleBoardTimer(sessionId, () => {
              const afterItem = matchRef.current;
              if (afterItem && afterItem.phase === 'waiting-roll') {
                triggerAiDiceRoll(sessionId, afterItem);
              }
            }, 1150);
          }
        } else {
          triggerAiDiceRoll(sessionId, latest);
        }
      },
      750,
    );
  }, [
    screen,
    match?.phase,
    match?.currentPlayerIndex,
    match?.currentRound,
    scheduleBoardTimer,
    triggerAiDiceRoll,
    triggerCoinBurst,
    triggerItemBurst,
    updateMatch,
  ]);

  // Navigation & Setup handlers
  const handleNavigate = (nextScreen: ScreenId) => {
    if (nextScreen === 'main-menu') {
      audioManager.play('back');
    } else {
      audioManager.play('tap');
    }
    setScreen(nextScreen);
    gameCoreRef.current?.setScreen(nextScreen);
    sceneManagerRef.current?.setScreen(nextScreen);

    if (nextScreen === 'board-select') {
      const candidate = partyRulesRef.current.boardId;
      setInspectedBoardId(
        BoardProgressionService.isBoardUnlocked(candidate, progressionRef.current)
          ? candidate
          : 'sunny-candy-island',
      );
    } else if (nextScreen === 'player-setup') {
      setPartySetupStep('players');
      const safeSlot = Math.min(selectedSlotIndex, Math.max(0, players.length - 1));
      setSelectedSlotIndex(safeSlot);
      setActiveAnimation('wave');
      sceneManagerRef.current?.setAnimation('wave');
    } else if (nextScreen === 'wardrobe' || nextScreen === 'main-menu') {
      const targetPlayer = players[selectedSlotIndex] ?? players[0];
      if (targetPlayer) {
        previewPlayerOnStage(targetPlayer);
      }
    }
  };

  const handleSelectAnimation = (animId: CharacterAnimationId) => {
    setActiveAnimation(animId);
    gameCoreRef.current?.setAnimation(animId);
    sceneManagerRef.current?.setAnimation(animId);

    if (animId === 'jump') audioManager.play('jump');
    else if (animId === 'celebrate') audioManager.play('celebrate');
    else if (animId === 'fall') audioManager.play('fall');
    else audioManager.play('tap');
  };

  const handleSelectSlot = (slotIdx: number) => {
    setSelectedSlotIndex(slotIdx);
    const player = players[slotIdx];
    if (player) {
      previewPlayerOnStage(player);
    }
  };

  const updatePlayersAndSave = (nextPlayers: PlayerConfig[]) => {
    const normalized = nextPlayers.map((p, idx) => ({ ...p, slotIndex: idx }));
    setPlayers(normalized);
    if (!onlineRef.current) StorageService.savePlayers(normalized);
    return normalized;
  };

  // Multi-player lobby mutations
  const handleAddPlayer = () => {
    if (players.length >= MAX_PLAYERS) return;
    const nextColor = pickNextUnusedColor(players);
    const newIdx = players.length;
    const newSlot = createPlayerSlot(
      newIdx,
      `玩家 ${newIdx + 1}`,
      nextColor,
      'ai',
      'normal',
    );
    updatePlayersAndSave([...players, newSlot]);
    setSelectedSlotIndex(newIdx);
    previewPlayerOnStage(newSlot);
    audioManager.play('confirm');
  };

  const handleRemovePlayer = (index: number) => {
    if (players.length <= MIN_PLAYERS) return;
    const next = players.filter((_, i) => i !== index);
    const saved = updatePlayersAndSave(next);
    const nextSlot = Math.min(selectedSlotIndex, Math.max(0, saved.length - 1));
    setSelectedSlotIndex(nextSlot);
    if (saved[nextSlot]) {
      previewPlayerOnStage(saved[nextSlot]);
    }
    audioManager.play('back');
  };

  const handleUpdatePlayerName = (index: number, name: string) => {
    const next = players.map((p, i) => (i === index ? { ...p, name } : p));
    updatePlayersAndSave(next);
  };

  const handleUpdatePlayerControl = (index: number, control: PlayerControlType) => {
    const next = players.map((p, i) => (i === index ? { ...p, controlType: control } : p));
    updatePlayersAndSave(next);
  };

  const handleUpdatePlayerDifficulty = (index: number, difficulty: AiDifficulty) => {
    const next = players.map((p, i) => (i === index ? { ...p, aiDifficulty: difficulty } : p));
    updatePlayersAndSave(next);
  };

  const handleUpdatePlayerColor = (index: number, colorId: string) => {
    const opt = getColorOption(colorId);
    const next = players.map((p, i) =>
      i === index
        ? {
            ...p,
            colorId: opt.id,
            colorHex: opt.hex,
            cosmeticIds: { ...p.cosmeticIds, outfitColorId: opt.id },
          }
        : p,
    );
    const saved = updatePlayersAndSave(next);
    if (saved[index]) {
      previewPlayerOnStage(saved[index]);
    }
    audioManager.play('color');
  };

  const handleUpdatePartyRules = (partial: Partial<PartyGameRules>) => {
    const next = PartyModeManager.normalizeRules({ ...partyRules, ...partial });
    setPartyRules(next);
    StorageService.savePartyRules(next);
  };

  const handleOpenWardrobeForPlayer = (index: number) => {
    setSelectedSlotIndex(index);
    const p = players[index];
    if (p) {
      previewPlayerOnStage(p);
    }
    setScreen('wardrobe');
    sceneManagerRef.current?.setScreen('wardrobe');
    gameCoreRef.current?.setScreen('wardrobe');
  };

  // Wardrobe callbacks
  const handlePreviewWardrobeOutfit = useCallback(
    (cosmetics: PlayerCosmetics, accentHex: string) => {
      sceneManagerRef.current?.setPlayerOutfit(cosmetics, accentHex);
      sceneManagerRef.current?.setHighlightColor(accentHex);
    },
    [],
  );

  const handleSavePlayerCosmetics = (slotIndex: number, cosmetics: PlayerCosmetics) => {
    const next = players.map((p, i) =>
      i === slotIndex ? { ...p, cosmeticIds: { ...cosmetics } } : p,
    );
    updatePlayersAndSave(next);
  };

  const startNewBoardMatch = (
    validatedPlayers: PlayerConfig[],
    overrideRules?: Partial<PartyGameRules>,
  ) => {
    if (!flowManagerRef.current.acquireLock('start-new-match')) return;
    clearScheduledTimers();
    boardSessionIdRef.current += 1;
    recordSavedForSessionRef.current = 0;

    minigameHandleRef.current?.dispose();
    minigameHandleRef.current = null;
    minigameMountedKeyRef.current = 0;
    updateMinigameSession(null);

    const rawRules = PartyModeManager.normalizeRules({
      ...partyRules,
      ...overrideRules,
    });
    const safeBoardId =
      onlineRef.current?.role === 'host' ||
      BoardProgressionService.isBoardUnlocked(rawRules.boardId, progressionRef.current)
      ? rawRules.boardId
      : 'sunny-candy-island';
    const activeRules =
      safeBoardId === rawRules.boardId
        ? rawRules
        : PartyModeManager.normalizeRules({ ...rawRules, boardId: safeBoardId });
    const finalized = PartyModeManager.validatePlayers(
      validatedPlayers.map((p, idx) => ({
        ...p,
        name: p.name.trim() || `玩家 ${idx + 1}`,
        slotIndex: idx,
      })),
    );
    updatePlayersAndSave(finalized);

    const newMatch = MatchEngine.createInitialState(finalized, activeRules, activeRules.boardId);
    flowManagerRef.current.startMatchSession(newMatch.matchId);
    flowManagerRef.current.forceSync('INTRO', 'new-match');
    updateMatch(newMatch);

    podiumInitializedRef.current = null;
    setIsRitualBusy(false);
    isRitualBusyRef.current = false;
    setItemBagOpen(false);
    setTurnBanner(null);
    setCoinBurst(null);
    setStarBurst(null);
    setItemBurst(null);
    setRankChangeBanner(null);
    setTileEventBanner(null);
    diceStoppingRef.current = false;
    setStopButtonLocked(false);
    setTurnOrderStoppingIds([]);
    orderAiTriggeredRef.current.clear();
    audioManager.play('celebrate');
    setScreen('board-game');
    flowManagerRef.current.releaseLock('start-new-match');
  };

  const handleContinueSavedMatch = () => {
    const loaded = MatchSaveService.load();
    if (!loaded) {
      setSavedMatchSummary(null);
      return;
    }
    const restored = loaded.state;
    clearScheduledTimers();
    boardSessionIdRef.current += 1;
    const sessionId = boardSessionIdRef.current;
    recordSavedForSessionRef.current = 0;

    minigameHandleRef.current?.dispose();
    minigameHandleRef.current = null;
    minigameMountedKeyRef.current = 0;
    updateMinigameSession(null);
    boardSceneRef.current?.dispose();
    boardSceneRef.current = null;

    // Restore lobby roster/rules to the saved match (slot order, not turn order)
    const roster = restored.players
      .map((p) => p.config)
      .sort((a, b) => a.slotIndex - b.slotIndex);
    setPlayers(roster);
    StorageService.savePlayers(roster);
    setPartyRules(restored.rules);
    StorageService.savePartyRules(restored.rules);
    setInspectedBoardId(restored.board.id);

    flowManagerRef.current.startMatchSession(restored.matchId);
    updateMatch(restored);

    podiumInitializedRef.current = null;
    setIsRitualBusy(false);
    isRitualBusyRef.current = false;
    setItemBagOpen(false);
    setTurnBanner(null);
    setCoinBurst(null);
    setStarBurst(null);
    setItemBurst(null);
    setRankChangeBanner(null);
    setTileEventBanner(null);
    diceStoppingRef.current = false;
    setStopButtonLocked(false);
    setTurnOrderStoppingIds([]);
    orderAiTriggeredRef.current.clear();
    audioManager.play('celebrate');
    setScreen('board-game');

    // Saved right before the round minigame: relaunch its flow (rewards not yet granted)
    if (restored.phase === 'minigame-intermission' && !restored.minigameSessionResult) {
      const targetId = restored.pendingMinigameId ?? 'coin-rush';
      scheduleBoardTimer(
        sessionId,
        () => {
          const latest = matchRef.current;
          if (!latest || latest.phase !== 'minigame-intermission') return;
          startRoundMinigameFlow(
            targetId,
            latest.players.map((p) => p.config),
            latest.pendingMinigameTeamMode,
            latest.pendingMinigameTeams,
          );
        },
        650,
      );
    }
  };

  const handleDeleteSavedMatch = () => {
    MatchSaveService.clear();
    setSavedMatchSummary(null);
  };

  const handleExitBoard = () => {
    clearScheduledTimers();
    boardSessionIdRef.current += 1;
    podiumInitializedRef.current = null;
    setIsRitualBusy(false);
    isRitualBusyRef.current = false;
    minigameHandleRef.current?.dispose();
    minigameHandleRef.current = null;
    minigameMountedKeyRef.current = 0;
    updateMinigameSession(null);
    boardSceneRef.current?.dispose();
    boardSceneRef.current = null;
    updateMatch(null);
    flowManagerRef.current.resetToMenu();
    setItemBagOpen(false);
    setTurnBanner(null);
    setCoinBurst(null);
    setStarBurst(null);
    setItemBurst(null);
    setRankChangeBanner(null);
    setTileEventBanner(null);
    audioManager.play('back');
    setScreen('main-menu');
  };

  const handleUpdateSettings = (partial: Partial<GameSettings>) => {
    const next = { ...settings, ...partial };
    setSettings(next);
    StorageService.saveSettings(next);
    gameCoreRef.current?.updateSettings(next);
    sceneManagerRef.current?.updateSettings(next);
    boardSceneRef.current?.updateSettings(next);
    boardPreviewSceneRef.current?.updateSettings(next);
    audioManager.configure(next);
    audioManager.play('tap');
  };

  const handleClearRecords = () => {
    setRecords([]);
    StorageService.saveRecords([]);
    audioManager.play('back');
  };

  // Human Board Interaction Handlers
  const handleHumanStartDiceSpin = useCallback(() => {
    if (isRitualBusyRef.current) return;
    const current = matchRef.current;
    const boardScene = boardSceneRef.current;
    if (!current || !boardScene || current.phase !== 'waiting-roll') return;
    const player = MatchEngine.getCurrentPlayer(current);
    if (player.config.controlType !== 'human') return;

    diceStoppingRef.current = false;
    setStopButtonLocked(false);
    setItemBagOpen(false);
    const spinningState = MatchEngine.startInteractiveDiceSpin(current);
    updateMatch(spinningState);
    audioManager.play('dice-spin');

    applyPartyCamera(boardScene, player.config.id, 'dice');
    boardScene.startInteractiveDiceSpin();
  }, [applyPartyCamera, updateMatch]);

  const handleHumanStopDiceRoll = useCallback(() => {
    if (diceStoppingRef.current) return;
    const current = matchRef.current;
    const boardScene = boardSceneRef.current;
    if (!current || !boardScene || current.phase !== 'dice-spinning') return;
    const player = MatchEngine.getCurrentPlayer(current);
    if (player.config.controlType !== 'human') return;

    diceStoppingRef.current = true;
    setStopButtonLocked(true);
    const sessionId = boardSessionIdRef.current;

    const rollingState = MatchEngine.stopInteractiveDiceRoll(current);
    if (rollingState === current) {
      diceStoppingRef.current = false;
      setStopButtonLocked(false);
      return;
    }
    updateMatch(rollingState);
    audioManager.play('confirm');

    boardScene.stopInteractiveDiceRoll(rollingState.diceValues, () => {
      if (boardSessionIdRef.current !== sessionId) return;
      const latest = matchRef.current;
      if (!latest || latest.phase !== 'rolling-dice') return;
      const resultState = MatchEngine.finishDiceAnimation(latest, true);
      updateMatch(resultState);
      audioManager.play('dice-stop');
      audioManager.haptic('light');
    });
  }, [updateMatch]);

  const handleHumanConfirmDiceResult = useCallback(() => {
    const current = matchRef.current;
    const boardScene = boardSceneRef.current;
    if (!current || !boardScene || current.phase !== 'dice-result') return;
    const player = MatchEngine.getCurrentPlayer(current);
    if (player.config.controlType !== 'human') return;

    const movingState = MatchEngine.confirmDiceResult(current);
    updateMatch(movingState);
    audioManager.play('tap');
    boardScene.hideDice();
    applyPartyCamera(boardScene, player.config.id, 'moving');
    runMovementStep(boardSessionIdRef.current, movingState);
  }, [applyPartyCamera, runMovementStep, updateMatch]);

  const handleHumanUseItem = (itemId: string, targetPlayerId?: string, precisionSteps?: number) => {
    if (isRitualBusyRef.current) return;
    const current = matchRef.current;
    if (!current || current.phase !== 'waiting-roll') return;
    const sessionId = boardSessionIdRef.current;
    const player = MatchEngine.getCurrentPlayer(current);
    const prevCoins = player.coins;
    const { nextState, teleportedToTileId, swappedWithPlayerId } =
      MatchEngine.useItemBeforeRoll(current, itemId, targetPlayerId, precisionSteps);
    audioManager.play('item');
    audioManager.haptic('light');
    const bs = boardSceneRef.current;
    bs?.playItemUsageRitual(player.config.id, itemId);
    triggerItemBurst(itemId, '使用道具');
    updateMatch(nextState);
    setItemBagOpen(false);

    const updated = MatchEngine.getCurrentPlayer(nextState);
    if (updated.coins > prevCoins) {
      audioManager.play('coin');
      bs?.emitEffect('coin-gain', player.config.id);
      triggerCoinBurst(updated.coins - prevCoins, '金幣紅利');
    }
    if (swappedWithPlayerId && bs) {
      setIsRitualBusy(true);
      isRitualBusyRef.current = true;
      audioManager.play('portal');
      triggerNoticeBanner(nextState, 2400);
      bs.playPositionSwapRitual(player.config.id, swappedWithPlayerId, () => {
        if (boardSessionIdRef.current !== sessionId) return;
        setIsRitualBusy(false);
        isRitualBusyRef.current = false;
        bs.showReadyDice(
          player.config.id,
          updated.activeEffects.diceMode === 'double' ? 2 : 1,
        );
        applyPartyCamera(bs, player.config.id, 'turn-start');
      });
    } else if (teleportedToTileId && bs) {
      setIsRitualBusy(true);
      isRitualBusyRef.current = true;
      audioManager.play('portal');
      bs.playTeleportRitual(
        player.config.id,
        teleportedToTileId,
        () => audioManager.play('color'),
        () => {
          if (boardSessionIdRef.current !== sessionId) return;
          setIsRitualBusy(false);
          isRitualBusyRef.current = false;
          bs.showReadyDice(
            player.config.id,
            updated.activeEffects.diceMode === 'double' ? 2 : 1,
          );
          applyPartyCamera(bs, player.config.id, 'turn-start');
        },
      );
    } else if (bs) {
      bs.showReadyDice(player.config.id, updated.activeEffects.diceMode === 'double' ? 2 : 1);
    }
  };

  const handleHumanChooseBranch = (tileId: string) => {
    const current = matchRef.current;
    if (!current || current.phase !== 'choosing-branch') return;
    boardSceneRef.current?.setBranchIndicators([]);
    boardSceneRef.current?.setPreviewPath([], []);
    audioManager.play('tap');
    executeSingleHop(boardSessionIdRef.current, current, tileId);
  };

  const handleHumanBuyShopItem = (itemId: string) => {
    const current = matchRef.current;
    if (!current || current.phase !== 'item-shop') return;
    const player = MatchEngine.getCurrentPlayer(current);
    const afterShop = MatchEngine.buyItemInShop(current, itemId);
    if (afterShop === current) return;
    audioManager.play('shop');
    boardSceneRef.current?.playActorOneShot(player.config.id, 'shop');
    boardSceneRef.current?.emitEffect('sparkle', player.config.id);
    triggerItemBurst(itemId, '購得道具');
    triggerNoticeBanner(afterShop, 2000);
    updateMatch(afterShop);
    concludeTurnAfterDelay(boardSessionIdRef.current, afterShop, 850);
  };

  const handleHumanSkipShop = () => {
    const current = matchRef.current;
    if (!current || current.phase !== 'item-shop') return;
    const afterShop = MatchEngine.skipItemShop(current);
    audioManager.play('tap');
    updateMatch(afterShop);
    concludeTurnAfterDelay(boardSessionIdRef.current, afterShop, 250);
  };

  const applyThiefShopResult = (
    sessionId: number,
    current: MatchState,
    action: 'coins' | 'star' | 'leave',
    targetPlayerId?: string,
  ) => {
    const player = MatchEngine.getCurrentPlayer(current);
    const res = MatchEngine.resolveThiefShop(current, action, targetPlayerId);
    if (res.nextState === current) return;
    const bs = boardSceneRef.current;
    if (res.victimId && (res.stoleStar || (res.stolenCoins ?? 0) > 0)) {
      audioManager.play(res.stoleStar ? 'star' : 'coin');
      audioManager.haptic('medium');
      bs?.playActorOneShot(player.config.id, 'celebrate');
      bs?.emitEffect(res.stoleStar ? 'sparkle' : 'coin-gain', player.config.id);
      // The victim reacts where they stand.
      bs?.playActorOneShot(res.victimId, 'fall');
      bs?.emitEffect('coin-loss', res.victimId);
      bs?.triggerCameraShake(0.3, 0.26);
      if (res.stolenCoins) triggerCoinBurst(res.stolenCoins, '偷到金幣');
    } else {
      audioManager.play('tap');
    }
    triggerNoticeBanner(res.nextState, 2600);
    if (res.nextState.lastRankChanges.length > 0) {
      triggerRankChangeBanner(res.nextState);
    }
    updateMatch(res.nextState);
    concludeTurnAfterDelay(sessionId, res.nextState, 1100);
  };

  const handleHumanResolveThiefShop = (
    action: 'coins' | 'star' | 'leave',
    targetPlayerId?: string,
  ) => {
    const current = matchRef.current;
    if (!current || current.phase !== 'thief-shop') return;
    applyThiefShopResult(boardSessionIdRef.current, current, action, targetPlayerId);
  };

  const handleStartOrderRoll = () => {
    if (!flowManagerRef.current.acquireLock('start-order-roll')) return;
    try {
      const current = matchRef.current;
      if (!current || current.phase !== 'party-intro') return;
      const next = MatchEngine.beginOrderRoll(current);
      flowManagerRef.current.transition('ORDER_ROLL', { reason: 'begin-order-roll' });
      setTurnOrderStoppingIds([]);
      orderAiTriggeredRef.current.clear();
      audioManager.play('confirm');
      updateMatch(next);
      boardSceneRef.current?.enterTurnOrderLineup(next.players.map((p) => p.config));
    } finally {
      flowManagerRef.current.releaseLock('start-order-roll');
    }
  };

  const handleHumanStartTurnOrderSpin = (playerId: string) => {
    const current = matchRef.current;
    if (!current || current.phase !== 'turn-order-roll') return;
    const target = current.players.find((p) => p.config.id === playerId);
    if (!target || target.config.controlType !== 'human') return;
    if (typeof current.turnOrderRolls[playerId] === 'number') return;

    const next = MatchEngine.startTurnOrderSpinForPlayer(current, playerId);
    if (next === current) return;
    updateMatch(next);
    audioManager.play('tap');
    boardSceneRef.current?.startTurnOrderSpin(playerId);
  };

  const handleHumanStopTurnOrderRoll = (playerId: string) => {
    const current = matchRef.current;
    if (!current || current.phase !== 'turn-order-roll') return;
    const target = current.players.find((p) => p.config.id === playerId);
    if (!target || target.config.controlType !== 'human') return;
    if (!current.turnOrderSpinningIds.includes(playerId)) return;

    const sessionId = boardSessionIdRef.current;
    setTurnOrderStoppingIds((prev) => (prev.includes(playerId) ? prev : [...prev, playerId]));
    const res = MatchEngine.stopTurnOrderDieForPlayer(current, playerId);
    audioManager.play('confirm');
    updateMatch(res.nextState);
    const bs = boardSceneRef.current;
    if (bs && res.rolledValue > 0) {
      bs.stopTurnOrderRoll(playerId, res.rolledValue, () => {
        if (boardSessionIdRef.current !== sessionId) return;
        setTurnOrderStoppingIds((prev) => prev.filter((id) => id !== playerId));
        audioManager.play('color');
      });
    } else {
      setTurnOrderStoppingIds((prev) => prev.filter((id) => id !== playerId));
    }
  };

  const handleConfirmTurnOrder = () => {
    if (!flowManagerRef.current.acquireLock('confirm-turn-order')) return;
    try {
      const current = matchRef.current;
      if (!current || current.phase !== 'turn-order-roll') return;
      const next = MatchEngine.finalizeTurnOrder(current);
      boardSceneRef.current?.exitTurnOrderLineup();
      flowManagerRef.current.transition('ROUND_START', { reason: 'order-confirmed' });
      audioManager.play('celebrate');
      updateMatch(next);
      applyPartyCamera(boardSceneRef.current, null, 'overview');
    } finally {
      flowManagerRef.current.releaseLock('confirm-turn-order');
    }
  };

  const handleStartRoundTurns = () => {
    if (!flowManagerRef.current.acquireLock('start-round-turns')) return;
    try {
      const current = matchRef.current;
      if (!current || current.phase !== 'round-start') return;
      const next = MatchEngine.beginRoundTurns(current);
      flowManagerRef.current.transition('PLAYER_TURN', {
        currentRound: next.currentRound,
        totalRounds: next.totalRounds,
        reason: 'begin-round-turns',
      });
      audioManager.play('confirm');
      updateMatch(next);
      const firstPlayer = MatchEngine.getCurrentPlayer(next);
      applyPartyCamera(boardSceneRef.current, firstPlayer.config.id, 'turn-start');
      scheduleBoardTimer(boardSessionIdRef.current, () => triggerTurnBanner(next), 220);
    } finally {
      flowManagerRef.current.releaseLock('start-round-turns');
    }
  };

  const handleHumanChooseInteractiveEvent = (choiceId: string) => {
    const current = matchRef.current;
    if (!current || current.phase !== 'event-modal' || !current.pendingInteractiveEvent) return;
    const player = MatchEngine.getCurrentPlayer(current);
    const prevCoins = player.coins;
    const { nextState, animationHint } = MatchEngine.resolveInteractiveEventChoice(current, choiceId);
    updateMatch(nextState);
    if (nextState.lastRankChanges.length > 0) {
      triggerRankChangeBanner(nextState);
    }
    const updatedCoins = MatchEngine.getCurrentPlayer(nextState).coins;
    const diff = updatedCoins - prevCoins;
    if (diff !== 0) {
      if (diff > 0) audioManager.play('coin');
      triggerCoinBurst(diff, '互動事件');
    } else {
      audioManager.play('confirm');
    }
    if (animationHint === 'celebrate' || animationHint === 'fall') {
      boardSceneRef.current?.playActorOneShot(player.config.id, animationHint);
    }
    const sessionId = boardSessionIdRef.current;
    const bannerMs = triggerActiveEventBanner(nextState) || 2000;
    scheduleBoardTimer(
      sessionId,
      () => {
        const latest = matchRef.current;
        if (!latest || latest.phase !== 'event-modal' || latest.pendingInteractiveEvent) return;
        const afterEvent = MatchEngine.finishEventModal(latest);
        updateMatch(afterEvent);
        concludeTurnAfterDelay(sessionId, afterEvent, 350);
      },
      bannerMs,
    );
  };

  const handleContinueMinigame = () => {
    if (onlineRef.current && onlineReadyToggleRef.current?.('result')) return;
    if (!flowManagerRef.current.acquireLock('continue-minigame')) return;
    try {
      updateMinigameSession(null);
      const current = matchRef.current;
      if (!current || current.phase !== 'minigame-intermission') return;
      const next = MatchEngine.completeMinigameToRoundResults(current);
      flowManagerRef.current.forceSync('ROUND_RESULTS', 'minigame-complete');
      audioManager.play('confirm');
      updateMatch(next);
      syncBoardSceneVisuals(next);
      if (next.lastRankChanges.length > 0) {
        triggerRankChangeBanner(next);
      }
      scheduleBoardTimer(
        boardSessionIdRef.current,
        () => applyPartyCamera(boardSceneRef.current, null, 'overview'),
        180,
      );
    } finally {
      flowManagerRef.current.releaseLock('continue-minigame');
    }
  };

  const handleAdvanceRoundResults = () => {
    if (!flowManagerRef.current.acquireLock('advance-round')) return;
    try {
      const current = matchRef.current;
      if (!current || current.phase !== 'round-results') return;
      const next = MatchEngine.advanceFromRoundResults(current);
      const targetFlow =
        next.phase === 'final-preparation' ? 'FINAL_PREPARATION' : 'ROUND_START';
      flowManagerRef.current.transition(targetFlow, {
        currentRound: current.currentRound,
        totalRounds: current.totalRounds,
        reason: 'advance-from-round-results',
      });
      audioManager.play(next.phase === 'final-preparation' ? 'celebrate' : 'confirm');
      updateMatch(next);
      syncBoardSceneVisuals(next);
      if (next.phase !== 'final-preparation') {
        applyPartyCamera(boardSceneRef.current, null, 'overview');
      }
    } finally {
      flowManagerRef.current.releaseLock('advance-round');
    }
  };

  const handleAdvanceCeremonyStep = () => {
    const current = matchRef.current;
    if (!current || current.phase !== 'final-preparation') return;
    const { nextState, newlyAwarded } = MatchEngine.advanceCeremonyStep(current);
    if (nextState === current) return;
    if (nextState.ceremonyPhase === 'crowned') {
      audioManager.play('champion-reveal');
      audioManager.haptic('heavy');
    } else if (newlyAwarded) {
      audioManager.playEventStinger('star');
      audioManager.haptic('medium');
    } else {
      audioManager.play('award-announce');
    }
    updateMatch(nextState);
  };

  const handleFinalizeMatch = () => {
    if (!flowManagerRef.current.acquireLock('finalize-match')) return;
    try {
      const current = matchRef.current;
      if (
        !current ||
        (current.phase !== 'final-preparation' && current.phase !== 'round-results')
      ) {
        return;
      }
      const next = MatchEngine.finalizeMatchResults(current);
      flowManagerRef.current.transition('FINAL_RESULTS', {
        finalAwardsEnabled: next.rules.finalAwardsEnabled,
        reason: 'finalize-match-results',
      });
      updateMatch(next);
    } finally {
      flowManagerRef.current.releaseLock('finalize-match');
    }
  };

  const handleStartMinigameFromIntro = () => {
    if (onlineRef.current && onlineReadyToggleRef.current?.('intro')) return;
    audioManager.play('confirm');
    updateMinigameSession((prev) =>
      prev ? { ...prev, phase: 'countdown', countdownValue: 3 } : null,
    );
  };

  const handleConfirmMinigameHandoff = () => {
    audioManager.play('confirm');
    updateMinigameSession((prev) =>
      prev ? { ...prev, phase: 'playing', handoffRequest: null } : null,
    );
    minigameHandleRef.current?.resumeAfterHandoff();
  };

  const handleMinigameJoystick = useCallback(
    (playerId: string, input: MinigameControlInput) => {
      minigameHandleRef.current?.setHumanInput(playerId, input);
    },
    [],
  );

  const handleMinigameRhythmPad = useCallback((playerId: string, lane: RhythmLane) => {
    minigameHandleRef.current?.triggerRhythmPad?.(playerId, lane);
  }, []);

  const handleReplayPracticeMinigame = () => {
    const active = minigameSessionRef.current;
    if (!active) return;
    minigameHandleRef.current?.dispose();
    minigameHandleRef.current = null;
    minigameMountedKeyRef.current = 0;
    minigameRunCounterRef.current += 1;
    updateMinigameSession({
      ...active,
      runKey: minigameRunCounterRef.current,
      phase: 'countdown',
      countdownValue: 3,
      handoffRequest: null,
      result: null,
    });
  };

  const handleExitPracticeMinigame = () => {
    audioManager.play('back');
    minigameHandleRef.current?.dispose();
    minigameHandleRef.current = null;
    minigameMountedKeyRef.current = 0;
    updateMinigameSession(null);
    setScreen('minigames');
    gameCoreRef.current?.setScreen('minigames');
    sceneManagerRef.current?.setScreen('minigames');
  };


  // --- Online prototype logic ---
  const myOnlineConfig = (): PlayerConfig => {
    const base = players[0];
    return { ...base, controlType: 'human' as const };
  };

  const broadcastLobby = () => {
    const session = onlineSessionRef.current;
    if (!session || !onlineRef.current) return;
    const roster = onlineHostPlayersRef.current;
    setOnlineLobby({
      role: 'host',
      roomCode: onlineRef.current.roomCode,
      mySlot: 0,
      players: roster,
      status: 'waiting',
      notice: null,
      readySlots: onlineLobbyReadyRef.current,
      boardId: onlineBoardIdRef.current,
    });
    onlinePeerSlotRef.current.forEach((slot, peerId) => {
      session.sendTo(peerId, {
        type: 'lobby',
        roomCode: onlineRef.current!.roomCode,
        mySlot: slot,
        players: roster,
        readySlots: onlineLobbyReadyRef.current,
        boardId: onlineBoardIdRef.current,
      });
    });
  };


  const onlineHumanSlots = (): number[] =>
    onlineHostPlayersRef.current
      .map((pl, idx) => (pl.controlType === 'human' ? idx : -1))
      .filter((idx) => idx >= 0 && !onlineDisconnectedRef.current.has(idx));

  const broadcastMinigameReady = () => {
    setOnlineReadyVersion((v) => v + 1);
    onlineSessionRef.current?.broadcast({
      type: 'minigame-ready',
      readySlots: [...onlineMinigameReadyRef.current],
    });
  };

  const maybeStartMinigameReady = (kind: 'intro' | 'result') => {
    const humans = onlineHumanSlots();
    if (!humans.every((slot) => onlineMinigameReadyRef.current.has(slot))) return;
    onlineMinigameReadyRef.current = new Set();
    broadcastMinigameReady();
    if (kind === 'intro') {
      audioManager.play('confirm');
      updateMinigameSession((prev) =>
        prev && prev.phase === 'cover-intro'
          ? { ...prev, phase: 'countdown', countdownValue: 3 }
          : prev,
      );
    } else {
      // Result continue: bypass the ready gate by clearing online flag check
      // through direct call path (ready set already emptied).
      const prevToggle = onlineReadyToggleRef.current;
      onlineReadyToggleRef.current = null;
      handleContinueMinigame();
      onlineReadyToggleRef.current = prevToggle;
    }
  };

  /** Returns true when the online ready gate consumed the press. */
  const onlineReadyToggle = (kind: 'intro' | 'result', fromSlot?: number): boolean => {
    const online = onlineRef.current;
    if (!online || !online.started) return false;
    const session = minigameSessionRef.current;
    if (!session) return false;
    if (kind === 'intro' && session.phase !== 'cover-intro') return false;
    if (kind === 'result' && session.phase !== 'result') return false;
    if (online.role === 'guest') {
      onlineSessionRef.current?.sendToHost({
        type: 'action', name: 'minigameReady', args: [kind],
      });
      // Optimistic local toggle for instant feedback; host broadcast corrects.
      const slot = online.mySlot;
      if (onlineMinigameReadyRef.current.has(slot)) onlineMinigameReadyRef.current.delete(slot);
      else onlineMinigameReadyRef.current.add(slot);
      setOnlineReadyVersion((v) => v + 1);
      return true;
    }
    const slot = fromSlot ?? 0;
    if (onlineMinigameReadyRef.current.has(slot)) onlineMinigameReadyRef.current.delete(slot);
    else onlineMinigameReadyRef.current.add(slot);
    audioManager.play('tap');
    broadcastMinigameReady();
    maybeStartMinigameReady(kind);
    return true;
  };
  onlineReadyToggleRef.current = (kind) => onlineReadyToggle(kind);

  const forceStartMinigame = () => {
    if (onlineRef.current?.role !== 'host') return;
    onlineMinigameReadyRef.current = new Set(onlineHumanSlots());
    const session = minigameSessionRef.current;
    if (session?.phase === 'cover-intro') maybeStartMinigameReady('intro');
    else if (session?.phase === 'result') maybeStartMinigameReady('result');
  };

  /** Host: disconnected guest's seat is played by AI until they reconnect. */
  const applyAiTakeover = (slot: number) => {
    onlineDisconnectedRef.current.add(slot);
    const roster = onlineHostPlayersRef.current.map((pl, idx) =>
      idx === slot ? { ...pl, controlType: 'ai' as const, aiDifficulty: 'normal' as const } : pl,
    );
    onlineHostPlayersRef.current = roster;
    const current = matchRef.current;
    if (current) {
      const next: MatchState = {
        ...current,
        players: current.players.map((pl) =>
          pl.config.slotIndex === slot
            ? { ...pl, config: { ...pl.config, controlType: 'ai' as const, aiDifficulty: 'normal' as const } }
            : pl,
        ),
      };
      updateMatch(next);
      // If it is already their turn waiting to roll, kick the AI now
      // (the waiting-roll effect keys off phase/index, not controlType).
      if (next.phase === 'waiting-roll' && MatchEngine.getCurrentPlayer(next).config.slotIndex === slot) {
        window.setTimeout(() => {
          const latest = matchRef.current;
          if (latest?.phase === 'waiting-roll' && MatchEngine.getCurrentPlayer(latest).config.slotIndex === slot) {
            triggerAiDiceRoll(boardSessionIdRef.current, latest);
          }
        }, 800);
      }
      // Turn-order roll: AI effect may not refire; nudge via match update
      // is handled by players dep added to that effect.
    }
    // Minigame ready gate: disconnected humans no longer block the start.
    const session = minigameSessionRef.current;
    if (session?.phase === 'cover-intro') maybeStartMinigameReady('intro');
    else if (session?.phase === 'result') maybeStartMinigameReady('result');
  };

  const restoreHumanSeat = (slot: number) => {
    onlineDisconnectedRef.current.delete(slot);
    onlineHostPlayersRef.current = onlineHostPlayersRef.current.map((pl, idx) =>
      idx === slot ? { ...pl, controlType: 'human' as const } : pl,
    );
    const current = matchRef.current;
    if (current) {
      updateMatch({
        ...current,
        players: current.players.map((pl) =>
          pl.config.slotIndex === slot ? { ...pl, config: { ...pl.config, controlType: 'human' as const } } : pl,
        ),
      });
    }
  };

  const dispatchOnlineAction = (senderSlot: number, name: string, args: unknown[]) => {
    const current = matchRef.current;
    const currentSlot = current
      ? MatchEngine.getCurrentPlayer(current).config.slotIndex
      : -1;
    const turnActions = new Set([
      'startDiceSpin', 'stopDiceRoll', 'confirmDiceResult', 'useItem',
      'chooseBranch', 'decideStarShop', 'buyShopItem', 'skipShop',
      'resolveThiefShop', 'chooseInteractiveEvent',
    ]);
    if (turnActions.has(name) && senderSlot !== currentSlot) return;
    switch (name) {
      case 'startDiceSpin': handleHumanStartDiceSpin(); break;
      case 'stopDiceRoll': handleHumanStopDiceRoll(); break;
      case 'confirmDiceResult': handleHumanConfirmDiceResult(); break;
      case 'useItem':
        handleHumanUseItem(args[0] as string, args[1] as string | undefined, args[2] as number | undefined);
        break;
      case 'chooseBranch': handleHumanChooseBranch(args[0] as string); break;
      case 'decideStarShop':
        if (matchRef.current) {
          handleStarDecisionInternal(boardSessionIdRef.current, matchRef.current, args[0] as boolean);
        }
        break;
      case 'buyShopItem': handleHumanBuyShopItem(args[0] as string); break;
      case 'skipShop': handleHumanSkipShop(); break;
      case 'resolveThiefShop':
        handleHumanResolveThiefShop(args[0] as 'coins' | 'star' | 'leave', args[1] as string | undefined);
        break;
      case 'chooseInteractiveEvent': handleHumanChooseInteractiveEvent(args[0] as string); break;
      case 'startOrderRoll': handleStartOrderRoll(); break;
      case 'startTurnOrderSpin':
      case 'stopTurnOrderRoll': {
        const pid = args[0] as string;
        const target = current?.players.find((pl) => pl.config.id === pid);
        if (!target || target.config.slotIndex !== senderSlot) return;
        if (name === 'startTurnOrderSpin') handleHumanStartTurnOrderSpin(pid);
        else handleHumanStopTurnOrderRoll(pid);
        break;
      }
      case 'confirmTurnOrder': handleConfirmTurnOrder(); break;
      case 'startRoundTurns': handleStartRoundTurns(); break;
      case 'advanceRoundResults': handleAdvanceRoundResults(); break;
      case 'advanceCeremonyStep': handleAdvanceCeremonyStep(); break;
      case 'finalizeMatch': handleFinalizeMatch(); break;
      case 'startMinigameFromIntro': onlineReadyToggle('intro', senderSlot); break;
      case 'minigameReady': onlineReadyToggle(args[0] as 'intro' | 'result', senderSlot); break;
      case 'minigameCardTap': {
        const sender = minigameSessionRef.current?.participants.find(
          (pp) => pp.slotIndex === senderSlot,
        );
        if (sender) {
          const sentAt = typeof args[1] === 'number' ? args[1] : Date.now();
          scheduleInput(sentAt, () =>
            minigameHandleRef.current?.tapCard?.(args[0] as number, sender.playerId));
          onlineSessionRef.current?.broadcast({
            type: 'minigame-card', cardIndex: args[0] as number, playerId: sender.playerId, sentAt,
          });
        }
        break;
      }
      case 'confirmMinigameHandoff': handleConfirmMinigameHandoff(); break;
      case 'continueMinigame': onlineReadyToggle('result', senderSlot); break;
      case 'minigameJoystick': {
        // Only the sender's own seat may be driven (participants are seat-
        // ordered, but match.players is turn-order sorted: match by slot).
        const sender = minigameSessionRef.current?.participants.find(
          (pp) => pp.slotIndex === senderSlot,
        );
        if (sender && sender.playerId === args[0]) {
          const sentAt = typeof args[2] === 'number' ? args[2] : Date.now();
          scheduleInput(sentAt, () =>
            handleMinigameJoystick(args[0] as string, args[1] as MinigameControlInput));
          onlineSessionRef.current?.broadcast({
            type: 'minigame-input', playerId: args[0] as string, input: args[1], sentAt,
          });
        }
        break;
      }
      case 'minigameRhythmPad': {
        const sender = minigameSessionRef.current?.participants.find(
          (pp) => pp.slotIndex === senderSlot,
        );
        if (sender && sender.playerId === args[0]) {
          const sentAt = typeof args[2] === 'number' ? args[2] : Date.now();
          scheduleInput(sentAt, () =>
            handleMinigameRhythmPad(args[0] as string, args[1] as RhythmLane));
          onlineSessionRef.current?.broadcast({
            type: 'minigame-rhythm', playerId: args[0] as string, lane: args[1], sentAt,
          });
        }
        break;
      }
      default: break;
    }
  };


  // --- Online chat danmaku ---
  const pushChatDanmaku = (item: Omit<ChatDanmakuItem, 'lane' | 'durationSec'>) => {
    if (chatSeenIdsRef.current.has(item.id)) return;
    chatSeenIdsRef.current.add(item.id);
    if (chatSeenIdsRef.current.size > 200) {
      chatSeenIdsRef.current = new Set([...chatSeenIdsRef.current].slice(-100));
    }
    const lane = chatLaneRef.current % 6;
    chatLaneRef.current += 1;
    const durationSec = Math.min(12, 7 + item.text.length * 0.18);
    setChatDanmaku((prev) => [...prev.slice(-23), { ...item, lane, durationSec }]);
    window.setTimeout(() => {
      setChatDanmaku((prev) => prev.filter((d) => d.id !== item.id));
    }, durationSec * 1000 + 300);
    // Danmaku linkage: keywords make the sender's seated character react.
    if (onlineRef.current && !onlineRef.current.started) {
      const kind = chatRoomInteraction(item.text);
      if (kind) playRoomInteraction(`chat-${item.id}`, item.slot, kind);
    }
  };

  const onlineChatIdentity = (slot: number): { name: string; colorHex: string } => {
    const fromMatch = matchRef.current?.players.find(
      (pl) => pl.config.slotIndex === slot,
    )?.config;
    const cfg = fromMatch ?? onlineHostPlayersRef.current[slot] ?? players[slot];
    return {
      name: cfg?.name ?? `P${slot + 1}`,
      colorHex: cfg?.colorHex ?? '#FF2E54',
    };
  };


  const ROOM_INTERACTION_KINDS: RoomInteractionKind[] = [
    'wave', 'dance', 'spin', 'pillow', 'heart', 'lamp', 'plant', 'table', 'window', 'sofa',
  ];

  const playRoomInteraction = (
    id: string, slot: number, kind: RoomInteractionKind, targetSlot?: number,
  ) => {
    if (roomInteractSeenRef.current.has(id)) return;
    roomInteractSeenRef.current.add(id);
    if (roomInteractSeenRef.current.size > 200) {
      roomInteractSeenRef.current = new Set([...roomInteractSeenRef.current].slice(-100));
    }
    sceneManagerRef.current?.playOnlineRoomInteraction(slot, kind, targetSlot);
    audioManager.play(kind === 'pillow' ? 'confirm' : 'tap');
  };

  const sendRoomInteraction = (kind: RoomInteractionKind, targetSlot?: number) => {
    const online = onlineRef.current;
    const session = onlineSessionRef.current;
    if (!online || !session || online.started || online.mySlot < 0) return;
    const now = Date.now();
    if (now - roomInteractLastRef.current < 350) return;
    roomInteractLastRef.current = now;
    const id = `room-${online.mySlot}-${now}-${Math.random().toString(36).slice(2, 7)}`;
    playRoomInteraction(id, online.mySlot, kind, targetSlot);
    if (online.role === 'host') {
      session.broadcast({ type: 'room-interact', id, slot: 0, kind, targetSlot });
    } else {
      session.sendToHost({ type: 'room-interact', id, kind, targetSlot });
    }
  };

  const chatRoomInteraction = (text: string): RoomInteractionKind | null => {
    if (/跳舞|舞|dance/i.test(text)) return 'dance';
    if (/枕頭|丟/.test(text)) return 'pillow';
    if (/愛心|喜歡|❤|♥/.test(text)) return 'heart';
    if (/轉圈|旋轉/.test(text)) return 'spin';
    if (/揮手|哈囉|你好|hi|hello/i.test(text)) return 'wave';
    if (/哈哈|666|好厲害|衝啊/.test(text)) return 'dance';
    if (/哭哭|等等我/.test(text)) return 'wave';
    return null;
  };

  const sendOnlineChat = (rawText: string) => {
    const online = onlineRef.current;
    const session = onlineSessionRef.current;
    const text = rawText.trim().slice(0, 60);
    if (!online || !session || !text || online.mySlot < 0) return;
    const now = Date.now();
    if (now - chatLastSentAtRef.current < 600) return;
    chatLastSentAtRef.current = now;
    const id = `${online.mySlot}-${now}-${Math.random().toString(36).slice(2, 7)}`;
    const identity = onlineChatIdentity(online.mySlot);
    pushChatDanmaku({ id, slot: online.mySlot, ...identity, text });
    if (online.role === 'host') {
      session.broadcast({ type: 'chat', id, slot: 0, ...identity, text });
    } else {
      session.sendToHost({ type: 'chat', id, text });
    }
  };

  const handleOnlineMessage = (peerId: string, msg: OnlineMessage) => {
    const online = onlineRef.current;
    if (!online) return;
    if (online.role === 'host') {
      if (msg.type === 'hello') {
        const knownSlot = onlinePeerSlotRef.current.get(peerId);
        if (knownSlot !== undefined) {
          // Same device reconnected (broker drop / refresh): resync them.
          if (online.started) {
            restoreHumanSeat(knownSlot);
            onlineSessionRef.current?.sendTo(peerId, {
              type: 'start', players: onlineHostPlayersRef.current, mySlot: knownSlot,
            });
            if (matchRef.current) {
              onlineSessionRef.current?.sendTo(peerId, { type: 'match', state: matchRef.current });
            }
            onlineSessionRef.current?.sendTo(peerId, {
              type: 'minigame-session', session: minigameSessionRef.current,
            });
            setOnlineNotice(`${onlineHostPlayersRef.current[knownSlot]?.name ?? '玩家'} 已重新連線`);
          } else {
            broadcastLobby();
          }
          return;
        }
        if (online.started) {
          onlineSessionRef.current?.sendTo(peerId, { type: 'already-started' });
          return;
        }
        if (onlineHostPlayersRef.current.length >= 4) {
          onlineSessionRef.current?.sendTo(peerId, { type: 'room-full' });
          return;
        }
        const slot = onlineHostPlayersRef.current.length;
        const incoming = msg.config as PlayerConfig;
        // Same default color as someone in the room -> auto-assign a free
        // one so characters stay tell-apart-able (changeable in the lobby).
        const colorTaken = onlineHostPlayersRef.current.some(
          (pl) => pl.colorId === incoming.colorId,
        );
        const color = colorTaken
          ? pickNextUnusedColor(onlineHostPlayersRef.current)
          : getColorOption(incoming.colorId);
        // Every fresh device defaults to 玩家 1 + same neutral outfit, so a
        // guest looked like a clone of the host. Dedupe name and, when the
        // outfit is identical to someone's, give a distinct hat/outfit.
        const rawName = (incoming.name || '').trim();
        const nameTaken = onlineHostPlayersRef.current.some((pl) => pl.name === rawName);
        const sameOutfit = onlineHostPlayersRef.current.some((pl) =>
          JSON.stringify({ ...pl.cosmeticIds, outfitColorId: null }) ===
          JSON.stringify({ ...incoming.cosmeticIds, outfitColorId: null }));
        const distinctHats = ['party-cone', 'candy-beret', 'bunny-ears', 'frog-cap'];
        const distinctOutfits = ['candy-hoodie', 'sailor-collar', 'neck-scarf', 'rainbow-sweater'];
        const config: PlayerConfig = {
          ...incoming,
          id: `online-player-${slot + 1}`,
          slotIndex: slot,
          controlType: 'human',
          colorId: color.id,
          colorHex: color.hex,
          cosmeticIds: {
            ...incoming.cosmeticIds,
            outfitColorId: color.id,
            ...(sameOutfit ? {
              hatId: distinctHats[slot % distinctHats.length],
              outfitId: distinctOutfits[slot % distinctOutfits.length],
            } : {}),
          },
          name: (!rawName || nameTaken ? `玩家 ${slot + 1}` : rawName).slice(0, 12),
        };
        onlineHostPlayersRef.current = [...onlineHostPlayersRef.current, config];
        onlineLobbyReadyRef.current = [...onlineLobbyReadyRef.current, false];
        onlinePeerSlotRef.current.set(peerId, slot);
        onlineTokenSlotRef.current.set(peerId, slot);
        audioManager.play('confirm');
        broadcastLobby();
      } else if (msg.type === 'lobby-config') {
        const slot = onlinePeerSlotRef.current.get(peerId);
        if (slot === undefined || online.started) return;
        applyOnlineLobbyConfig(slot, msg as { name?: unknown; colorId?: unknown }, peerId);
      } else if (msg.type === 'lobby-ready') {
        const slot = onlinePeerSlotRef.current.get(peerId);
        if (slot === undefined || online.started) return;
        onlineLobbyReadyRef.current = onlineLobbyReadyRef.current.map((r, idx) =>
          idx === slot ? Boolean(msg.ready) : r,
        );
        broadcastLobby();
      } else if (msg.type === 'room-interact') {
        const slot = onlinePeerSlotRef.current.get(peerId);
        if (slot === undefined || online.started) return;
        const kind = msg.kind as RoomInteractionKind;
        if (!ROOM_INTERACTION_KINDS.includes(kind)) return;
        const now = Date.now();
        if (now - (roomInteractLastBySlotRef.current.get(slot) ?? 0) < 300) return;
        roomInteractLastBySlotRef.current.set(slot, now);
        const id = String(msg.id ?? `room-${slot}-${now}`);
        const targetSlot = typeof msg.targetSlot === 'number' ? msg.targetSlot : undefined;
        playRoomInteraction(id, slot, kind, targetSlot);
        onlineSessionRef.current?.broadcast({ type: 'room-interact', id, slot, kind, targetSlot });
      } else if (msg.type === 'chat') {
        const slot = onlinePeerSlotRef.current.get(peerId);
        if (slot === undefined) return;
        const text = String(msg.text ?? '').trim().slice(0, 60);
        if (!text) return;
        const now = Date.now();
        if (now - (chatLastBySlotRef.current.get(slot) ?? 0) < 500) return;
        chatLastBySlotRef.current.set(slot, now);
        const identity = onlineChatIdentity(slot);
        const id = String(msg.id ?? `${slot}-${now}`);
        pushChatDanmaku({ id, slot, ...identity, text });
        onlineSessionRef.current?.broadcast({ type: 'chat', id, slot, ...identity, text });
      } else if (msg.type === 'action') {
        const slot = onlinePeerSlotRef.current.get(peerId);
        if (slot === undefined) return;
        // Board actions carry sentAt (aligned here); minigame inputs carry
        // their stamp in args and align inside dispatch — don't double-delay.
        if (typeof msg.sentAt === 'number') {
          scheduleInput(msg.sentAt, () =>
            dispatchOnlineAction(slot, msg.name as string, (msg.args as unknown[]) ?? []));
        } else {
          dispatchOnlineAction(slot, msg.name as string, (msg.args as unknown[]) ?? []);
        }
      }
      return;
    }
    // Guest
    switch (msg.type) {
      case 'lobby': {
        const mySlot = msg.mySlot as number;
        onlineRef.current = { ...online, mySlot };
        setOnlineLobby({
          role: 'guest',
          roomCode: msg.roomCode as string,
          mySlot,
          players: msg.players as PlayerConfig[],
          status: 'waiting',
          notice: null,
          readySlots: (msg.readySlots as boolean[] | undefined) ?? [],
          boardId: (msg.boardId as string | undefined) ?? 'sunny-candy-island',
        });
        break;
      }
      case 'room-interact': {
        const kind = msg.kind as RoomInteractionKind;
        if (ROOM_INTERACTION_KINDS.includes(kind) && typeof msg.slot === 'number') {
          playRoomInteraction(
            String(msg.id ?? `room-${msg.slot}-${Date.now()}`), msg.slot, kind,
            typeof msg.targetSlot === 'number' ? msg.targetSlot : undefined,
          );
        }
        break;
      }
      case 'chat':
        pushChatDanmaku({
          id: String(msg.id ?? `${msg.slot}-${Date.now()}`),
          slot: typeof msg.slot === 'number' ? msg.slot : 0,
          name: String(msg.name ?? '玩家'),
          colorHex: String(msg.colorHex ?? '#FF2E54'),
          text: String(msg.text ?? '').slice(0, 60),
        });
        break;
      case 'notice':
        setOnlineNotice(msg.message as string);
        break;
      case 'kicked':
        setOnlineNotice('你已被房主移出房間');
        leaveOnlineRoom(false);
        setScreen('main-menu');
        break;
      case 'already-started':
        setOnlineNotice('這個房間已經開始遊戲了');
        leaveOnlineRoom(false);
        break;
      case 'minigame-ready':
        onlineMinigameReadyRef.current = new Set(msg.readySlots as number[]);
        setOnlineReadyVersion((v) => v + 1);
        break;
      case 'room-full':
        setOnlineNotice('房間已滿（4 人）');
        leaveOnlineRoom(false);
        break;
      case 'start':
        onlineRef.current = {
          ...online, started: true,
          mySlot: typeof msg.mySlot === 'number' ? msg.mySlot : online.mySlot,
        };
        setPlayers(msg.players as PlayerConfig[]);
        setOnlineLobby(null);
        setScreen('board-game');
        break;
      case 'match': {
        const state = msg.state as MatchState;
        matchRef.current = state;
        setMatch(state);
        break;
      }
      case 'minigame-session': {
        const incoming = msg.session as ActiveMinigameSession | null;
        const current = minigameSessionRef.current;
        if (incoming && current && incoming.runKey === current.runKey) {
          // Never regress phase for the same minigame: our local countdown
          // prediction may already be 'playing' when a delayed host
          // 'countdown' tick arrives — applying it would restart/freeze us.
          const rank: Record<string, number> = {
            selecting: 0, 'cover-intro': 1, countdown: 2, playing: 3, handoff: 3, result: 4,
          };
          if ((rank[incoming.phase] ?? 0) < (rank[current.phase] ?? 0)) break;
          if (incoming.phase === 'countdown' && current.phase === 'countdown') {
            incoming.countdownValue = Math.min(incoming.countdownValue, current.countdownValue);
          }
        }
        updateMinigameSession(incoming);
        break;
      }
      case 'minigame-hud': {
        // Validation only; local lockstep HUD is what the player sees.
        onlineHostHudRef.current = msg.hud as MinigameLiveHudState;
        break;
      }
      case 'minigame-input': {
        const playerId = msg.playerId as string;
        const input = msg.input as MinigameControlInput;
        const myId = matchRef.current?.players.find(
          (pl) => pl.config.slotIndex === online.mySlot,
        )?.config.id;
        if (!playerId || playerId === myId) break;
        scheduleInput(
          typeof msg.sentAt === 'number' ? msg.sentAt : Date.now(),
          () => handleMinigameJoystick(playerId, input),
        );
        // If their stream stops (disconnect), don't run forever.
        const timers = onlineRemoteInputTimersRef.current;
        const old = timers.get(playerId);
        if (old) window.clearTimeout(old);
        timers.set(
          playerId,
          window.setTimeout(() => {
            handleMinigameJoystick(playerId, {
              moveX: 0, moveY: 0, actionTriggerCount: input.actionTriggerCount,
            });
          }, 700),
        );
        break;
      }
      case 'minigame-rhythm': {
        const playerId = msg.playerId as string;
        const myId = matchRef.current?.players.find(
          (pl) => pl.config.slotIndex === online.mySlot,
        )?.config.id;
        if (playerId && playerId !== myId) {
          scheduleInput(
            typeof msg.sentAt === 'number' ? msg.sentAt : Date.now(),
            () => handleMinigameRhythmPad(playerId, msg.lane as RhythmLane),
          );
        }
        break;
      }
      case 'minigame-card': {
        const playerId = msg.playerId as string;
        const myId = matchRef.current?.players.find(
          (pl) => pl.config.slotIndex === online.mySlot,
        )?.config.id;
        if (playerId && playerId !== myId) {
          scheduleInput(
            typeof msg.sentAt === 'number' ? msg.sentAt : Date.now(),
            () => minigameHandleRef.current?.tapCard?.(msg.cardIndex as number, playerId),
          );
        }
        break;
      }
      case 'minigame-pos': {
        const buffer = onlineSnapshotBufferRef.current;
        buffer.push({ at: Date.now(), pos: msg.pos as ActorSnapshot });
        if (buffer.length > 12) buffer.splice(0, buffer.length - 12);
        break;
      }
      case 'host-left':
        setOnlineNotice('房主已離開，房間結束');
        break;
      default:
        break;
    }
  };

  const handleOnlinePeerDisconnected = (peerId: string) => {
    const online = onlineRef.current;
    if (!online) return;
    if (online.role === 'host') {
      const slot = onlinePeerSlotRef.current.get(peerId);
      if (slot === undefined) return;
      const name = onlineHostPlayersRef.current[slot]?.name ?? `P${slot + 1}`;
      if (!online.started) {
        onlineHostPlayersRef.current = onlineHostPlayersRef.current.filter(
          (_, idx) => idx !== slot,
        ).map((pl, idx) => ({ ...pl, slotIndex: idx, id: `online-player-${idx + 1}` }));
        onlineLobbyReadyRef.current = onlineLobbyReadyRef.current.filter((_, idx) => idx !== slot);
        const nextMap = new Map<string, number>();
        onlinePeerSlotRef.current.forEach((s, pid) => {
          if (pid !== peerId) nextMap.set(pid, s > slot ? s - 1 : s);
        });
        onlinePeerSlotRef.current = nextMap;
        broadcastLobby();
        setOnlineNotice(`${name} 已離開房間`);
      } else {
        // Keep the seat: AI plays for them, same device can reconnect.
        applyAiTakeover(slot);
        setOnlineNotice(`${name} 已斷線，AI 先接管（用同一支手機重連可回到座位）`);
      }
    } else {
      setOnlineNotice('與房主的連線已中斷，正在嘗試重連…（回到座位不用重新輸入）');
      setOnlineLobby((prev) => (prev ? { ...prev, status: 'disconnected' } : prev));
    }
  };

  const createOnlineRoom = async () => {
    setOnlineNotice(null);
    const roomCode = generateRoomCode();
    const session = new OnlineSession('host', roomCode, {
      onMessage: handleOnlineMessage,
      onPeerConnected: () => undefined,
      onPeerDisconnected: handleOnlinePeerDisconnected,
      onError: (m) => setOnlineNotice(m),
      onBrokerDisconnected: () => setOnlineNotice('連線服務暫時中斷，正在重連…'),
      onBrokerReconnected: () => {
        setOnlineNotice(null);
        if (onlineRef.current?.started && matchRef.current) {
          onlineSessionRef.current?.broadcast({ type: 'match', state: matchRef.current });
        } else broadcastLobby();
      },
    });
    onlineSessionRef.current = session;
    onlineBoardIdRef.current = partyRulesRef.current.boardId;
    onlineRef.current = { role: 'host', roomCode, mySlot: 0, started: false };
    onlineLobbyReadyRef.current = [true];
    onlineDisconnectedRef.current = new Set();
    onlineMinigameReadyRef.current = new Set();
    onlineHostPlayersRef.current = [
      { ...myOnlineConfig(), id: 'online-player-1', slotIndex: 0 },
    ];
    onlinePeerSlotRef.current = new Map();
    setOnlineLobby({
      role: 'host', roomCode, mySlot: 0,
      players: onlineHostPlayersRef.current, status: 'connecting', notice: null,
    });
    try {
      await session.startHost();
      broadcastLobby();
    } catch (err) {
      setOnlineNotice(err instanceof Error ? err.message : '開房失敗');
      leaveOnlineRoom(false);
    }
  };

  const joinOnlineRoom = async (code: string) => {
    setOnlineNotice(null);
    const roomCode = code.toUpperCase();
    const session = new OnlineSession('guest', roomCode, {
      onMessage: handleOnlineMessage,
      onPeerConnected: () => {
        session.sendToHost({ type: 'hello', config: myOnlineConfig() });
      },
      onPeerDisconnected: handleOnlinePeerDisconnected,
      onError: (m) => setOnlineNotice(m),
      onBrokerDisconnected: () => setOnlineNotice('連線服務暫時中斷，正在重連…'),
      onBrokerReconnected: () => {
        setOnlineNotice(null);
        session.sendToHost({ type: 'hello', config: myOnlineConfig() });
      },
    });
    onlineSessionRef.current = session;
    onlineRef.current = { role: 'guest', roomCode, mySlot: -1, started: false };
    setOnlineLobby({
      role: 'guest', roomCode, mySlot: -1, players: [], status: 'connecting', notice: null,
    });
    try {
      await session.startGuest();
      window.setTimeout(() => {
        if (onlineRef.current?.role === 'guest' && onlineRef.current.mySlot < 0) {
          setOnlineNotice('找不到這個房間，請確認房間碼和房主是否已開房');
        }
      }, 8000);
    } catch (err) {
      setOnlineNotice(err instanceof Error ? err.message : '加入失敗');
      leaveOnlineRoom(false);
    }
  };

  const leaveOnlineRoom = (notify = true) => {
    if (notify && onlineRef.current?.role === 'host') {
      onlineSessionRef.current?.broadcast({ type: 'host-left' });
    }
    onlineSessionRef.current?.destroy();
    onlineSessionRef.current = null;
    onlineRef.current = null;
    onlineHostPlayersRef.current = [];
    onlinePeerSlotRef.current = new Map();
    onlineDisconnectedRef.current = new Set();
    onlineMinigameReadyRef.current = new Set();
    onlineLobbyReadyRef.current = [true];
    setChatDanmaku([]);
    chatSeenIdsRef.current = new Set();
    roomInteractSeenRef.current = new Set();
    setOnlineLobby(null);
  };

  const startOnlineGame = (fillAi: boolean) => {
    const online = onlineRef.current;
    if (!online || online.role !== 'host') return;
    let roster = [...onlineHostPlayersRef.current];
    if (roster.length < 2) return;
    if (fillAi) {
      while (roster.length < 4) {
        const slot = roster.length;
        const color = pickNextUnusedColor(roster);
        roster.push({
          ...createPlayerSlot(slot, `AI 玩家 ${slot + 1}`, color, 'ai', 'normal'),
          id: `online-player-${slot + 1}`,
        });
      }
    }
    onlineHostPlayersRef.current = roster;
    onlineMinigameReadyRef.current = new Set();
    onlineRef.current = { ...online, started: true };
    onlineSessionRef.current?.broadcast({
      type: 'start', players: roster, boardId: onlineBoardIdRef.current,
    });
    setOnlineLobby(null);
    startNewBoardMatch(roster, { boardId: onlineBoardIdRef.current });
    // First authoritative snapshot (startNewBoardMatch already broadcast via
    // updateMatch because started=true; send again for safety).
    if (matchRef.current) {
      onlineSessionRef.current?.broadcast({ type: 'match', state: matchRef.current });
    }
  };

  /** Host: apply a lobby name/color change. */
  const applyOnlineLobbyConfig = (
    slot: number,
    patch: { name?: unknown; colorId?: unknown },
    peerId?: string,
  ) => {
    const roster = onlineHostPlayersRef.current;
    const current = roster[slot];
    if (!current) return;
    let next: PlayerConfig = { ...current };
    if (typeof patch.name === 'string' && patch.name.trim()) {
      next = { ...next, name: patch.name.trim().slice(0, 12) };
    }
    if (typeof patch.colorId === 'string') {
      const taken = roster.some((pl, idx) => idx !== slot && pl.colorId === patch.colorId);
      if (taken) {
        if (peerId) {
          onlineSessionRef.current?.sendTo(peerId, {
            type: 'notice', message: '這個顏色已經有人用了，換一個吧',
          });
        } else {
          setOnlineNotice('這個顏色已經有人用了，換一個吧');
        }
      } else {
        const color = getColorOption(patch.colorId);
        next = {
          ...next, colorId: color.id, colorHex: color.hex,
          cosmeticIds: { ...next.cosmeticIds, outfitColorId: color.id },
        };
      }
    }
    onlineHostPlayersRef.current = roster.map((pl, idx) => (idx === slot ? next : pl));
    broadcastLobby();
  };

  /** Lobby: change my own name/color (host direct, guest via host). */
  const updateMyOnlineLobbyConfig = (patch: {
    name?: string; colorId?: string;
  }) => {
    const online = onlineRef.current;
    if (!online || online.started) return;
    // Persist to my local P1 profile too.
    setPlayers((prev) => {
      if (!prev[0]) return prev;
      let mine: PlayerConfig = { ...prev[0] };
      if (patch.name?.trim()) mine = { ...mine, name: patch.name.trim().slice(0, 12) };
      if (patch.colorId) {
        const color = getColorOption(patch.colorId);
        mine = {
          ...mine, colorId: color.id, colorHex: color.hex,
          cosmeticIds: { ...mine.cosmeticIds, outfitColorId: color.id },
        };
      }
      const nextPlayers = [mine, ...prev.slice(1)];
      StorageService.savePlayers(nextPlayers);
      return nextPlayers;
    });
    if (online.role === 'host') applyOnlineLobbyConfig(0, patch);
    else onlineSessionRef.current?.sendToHost({ type: 'lobby-config', ...patch });
  };

  /** Host picks the map in the lobby; everyone sees it before starting. */
  const selectOnlineBoard = (boardId: string) => {
    if (onlineRef.current?.role !== 'host' || onlineRef.current.started) return;
    if (!BoardRegistry.hasBoard(boardId)) return;
    onlineBoardIdRef.current = boardId;
    broadcastLobby();
  };

  const toggleOnlineLobbyReady = () => {
    const online = onlineRef.current;
    if (!online || online.role !== 'guest') return;
    const next = !(onlineLobby?.readySlots?.[online.mySlot]);
    setOnlineLobby((prev) => prev ? {
      ...prev,
      readySlots: (prev.readySlots ?? []).map((r, idx) => idx === online.mySlot ? next : r),
    } : prev);
    onlineSessionRef.current?.sendToHost({ type: 'lobby-ready', ready: next });
  };

  const kickOnlinePlayer = (slot: number) => {
    if (onlineRef.current?.role !== 'host' || onlineRef.current.started) return;
    onlinePeerSlotRef.current.forEach((s, peerId) => {
      if (s === slot) onlineSessionRef.current?.sendTo(peerId, { type: 'kicked' });
    });
    // Reuse disconnect path to compact the roster.
    const peerId = [...onlinePeerSlotRef.current.entries()].find(([, s]) => s === slot)?.[0];
    if (peerId) handleOnlinePeerDisconnected(peerId);
  };

  /** Guest: send intent to host instead of running locally. Host/local: run. */
  const wrapOnline =
    <T extends unknown[]>(name: string, fn: (...args: T) => void) =>
    (...args: T) => {
      if (onlineRef.current?.role === 'guest') {
        // Strip DOM events etc.: only JSON-safe args cross the wire.
        const safeArgs = args.map((a) =>
          a === null || ['string', 'number', 'boolean'].includes(typeof a)
            ? a
            : Array.isArray(a) || (typeof a === 'object' && a?.constructor === Object)
              ? a
              : undefined,
        );
        onlineSessionRef.current?.sendToHost({
          type: 'action', name, args: safeArgs, sentAt: Date.now(),
        });
        return;
      }
      // Host's own board action waits the same INPUT_DELAY_MS a guest's
      // action spends in transit — nobody's move lands first.
      if (onlineRef.current?.role === 'host') {
        window.setTimeout(() => fn(...args), INPUT_DELAY_MS);
        return;
      }
      fn(...args);
    };

  // Guest scene sync: mirror authoritative match state into the 3D board.
  useEffect(() => {
    if (onlineRef.current?.role !== 'guest' || !match || screen !== 'board-game') return;
    const bs = boardSceneRef.current;
    if (!bs) return;
    syncBoardSceneVisuals(match);
    bs.setActiveStarTile(match.activeStarTileId);
    match.players.forEach((pl) => {
      const prevTile = onlineGuestTileRef.current[pl.config.id];
      if (prevTile && prevTile !== pl.currentTileId) {
        if (match.phase === 'moving') { audioManager.play('jump'); bs.stepPlayerToTile(pl.config.id, pl.currentTileId, () => undefined); if (pl.currentTileId===match.board.startTileId){audioManager.play('color');bs.triggerTilePulse(pl.currentTileId,'#FF2E54');} }
        else if (match.lastNotice || match.activeEvent) { audioManager.play('portal'); bs.playTeleportRitual(pl.config.id, pl.currentTileId, ()=>audioManager.play('color'), ()=>undefined); }
        else bs.teleportPlayerToTile(pl.config.id, pl.currentTileId);
      }
      onlineGuestTileRef.current[pl.config.id] = pl.currentTileId;
    });
    const prevPhase = onlineGuestPhaseRef.current;
    if (match.phase !== prevPhase) {
      onlineGuestPhaseRef.current = match.phase;
      const cp = MatchEngine.getCurrentPlayer(match);
      if (match.phase === 'dice-spinning' && cp) { onlineGuestDiceKeyRef.current=''; bs.showReadyDice(cp.config.id, match.diceValues.length || 1); applyPartyCamera(bs,cp.config.id,'dice'); bs.startInteractiveDiceSpin(); }
      if ((match.phase === 'rolling-dice' || match.phase === 'dice-result') && cp) {
        const dk = `${match.matchId}-${match.currentRound}-${cp.config.id}-${match.diceValues.join(',')}`;
        if (onlineGuestDiceKeyRef.current !== dk) {
          onlineGuestDiceKeyRef.current = dk;
          // Human: die already spinning here -> stop it. AI: host never
          // enters dice-spinning, so play the full roll at the AI's anchor.
          if (prevPhase === 'dice-spinning') bs.stopInteractiveDiceRoll(match.diceValues, () => undefined, cp.config.id);
          else bs.rollDiceForPlayer(cp.config.id, match.diceValues, () => undefined);
        }
      }
      if (match.phase === 'moving') bs.hideDice();
      if (match.phase === 'choosing-branch') {
        bs.setBranchIndicators(match.branchOptions.map((t) => t.id));
      } else {
        bs.setBranchIndicators([]);
      }
      if (match.phase === 'turn-order-roll' && !onlineGuestLineupRef.current) {
        onlineGuestLineupRef.current = true;
        bs.enterTurnOrderLineup(match.players.map((pl) => pl.config));
      }
      if (prevPhase === 'turn-order-roll' && match.phase !== 'turn-order-roll') {
        onlineGuestLineupRef.current = false;
        onlineGuestOrderSpinRef.current.clear();
        onlineGuestOrderStopRef.current.clear();
        bs.exitTurnOrderLineup();
      }
      // Never yank the camera to a player during lineup (dice looked huge/
      // offset); lineup owns its camera, same as host.
      if (cp && match.phase !== 'turn-order-roll') applyPartyCamera(bs, cp.config.id, match.phase === 'moving' ? 'moving' : 'turn-start');
      if (cp && match.phase==='waiting-roll') { triggerTurnBanner(match); bs.showReadyDice(cp.config.id, cp.activeEffects.diceMode==='double'?2:1); applyPartyCamera(bs,cp.config.id,'turn-start'); }
      if (match.phase==='dice-spinning') audioManager.play('dice-spin');
      if (match.phase==='rolling-dice') { audioManager.play('dice-stop'); audioManager.haptic('light'); }
      if (match.phase==='star-shop-prompt' && cp) { audioManager.play('celebrate'); bs.triggerTilePulse(cp.currentTileId,'#FFD21F'); applyPartyCamera(bs,cp.config.id,'event'); }
      if (match.phase==='minigame-intermission') { audioManager.play('celebrate'); applyPartyCamera(bs,null,'overview'); }
      if (match.phase==='round-results') { audioManager.play('confirm'); if(match.lastRankChanges.length) triggerRankChangeBanner(match); }
      if (match.phase==='battle-duel' && match.battleDuel && !match.battleDuel.resolved) { bs.startBattleDuelCeremony(match.battleDuel.challengerId, match.battleDuel.opponentId); triggerTileEventBanner({title:'對戰格：骰子決鬥！',subtitle:`${cp?.config.name??''} VS ${match.battleDuel.opponentName}`,description:match.lastNotice?.description??'',tone:'info'},1700); }
      if (match.phase==='battle-duel' && match.battleDuel?.resolved) { audioManager.play('dice-spin'); bs.rollBattleDuelCeremony(match.battleDuel.challengerRoll, match.battleDuel.opponentRoll, match.battleDuel.winnerId, ()=>{audioManager.play('dice-stop'); triggerNoticeBanner(match,2200); bs.endBattleDuelCeremony(true);}); }
    }
    if (match.phase === 'turn-order-roll' && !onlineGuestLineupRef.current) {
      onlineGuestLineupRef.current = true;
      bs.enterTurnOrderLineup(match.players.map((pl) => pl.config));
    }
    match.turnOrderSpinningIds.forEach((pid) => {
      if (!onlineGuestOrderSpinRef.current.has(pid)) { onlineGuestOrderSpinRef.current.add(pid); bs.startTurnOrderSpin(pid); }
    });
    Object.entries(match.turnOrderRolls).forEach(([pid, value]) => {
      const k = `${pid}:${value}`;
      if (!onlineGuestOrderStopRef.current.has(k)) { onlineGuestOrderStopRef.current.add(k); bs.stopTurnOrderRoll(pid, value, () => undefined); }
    });
    // Mirror host tile FX (host triggers locally only): banner/pulse/particles/sound on notice/event change.
    const prev = onlineGuestPrevRef.current;
    const fxKey = JSON.stringify([match.currentRound, match.currentPlayerIndex, match.phase, match.activeEvent?.id, match.activeEvent?.title, match.lastNotice?.title, match.lastNotice?.description, match.battleDuel?.resolved, match.players.map(pl=>[pl.coins,pl.stars])]);
    if (prev && fxKey !== onlineGuestFxKeyRef.current) {
      const noticeChanged = JSON.stringify(prev.lastNotice) !== JSON.stringify(match.lastNotice) || prev.currentPlayerIndex !== match.currentPlayerIndex || prev.currentRound !== match.currentRound;
      const eventChanged = JSON.stringify(prev.activeEvent) !== JSON.stringify(match.activeEvent);
      const cp2 = MatchEngine.getCurrentPlayer(match);
      const prevCp = prev.players.find(pl=>pl.config.id===cp2?.config.id);
      const coinDiff = cp2 && prevCp ? cp2.coins - prevCp.coins : 0;
      const starDiff = cp2 && prevCp ? cp2.stars - prevCp.stars : 0;
      if ((noticeChanged && match.lastNotice) || (eventChanged && match.activeEvent)) {
        onlineGuestFxKeyRef.current = fxKey;
        if (cp2) {
          bs.triggerTilePulse(cp2.currentTileId, match.activeEvent?.isMajor ? '#FFD21F' : cp2.config.colorHex);
          if (match.activeEvent?.isMajor) { bs.emitEffect('event-trigger', cp2.config.id); bs.triggerCameraShake(0.32,0.28); }
          if (coinDiff>0){audioManager.play('coin');bs.emitEffect('coin-gain',cp2.config.id);triggerCoinBurst(coinDiff,'金幣');}
          if (coinDiff<0){audioManager.play('coin-loss');bs.emitEffect('coin-loss',cp2.config.id);triggerCoinBurst(coinDiff,'金幣');}
          if (match.activeEvent?.receivedItemId){audioManager.play('item');bs.emitEffect('item-use',cp2.config.id);triggerItemBurst(match.activeEvent.receivedItemId,'獲得道具');}
          applyPartyCamera(bs, cp2.config.id, 'event');
        }
        if (match.activeEvent) triggerActiveEventBanner(match); else triggerNoticeBanner(match, 2000);
        if (match.lastRankChanges.length>0) triggerRankChangeBanner(match);
      }
      if (starDiff>0 && cp2) { audioManager.playEventStinger('star'); bs.triggerStarCelebration(cp2.config.id); triggerStarBurst(cp2.config.name, cp2.config.colorHex); }
    }
    const cp2 = MatchEngine.getCurrentPlayer(match);
    if (prev) {
      match.players.forEach(pl=>{ const pp=prev.players.find(x=>x.config.id===pl.config.id); if(!pp) return;
        const gained=pl.inventory.filter(i=>!pp.inventory.includes(i)); const lost=pp.inventory.filter(i=>!pl.inventory.includes(i));
        gained.forEach(i=>{audioManager.play('shop');bs.emitEffect('sparkle',pl.config.id);triggerItemBurst(i,'購得道具');});
        lost.forEach(i=>{audioManager.play('item');triggerItemBurst(i,'使用道具');});
        if (pl.config.id!==cp2?.config.id && (pl.coins<pp.coins || pl.stars<pp.stars)) { bs.playActorOneShot(pl.config.id,'fall'); bs.emitEffect('coin-loss',pl.config.id); bs.triggerCameraShake(0.3,0.26); }
      });
      if (prev.ceremonyPhase!==match.ceremonyPhase || prev.revealedAwardIndex!==match.revealedAwardIndex) {
        if (match.ceremonyPhase==='crowned'){audioManager.play('champion-reveal');audioManager.haptic('heavy');}
        else if (match.revealedAwardIndex>prev.revealedAwardIndex){audioManager.playEventStinger('star');audioManager.haptic('medium');}
        else audioManager.play('award-announce');
      }
      const tone=match.activeEvent?.tone ?? match.lastNotice?.tone;
      if (cp2 && (JSON.stringify(prev.activeEvent)!==JSON.stringify(match.activeEvent) || JSON.stringify(prev.lastNotice)!==JSON.stringify(match.lastNotice))) {
        if (tone==='positive'){audioManager.play('celebrate');bs.playActorOneShot(cp2.config.id,'celebrate');}
        if (tone==='negative'){audioManager.play('fall');bs.playActorOneShot(cp2.config.id,'fall');bs.triggerCameraShake(0.28,0.26);}
      }
    }
    onlineGuestPrevRef.current = match;
  }, [match, screen, syncBoardSceneVisuals, applyPartyCamera]);

  const isBoardScreen = screen === 'board-game';
  const isSubModal =
    screen === 'minigames' ||
    screen === 'collection' ||
    screen === 'records' ||
    screen === 'settings';

  return (
    <div
      className="relative w-full h-dvh overflow-hidden bg-[#5BB7FF]"
      onPointerDown={(e) => {
        if (screen !== 'online' || !onlineLobby || onlineRef.current?.started) return;
        if ((e.target as HTMLElement).closest('button,input,textarea,select,a')) return;
        const pick = sceneManagerRef.current?.pickOnlineRoom(e.clientX, e.clientY);
        if (pick) sendRoomInteraction(pick.kind, pick.targetSlot);
      }}
    >
      {/* Isolated 3D WebGL Canvas Mount */}
      <div ref={canvasMountRef} className="absolute inset-0 z-0" />

      {/* Context Lost Recovery Notice */}
      {contextLost && (
        <div className="absolute inset-0 z-50 bg-[#5BB7FF] flex flex-col items-center justify-center p-6 text-center">
          <div className="game-panel rounded-[28px] p-6 max-w-sm">
            <h2 className="font-display text-xl font-extrabold text-[#172554]">
              3D 畫面正在重新恢復
            </h2>
            <p className="mt-2 text-sm font-bold text-slate-600">
              偵測到繪圖資源重設，請稍候或重新整理頁面。
            </p>
          </div>
        </div>
      )}

      {(screen === 'online' || (screen === 'board-game' && onlineSessionRef.current)) &&
        (onlineLobby?.mySlot ?? onlineRef.current?.mySlot ?? -1) >= 0 && (
          <OnlineChatDanmaku items={chatDanmaku} onSend={sendOnlineChat} />
        )}

      {onlineNotice && screen === 'board-game' && (
        <div className="absolute top-safe left-1/2 -translate-x-1/2 z-40 mt-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => setOnlineNotice(null)}
            className="app-glass-dark rounded-full text-white text-[13px] font-extrabold px-4 py-2"
          >
            {onlineNotice}（點我關閉）
          </button>
        </div>
      )}

      {/* Active 3D Board Gameplay HUD, FX & Modals (hidden while full-screen 3D minigame is mounted) */}
      {isBoardScreen && match && !is3dMinigameMounted && (
        <div className="relative z-10 w-full h-full pointer-events-none flex flex-col">
          {settings.showControlHints && <OrientationHint />}
          <BoardEffectsOverlay
            turnBanner={turnBanner}
            coinBurst={coinBurst}
            starBurst={starBurst}
            itemBurst={itemBurst}
            rankChangeBanner={rankChangeBanner}
            tileEventBanner={tileEventBanner}
          />
          <div className="flex-1 min-h-0">
            <BoardHud
              match={match}
              sfxEnabled={settings.sfxEnabled}
              stopButtonLocked={stopButtonLocked || isRitualBusy}
              onToggleSfx={() => handleUpdateSettings({ sfxEnabled: !settings.sfxEnabled })}
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onStartDiceSpin={wrapOnline('startDiceSpin', handleHumanStartDiceSpin)}
              onStopDiceRoll={wrapOnline('stopDiceRoll', handleHumanStopDiceRoll)}
              onConfirmDiceResult={wrapOnline('confirmDiceResult', handleHumanConfirmDiceResult)}
              localSlot={onlineRef.current ? onlineRef.current.mySlot : null}
              onOpenItemBag={() => {
                if (isRitualBusyRef.current) return;
                audioManager.play('tap');
                setItemBagOpen(true);
              }}
              onExitBoard={() => {
                leaveOnlineRoom();
                handleExitBoard();
              }}
            />
          </div>
          <BoardModals
            match={match}
            itemBagOpen={itemBagOpen}
            onCloseItemBag={() => setItemBagOpen(false)}
            onUseItem={wrapOnline('useItem', handleHumanUseItem)}
            onStartOrderRoll={wrapOnline('startOrderRoll', handleStartOrderRoll)}
            onStartTurnOrderSpin={wrapOnline('startTurnOrderSpin', handleHumanStartTurnOrderSpin)}
            onStopTurnOrderRoll={wrapOnline('stopTurnOrderRoll', handleHumanStopTurnOrderRoll)}
            turnOrderStoppingIds={turnOrderStoppingIds}
            onConfirmTurnOrder={wrapOnline('confirmTurnOrder', handleConfirmTurnOrder)}
            onStartRoundTurns={wrapOnline('startRoundTurns', handleStartRoundTurns)}
            onChooseBranch={wrapOnline('chooseBranch', handleHumanChooseBranch)}
            onPreviewBranch={handlePreviewBranchOption}
            onDecideStarShop={(buy) => {
              if (onlineRef.current?.role === 'guest') {
                onlineSessionRef.current?.sendToHost({
                  type: 'action', name: 'decideStarShop', args: [buy],
                });
              } else if (matchRef.current) {
                handleStarDecisionInternal(boardSessionIdRef.current, matchRef.current, buy);
              }
            }}
            onBuyShopItem={wrapOnline('buyShopItem', handleHumanBuyShopItem)}
            onSkipShop={wrapOnline('skipShop', handleHumanSkipShop)}
            onResolveThiefShop={wrapOnline('resolveThiefShop', handleHumanResolveThiefShop)}
            onChooseInteractiveEvent={wrapOnline('chooseInteractiveEvent', handleHumanChooseInteractiveEvent)}
            onAdvanceRoundResults={wrapOnline('advanceRoundResults', handleAdvanceRoundResults)}
            onAdvanceCeremonyStep={wrapOnline('advanceCeremonyStep', handleAdvanceCeremonyStep)}
            onFinalizeMatch={wrapOnline('finalizeMatch', handleFinalizeMatch)}
            onPlayAgain={() => {
              if (!onlineRef.current) startNewBoardMatch(players);
            }}
            onExitToMenu={() => {
              leaveOnlineRoom();
              handleExitBoard();
            }}
            localSlot={onlineRef.current ? onlineRef.current.mySlot : null}
          />
        </div>
      )}

      {/* Active Minigame Flow Overlay (Round-end or Practice from Menu) */}
      {minigameSession && (
        <MinigameFlowOverlay
          phase={minigameSession.phase}
          minigame={MinigameSystem.getById(minigameSession.minigameId)}
          rouletteHighlightId={minigameSession.rouletteHighlightId}
          countdownValue={minigameSession.countdownValue}
          participants={minigameSession.participants}
          hudState={minigameHudState}
          handoffRequest={minigameSession.handoffRequest}
          result={minigameSession.result}
          practiceMode={minigameSession.practiceMode}
          isLastRound={match ? match.currentRound >= match.totalRounds : false}
          currentRound={match?.currentRound ?? 1}
          onStartFromIntro={wrapOnline('startMinigameFromIntro', handleStartMinigameFromIntro)}
          onConfirmHandoff={wrapOnline('confirmMinigameHandoff', handleConfirmMinigameHandoff)}
          onJoystickInput={(playerId, input) => {
            const online = onlineRef.current;
            if (online && match) {
              const myId = match.players.find(
                (pl) => pl.config.slotIndex === online.mySlot,
              )?.config.id;
              if (playerId !== myId) return; // never drive someone else
            }
            // Equal experience: NOBODY applies input instantly — host and
            // guests alike apply at sentAt + INPUT_DELAY_MS, so the same
            // input lands on every device at the same moment.
            const sentAt = Date.now();
            if (online) scheduleInput(sentAt, () => handleMinigameJoystick(playerId, input));
            else handleMinigameJoystick(playerId, input);
            if (online?.role === 'host') {
              const relay = () => {
                onlineHostRelaySentRef.current = {
                  at: Date.now(), action: input.actionTriggerCount,
                };
                onlineSessionRef.current?.broadcast({
                  type: 'minigame-input', playerId, input, sentAt,
                });
              };
              const now = Date.now();
              const actionChanged = input.actionTriggerCount !== onlineHostRelaySentRef.current.action;
              const released = input.moveX === 0 && input.moveY === 0;
              if (onlineHostRelayTimerRef.current !== null) {
                window.clearTimeout(onlineHostRelayTimerRef.current);
                onlineHostRelayTimerRef.current = null;
              }
              if (actionChanged || released || now - onlineHostRelaySentRef.current.at >= 33) {
                relay();
              } else {
                onlineHostRelayTimerRef.current = window.setTimeout(relay, 40);
              }
            }
            if (online?.role === 'guest') {
              const send = () => {
                onlineJoystickSentRef.current = {
                  at: Date.now(), action: input.actionTriggerCount,
                };
                onlineSessionRef.current?.sendToHost({
                  type: 'action', name: 'minigameJoystick', args: [playerId, input, sentAt],
                });
              };
              const now = Date.now();
              const actionChanged = input.actionTriggerCount !== onlineJoystickSentRef.current.action;
              const released = input.moveX === 0 && input.moveY === 0;
              if (onlineJoystickTimerRef.current !== null) {
                window.clearTimeout(onlineJoystickTimerRef.current);
                onlineJoystickTimerRef.current = null;
              }
              if (actionChanged || released || now - onlineJoystickSentRef.current.at >= 33) {
                send();
              } else {
                // Trailing send so the final stick position always lands.
                onlineJoystickTimerRef.current = window.setTimeout(send, 40);
              }
            }
          }}
          onRhythmPadTap={(playerId, lane) => {
            const online = onlineRef.current;
            if (online && match) {
              const myId = match.players.find(
                (pl) => pl.config.slotIndex === online.mySlot,
              )?.config.id;
              if (playerId !== myId) return;
            }
            const sentAt = Date.now();
            if (onlineRef.current) scheduleInput(sentAt, () => handleMinigameRhythmPad(playerId, lane));
            else handleMinigameRhythmPad(playerId, lane);
            if (onlineRef.current?.role === 'guest') {
              onlineSessionRef.current?.sendToHost({
                type: 'action', name: 'minigameRhythmPad', args: [playerId, lane, sentAt],
              });
            } else if (onlineRef.current?.role === 'host') {
              onlineSessionRef.current?.broadcast({
                type: 'minigame-rhythm', playerId, lane, sentAt,
              });
            }
          }}
          onContinueResult={wrapOnline('continueMinigame', handleContinueMinigame)}
          localPlayerId={
            onlineRef.current && match
              ? (match.players.find(
                  (pl) => pl.config.slotIndex === onlineRef.current!.mySlot,
                )?.config.id ?? null)
              : null
          }
          onlineReady={onlineRef.current?.started ? {
            readyCount: onlineMinigameReadyRef.current.size,
            total: onlineRef.current.role === 'host'
              ? onlineHumanSlots().length
              : minigameSession.participants.filter((pp) => pp.controlType === 'human').length,
            myReady: onlineMinigameReadyRef.current.has(onlineRef.current.mySlot),
            isHost: onlineRef.current.role === 'host',
            // eslint-disable-next-line @typescript-eslint/no-unused-vars
            ...(onlineReadyVersion ? {} : {}),
          } : null}
          onForceStart={forceStartMinigame}
          onReplayPractice={handleReplayPracticeMinigame}
          onExitPractice={handleExitPracticeMinigame}
        />
      )}

      {/* Main Menu / 3D Wardrobe / 3D Lobby / Sub-Modals Overlay */}
      {!isBoardScreen && !minigameSession && (
        <div className="relative z-10 w-full h-full pointer-events-none flex flex-col justify-between pt-safe pb-safe">
          {/* Top Bar */}
          <header className="w-full px-safe pt-2 [@media(orientation:landscape)_and_(max-height:500px)]:pt-1 flex items-center justify-between gap-3">
            <div className="pointer-events-auto game-title-banner rounded-[16px] px-4 py-2 min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[36px] [@media(orientation:landscape)_and_(max-height:500px)]:px-3 [@media(orientation:landscape)_and_(max-height:500px)]:py-1 flex items-center gap-2.5 text-white min-w-0">
              <LogoCrownStarIcon3D className="w-6 h-6 [@media(orientation:landscape)_and_(max-height:500px)]:w-5 [@media(orientation:landscape)_and_(max-height:500px)]:h-5 shrink-0" />
              <h1 className="font-display text-base sm:text-xl [@media(orientation:landscape)_and_(max-height:500px)]:text-sm font-extrabold tracking-wide whitespace-nowrap">
                cyparty
              </h1>
            </div>
          </header>

          {/* Middle / Bottom Responsive Layout */}
          <div className="flex-1 min-h-0 w-full flex flex-col justify-end md:justify-between px-safe py-2 sm:py-4 [@media(orientation:landscape)_and_(max-height:500px)]:py-1.5 gap-2">
              <div className="flex-1 min-h-0 flex flex-col md:flex-row items-center md:items-center justify-end">
                {screen === 'main-menu' && (
                  <div className="w-full md:w-auto flex justify-center md:justify-end">
                    <MainMenu
                      players={players}
                      onNavigate={handleNavigate}
                      onPlaySfx={(s) => audioManager.play(s)}
                      savedMatch={savedMatchSummary}
                      onContinueSavedMatch={handleContinueSavedMatch}
                      onDeleteSavedMatch={handleDeleteSavedMatch}
                    />
                  </div>
                )}

                {screen === 'wardrobe' && (
                  <div className="w-full md:w-auto flex justify-center md:justify-end">
                    <WardrobeScreen
                      players={players}
                      selectedSlotIndex={selectedSlotIndex}
                      activeAnimation={activeAnimation}
                      onSelectSlot={handleSelectSlot}
                      onPreviewOutfit={handlePreviewWardrobeOutfit}
                      onSavePlayerCosmetics={handleSavePlayerCosmetics}
                      onTriggerPose={() => {
                        const poses: CharacterAnimationId[] = ['celebrate', 'wave', 'jump', 'win', 'use-item'];
                        const nextPose = poses[Math.floor(Math.random() * poses.length)];
                        handleSelectAnimation(nextPose);
                      }}
                      onSelectAnimation={handleSelectAnimation}
                      onResetCamera={() => {
                        audioManager.play('tap');
                        sceneManagerRef.current?.resetCamera();
                      }}
                      onBack={() => handleNavigate('main-menu')}
                      onPlaySfx={(s) => audioManager.play(s)}
                    />
                  </div>
                )}

                {screen === 'board-select' && (
                  <div className="w-full h-full flex flex-col justify-between">
                    <BoardSelectScreen
                      inspectedBoardId={inspectedBoardId}
                      selectedRulesBoardId={partyRules.boardId}
                      progression={progression}
                      onInspectBoard={(bid) => setInspectedBoardId(bid)}
                      onSelectCameraPreset={(target, pos) =>
                        boardPreviewSceneRef.current?.setCameraPreset(target, pos)
                      }
                      onConfirmBoardToSetup={(bid) => {
                        handleUpdatePartyRules(
                          PartyModeManager.getBoardSelectionRuleUpdate(bid),
                        );
                        setPartySetupStep('players');
                        handleNavigate('player-setup');
                      }}
                      onBack={() => handleNavigate('main-menu')}
                      onPlaySfx={(s) => audioManager.play(s)}
                    />
                  </div>
                )}

                {screen === 'player-setup' && (
                  <div className="w-full flex flex-col justify-end mt-auto">
                    <PlayerSetupScreen
                      players={players}
                      selectedSlotIndex={selectedSlotIndex}
                      rules={partyRules}
                      progression={progression}
                      initialStep={partySetupStep}
                      onStepChange={setPartySetupStep}
                      onSelectSlot={handleSelectSlot}
                      onAddPlayer={handleAddPlayer}
                      onRemovePlayer={handleRemovePlayer}
                      onUpdatePlayerName={handleUpdatePlayerName}
                      onUpdatePlayerControl={handleUpdatePlayerControl}
                      onUpdatePlayerDifficulty={handleUpdatePlayerDifficulty}
                      onUpdatePlayerColor={handleUpdatePlayerColor}
                      onOpenWardrobeForPlayer={handleOpenWardrobeForPlayer}
                      onOpenBoardPreview={(bid) => {
                        setInspectedBoardId(bid);
                        setScreen('board-select');
                        gameCoreRef.current?.setScreen('board-select');
                      }}
                      onUpdateRules={handleUpdatePartyRules}
                      onStartBoardMatch={() => startNewBoardMatch(players)}
                      onBack={() => handleNavigate('main-menu')}
                      onPlaySfx={(s) => audioManager.play(s)}
                    />
                  </div>
                )}

                {screen === 'online' && (
                  <div className="w-full md:w-auto flex justify-center md:justify-end">
                    <OnlineLobbyScreen
                      lobby={
                        onlineLobby
                          ? { ...onlineLobby, notice: onlineNotice ?? onlineLobby.notice }
                          : null
                      }
                      myName={players[0]?.name ?? '玩家 1'}
                      onCreateRoom={() => void createOnlineRoom()}
                      onJoinRoom={(code) => void joinOnlineRoom(code)}
                      onStartGame={startOnlineGame}
                      onToggleReady={toggleOnlineLobbyReady}
                      onUpdateMyConfig={updateMyOnlineLobbyConfig}
                      onSelectBoard={selectOnlineBoard}
                      onKick={kickOnlinePlayer}
                      onInteract={(kind) => sendRoomInteraction(kind)}
                      onLeave={() => leaveOnlineRoom()}
                      onBack={() => handleNavigate('main-menu')}
                    />
                  </div>
                )}

                {isSubModal && (
                  <div className="w-full md:w-auto flex justify-center md:justify-end">
                    <MenuSubModal
                      screen={screen}
                      settings={settings}
                      records={records}
                      savedPlayers={players}
                      progression={progression}
                      onUpdateSettings={handleUpdateSettings}
                      onClearRecords={handleClearRecords}
                      onLaunchPracticeMinigame={launchPracticeMinigame}
                      onBack={() => handleNavigate('main-menu')}
                      onPlaySfx={(s) => audioManager.play(s)}
                    />
                  </div>
                )}
              </div>

          </div>
        </div>
      )}
    </div>
  );
}
