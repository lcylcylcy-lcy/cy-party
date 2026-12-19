import { Eye, Shuffle, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BoardRegistry } from '../board/BoardRegistry';
import type { PartyGameRules } from '../match/MatchData';
import {
  MINIGAME_REWARD_TIER_META,
  PartyModeManager,
} from '../party/PartyModeManager';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_COLORS,
} from '../players/PlayerManager';
import type { AiDifficulty, PlayerConfig, PlayerControlType } from '../players/types';
import {
  BoardProgressionService,
  type PlayerProgressionData,
} from '../progression/BoardProgressionService';
import {
  AiBotIcon3D,
  BackArrowIcon3D,
  CheckBadgeIcon3D,
  CoinIcon3D,
  GamepadIcon3D,
  HumanControlIcon3D,
  IslandMapIcon3D,
  PlayBadgeIcon3D,
  PlayerBadgeAvatar,
  PlusBadgeIcon3D,
  StarIcon3D,
  WardrobeIcon3D,
} from './GameIcons';

export type PartySetupStep = 'players' | 'rules';

interface PlayerSetupScreenProps {
  players: PlayerConfig[];
  selectedSlotIndex: number;
  rules: PartyGameRules;
  progression?: PlayerProgressionData;
  initialStep?: PartySetupStep;
  onStepChange?: (step: PartySetupStep) => void;
  onSelectSlot: (index: number) => void;
  onAddPlayer: () => void;
  onRemovePlayer: (index: number) => void;
  onUpdatePlayerName: (index: number, name: string) => void;
  onUpdatePlayerControl: (index: number, control: PlayerControlType) => void;
  onUpdatePlayerDifficulty: (index: number, difficulty: AiDifficulty) => void;
  onUpdatePlayerColor: (index: number, colorId: string) => void;
  onOpenWardrobeForPlayer: (index: number) => void;
  onOpenBoardPreview?: (boardId: string) => void;
  onUpdateRules: (partial: Partial<PartyGameRules>) => void;
  onStartBoardMatch: () => void;
  onBack: () => void;
  onPlaySfx: (name: 'tap' | 'confirm') => void;
}

const DIFFICULTY_CHIP: Record<string, string> = {
  easy: 'bg-emerald-500 text-white',
  normal: 'bg-sky-500 text-white',
  hard: 'bg-amber-500 text-white',
};

/** Compact iOS-style switch; same toggle handler as before, native look. */
function RuleSwitch({
  label,
  enabled,
  onToggle,
}: {
  label: string;
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      <span className="text-[12px] font-extrabold text-[#172554]">{label}</span>
      <button
        type="button"
        aria-pressed={enabled}
        aria-label={`${label}${enabled ? '開啟' : '關閉'}`}
        onClick={onToggle}
        className="app-pill-btn relative w-11 h-[26px] shrink-0"
        style={{
          backgroundColor: enabled ? '#0AC470' : 'rgba(23,37,84,0.18)',
          boxShadow: 'inset 0 1px 3px rgba(15,23,42,0.18)',
        }}
      >
        <span
          aria-hidden="true"
          className="absolute top-[3px] left-[3px] w-5 h-5 rounded-full bg-white shadow transition-transform duration-200"
          style={{ transform: enabled ? 'translateX(18px)' : 'translateX(0)' }}
        />
      </button>
      <span className="text-[11px] font-extrabold text-[#172554]/55 w-3">
        {enabled ? '開' : '關'}
      </span>
    </span>
  );
}

