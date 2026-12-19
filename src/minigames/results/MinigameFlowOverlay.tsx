import type {
  MinigameControlInput,
  MinigameDefinition,
  MinigameFlowPhase,
  MinigameHandoffRequest,
  MinigameId,
  MinigameLiveHudState,
  MinigameParticipant,
  MinigameSessionResult,
  RhythmLane,
} from '../core/types';
import {
  MultiPlayerJoysticks,
  MultiPlayerSwipeLayer,
  type CornerScoreInfo,
} from '../controls/MultiPlayerJoysticks';
import { MultiPlayerRhythmPads } from '../controls/MultiPlayerRhythmPads';
import { MinigameRegistry } from '../registry/MinigameRegistry';
import {
  detectTeamMode,
  teamColorHex,
  teamLabel,
  toTeamHudScores,
} from '../core/teamMode';
import { MinigameCoverArt } from './MinigameCoverArt';
import { MinigameIntro } from './MinigameIntro';
import {
  CoinIcon3D,
  PlayerBadgeAvatar,
  RankMedalIcon,
  SparkleMagicIcon3D,
  TrophyIcon3D,
} from '../../ui/GameIcons';

interface MinigameFlowOverlayProps {
  phase: MinigameFlowPhase;
  minigame: MinigameDefinition;
  rouletteHighlightId: MinigameId;
  countdownValue: number;
  participants: MinigameParticipant[];
  hudState: MinigameLiveHudState;
  handoffRequest: MinigameHandoffRequest | null;
  result: MinigameSessionResult | null;
  practiceMode: boolean;
  isLastRound?: boolean;
  currentRound?: number;
  onStartFromIntro: () => void;
  onConfirmHandoff: () => void;
  onJoystickInput: (playerId: string, input: MinigameControlInput) => void;
  onRhythmPadTap: (playerId: string, lane: RhythmLane) => void;
  onContinueResult: () => void;
  onReplayPractice?: () => void;
  onExitPractice?: () => void;
  /** Online: only render controls for this player on this device. */
  localPlayerId?: string | null;
  onlineReady?: { readyCount: number; total: number; myReady: boolean; isHost: boolean } | null;
  onForceStart?: () => void;
}

function getActionLabel(minigameId: MinigameId): string {
  if (minigameId === 'bump-arena') return '衝刺撞';
  if (minigameId === 'coin-rush') return '衝刺';
  return '跳躍';
}

const CORNER_BADGE_CLASS = [
  'left-[max(0.375rem,env(safe-area-inset-left))] bottom-[max(0.375rem,env(safe-area-inset-bottom))]',
  'right-[max(0.375rem,env(safe-area-inset-right))] bottom-[max(0.375rem,env(safe-area-inset-bottom))]',
  'left-[max(0.375rem,env(safe-area-inset-left))] top-[max(0.375rem,env(safe-area-inset-top))] rotate-180',
  'right-[max(0.375rem,env(safe-area-inset-right))] top-[max(0.375rem,env(safe-area-inset-top))] rotate-180',
];

function CornerScoreBadge({
  participant,
  info,
  raised = false,
}: {
  participant: MinigameParticipant;
  info: CornerScoreInfo;
  raised?: boolean;
}) {
  const slot = Math.min(Math.max(participant.slotIndex, 0), 3);
  // Solo play puts the joystick bottom-left and action button bottom-right,
  // so bottom score badges lift above the controls instead of covering them.
  const cornerClass = raised && slot < 2
    ? CORNER_BADGE_CLASS[slot].replace(
        'bottom-[max(0.375rem,env(safe-area-inset-bottom))]',
        'bottom-[calc(max(0.375rem,env(safe-area-inset-bottom))+7.5rem)]',
      )
    : CORNER_BADGE_CLASS[slot];
  return (
    <div
      className={`fixed z-20 pointer-events-none inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full app-glass-chip text-[13px] font-extrabold text-[#172554] ${cornerClass} ${
        info.eliminated ? 'opacity-50' : ''
      } ${info.active ? 'ring-2 ring-[#FFB800]' : ''}`}
      style={{
        boxShadow: `inset ${slot % 2 === 1 ? -4 : 4}px 0 0 ${teamColorHex(participant) ?? participant.colorHex}, 0 6px 16px rgba(15,23,42,0.18)`,
      }}
      aria-label={`${participant.name} ${Math.round(info.score)} 分`}
    >
      <PlayerBadgeAvatar
        colorHex={participant.colorHex}
        hatId={participant.cosmeticIds.hatId}
        slotNumber={participant.slotIndex + 1}
        className="w-6 h-6 shrink-0"
      />
      <span className="truncate max-w-[68px]">P{participant.slotIndex + 1}</span>
      {participant.teamIndex !== undefined && (
        <span
          className="app-chip text-white"
          style={{ backgroundColor: teamColorHex(participant) ?? undefined }}
        >
          {participant.isSolo ? '👑' : participant.teamIndex === 0 ? '紅' : '藍'}
        </span>
      )}
      <span className="font-display text-base leading-none tabular-nums">
        {Math.round(info.score)}
      </span>
      {info.combo !== undefined && info.combo >= 3 && (
        <span className="text-[11px] font-extrabold text-[#A855F7]">x{info.combo}</span>
      )}
    </div>
  );
}

