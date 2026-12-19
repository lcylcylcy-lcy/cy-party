import { useEffect, useRef, useState } from 'react';
import type { MinigameDefinition, MinigameParticipant } from '../core/types';
import { SOLO_COLOR, TEAM_COLORS, detectTeamMode } from '../core/teamMode';
import {
  AiBotIcon3D,
  CheckBadgeIcon3D,
  CoinIcon3D,
  CompassSignpostIcon3D,
  CrossedSwordsIcon3D,
  GamepadIcon3D,
  HumanControlIcon3D,
  LogoCrownStarIcon3D,
  MusicNoteIcon3D,
  PlayBadgeIcon3D,
  PlayerBadgeAvatar,
  SparkleMagicIcon3D,
  StarIcon3D,
  TrophyIcon3D,
} from '../../ui/GameIcons';
import { MinigameCoverArt } from './MinigameCoverArt';
import {
  getMinigameIntroGuide,
  type MinigameIntroGuide,
  type MinigameIntroIcon,
} from './MinigameIntroGuide';

/** 有真人時絕不自動開始，一定要真人按「開始」；全 AI 對局沒人可按，3 秒自動開始。 */
const AI_ONLY_INTRO_SECONDS = 3;

const CORNER_LABELS = ['左下角', '右下角', '左上角', '右上角'];

interface MinigameIntroProps {
  minigame: MinigameDefinition;
  participants: MinigameParticipant[];
  practiceMode: boolean;
  currentRound: number;
  onStart: () => void;
  /** Online ready-up: everyone presses ready, host starts when all ready. */
  onlineReady?: { readyCount: number; total: number; myReady: boolean; isHost: boolean } | null;
  onForceStart?: () => void;
  onExitPractice?: () => void;
}

function StepIcon({ icon, className = 'w-6 h-6' }: { icon: MinigameIntroIcon; className?: string }) {
  switch (icon) {
    case 'move':
      return <CompassSignpostIcon3D className={className} />;
    case 'action':
      return <GamepadIcon3D className={className} />;
    case 'target':
      return <CheckBadgeIcon3D className={className} />;
    case 'coin':
      return <CoinIcon3D className={className} />;
    case 'star':
      return <StarIcon3D className={className} />;
    case 'warning':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path d="M16 4L29 27H3z" fill="#FFB800" stroke="#FFFFFF" strokeWidth="1.6" strokeLinejoin="round" />
          <rect x="14.6" y="12" width="2.8" height="8" rx="1.4" fill="#7C2D12" />
          <circle cx="16" cy="23.4" r="1.7" fill="#7C2D12" />
        </svg>
      );
    case 'team':
      return <HumanControlIcon3D className={`${className} text-[#1689FF]`} />;
    case 'crown':
      return <LogoCrownStarIcon3D className={className} />;
    case 'clock':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="17" r="11.5" fill="#FFFFFF" stroke="#1689FF" strokeWidth="2.6" />
          <path d="M16 10v7l5 3" fill="none" stroke="#172554" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12 3.5h8" stroke="#1689FF" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'heart':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path
            d="M16 27S4.5 19.6 4.5 11.8C4.5 7.9 7.4 5 11 5c2.1 0 4 1.1 5 2.8C17 6.1 18.9 5 21 5c3.6 0 6.5 2.9 6.5 6.8C27.5 19.6 16 27 16 27z"
            fill="#FF2E54"
            stroke="#FFFFFF"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'sparkle':
      return <SparkleMagicIcon3D className={className} />;
    case 'music':
      return <MusicNoteIcon3D className={className} />;
    case 'card':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <rect x="4" y="7" width="15" height="20" rx="3" fill="#FF3A5E" stroke="#FFFFFF" strokeWidth="1.6" transform="rotate(-8 11 17)" />
          <rect x="14" y="5" width="15" height="21" rx="3" fill="#FFFFFF" stroke="#1689FF" strokeWidth="1.8" transform="rotate(7 21 15)" />
          <path d="M21.5 10l1.7 3.5 3.8.5-2.8 2.7.7 3.8-3.4-1.8-3.4 1.8.7-3.8-2.8-2.7 3.8-.5z" fill="#FFB800" />
        </svg>
      );
    case 'shield':
      return <CrossedSwordsIcon3D className={className} />;
    case 'compass':
      return <CompassSignpostIcon3D className={className} />;
    case 'trophy':
      return <TrophyIcon3D className={className} />;
  }
}