export function PlayerSetupScreen({
  players,
  selectedSlotIndex,
  rules,
  progression: _progression,
  initialStep = 'players',
  onStepChange,
  onSelectSlot,
  onAddPlayer,
  onRemovePlayer,
  onUpdatePlayerName,
  onUpdatePlayerControl,
  onUpdatePlayerDifficulty,
  onUpdatePlayerColor,
  onOpenWardrobeForPlayer,
  onOpenBoardPreview,
  onUpdateRules,
  onStartBoardMatch,
  onBack,
  onPlaySfx,
}: PlayerSetupScreenProps) {
  const [step, setStep] = useState<PartySetupStep>(initialStep);
  const boardConfigs = BoardRegistry.getAllConfigs();
  const activeBoard = boardConfigs.find((b) => b.id === rules.boardId) ?? boardConfigs[0];

  // Short-landscape phones (e.g. 844x390): one row of cards incl. the add tile.
  const setupItemCount = players.length + (players.length < MAX_PLAYERS ? 1 : 0);
  const setupGridCols =
    setupItemCount >= 4
      ? '[@media(orientation:landscape)_and_(max-height:500px)]:grid-cols-4'
      : setupItemCount === 3
        ? '[@media(orientation:landscape)_and_(max-height:500px)]:grid-cols-3'
        : '[@media(orientation:landscape)_and_(max-height:500px)]:grid-cols-2';

  const switchStep = (next: PartySetupStep) => {
    setStep(next);
    onStepChange?.(next);
  };

  return (
    <div className="pointer-events-auto w-full max-w-5xl mx-auto mt-auto pb-safe animate-pop-in">
      {/* Bottom glass sheet: compact enough that the 3D characters stay
          visible above it. Landscape (844x390) fits in one screen with no
          scrolling; notch/home-indicator insets come from the parent shell
          (px-safe / pb-safe) plus pb-safe above. */}
      <div style={{ background: 'rgba(255,255,255,0.55)' }} className="game-panel app-sheet overflow-hidden flex flex-col max-h-[76dvh] sm:max-h-[62dvh] [@media(orientation:landscape)_and_(max-height:500px)]:max-h-none">
        {/* Header: back (left thumb) · step segmented control · action */}
        <div className="flex flex-wrap [@media(orientation:landscape)_and_(max-height:500px)]:flex-nowrap items-center justify-between gap-2 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1.5 px-3 sm:px-4 [@media(orientation:landscape)_and_(max-height:500px)]:px-3 pt-3 [@media(orientation:landscape)_and_(max-height:500px)]:pt-1.5 pb-2 [@media(orientation:landscape)_and_(max-height:500px)]:pb-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              onPlaySfx('tap');
              if (step === 'rules') {
                switchStep('players');
              } else {
                onBack();
              }
            }}
            className="app-pill-btn game-btn game-btn-cream order-1 min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[32px] px-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-3 text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] whitespace-nowrap"
          >
            <BackArrowIcon3D className="w-4 h-4 shrink-0" />
            <span>{step === 'rules' ? '玩家設定' : '返回'}</span>
          </button>

          <div className="app-seg order-3 sm:order-none w-full sm:w-auto [@media(orientation:landscape)_and_(max-height:500px)]:w-auto">
            <button
              type="button"
              data-active={step === 'players'}
              onClick={() => {
                onPlaySfx('tap');
                switchStep('players');
              }}
              className="px-3 [@media(orientation:landscape)_and_(max-height:500px)]:px-2.5 py-2 [@media(orientation:landscape)_and_(max-height:500px)]:py-0.5 text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <HumanControlIcon3D className="w-3.5 h-3.5 shrink-0" />
              <span>陣容 ({players.length}/{MAX_PLAYERS})</span>
            </button>
            <button
              type="button"
              data-active={step === 'rules'}
              onClick={() => {
                onPlaySfx('tap');
                switchStep('rules');
              }}
              className="px-3 [@media(orientation:landscape)_and_(max-height:500px)]:px-2.5 py-2 [@media(orientation:landscape)_and_(max-height:500px)]:py-0.5 text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <IslandMapIcon3D className="w-4 h-4 shrink-0" />
              <span>棋盤與規則</span>
            </button>
          </div>

          {step === 'players' ? (
            <button
              type="button"
              disabled={players.length >= MAX_PLAYERS}
              onClick={() => {
                onPlaySfx('confirm');
                onAddPlayer();
              }}
              className="app-pill-btn game-btn game-btn-sky order-2 sm:order-none min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[32px] px-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-3 text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] whitespace-nowrap"
            >
              <PlusBadgeIcon3D className="w-4 h-4 shrink-0" />
              <span>新增玩家</span>
            </button>
          ) : (
            <div className="order-2 sm:order-none flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const picked =
                    BoardProgressionService.pickRandomUnlockedBoardId(rules.boardId);
                  onPlaySfx('confirm');
                  onUpdateRules(
                    PartyModeManager.getBoardSelectionRuleUpdate(picked),
                  );
                }}
                className="app-pill-btn game-btn game-btn-gold min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[32px] px-3 text-[13px] whitespace-nowrap"
              >
                <Shuffle className="w-3.5 h-3.5 shrink-0" />
                <span>隨機</span>
              </button>
              {onOpenBoardPreview && (
                <button
                  type="button"
                  onClick={() => {
                    onPlaySfx('tap');
                    onOpenBoardPreview(rules.boardId);
                  }}
                  className="app-pill-btn game-btn game-btn-cream min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[32px] px-3 text-[13px] whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  <span>3D 預覽</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Step 1: compact player cards, one row in landscape */}
        {step === 'players' && (
          <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 ${setupGridCols} gap-2 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1.5 px-3 sm:px-4 [@media(orientation:landscape)_and_(max-height:500px)]:px-3 pb-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:pb-2 overflow-y-auto [@media(orientation:landscape)_and_(max-height:500px)]:overflow-visible min-h-0 flex-1`}>
            {players.map((p, idx) => {
              const isSelected = idx === selectedSlotIndex;
              const canRemove = players.length > MIN_PLAYERS;
              return (
                <div
                  key={p.id}
                  onClick={() => {
                    onPlaySfx('tap');
                    onSelectSlot(idx);
                  }}
                  className={`app-card app-selectable p-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:p-1.5 cursor-pointer flex flex-col gap-2 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1 min-w-0 ${
                    isSelected ? '' : 'opacity-90'
                  }`}
                  style={
                    isSelected
                      ? {
                          borderColor: p.colorHex,
                          boxShadow: `0 0 0 2px ${p.colorHex}, 0 10px 24px ${p.colorHex}2e`,
                        }
                      : undefined
                  }
                >
                  {/* Row 1: avatar + name + remove */}
                  <div className="flex items-center gap-1.5">
                    <PlayerBadgeAvatar
                      colorHex={p.colorHex}
                      hatId={p.cosmeticIds.hatId}
                      slotNumber={idx + 1}
                      className="w-9 h-9 [@media(orientation:landscape)_and_(max-height:500px)]:w-7 [@media(orientation:landscape)_and_(max-height:500px)]:h-7 shrink-0"
                    />
                    <input
                      type="text"
                      maxLength={10}
                      value={p.name}
                      aria-label={`玩家 ${idx + 1} 名稱`}
                      onClick={(e) => e.stopPropagation()}
                      onFocus={() => onSelectSlot(idx)}
                      onChange={(e) => onUpdatePlayerName(idx, e.target.value)}
                      placeholder={`玩家 ${idx + 1}`}
                      className="app-input min-w-0 flex-1 min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[28px] px-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2 py-1 text-base sm:text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-sm"
                    />
                    {canRemove && (
                      <button
                        type="button"
                        aria-label={`移除玩家 ${idx + 1}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlaySfx('tap');
                          onRemovePlayer(idx);
                        }}
                        className="app-icon-btn w-11 h-11 [@media(orientation:landscape)_and_(max-height:500px)]:w-7 [@media(orientation:landscape)_and_(max-height:500px)]:h-7 shrink-0 text-[#172554]/40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Row 2: control type + AI difficulty, one line */}
                  <div
                    className="flex items-center gap-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1 min-w-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div
                      className={`app-seg min-w-0 ${
                        p.controlType === 'ai' ? 'w-[40%] shrink-0' : 'flex-1'
                      }`}
                    >
                      <button
                        type="button"
                        data-active={p.controlType === 'human'}
                        onClick={() => {
                          onPlaySfx('tap');
                          onSelectSlot(idx);
                          onUpdatePlayerControl(idx, 'human');
                        }}
                        className="px-2 [@media(orientation:landscape)_and_(max-height:500px)]:px-0.5 py-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:py-0 text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[12px] flex items-center justify-center gap-1 whitespace-nowrap"
                      >
                        <HumanControlIcon3D className="w-3.5 h-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:hidden shrink-0" />
                        <span>人類</span>
                      </button>
                      <button
                        type="button"
                        data-active={p.controlType === 'ai'}
                        onClick={() => {
                          onPlaySfx('tap');
                          onSelectSlot(idx);
                          onUpdatePlayerControl(idx, 'ai');
                        }}
                        className="px-2 [@media(orientation:landscape)_and_(max-height:500px)]:px-0.5 py-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:py-0 text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[12px] flex items-center justify-center gap-1 whitespace-nowrap"
                      >
                        <AiBotIcon3D className="w-3.5 h-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:hidden shrink-0" />
                        <span>AI</span>
                      </button>
                    </div>

                    {p.controlType === 'ai' && (
                      <div className="app-seg flex-1 min-w-0">
                        {(
                          [
                            { id: 'easy', label: '輕鬆' },
                            { id: 'normal', label: '標準' },
                            { id: 'hard', label: '困難' },
                          ] as const
                        ).map((lvl) => (
                          <button
                            key={lvl.id}
                            type="button"
                            data-active={p.aiDifficulty === lvl.id}
                            onClick={() => {
                              onPlaySfx('tap');
                              onUpdatePlayerDifficulty(idx, lvl.id);
                            }}
                            className="px-2 [@media(orientation:landscape)_and_(max-height:500px)]:px-0.5 py-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:py-0 text-[13px] [@media(orientation:landscape)_and_(max-height:500px)]:text-[11px] whitespace-nowrap"
                          >
                            {lvl.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Row 3: colour swatches + wardrobe, one line */}
                  <div
                    className="flex flex-wrap [@media(orientation:landscape)_and_(max-height:500px)]:flex-nowrap items-center gap-1 [@media(orientation:landscape)_and_(max-height:500px)]:gap-0.5 min-w-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div
                      className="flex flex-wrap [@media(orientation:landscape)_and_(max-height:500px)]:flex-nowrap items-center gap-0.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-0 flex-1 min-w-0"
                      role="radiogroup"
                      aria-label={`玩家 ${idx + 1} 代表色`}
                    >
                      {PLAYER_COLORS.map((color) => {
                        const active = p.colorId === color.id;
                        const takenIdx = players.findIndex(
                          (other, oIdx) => oIdx !== idx && other.colorId === color.id,
                        );
                        return (
                          <button
                            key={color.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            aria-label={color.name}
                            onClick={() => {
                              onPlaySfx('tap');
                              onSelectSlot(idx);
                              onUpdatePlayerColor(idx, color.id);
                            }}
                            className="app-selectable w-11 h-11 [@media(orientation:landscape)_and_(max-height:500px)]:w-[22px] [@media(orientation:landscape)_and_(max-height:500px)]:h-[22px] rounded-full flex items-center justify-center shrink-0"
                          >
                            <span
                              className={`w-8 h-8 [@media(orientation:landscape)_and_(max-height:500px)]:w-[18px] [@media(orientation:landscape)_and_(max-height:500px)]:h-[18px] rounded-full flex items-center justify-center text-xs [@media(orientation:landscape)_and_(max-height:500px)]:text-[10px] font-black text-white transition-transform ${
                                active ? 'scale-110 ring-2 ring-[#172554] ring-offset-1' : 'opacity-85'
                              }`}
                              style={{ backgroundColor: color.hex }}
                            >
                              {active ? '✓' : takenIdx >= 0 ? takenIdx + 1 : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onPlaySfx('tap');
                        onOpenWardrobeForPlayer(idx);
                      }}
                      aria-label="換裝"
                      className="app-pill-btn game-btn game-btn-cream min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[26px] [@media(orientation:landscape)_and_(max-height:500px)]:w-[26px] px-3 [@media(orientation:landscape)_and_(max-height:500px)]:px-0 text-sm shrink-0 whitespace-nowrap ml-auto"
                    >
                      <span className="w-4 h-4 rounded bg-[#FF2E54] flex items-center justify-center shrink-0">
                        <WardrobeIcon3D className="w-3 h-3" />
                      </span>
                      <span className="[@media(orientation:landscape)_and_(max-height:500px)]:hidden">換裝</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {players.length < MAX_PLAYERS && (
              <button
                type="button"
                onClick={() => {
                  onPlaySfx('confirm');
                  onAddPlayer();
                }}
                className="app-selectable min-h-[88px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-0 rounded-[20px] border border-dashed border-sky-300/90 bg-sky-50/60 text-sky-700 flex flex-col items-center justify-center gap-1.5"
              >
                <span className="w-8 h-8 [@media(orientation:landscape)_and_(max-height:500px)]:w-7 [@media(orientation:landscape)_and_(max-height:500px)]:h-7 rounded-full bg-sky-500 text-white flex items-center justify-center shadow-xs">
                  <PlusBadgeIcon3D className="w-5 h-5" />
                </span>
                <span className="text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold">加入第 {players.length + 1} 位</span>
              </button>
            )}
          </div>
        )}

        {/* Step 2: board tiles in one row + one-line rules strip */}
        {step === 'rules' && (
          <div className="flex flex-col gap-2 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1.5 px-3 sm:px-4 [@media(orientation:landscape)_and_(max-height:500px)]:px-3 pb-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:pb-2 overflow-y-auto [@media(orientation:landscape)_and_(max-height:500px)]:overflow-visible min-h-0 flex-1">
            <div className="app-section-label [@media(orientation:landscape)_and_(max-height:500px)]:hidden">
              選擇派對棋盤
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 [@media(orientation:landscape)_and_(max-height:500px)]:grid-cols-5 gap-1.5">
              {boardConfigs.map((board) => {
                const selected = rules.boardId === board.id;
                return (
                  <button
                    key={board.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      onPlaySfx('tap');
                      onUpdateRules(
                        PartyModeManager.getBoardSelectionRuleUpdate(board.id),
                      );
                    }}
                    className="app-card app-selectable text-left p-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:p-1.5 flex flex-col gap-1 [@media(orientation:landscape)_and_(max-height:500px)]:gap-0.5 min-w-0"
                    style={
                      selected
                        ? {
                            borderColor: board.themeColor,
                            backgroundColor: `${board.themeColor}14`,
                            boxShadow: `0 0 0 2px ${board.themeColor}, 0 8px 20px ${board.themeColor}26`,
                          }
                        : undefined
                    }
                  >
                    <span className="flex items-center gap-1.5 w-full">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: board.themeColor }}
                      />
                      {selected && <CheckBadgeIcon3D className="w-3.5 h-3.5 shrink-0" />}
                      <span className={`app-chip ml-auto ${DIFFICULTY_CHIP[board.difficulty] ?? 'bg-sky-500 text-white'}`}>
                        {board.difficultyLabel}
                      </span>
                    </span>
                    <span className="app-title text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] truncate w-full">
                      {board.name}
                    </span>
                    <span className="text-[11px] [@media(orientation:landscape)_and_(max-height:500px)]:text-[10.5px] font-bold text-[#172554]/60 tabular-nums truncate w-full">
                      {board.tileCount} 格 · 固定 {board.fixedRounds} 輪 · 起始 {board.startingCoins}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Fixed values are one line of small text, not big cards. */}
            <div className="app-group flex flex-col [@media(orientation:landscape)_and_(max-height:500px)]:flex-row [@media(orientation:landscape)_and_(max-height:500px)]:items-stretch divide-y [@media(orientation:landscape)_and_(max-height:500px)]:divide-y-0 [@media(orientation:landscape)_and_(max-height:500px)]:divide-x divide-[color:var(--hairline)] shrink-0">
              <div className="px-3 py-2 [@media(orientation:landscape)_and_(max-height:500px)]:py-1.5 flex items-center gap-2 text-[12px] font-extrabold text-[#172554] tabular-nums whitespace-nowrap shrink-0">
                <span>固定 {rules.totalRounds} 輪</span>
                <span aria-hidden="true" className="text-[#172554]/25">·</span>
                <span className="flex items-center gap-1">
                  <CoinIcon3D className="w-3.5 h-3.5" />
                  起始 {rules.startingCoins}
                </span>
                <span aria-hidden="true" className="text-[#172554]/25">·</span>
                <span className="flex items-center gap-1">
                  <StarIcon3D className="w-3.5 h-3.5" />
                  星星 {rules.starPrice}
                </span>
              </div>

              <div className="px-3 py-2 [@media(orientation:landscape)_and_(max-height:500px)]:py-1.5 flex items-center gap-2 flex-1 min-w-0">
                <span className="flex items-center gap-1 text-[12px] font-extrabold text-[#172554] whitespace-nowrap shrink-0">
                  <GamepadIcon3D className="w-4 h-4" />
                  小遊戲獎勵
                </span>
                <div className="app-seg flex-1 min-w-0">
                  {(['light', 'standard', 'rich'] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      data-active={rules.minigameRewardTier === tier}
                      onClick={() => {
                        onPlaySfx('tap');
                        onUpdateRules({ minigameRewardTier: tier });
                      }}
                      className="px-2 [@media(orientation:landscape)_and_(max-height:500px)]:px-1 py-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:py-0 text-[13px] [@media(orientation:landscape)_and_(max-height:500px)]:text-[12px] whitespace-nowrap"
                    >
                      {MINIGAME_REWARD_TIER_META[tier].label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] font-extrabold text-[#172554]/55 tabular-nums whitespace-nowrap shrink-0">
                  {MINIGAME_REWARD_TIER_META[rules.minigameRewardTier].rewards.join('/')}
                </span>
              </div>

              <div className="px-3 py-2 [@media(orientation:landscape)_and_(max-height:500px)]:py-1.5 flex items-center gap-3 shrink-0">
                <RuleSwitch
                  label="特殊事件"
                  enabled={rules.specialEventsEnabled}
                  onToggle={() => {
                    onPlaySfx('tap');
                    onUpdateRules({ specialEventsEnabled: !rules.specialEventsEnabled });
                  }}
                />
                <RuleSwitch
                  label="最終獎項"
                  enabled={rules.finalAwardsEnabled}
                  onToggle={() => {
                    onPlaySfx('tap');
                    onUpdateRules({ finalAwardsEnabled: !rules.finalAwardsEnabled });
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Footer bar: one-line summary left, primary CTA bottom-right */}
        <div className="app-footer-bar shrink-0 flex flex-wrap [@media(orientation:landscape)_and_(max-height:500px)]:flex-nowrap items-center justify-between gap-2 px-3 sm:px-4 [@media(orientation:landscape)_and_(max-height:500px)]:px-3 py-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:py-1.5">
          <div className="flex items-center gap-2 min-w-0 text-[12px] font-extrabold text-[#172554]/65 tabular-nums">
            {step === 'players' ? (
              <>
                <span className="app-chip bg-sky-100 text-sky-900">
                  <IslandMapIcon3D className="w-3.5 h-3.5" />
                  {activeBoard?.name ?? '陽光糖果島'}
                </span>
                <span className="whitespace-nowrap hidden sm:inline">
                  {rules.totalRounds} 輪 · 起始 {rules.startingCoins} · 星星 {rules.starPrice}
                </span>
              </>
            ) : (
              <>
                <span className="flex -space-x-1.5 shrink-0">
                  {players.map((p) => (
                    <span
                      key={p.id}
                      className="w-4 h-4 rounded-full border-2 border-white"
                      style={{ backgroundColor: p.colorHex }}
                    />
                  ))}
                </span>
                <span className="whitespace-nowrap">陣容 {players.length} 人</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1.5 ml-auto shrink-0">
            {step === 'players' && (
              <button
                type="button"
                onClick={() => {
                  onPlaySfx('tap');
                  switchStep('rules');
                }}
                className="app-pill-btn game-btn game-btn-sky min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[34px] px-4 [@media(orientation:landscape)_and_(max-height:500px)]:px-3.5 text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] whitespace-nowrap"
              >
                <IslandMapIcon3D className="w-4 h-4 shrink-0" />
                <span>棋盤與規則</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onPlaySfx('confirm');
                onStartBoardMatch();
              }}
              className="app-pill-btn game-btn game-btn-coral min-h-[48px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[36px] px-5 [@media(orientation:landscape)_and_(max-height:500px)]:px-4 font-display text-base [@media(orientation:landscape)_and_(max-height:500px)]:text-[15px] whitespace-nowrap max-w-full"
            >
              <PlayBadgeIcon3D className="w-5 h-5 [@media(orientation:landscape)_and_(max-height:500px)]:w-4 [@media(orientation:landscape)_and_(max-height:500px)]:h-4 shrink-0" />
              <span className="truncate">進入{activeBoard?.name ?? '派對棋盤'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