export function MinigameFlowOverlay({
  phase,
  minigame,
  rouletteHighlightId,
  countdownValue,
  participants,
  hudState,
  handoffRequest,
  result,
  practiceMode,
  isLastRound = false,
  currentRound = 1,
  onStartFromIntro,
  onConfirmHandoff,
  onJoystickInput,
  onRhythmPadTap,
  onContinueResult,
  onReplayPractice,
  onExitPractice,
  localPlayerId = null,
  onlineReady = null,
  onForceStart,
}: MinigameFlowOverlayProps) {
  const allGames = MinigameRegistry.getDefinitions().filter(
    (g) => participants.length >= g.minPlayers && participants.length <= g.maxPlayers,
  );
  const humanPlayers = participants.filter(
    (p) =>
      p.controlType === 'human' &&
      (localPlayerId === null || p.playerId === localPlayerId),
  );

  // 1. Selecting Roulette Wheel
  if (phase === 'selecting') {
    return (
      <div className="fixed inset-0 z-30 bg-slate-950/30 flex items-end landscape:items-center justify-center px-safe pt-safe pb-safe pointer-events-auto">
        <div className="game-panel animate-pop-in app-sheet w-full max-w-[400px] landscape:max-w-[560px] p-4 landscape:p-3 text-center max-h-full overflow-y-auto landscape:overflow-hidden">
          <div className="inline-flex items-center gap-1.5 app-chip bg-sky-100 text-[#1471e6]">
            <SparkleMagicIcon3D className="w-4 h-4" />
            <span>第 {currentRound} 輪 · 派對小遊戲抽選中</span>
          </div>

          <div className="mt-3 landscape:mt-2 grid grid-cols-5 landscape:grid-cols-6 gap-1 sm:gap-1.5">
            {allGames.map((g) => {
              const isActive = g.id === rouletteHighlightId;
              return (
                <div
                  key={g.id}
                  className={`rounded-[14px] p-1 sm:p-1.5 border-2 flex flex-col items-center gap-0.5 transition-transform duration-150 ${
                    isActive
                      ? 'bg-amber-100 border-[#FFB800] scale-110 shadow-md z-10'
                      : 'bg-white/80 border-[rgba(23,37,84,0.09)] opacity-65 scale-95'
                  }`}
                >
                  <MinigameCoverArt minigameId={g.id} className="w-8 h-8 landscape:w-7 landscape:h-7" />
                  <span className="text-[11px] font-extrabold text-[#172554] truncate w-full">
                    {g.name.slice(0, 4)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="app-title mt-3 landscape:mt-2 text-lg landscape:text-base truncate">
            {MinigameRegistry.getDefinition(rouletteHighlightId).name}
          </div>
        </div>
      </div>
    );
  }

  // 2. Cover Intro Card — 圖文玩法介紹（目的／操作步驟／得分提示／分隊），
  // 按「開始」才進 3-2-1 倒數（真人局不自動開始，見 MinigameIntro）。
  if (phase === 'cover-intro') {
    return (
      <MinigameIntro
        minigame={minigame}
        participants={participants}
        practiceMode={practiceMode}
        currentRound={currentRound}
        onStart={onStartFromIntro}
        onExitPractice={practiceMode ? onExitPractice : undefined}
        onlineReady={onlineReady}
        onForceStart={onForceStart}
      />
    );
  }

  // Fallback handoff modal (kept for interface compatibility, never triggered by simultaneous games)
  if (phase === 'handoff' && handoffRequest) {
    const nextP = participants.find((p) => p.playerId === handoffRequest.nextPlayerId);
    return (
      <div className="fixed inset-0 z-40 bg-slate-950/40 flex items-end landscape:items-center justify-center px-safe pt-safe pb-safe pointer-events-auto">
        <div className="game-panel animate-pop-in app-sheet w-full max-w-[300px] p-4 landscape:p-3.5 text-center max-h-full overflow-y-auto landscape:overflow-hidden">
          {nextP && (
            <h3 className="app-title text-xl landscape:text-lg">
              輪到 {nextP.name}
            </h3>
          )}
          <button
            type="button"
            onClick={onConfirmHandoff}
            className="game-btn game-btn-mint app-pill-btn mt-3.5 landscape:mt-2.5 w-full min-h-[48px] landscape:min-h-[46px] font-display text-base cursor-pointer"
          >
            開始
          </button>
        </div>
      </div>
    );
  }

  // 3. Countdown & Live Simultaneous Gameplay HUD
  // Corner layout (2/3/4-player games style): each player owns one corner
  // (P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right) with their
  // controls and score badge inside it; the center arena stays clear and
  // only small shared info (timer / objective) sits at the top center.
  if (phase === 'countdown' || phase === 'playing') {
    const eliminatedSet = new Set(hudState.eliminatedIds ?? []);
    const displayScores = detectTeamMode(participants)
      ? toTeamHudScores(participants, hudState.scores)
      : hudState.scores;
    const scoreByPlayerId: Record<string, CornerScoreInfo> = Object.fromEntries(
      participants.map((p) => [
        p.playerId,
        {
          score: displayScores[p.playerId] ?? 0,
          combo: hudState.comboByPlayer?.[p.playerId] ?? 0,
          eliminated: eliminatedSet.has(p.playerId),
          active: hudState.activeTurnPlayerId === p.playerId,
        },
      ]),
    );
    // Human pods carry their score badge inside the corner; everyone else
    // (AI slots, countdown before pods mount, card-tap, solo) gets a
    // standalone badge pinned to the same corner.
    const integratedIds =
      phase === 'playing' &&
      humanPlayers.length > 1 &&
      (minigame.controlKind === 'joystick-action' || minigame.controlKind === 'joystick-only' || minigame.controlKind === 'rhythm-pads' || minigame.controlKind === 'button-only' || minigame.controlKind === 'axis-buttons')
        ? new Set(humanPlayers.map((p) => p.playerId))
        : new Set<string>();
    const standaloneBadgePlayers = participants.filter((p) => !integratedIds.has(p.playerId));

    return (
      <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between pt-safe">
        {standaloneBadgePlayers.map((p) => (
          <CornerScoreBadge key={p.playerId} participant={p} info={scoreByPlayerId[p.playerId]} raised={phase === 'playing' && humanPlayers.length === 1 && minigame.controlKind !== 'swipe-touch' && minigame.controlKind !== 'touch-maker' && minigame.controlKind !== 'card-tap' && minigame.controlKind !== 'rhythm-pads'} />
        ))}

        {/* Shared info only, small and centered: timer + objective/team score */}
        <div className="w-full px-safe pt-[max(0.25rem,env(safe-area-inset-top))] flex flex-col items-center gap-1">
          <div className="flex items-center gap-2">
          {practiceMode && onExitPractice && (
            <button type="button" onClick={onExitPractice} aria-label="退出試玩回圖鑑"
              className="relative z-40 pointer-events-auto app-glass-chip app-selectable min-h-[36px] px-3 rounded-full text-[13px] font-extrabold text-rose-600 cursor-pointer">
              ✕ 退出試玩
            </button>
          )}
          <div
            className={`px-3 py-1 rounded-full font-display text-sm font-extrabold tabular-nums shrink-0 ${
              Math.max(0, Math.ceil(hudState.timeRemainingSec)) <= 5
                ? 'bg-[#FF2E54] text-white shadow animate-pulse'
                : 'app-glass-chip text-[#172554]'
            }`}
          >
            {Math.max(0, Math.ceil(hudState.timeRemainingSec))}s
          </div>
          </div>
          {(hudState.objectiveLabel || hudState.statusTag || (hudState.comboCount ?? 0) >= 2) && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-[92vw]">
              {hudState.comboCount && hudState.comboCount >= 2 ? (
                <span className="px-3 py-1 rounded-full bg-[#A855F7] text-white font-display text-[13px] font-extrabold shadow whitespace-nowrap">
                  {hudState.comboCount} COMBO
                </span>
              ) : null}
              {hudState.objectiveLabel && (
                <span className="px-3 py-1 rounded-full bg-emerald-600/95 text-white text-[13px] font-extrabold shadow max-w-[min(58vw,calc(100vw-17.5rem))] truncate">
                  {hudState.objectiveLabel}
                  {typeof hudState.teamScore === 'number'
                    ? ` · ${Math.round(hudState.teamScore)}分`
                    : ''}
                </span>
              )}
              {hudState.statusTag && (
                <span className="app-glass-dark px-3 py-1 rounded-full text-white text-[13px] font-extrabold max-w-[min(58vw,calc(100vw-17.5rem))] truncate">
                  {hudState.statusTag}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Center Countdown Banner */}
        {phase === 'countdown' && (
          <div className="flex-1 flex items-center justify-center">
            <div className="game-panel app-sheet px-8 py-4 landscape:px-7 landscape:py-3 animate-pop-in text-center">
              <div className="font-display text-5xl sm:text-6xl font-extrabold text-[#FF2E54] tabular-nums">
                {countdownValue > 0 ? countdownValue : 'GO!'}
              </div>
            </div>
          </div>
        )}

        {/* Bottom / Corner Simultaneous Controls */}
        {phase === 'playing' && (
          <div className="w-full">
            {(minigame.controlKind === 'joystick-action'
              || minigame.controlKind === 'joystick-only'
              || minigame.controlKind === 'button-only'
              || minigame.controlKind === 'axis-buttons'
             ) && (
              <MultiPlayerJoysticks
                humanPlayers={humanPlayers}
                actionLabel={minigame.actionLabel ?? getActionLabel(minigame.id)}
                scoreByPlayerId={scoreByPlayerId}
                onInputChange={onJoystickInput}
                mode={minigame.controlKind === 'button-only' ? 'button' : minigame.controlKind === 'joystick-only' ? 'joystick-only' : minigame.controlKind === 'axis-buttons' ? 'axis' : 'joystick'}
                axisByPlayerId={minigame.controlKind === 'axis-buttons'
                  ? Object.fromEntries(participants.map((p) => {
                      const mates = participants.filter((q) => q.teamIndex === p.teamIndex);
                      return [p.playerId, mates.findIndex((q) => q.playerId === p.playerId) === 0 ? 'h' : 'v'];
                    }))
                  : undefined}
              />
            )}
            {(minigame.controlKind === 'swipe-touch'
              || minigame.controlKind === 'touch-maker') && (
              <MultiPlayerSwipeLayer
                humanPlayers={humanPlayers}
                onInputChange={onJoystickInput}
                tapAction={minigame.controlKind === 'touch-maker'}
              />
            )}
            {minigame.controlKind === 'rhythm-pads' && (
              <MultiPlayerRhythmPads
                humanPlayers={humanPlayers}
                scoreByPlayerId={scoreByPlayerId}
                onTapLane={onRhythmPadTap}
              />
            )}
            {minigame.controlKind === 'card-tap' && hudState.activeTurnPlayerId && (
              <div className="pb-safe flex justify-center">
                <span className="app-glass-chip px-3.5 py-1.5 rounded-full text-[13px] font-extrabold text-[#172554]">
                  {participants.find((p) => p.playerId === hudState.activeTurnPlayerId)?.name ?? ''}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // 4. Result Podium Card
  if (phase === 'result' && result) {
    return (
      <div className="fixed inset-0 z-30 bg-slate-950/35 flex items-end justify-center px-safe pt-safe pb-safe pointer-events-auto">
        <div className="game-panel animate-pop-in app-sheet w-full max-w-[400px] landscape:max-w-[440px] p-4 landscape:p-3.5 max-h-full flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-11 h-11 landscape:w-9 landscape:h-9 rounded-[14px] bg-amber-50 flex items-center justify-center shrink-0">
                <TrophyIcon3D className="w-7 h-7 landscape:w-6 landscape:h-6" />
              </div>
              <div>
                <div className="app-section-label flex items-center gap-1.5">
                  <span>{minigame.name}</span>
                  {result.teamMode && (
                    <span className="app-chip bg-amber-100 text-amber-800 normal-case tracking-normal">
                      {result.teamMode} · {Math.round(result.teamScores?.[0] ?? 0)} :{' '}
                      {Math.round(result.teamScores?.[1] ?? 0)}
                    </span>
                  )}
                  {result.isCooperative && (
                    <span className="app-chip bg-emerald-100 text-emerald-700 normal-case tracking-normal">
                      總分 {Math.round(result.teamScore ?? 0)}
                    </span>
                  )}
                </div>
                <h3 className="app-title text-lg xl:text-xl truncate">
                  {practiceMode ? '小遊戲試玩成績' : `第 ${currentRound} 輪獎勵`}
                </h3>
              </div>
            </div>
            <MinigameCoverArt minigameId={minigame.id} className="w-11 h-11 landscape:w-9 landscape:h-9 shrink-0" />
          </div>

          <div className="mt-3 landscape:mt-2 app-group flex-1 min-h-0 overflow-y-auto landscape:overflow-hidden" style={{ overflowY: 'auto' }}>
            {result.entries.map((entry) => {
              const p = participants.find((item) => item.playerId === entry.playerId);
              if (!p) return null;
              return (
                <div
                  key={entry.playerId}
                  className={`app-row justify-between ${entry.rank === 1 ? 'bg-amber-50/80' : ''}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <RankMedalIcon rank={entry.rank} className="w-7 h-7 landscape:w-6 landscape:h-6 shrink-0" />
                    <PlayerBadgeAvatar
                      colorHex={p.colorHex}
                      hatId={p.cosmeticIds.hatId}
                      slotNumber={p.slotIndex + 1}
                      className="w-7 h-7 landscape:w-6 landscape:h-6 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="app-title text-sm truncate">
                          {p.name}
                        </span>
                        {result.teamMode && p.teamIndex !== undefined && (
                          <span
                            className="app-chip text-white"
                            style={{ backgroundColor: teamColorHex(p) ?? undefined }}
                          >
                            {teamLabel(p, result.teamMode)}
                          </span>
                        )}
                        {entry.isTied && !result.teamMode && (
                          <span className="app-chip bg-sky-100 text-[#1471e6]">
                            並列
                          </span>
                        )}
                      </div>
                      <div className="app-subtitle tabular-nums leading-tight">
                        {Math.round(entry.score)} 分
                      </div>
                    </div>
                  </div>

                  {!practiceMode && (
                    <span className="flex items-center gap-1 text-[13px] font-extrabold text-amber-800 bg-amber-100/90 px-2.5 py-1 rounded-full tabular-nums shrink-0">
                      <CoinIcon3D className="w-4 h-4" />
                      <span>+{entry.coinsAwarded}</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {practiceMode ? (
            <div className="app-footer-bar -mx-4 landscape:-mx-3.5 -mb-4 landscape:-mb-3.5 mt-3 landscape:mt-2.5 px-4 landscape:px-3.5 pt-2.5 pb-4 landscape:pb-3.5 rounded-b-[28px] flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onExitPractice}
                className="game-btn game-btn-cream flex-1 min-h-[46px] landscape:min-h-[44px] rounded-[14px] font-extrabold text-sm cursor-pointer"
              >
                返回圖鑑
              </button>
              <button
                type="button"
                onClick={onReplayPractice}
                className="game-btn game-btn-coral flex-1 min-h-[46px] landscape:min-h-[44px] rounded-[14px] font-extrabold text-sm cursor-pointer"
              >
                再玩一次
              </button>
            </div>
          ) : (
            <div className="app-footer-bar -mx-4 landscape:-mx-3.5 -mb-4 landscape:-mb-3.5 mt-3 landscape:mt-2.5 px-4 landscape:px-3.5 pt-2.5 pb-4 landscape:pb-3.5 rounded-b-[28px] shrink-0">
              <button
                type="button"
                onClick={onContinueResult}
                className="game-btn game-btn-sky app-pill-btn w-full min-h-[48px] landscape:min-h-[46px] font-display text-base cursor-pointer"
              >
                {onlineReady
                  ? onlineReady.myReady
                    ? `已準備 ✓（${onlineReady.readyCount}/${onlineReady.total}）`
                    : `我準備好了（${onlineReady.readyCount}/${onlineReady.total}）`
                  : isLastRound
                    ? '前往最終頒獎台'
                    : `開始第 ${currentRound + 1} 輪`}
              </button>
              {onlineReady?.isHost && onForceStart && (
                <button
                  type="button"
                  onClick={onForceStart}
                  className="game-btn game-btn-cream app-pill-btn mt-2 w-full min-h-[44px] text-[13px] cursor-pointer"
                >
                  房主直接繼續（不等其他人）
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
}