function JoystickDiagram({ minigame }: { minigame: MinigameDefinition }) {
  return (
    <div className="flex items-center justify-center gap-3 landscape:gap-2" aria-hidden="true">
      <div className="relative w-[72px] h-[72px] landscape:w-11 landscape:h-11 rounded-full bg-white border-2 border-[rgba(23,37,84,0.09)] shadow-inner shrink-0">
        <span className="absolute left-1/2 top-0.5 -translate-x-1/2 text-[11px] font-black text-[rgba(23,37,84,0.42)]">▲</span>
        <span className="absolute left-1/2 bottom-0.5 -translate-x-1/2 text-[11px] font-black text-[rgba(23,37,84,0.42)]">▼</span>
        <span className="absolute left-1 top-1/2 -translate-y-1/2 text-[11px] font-black text-[rgba(23,37,84,0.42)]">◀</span>
        <span className="absolute right-1 top-1/2 -translate-y-1/2 text-[11px] font-black text-[rgba(23,37,84,0.42)]">▶</span>
        <span
          className="absolute left-[58%] top-[24%] w-8 h-8 landscape:w-6 landscape:h-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md"
          style={{ background: `linear-gradient(180deg, ${minigame.accentHex}, ${minigame.secondaryHex})` }}
        />
      </div>
      {minigame.controlKind !== 'joystick-only' && (<>
      <span className="font-display text-xl font-black text-[rgba(23,37,84,0.25)]">＋</span>
      <div className="text-center shrink-0">
        <div
          className="min-w-[92px] landscape:min-w-[78px] px-2.5 py-2.5 landscape:py-1.5 rounded-full text-white font-display text-[15px] landscape:text-[13px] font-black shadow-md border-2 border-white"
          style={{ background: `linear-gradient(180deg, ${minigame.accentHex}, ${minigame.secondaryHex})` }}
        >
          {minigame.actionLabel ?? '按鈕'}
        </div>
        <div className="mt-1 landscape:mt-0.5 text-[11px] landscape:text-[10px] font-extrabold text-[rgba(23,37,84,0.62)]">自己角落的按鈕</div>
      </div>
      </>)}
    </div>
  );
}

function AxisButtonsDiagram({ minigame }: { minigame: MinigameDefinition }) {
  const chip = (glyph: string) => (
    <span
      className="w-10 h-10 landscape:w-8 landscape:h-8 rounded-full text-white font-display text-base landscape:text-sm font-black shadow-md border-2 border-white flex items-center justify-center"
      style={{ background: `linear-gradient(180deg, ${minigame.accentHex}, ${minigame.secondaryHex})` }}
    >
      {glyph}
    </span>
  );
  return (
    <div className="flex items-center justify-center gap-3 landscape:gap-2" aria-hidden="true">
      <div className="text-center">
        <div className="flex gap-1.5 justify-center">{chip('◀')}{chip('▶')}</div>
        <div className="mt-1 text-[11px] landscape:text-[10px] font-extrabold text-[rgba(23,37,84,0.62)]">一位隊友只有左右</div>
      </div>
      <span className="font-display text-xl font-black text-[rgba(23,37,84,0.25)]">＋</span>
      <div className="text-center">
        <div className="flex gap-1.5 justify-center">{chip('▲')}{chip('▼')}</div>
        <div className="mt-1 text-[11px] landscape:text-[10px] font-extrabold text-[rgba(23,37,84,0.62)]">另一位只有上下</div>
      </div>
    </div>
  );
}

