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
import { MultiPlayerJoysticks } from '../controls/MultiPlayerJoysticks';
import { MultiPlayerRhythmPads } from '../controls/MultiPlayerRhythmPads';
import { MinigameRegistry } from '../registry/MinigameRegistry';
import { MinigameCoverArt } from './MinigameCoverArt';
import {
  CoinIcon3D,
  PlayBadgeIcon3D,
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
}

function getActionLabel(minigameId: MinigameId): string {
  if (minigameId === 'bump-arena') return '衝刺撞';
  if (minigameId === 'coin-rush') return '跳衝刺';
  return '跳躍';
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
}: MinigameFlowOverlayProps) {
  const allGames = MinigameRegistry.getDefinitions();
  const humanPlayers = participants.filter((p) => p.controlType === 'human');

  // 1. Selecting Roulette Wheel
  if (phase === 'selecting') {
    return (
      <div className="fixed inset-0 z-30 bg-slate-950/45 flex items-center justify-center p-4 pointer-events-auto">
        <div className="game-panel animate-pop-in w-full max-w-md rounded-[28px] p-4 sm:p-5 text-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-100 text-[#1689FF] text-xs font-extrabold">
            <SparkleMagicIcon3D className="w-4 h-4" />
            <span>第 {currentRound} 輪 · 派對小遊戲抽選中</span>
          </div>

          <div className="mt-3 grid grid-cols-5 gap-1 sm:gap-1.5">
            {allGames.map((g) => {
              const isActive = g.id === rouletteHighlightId;
              return (
                <div
                  key={g.id}
                  className={`rounded-xl p-1 sm:p-1.5 border-2 flex flex-col items-center gap-0.5 transition-transform duration-150 ${
                    isActive
                      ? 'bg-amber-100 border-[#FFB800] scale-110 shadow-md z-10'
                      : 'bg-white border-slate-200 opacity-65 scale-95'
                  }`}
                >
                  <MinigameCoverArt minigameId={g.id} className="w-8 h-8 sm:w-9 sm:h-9" />
                  <span className="text-[9px] font-extrabold text-[#172554] truncate w-full">
                    {g.name.slice(0, 4)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-4 font-display text-lg font-extrabold text-[#172554]">
            {MinigameRegistry.getDefinition(rouletteHighlightId).name}
          </div>
        </div>
      </div>
    );
  }

  // 2. Cover Intro Card
  if (phase === 'cover-intro') {
    return (
      <div className="fixed inset-0 z-30 bg-slate-950/50 flex items-center justify-center p-3 sm:p-4 pointer-events-auto">
        <div className="game-panel animate-pop-in w-full max-w-sm rounded-[28px] p-4 sm:p-5 text-center">
          <div className="flex items-center justify-center gap-3">
            <MinigameCoverArt minigameId={minigame.id} className="w-16 h-16 shrink-0" />
            <div className="text-left min-w-0">
              <span
                className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold text-white"
                style={{ backgroundColor: minigame.accentHex }}
              >
                {minigame.categoryLabel}
              </span>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#172554] mt-1 truncate">
                {minigame.name}
              </h2>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-center gap-2 flex-wrap">
            {participants.map((p) => (
              <div
                key={p.playerId}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 shadow-xs"
              >
                <PlayerBadgeAvatar
                  colorHex={p.colorHex}
                  hatId={p.cosmeticIds.hatId}
                  slotNumber={p.slotIndex + 1}
                  className="w-5 h-5"
                />
                <span className="text-xs font-extrabold text-[#172554] max-w-[64px] truncate">
                  {p.name}
                </span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={onStartFromIntro}
            className="game-btn game-btn-coral mt-4 w-full min-h-[48px] rounded-2xl font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
          >
            <PlayBadgeIcon3D className="w-6 h-6" />
            <span>全員準備開戰！</span>
          </button>
        </div>
      </div>
    );
  }

  // Fallback handoff modal (kept for interface compatibility, never triggered by simultaneous games)
  if (phase === 'handoff' && handoffRequest) {
    const nextP = participants.find((p) => p.playerId === handoffRequest.nextPlayerId);
    return (
      <div className="fixed inset-0 z-40 bg-slate-950/65 flex items-center justify-center p-4 pointer-events-auto">
        <div className="game-panel animate-pop-in w-full max-w-xs rounded-[28px] p-5 text-center">
          {nextP && (
            <h3 className="font-display text-xl font-extrabold text-[#172554]">
              輪到 {nextP.name}
            </h3>
          )}
          <button
            type="button"
            onClick={onConfirmHandoff}
            className="game-btn game-btn-mint mt-4 w-full min-h-[48px] rounded-2xl font-display font-extrabold text-base cursor-pointer"
          >
            開始
          </button>
        </div>
      </div>
    );
  }

  // 3. Countdown & Live Simultaneous Gameplay HUD
  if (phase === 'countdown' || phase === 'playing') {
    const eliminatedSet = new Set(hudState.eliminatedIds ?? []);

    return (
      <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between pt-safe">
        {/* Compact Top Bar: Timer + Scores */}
        <div className="w-full px-2.5 sm:px-5 pt-1 flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {participants.map((p) => {
              const score = Math.round(hudState.scores[p.playerId] ?? 0);
              const isActive = hudState.activeTurnPlayerId === p.playerId;
              const isOut = eliminatedSet.has(p.playerId);
              const combo = hudState.comboByPlayer?.[p.playerId] ?? 0;
              return (
                <div
                  key={p.playerId}
                  className={`game-panel px-2.5 py-1 rounded-2xl flex items-center gap-1.5 transition-transform ${
                    isOut
                      ? 'opacity-50'
                      : isActive
                        ? 'ring-2 ring-[#FFB800] scale-105'
                        : ''
                  }`}
                >
                  <PlayerBadgeAvatar
                    colorHex={p.colorHex}
                    hatId={p.cosmeticIds.hatId}
                    slotNumber={p.slotIndex + 1}
                    className="w-5 h-5 shrink-0"
                  />
                  <span className="text-[11px] font-extrabold text-[#0f172a] max-w-[52px] truncate hidden sm:inline">
                    {p.name}
                  </span>
                  <span className="font-display text-xs sm:text-sm font-extrabold text-[#0f172a] tabular-nums">
                    {score}
                  </span>
                  {combo >= 3 && (
                    <span className="text-[10px] font-extrabold text-[#A855F7]">
                      x{combo}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {hudState.comboCount && hudState.comboCount >= 2 ? (
              <span className="px-2.5 py-1 rounded-2xl bg-[#A855F7] text-white font-display text-xs font-extrabold shadow">
                {hudState.comboCount} COMBO
              </span>
            ) : null}
            {hudState.objectiveLabel && (
              <span className="px-2.5 py-1 rounded-2xl bg-emerald-600 text-white text-[11px] sm:text-xs font-extrabold shadow whitespace-nowrap">
                {hudState.objectiveLabel}
                {typeof hudState.teamScore === 'number' ? ` · ${Math.round(hudState.teamScore)}分` : ''}
              </span>
            )}
            {hudState.statusTag && (
              <span className="px-2.5 py-1 rounded-2xl bg-[#0f172a] text-white text-[11px] sm:text-xs font-extrabold shadow max-w-[180px] truncate">
                {hudState.statusTag}
              </span>
            )}
            <div
              className={`px-3 py-1 rounded-2xl font-display text-base sm:text-lg font-extrabold tabular-nums shadow ${
                Math.max(0, Math.ceil(hudState.timeRemainingSec)) <= 5
                  ? 'bg-[#FF2E54] text-white animate-pulse'
                  : 'game-panel text-[#0f172a]'
              }`}
            >
              {Math.max(0, Math.ceil(hudState.timeRemainingSec))}s
            </div>
          </div>
        </div>

        {/* Center Countdown Banner */}
        {phase === 'countdown' && (
          <div className="flex-1 flex items-center justify-center">
            <div className="game-panel px-8 py-4 rounded-[32px] animate-pop-in text-center">
              <div className="font-display text-5xl sm:text-6xl font-extrabold text-[#FF2E54] tabular-nums">
                {countdownValue > 0 ? countdownValue : 'GO!'}
              </div>
            </div>
          </div>
        )}

        {/* Bottom / Corner Simultaneous Controls */}
        {phase === 'playing' && (
          <div className="w-full">
            {minigame.controlKind === 'joystick-action' && (
              <MultiPlayerJoysticks
                humanPlayers={humanPlayers}
                actionLabel={minigame.actionLabel ?? getActionLabel(minigame.id)}
                onInputChange={onJoystickInput}
              />
            )}
            {minigame.controlKind === 'rhythm-pads' && (
              <MultiPlayerRhythmPads humanPlayers={humanPlayers} onTapLane={onRhythmPadTap} />
            )}
            {minigame.controlKind === 'card-tap' && hudState.activeTurnPlayerId && (
              <div className="pb-safe flex justify-center">
                <span className="game-panel px-3.5 py-1.5 rounded-full text-xs font-extrabold text-[#0f172a]">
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
      <div className="fixed inset-0 z-30 bg-slate-950/50 flex items-center justify-center p-3 sm:p-4 pointer-events-auto">
        <div className="game-panel animate-pop-in w-full max-w-md rounded-[30px] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-11 h-11 rounded-2xl bg-amber-50 flex items-center justify-center shrink-0">
                <TrophyIcon3D className="w-7 h-7" />
              </div>
              <div>
                <div className="text-[11px] font-extrabold text-[#1471e6] flex items-center gap-1.5">
                  <span>{minigame.name}</span>
                  {result.isCooperative && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px]">
                      總分 {Math.round(result.teamScore ?? 0)}
                    </span>
                  )}
                </div>
                <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#0f172a]">
                  {practiceMode ? '小遊戲試玩成績' : `第 ${currentRound} 輪獎勵`}
                </h3>
              </div>
            </div>
            <MinigameCoverArt minigameId={minigame.id} className="w-11 h-11 shrink-0" />
          </div>

          <div className="mt-3.5 space-y-2">
            {result.entries.map((entry) => {
              const p = participants.find((item) => item.playerId === entry.playerId);
              if (!p) return null;
              return (
                <div
                  key={entry.playerId}
                  className={`game-card-soft px-3 py-2 rounded-2xl flex items-center justify-between gap-2 ${
                    entry.rank === 1 ? 'bg-amber-50/70' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <RankMedalIcon rank={entry.rank} className="w-7 h-7 shrink-0" />
                    <PlayerBadgeAvatar
                      colorHex={p.colorHex}
                      hatId={p.cosmeticIds.hatId}
                      slotNumber={p.slotIndex + 1}
                      className="w-7 h-7 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display text-sm font-extrabold text-[#0f172a] truncate">
                          {p.name}
                        </span>
                        {entry.isTied && (
                          <span className="px-1.5 py-0.5 rounded-md bg-sky-100 text-[#1471e6] text-[10px] font-extrabold">
                            並列
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-bold text-slate-500 tabular-nums">
                        {Math.round(entry.score)} 分
                      </div>
                    </div>
                  </div>

                  {!practiceMode && (
                    <span className="flex items-center gap-1 text-xs font-extrabold text-amber-800 bg-amber-100/90 px-2.5 py-1 rounded-xl tabular-nums shrink-0">
                      <CoinIcon3D className="w-4 h-4" />
                      <span>+{entry.coinsAwarded}</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {practiceMode ? (
            <div className="mt-4 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onExitPractice}
                className="game-btn game-btn-cream flex-1 min-h-[46px] rounded-2xl font-extrabold text-sm cursor-pointer"
              >
                返回圖鑑
              </button>
              <button
                type="button"
                onClick={onReplayPractice}
                className="game-btn game-btn-coral flex-1 min-h-[46px] rounded-2xl font-extrabold text-sm cursor-pointer"
              >
                再玩一次
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onContinueResult}
              className="game-btn game-btn-sky mt-4 w-full min-h-[48px] rounded-2xl font-display font-extrabold text-base cursor-pointer"
            >
              {isLastRound ? '前往最終頒獎台' : `開始第 ${currentRound + 1} 輪`}
            </button>
          )}
        </div>
      </div>
    );
  }

  return null;
}
