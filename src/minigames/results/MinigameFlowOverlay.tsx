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
  type CornerScoreInfo,
} from '../controls/MultiPlayerJoysticks';
import { MultiPlayerRhythmPads } from '../controls/MultiPlayerRhythmPads';
import { MinigameRegistry } from '../registry/MinigameRegistry';
import {
  TEAM_COLORS,
  detectTeamMode,
  teamColorHex,
  teamLabel,
  toTeamHudScores,
} from '../core/teamMode';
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
}: {
  participant: MinigameParticipant;
  info: CornerScoreInfo;
}) {
  const slot = Math.min(Math.max(participant.slotIndex, 0), 3);
  return (
    <div
      className={`fixed z-20 pointer-events-none inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xl bg-white/95 shadow-md text-[13px] font-extrabold text-[#172554] ${CORNER_BADGE_CLASS[slot]} ${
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
          className="px-1 rounded-md text-[11px] font-extrabold text-white"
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
}: MinigameFlowOverlayProps) {
  const allGames = MinigameRegistry.getDefinitions().filter(
    (g) => participants.length >= g.minPlayers && participants.length <= g.maxPlayers,
  );
  const humanPlayers = participants.filter((p) => p.controlType === 'human');

  // 1. Selecting Roulette Wheel
  if (phase === 'selecting') {
    return (
      <div className="fixed inset-0 z-30 bg-slate-950/45 flex items-center justify-center px-safe pt-safe pb-safe pointer-events-auto">
        <div className="game-panel animate-pop-in w-full max-w-md landscape:max-w-lg rounded-[28px] p-4 sm:p-5 landscape:p-3 text-center max-h-full overflow-y-auto">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-100 text-[#1689FF] text-[13px] font-extrabold">
            <SparkleMagicIcon3D className="w-4 h-4" />
            <span>第 {currentRound} 輪 · 派對小遊戲抽選中</span>
          </div>

          <div className="mt-3 landscape:mt-2 grid grid-cols-5 gap-1 sm:gap-1.5">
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
                  <MinigameCoverArt minigameId={g.id} className="w-8 h-8 landscape:w-7 landscape:h-7" />
                  <span className="text-[11px] font-extrabold text-[#172554] truncate w-full">
                    {g.name.slice(0, 4)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-4 landscape:mt-2 font-display text-lg landscape:text-base font-extrabold text-[#172554] truncate">
            {MinigameRegistry.getDefinition(rouletteHighlightId).name}
          </div>
        </div>
      </div>
    );
  }

  // 2. Cover Intro Card
  if (phase === 'cover-intro') {
    return (
      <div className="fixed inset-0 z-30 bg-slate-950/50 flex items-center justify-center px-safe pt-safe pb-safe pointer-events-auto">
        <div className="game-panel animate-pop-in w-full max-w-sm landscape:max-w-md rounded-[28px] p-4 sm:p-5 landscape:p-3.5 text-center max-h-full flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto w-full">
          <div className="flex items-center justify-center gap-3">
            <MinigameCoverArt minigameId={minigame.id} className="w-16 h-16 landscape:w-12 landscape:h-12 shrink-0" />
            <div className="text-left min-w-0">
              <span
                className="inline-block px-2.5 py-0.5 rounded-full text-[13px] font-extrabold text-white"
                style={{ backgroundColor: minigame.accentHex }}
              >
                {minigame.categoryLabel}
              </span>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#172554] mt-1 truncate">
                {minigame.name}
              </h2>
            </div>
          </div>

          <div className="mt-3 landscape:mt-2 flex items-center justify-center gap-2 flex-wrap">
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
                <span className="text-[13px] font-extrabold text-[#172554] max-w-[64px] truncate">
                  {p.name}
                </span>
              </div>
            ))}
          </div>

          {(() => {
            const teamMode = detectTeamMode(participants);
            if (!teamMode) return null;
            const side = (idx: 0 | 1) =>
              participants.filter((p) => p.teamIndex === idx);
            const names = (idx: 0 | 1) =>
              side(idx)
                .map((p) => `P${p.slotIndex + 1} ${p.name}`)
                .join('＋');
            return (
              <div className="mt-3 landscape:mt-2 rounded-2xl border-2 border-dashed border-amber-400 bg-amber-50 px-3 py-2">
                <div className="font-display text-base font-extrabold text-[#172554]">
                  {teamMode === '2v2' ? '🤝 2v2 團隊戰' : '👑 1v3 王者挑戰'}
                </div>
                <div className="mt-1 flex items-center justify-center gap-2 text-[13px] font-extrabold flex-wrap">
                  <span style={{ color: teamMode === '1v3' ? '#B45309' : TEAM_COLORS[0] }}>
                    {teamMode === '1v3' ? `👑 王者 ${names(0)}（更強！）` : `紅隊 ${names(0)}`}
                  </span>
                  <span className="text-slate-400">VS</span>
                  <span style={{ color: TEAM_COLORS[1] }}>
                    {teamMode === '1v3' ? `挑戰者 ${names(1)}` : `藍隊 ${names(1)}`}
                  </span>
                </div>
                <div className="mt-0.5 text-[12px] font-bold text-slate-500">
                  {teamMode === '2v2'
                    ? '隊友同分同獎勵 · 腳下光圈同色就是隊友'
                    : '王者體型/力量/速度強化 · 三人合作圍攻他'}
                </div>
              </div>
            );
          })()}

          </div>
          <button
            type="button"
            onClick={onStartFromIntro}
            className="game-btn game-btn-coral mt-4 landscape:mt-2.5 w-full min-h-[48px] landscape:min-h-[44px] rounded-2xl font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer shrink-0"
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
      <div className="fixed inset-0 z-40 bg-slate-950/65 flex items-center justify-center px-safe pt-safe pb-safe pointer-events-auto">
        <div className="game-panel animate-pop-in w-full max-w-xs rounded-[28px] p-5 landscape:p-4 text-center max-h-full overflow-y-auto">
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
      (minigame.controlKind === 'joystick-action' || minigame.controlKind === 'rhythm-pads')
        ? new Set(humanPlayers.map((p) => p.playerId))
        : new Set<string>();
    const standaloneBadgePlayers = participants.filter((p) => !integratedIds.has(p.playerId));

    return (
      <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between pt-safe">
        {standaloneBadgePlayers.map((p) => (
          <CornerScoreBadge key={p.playerId} participant={p} info={scoreByPlayerId[p.playerId]} />
        ))}

        {/* Shared info only, small and centered: timer + objective/team score */}
        <div className="w-full px-safe pt-[max(0.25rem,env(safe-area-inset-top))] flex flex-col items-center gap-1">
          <div
            className={`px-2.5 py-0.5 rounded-xl font-display text-sm font-extrabold tabular-nums shadow shrink-0 ${
              Math.max(0, Math.ceil(hudState.timeRemainingSec)) <= 5
                ? 'bg-[#FF2E54] text-white animate-pulse'
                : 'game-panel text-[#0f172a]'
            }`}
          >
            {Math.max(0, Math.ceil(hudState.timeRemainingSec))}s
          </div>
          {(hudState.objectiveLabel || hudState.statusTag || (hudState.comboCount ?? 0) >= 2) && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-[92vw]">
              {hudState.comboCount && hudState.comboCount >= 2 ? (
                <span className="px-2.5 py-1 rounded-2xl bg-[#A855F7] text-white font-display text-[13px] font-extrabold shadow whitespace-nowrap">
                  {hudState.comboCount} COMBO
                </span>
              ) : null}
              {hudState.objectiveLabel && (
                <span className="px-2.5 py-1 rounded-2xl bg-emerald-600 text-white text-[13px] font-extrabold shadow max-w-[min(58vw,calc(100vw-17.5rem))] truncate">
                  {hudState.objectiveLabel}
                  {typeof hudState.teamScore === 'number'
                    ? ` · ${Math.round(hudState.teamScore)}分`
                    : ''}
                </span>
              )}
              {hudState.statusTag && (
                <span className="px-2.5 py-1 rounded-2xl bg-[#0f172a] text-white text-[13px] font-extrabold shadow max-w-[min(58vw,calc(100vw-17.5rem))] truncate">
                  {hudState.statusTag}
                </span>
              )}
            </div>
          )}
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
                scoreByPlayerId={scoreByPlayerId}
                onInputChange={onJoystickInput}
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
                <span className="game-panel px-3.5 py-1.5 rounded-full text-[13px] font-extrabold text-[#0f172a]">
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
      <div className="fixed inset-0 z-30 bg-slate-950/50 flex items-center justify-center px-safe pt-safe pb-safe pointer-events-auto">
        <div className="game-panel animate-pop-in w-full max-w-md landscape:max-w-lg rounded-[30px] p-4 sm:p-5 landscape:p-3.5 max-h-full flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-11 h-11 landscape:w-9 landscape:h-9 rounded-2xl bg-amber-50 flex items-center justify-center shrink-0">
                <TrophyIcon3D className="w-7 h-7 landscape:w-6 landscape:h-6" />
              </div>
              <div>
                <div className="text-[13px] font-extrabold text-[#1471e6] flex items-center gap-1.5">
                  <span>{minigame.name}</span>
                  {result.teamMode && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px]">
                      {result.teamMode} · {Math.round(result.teamScores?.[0] ?? 0)} :{' '}
                      {Math.round(result.teamScores?.[1] ?? 0)}
                    </span>
                  )}
                  {result.isCooperative && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[11px]">
                      總分 {Math.round(result.teamScore ?? 0)}
                    </span>
                  )}
                </div>
                <h3 className="font-display text-lg xl:text-xl font-extrabold text-[#0f172a] truncate">
                  {practiceMode ? '小遊戲試玩成績' : `第 ${currentRound} 輪獎勵`}
                </h3>
              </div>
            </div>
            <MinigameCoverArt minigameId={minigame.id} className="w-11 h-11 landscape:w-9 landscape:h-9 shrink-0" />
          </div>

          <div className="mt-3.5 landscape:mt-2 space-y-2 landscape:space-y-1.5 flex-1 min-h-0 overflow-y-auto pr-0.5 -mr-0.5">
            {result.entries.map((entry) => {
              const p = participants.find((item) => item.playerId === entry.playerId);
              if (!p) return null;
              return (
                <div
                  key={entry.playerId}
                  className={`game-card-soft px-3 landscape:px-2.5 py-2 landscape:py-1.5 rounded-2xl flex items-center justify-between gap-2 ${
                    entry.rank === 1 ? 'bg-amber-50/70' : ''
                  }`}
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
                        <span className="font-display text-sm font-extrabold text-[#0f172a] truncate">
                          {p.name}
                        </span>
                        {result.teamMode && p.teamIndex !== undefined && (
                          <span
                            className="px-1.5 py-0.5 rounded-md text-white text-[11px] font-extrabold"
                            style={{ backgroundColor: teamColorHex(p) ?? undefined }}
                          >
                            {teamLabel(p, result.teamMode)}
                          </span>
                        )}
                        {entry.isTied && !result.teamMode && (
                          <span className="px-1.5 py-0.5 rounded-md bg-sky-100 text-[#1471e6] text-[11px] font-extrabold">
                            並列
                          </span>
                        )}
                      </div>
                      <div className="text-[13px] font-bold text-slate-500 tabular-nums leading-tight">
                        {Math.round(entry.score)} 分
                      </div>
                    </div>
                  </div>

                  {!practiceMode && (
                    <span className="flex items-center gap-1 text-[13px] font-extrabold text-amber-800 bg-amber-100/90 px-2.5 py-1 rounded-xl tabular-nums shrink-0">
                      <CoinIcon3D className="w-4 h-4" />
                      <span>+{entry.coinsAwarded}</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {practiceMode ? (
            <div className="mt-4 landscape:mt-2.5 flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onExitPractice}
                className="game-btn game-btn-cream flex-1 min-h-[46px] landscape:min-h-[44px] rounded-2xl font-extrabold text-sm cursor-pointer"
              >
                返回圖鑑
              </button>
              <button
                type="button"
                onClick={onReplayPractice}
                className="game-btn game-btn-coral flex-1 min-h-[46px] landscape:min-h-[44px] rounded-2xl font-extrabold text-sm cursor-pointer"
              >
                再玩一次
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onContinueResult}
              className="game-btn game-btn-sky mt-4 landscape:mt-2.5 w-full min-h-[48px] landscape:min-h-[44px] rounded-2xl font-display font-extrabold text-base cursor-pointer shrink-0"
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