function TouchDiagram({ minigame }: { minigame: MinigameDefinition }) {
  const gestures = minigame.controlKind === 'touch-maker'
    ? ['🌀 轉圈', '↔️ 搓揉', '👆 點按', '↕️ 上下拖']
    : ['👆 手指滑動'];
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5 landscape:gap-1 max-w-[230px] mx-auto" aria-hidden="true">
      {gestures.map((g) => (
        <span
          key={g}
          className="px-2.5 py-2 landscape:px-2 landscape:py-1 rounded-full text-white font-display text-[13px] landscape:text-[11.5px] font-black shadow-md border-2 border-white whitespace-nowrap"
          style={{ background: `linear-gradient(180deg, ${minigame.accentHex}, ${minigame.secondaryHex})` }}
        >
          {g}
        </span>
      ))}
    </div>
  );
}

function RhythmDiagram() {
  const pads = [
    { label: '左', color: '#1689FF', rotate: -90 },
    { label: '上', color: '#FF2E54', rotate: 0 },
    { label: '下', color: '#0AC470', rotate: 180 },
    { label: '右', color: '#FFB800', rotate: 90 },
  ];
  return (
    <div aria-hidden="true">
      <div className="flex justify-center gap-2 mb-1">
        {pads.map((pad) => (
          <span
            key={pad.label}
            className="w-3.5 h-3.5 rounded-full border-2 border-white shadow"
            style={{ backgroundColor: pad.color }}
          />
        ))}
      </div>
      <div className="h-1 rounded-full bg-slate-700/70 mx-2 mb-1.5" />
      <div className="flex justify-center gap-1.5">
        {pads.map((pad) => (
          <div
            key={pad.label}
            className="w-11 h-11 landscape:w-8 landscape:h-8 rounded-[14px] border-2 border-white shadow flex flex-col items-center justify-center text-white"
            style={{ backgroundColor: pad.color }}
          >
            <svg
              viewBox="0 0 24 24"
              className="w-5 h-5 fill-white"
              style={{ transform: `rotate(${pad.rotate}deg)` }}
            >
              <path d="M12 3.5l7 7.5h-4.5v8.5h-5V11H5l7-7.5z" />
            </svg>
            <span className="text-[10px] leading-none font-black">{pad.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CardDiagram() {
  return (
    <div className="flex items-end justify-center gap-2" aria-hidden="true">
      <div className="w-12 h-16 landscape:w-9 landscape:h-11 rounded-[14px] bg-[#1689FF] border-2 border-white shadow-md -rotate-6 flex items-center justify-center text-white font-display text-2xl font-black">
        ?
      </div>
      <div className="w-14 h-[72px] landscape:w-10 landscape:h-12 rounded-[14px] bg-amber-50 border-[3px] border-[#FFB800] shadow-md flex flex-col items-center justify-center">
        <StarIcon3D className="w-8 h-8" />
        <span className="text-[10px] font-black text-amber-700">配對</span>
      </div>
      <div className="w-14 h-[72px] landscape:w-10 landscape:h-12 rounded-[14px] bg-amber-50 border-[3px] border-[#FFB800] shadow-md rotate-3 flex flex-col items-center justify-center">
        <StarIcon3D className="w-8 h-8" />
        <span className="text-[10px] font-black text-amber-700">配對</span>
      </div>
    </div>
  );
}

function ControlDiagram({
  minigame,
  guide,
}: {
  minigame: MinigameDefinition;
  guide: MinigameIntroGuide;
}) {
  return (
    <div
      className="rounded-[20px] border-2 px-2.5 py-2 landscape:py-1.5 shrink-0"
      style={{
        borderColor: `${minigame.accentHex}55`,
        background: `linear-gradient(180deg, ${minigame.accentHex}14, ${minigame.secondaryHex}0d)`,
      }}
    >
      <div className="min-h-[76px] landscape:min-h-[44px] flex items-center justify-center">
        {minigame.controlKind === 'rhythm-pads' ? (
          <RhythmDiagram />
        ) : minigame.controlKind === 'card-tap' ? (
          <CardDiagram />
        ) : minigame.controlKind === 'axis-buttons' ? (
          <AxisButtonsDiagram minigame={minigame} />
        ) : minigame.controlKind === 'swipe-touch' || minigame.controlKind === 'touch-maker' ? (
          <TouchDiagram minigame={minigame} />
        ) : (
          <JoystickDiagram minigame={minigame} />
        )}
      </div>
      <div className="mt-1 landscape:mt-0.5 text-center app-title text-[15px] landscape:text-[13px]">
        {guide.controlTitle}
      </div>
      <p className="mt-0.5 text-center app-subtitle landscape:text-[11.5px] landscape:leading-tight">
        {guide.controlText}
      </p>
    </div>
  );
}

function ParticipantChip({ participant }: { participant: MinigameParticipant }) {
  const slot = Math.min(Math.max(participant.slotIndex, 0), 3);
  const isHuman = participant.controlType === 'human';
  return (
    <div className="flex items-center gap-1.5 min-w-0 rounded-[14px] bg-white/85 border border-[rgba(23,37,84,0.09)] px-1.5 py-1 landscape:py-0.5 shadow-xs">
      <PlayerBadgeAvatar
        colorHex={participant.colorHex}
        hatId={participant.cosmeticIds.hatId}
        slotNumber={participant.slotIndex + 1}
        className="w-6 h-6 landscape:w-5 landscape:h-5 shrink-0"
      />
      <div className="min-w-0 leading-tight">
        <div className="text-[12.5px] landscape:text-[11.5px] font-black text-[#172554] truncate">
          P{participant.slotIndex + 1} {participant.name}
        </div>
        <div className="flex items-center gap-1 text-[10.5px] font-extrabold text-[rgba(23,37,84,0.62)]">
          <span>{CORNER_LABELS[slot]}</span>
          <span className={`inline-flex items-center gap-0.5 ${isHuman ? 'text-emerald-600' : 'text-[rgba(23,37,84,0.42)]'}`}>
            {isHuman ? <HumanControlIcon3D className="w-3 h-3" /> : <AiBotIcon3D className="w-3 h-3" />}
            {isHuman ? '真人' : 'AI'}
          </span>
        </div>
      </div>
    </div>
  );
}

function ParticipantRoster({ participants }: { participants: MinigameParticipant[] }) {
  return (
    <div className="app-card px-2 py-1.5 landscape:py-1 flex-1 min-h-0">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="app-section-label">參賽者</span>
        <span className="text-[11px] font-extrabold text-[rgba(23,37,84,0.62)]">每人拿自己那一角</span>
      </div>
      <div className="mt-1 grid grid-cols-2 gap-1">
        {participants.map((p) => (
          <ParticipantChip key={p.playerId} participant={p} />
        ))}
      </div>
    </div>
  );
}

function TeamStrip({
  participants,
  guide,
}: {
  participants: MinigameParticipant[];
  guide: MinigameIntroGuide;
}) {
  const teamMode = detectTeamMode(participants);
  if (!teamMode) return null;

  const sides = ([0, 1] as const).map((teamIndex) => ({
    teamIndex,
    members: participants.filter((p) => p.teamIndex === teamIndex),
    color: teamMode === '1v3' && teamIndex === 0 ? SOLO_COLOR : TEAM_COLORS[teamIndex],
    label:
      teamMode === '1v3'
        ? teamIndex === 0
          ? '👑 王者（分數 ×2）'
          : '🔵 挑戰者三人組'
        : teamIndex === 0
          ? '🔴 紅隊'
          : '🔵 藍隊',
  }));

  const sideBox = (side: (typeof sides)[number]) => (
    <div
      key={side.teamIndex}
      className="rounded-[14px] bg-white/95 border-l-[6px] px-2 landscape:px-1.5 py-1 landscape:py-0.5 min-w-0"
      style={{ borderLeftColor: side.color }}
    >
      <div className="flex items-center gap-x-2 gap-y-0.5 flex-wrap">
        <span className="text-[13px] landscape:text-[12px] leading-tight font-black whitespace-nowrap" style={{ color: side.color }}>
          {side.label}
        </span>
        {side.members.map((p) => (
          <span
            key={p.playerId}
            className="inline-flex items-center gap-1 landscape:gap-0.5 text-[12.5px] landscape:text-[11.5px] leading-tight font-extrabold text-[#172554] whitespace-nowrap"
          >
            <PlayerBadgeAvatar
              colorHex={p.colorHex}
              hatId={p.cosmeticIds.hatId}
              slotNumber={p.slotIndex + 1}
              className="w-5 h-5 landscape:w-4 landscape:h-4"
            />
            P{p.slotIndex + 1} {p.name}
            <span className="text-[10px] text-[rgba(23,37,84,0.42)]">
              {CORNER_LABELS[Math.min(Math.max(p.slotIndex, 0), 3)]}
              {p.controlType === 'human' ? '・真人' : '・AI'}
            </span>
          </span>
        ))}
      </div>
    </div>
  );

  return (
    <div className="shrink-0 rounded-[20px] bg-amber-50/90 border-2 border-dashed border-amber-300 px-2 py-1.5 landscape:py-1">
      <div className="grid grid-cols-1 landscape:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)_minmax(0,1fr)] items-stretch gap-1.5">
        {sideBox(sides[0])}
        <div className="flex flex-col items-center justify-center text-center px-1 min-w-0">
          <span className="font-display text-[13px] landscape:text-[12px] leading-tight font-black text-[#172554]">
            {teamMode === '2v2' ? '🤝 2v2 分隊' : '👑 1v3 分隊'}
            <span className="ml-1.5 text-[11px] font-extrabold text-[rgba(23,37,84,0.62)]">看隊伍色找隊友</span>
          </span>
          {guide.teamNote && (
            <p className="mt-0.5 text-[11.5px] landscape:text-[10.5px] leading-snug landscape:leading-tight font-bold text-amber-900">{guide.teamNote}</p>
          )}
        </div>
        {sideBox(sides[1])}
      </div>
    </div>
  );
}

export function MinigameIntro({
  minigame,
  participants,
  practiceMode,
  currentRound,
  onStart,
  onlineReady = null,
  onForceStart,
  onExitPractice,
}: MinigameIntroProps) {
  const guide = getMinigameIntroGuide(minigame.id);
  const hasHuman = participants.some((p) => p.controlType === 'human');
  const totalSeconds = AI_ONLY_INTRO_SECONDS;
  const [remainingMs, setRemainingMs] = useState(totalSeconds * 1000);
  const onStartRef = useRef(onStart);
  const startedRef = useRef(false);
  onStartRef.current = onStart;

  const startOnce = () => {
    if (onlineReady) { onStartRef.current(); return; }
    if (startedRef.current) return;
    startedRef.current = true;
    onStartRef.current();
  };

  useEffect(() => {
    startedRef.current = false;
    // 有真人：不設任何自動開始計時，等真人按「開始」。
    if (hasHuman) return;
    const totalMs = totalSeconds * 1000;
    const deadline = performance.now() + totalMs;
    setRemainingMs(totalMs);
    const timer = window.setInterval(() => {
      const left = Math.max(0, deadline - performance.now());
      setRemainingMs(left);
      if (left <= 0) {
        window.clearInterval(timer);
        if (!startedRef.current) {
          startedRef.current = true;
          onStartRef.current();
        }
      }
    }, 100);
    return () => window.clearInterval(timer);
    // 只依小遊戲與是否有人重置；onStart 用 ref，避免父層重渲染把倒數歸零。
  }, [minigame.id, hasHuman, totalSeconds]);

  const remainingSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const progress = Math.max(0, Math.min(1, remainingMs / (totalSeconds * 1000)));

  return (
    <div className="fixed inset-0 z-30 bg-slate-950/35 flex items-end landscape:items-center justify-center px-safe pt-safe pb-safe pointer-events-auto">
      <section
        className="game-panel app-sheet w-full max-w-[820px] landscape:max-w-[800px] h-[min(100%,800px)] landscape:max-h-[378px] p-3 landscape:p-2 flex flex-col gap-2 landscape:gap-1.5 overflow-hidden"
        aria-label={`${minigame.name}玩法介紹`}
      >
        {/* 標題＋封面＋一句話目的 */}
        <header className="flex items-center gap-3 landscape:gap-2.5 shrink-0 min-w-0">
          <MinigameCoverArt
            minigameId={minigame.id}
            className="w-[68px] h-[68px] landscape:w-[46px] landscape:h-[46px] shrink-0 drop-shadow-md"
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="app-chip text-white" style={{ backgroundColor: minigame.accentHex }}>
                {minigame.categoryLabel}
              </span>
              <span className="app-chip bg-[rgba(23,37,84,0.08)] text-[rgba(23,37,84,0.62)] tabular-nums">
                約 {minigame.durationSeconds} 秒
              </span>
              <span className="app-chip bg-sky-100 text-[#1471e6]">
                {practiceMode ? '小遊戲試玩' : `第 ${currentRound} 輪小遊戲`}
              </span>
            </div>
            <h2 className="app-title mt-1 landscape:mt-0.5 text-[28px] landscape:text-[23px] leading-none truncate">
              {minigame.name}
            </h2>
            <p
              className="mt-1 landscape:mt-0.5 flex items-center gap-1.5 text-[18px] landscape:text-[15px] leading-tight font-black"
              style={{ color: minigame.secondaryHex }}
            >
              <TrophyIcon3D className="w-5 h-5 landscape:w-4 landscape:h-4 shrink-0" />
              <span>{guide.goal}</span>
            </p>
          </div>
        </header>

        <TeamStrip participants={participants} guide={guide} />

        {/* 左：操作示意＋參賽者；右：三步驟＋得分提示。團隊戰分隊在上方橫幅。 */}
        <div className="flex-1 min-h-0 grid grid-cols-1 landscape:grid-cols-[208px_minmax(0,1fr)] gap-2 landscape:gap-1.5 overflow-y-auto landscape:overflow-hidden pr-0.5 landscape:pr-0">
          <div className="flex flex-col gap-1.5 min-h-0">
            <ControlDiagram minigame={minigame} guide={guide} />
            {detectTeamMode(participants) ? (
              <div className="app-card px-2.5 py-1.5 landscape:py-1 text-center">
                <div className="app-section-label">操作位置</div>
                <div className="mt-0.5 text-[11.5px] leading-snug font-extrabold text-[rgba(23,37,84,0.62)]">
                  P1 左下・P2 右下・P3 左上・P4 右上
                </div>
              </div>
            ) : (
              <ParticipantRoster participants={participants} />
            )}
          </div>

          <div className="flex flex-col gap-2 landscape:gap-1.5 min-w-0 min-h-0">
            <ol className="flex-1 min-h-0 grid grid-cols-1 min-[560px]:grid-cols-3 gap-2 landscape:gap-1.5 list-none m-0 p-0">
              {guide.steps.map((step, index) => (
                <li
                  key={step.title}
                  className="app-card relative px-3 py-2.5 landscape:px-2.5 landscape:py-1.5 overflow-hidden"
                  style={{ color: '#172554' }}
                >
                  <span
                    className="absolute right-2 top-1 font-display text-[34px] leading-none font-black opacity-10"
                    style={{ color: minigame.accentHex }}
                    aria-hidden="true"
                  >
                    {index + 1}
                  </span>
                  <div
                    className="w-10 h-10 landscape:w-7 landscape:h-7 rounded-[14px] flex items-center justify-center border-2 border-white shadow"
                    style={{ backgroundColor: `${minigame.accentHex}1f` }}
                  >
                    <StepIcon icon={step.icon} className="w-6 h-6 landscape:w-5 landscape:h-5" />
                  </div>
                  <h3 className="app-title mt-1.5 landscape:mt-1 text-[17px] landscape:text-[14px]">
                    <span style={{ color: minigame.accentHex }}>{index + 1}. </span>
                    {step.title}
                  </h3>
                  <p className="mt-1 landscape:mt-0.5 text-[14px] landscape:text-[12px] leading-snug landscape:leading-[1.25] font-bold" style={{ color: 'rgba(23,37,84,0.72)' }}>
                    {step.text}
                  </p>
                </li>
              ))}
            </ol>

            <div className="shrink-0 flex items-center gap-1.5 flex-wrap rounded-[14px] bg-amber-50/90 border border-amber-200 px-2.5 py-1.5 landscape:py-1">
              <span className="inline-flex items-center gap-1 text-[13px] landscape:text-[12px] font-black text-amber-800 shrink-0">
                <SparkleMagicIcon3D className="w-4 h-4" />
                得分小提示
              </span>
              {guide.scoreTips.map((tip) => (
                <span
                  key={tip}
                  className="px-2.5 py-0.5 rounded-full bg-white border border-amber-200 text-[13px] landscape:text-[12px] font-extrabold text-[#172554] whitespace-nowrap"
                >
                  {tip}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* 真人局等按開始（不自動）；全 AI 才顯示自動開始倒數 */}
        <footer className="app-footer-bar shrink-0 -mx-3 landscape:-mx-2 -mb-3 landscape:-mb-2 px-3 landscape:px-2.5 pt-2 landscape:pt-1.5 pb-3 landscape:pb-2 rounded-b-[28px] flex items-center gap-3 landscape:gap-2.5">
          <div className="flex-1 min-w-0">
            {hasHuman ? (
              <span className="app-subtitle landscape:text-[13px]">
                {onlineReady
                  ? `連線準備中 ${onlineReady.readyCount}/${onlineReady.total} 人已準備，全員準備就開始`
                  : '看完玩法，按「開始」才會進入倒數'}
              </span>
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="app-subtitle truncate">
                    全 AI 對局，自動開始
                  </span>
                  <span className="font-display text-[15px] font-black text-[#172554] tabular-nums whitespace-nowrap">
                    {remainingSeconds} 秒後自動開始
                  </span>
                </div>
                <div
                  className="mt-1 h-2 rounded-full bg-[rgba(23,37,84,0.1)] overflow-hidden"
                  role="progressbar"
                  aria-label="自動開始倒數"
                  aria-valuemin={0}
                  aria-valuemax={totalSeconds}
                  aria-valuenow={remainingSeconds}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-100 ease-linear"
                    style={{
                      width: `${progress * 100}%`,
                      background: `linear-gradient(90deg, ${minigame.accentHex}, ${minigame.secondaryHex})`,
                    }}
                  />
                </div>
              </>
            )}
          </div>
          {practiceMode && onExitPractice && (
            <button type="button" onClick={onExitPractice}
              className="game-btn game-btn-cream app-pill-btn min-h-[44px] px-4 text-[14px] text-rose-600 shrink-0 cursor-pointer">
              ✕ 退出試玩
            </button>
          )}
          <button
            type="button"
            onClick={startOnce}
            className="game-btn game-btn-coral app-pill-btn w-[42%] max-w-[220px] landscape:w-[210px] min-h-[52px] landscape:min-h-[44px] font-display text-[19px] landscape:text-[17px] cursor-pointer shrink-0"
          >
            <PlayBadgeIcon3D className="w-6 h-6" />
            <span>{onlineReady ? (onlineReady.myReady ? '已準備 ✓' : '我準備好了') : '開始'}</span>
          </button>
          {onlineReady?.isHost && onForceStart && (
            <button type="button" onClick={onForceStart}
              className="game-btn game-btn-cream app-pill-btn min-h-[44px] px-4 text-[13px] shrink-0 cursor-pointer">
              直接開始
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
