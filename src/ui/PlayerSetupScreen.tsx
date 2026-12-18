import { ChevronLeft, ChevronRight, Eye, Lock, Shuffle, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BoardRegistry } from '../board/BoardRegistry';
import type { PartyGameRules } from '../match/MatchData';
import {
  MINIGAME_REWARD_TIER_META,
  PARTY_ROUND_OPTIONS,
  PartyModeManager,
  STAR_PRICE_OPTIONS,
  STARTING_COIN_OPTIONS,
} from '../party/PartyModeManager';
import {
  CHARACTER_PRESETS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_COLORS,
  getCharacterPreset,
  getColorOption,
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
  SparkleMagicIcon3D,
  StarIcon3D,
  TrophyIcon3D,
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
  onUpdatePlayerCharacter: (index: number, characterId: string) => void;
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

export function PlayerSetupScreen({
  players,
  selectedSlotIndex,
  rules,
  progression,
  initialStep = 'players',
  onStepChange,
  onSelectSlot,
  onAddPlayer,
  onRemovePlayer,
  onUpdatePlayerName,
  onUpdatePlayerCharacter,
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
    <div className="pointer-events-auto w-full [@media(orientation:landscape)_and_(max-height:500px)]:w-[94%] max-w-5xl mx-auto mt-auto pb-safe animate-pop-in">
      <div className="game-panel rounded-[28px] [@media(orientation:landscape)_and_(max-height:500px)]:rounded-[22px] p-3 sm:p-4 [@media(orientation:landscape)_and_(max-height:500px)]:p-2.5 flex flex-col gap-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-2 max-h-[74dvh] sm:max-h-[58dvh] [@media(orientation:landscape)_and_(max-height:500px)]:max-h-[calc(100dvh-90px)]">
        {/* Top Lobby Bar Header */}
        <div className="flex flex-wrap [@media(orientation:landscape)_and_(max-height:500px)]:flex-nowrap items-center justify-between gap-2 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1.5 shrink-0">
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
            className="game-btn game-btn-cream order-1 min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[36px] px-3 sm:px-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2.5 rounded-xl text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <BackArrowIcon3D className="w-4 h-4 shrink-0" />
            <span>{step === 'rules' ? '玩家設定' : '返回'}</span>
          </button>

          {/* Visual 2-Step Party Setup Tabs */}
          <div className="order-3 sm:order-none w-full sm:w-auto flex items-center gap-1 bg-slate-100/90 p-1 [@media(orientation:landscape)_and_(max-height:500px)]:p-0.5 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                onPlaySfx('tap');
                switchStep('players');
              }}
              className={`flex-1 sm:flex-none justify-center min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[32px] px-3 [@media(orientation:landscape)_and_(max-height:500px)]:px-2.5 rounded-xl text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition ${
                step === 'players'
                  ? 'bg-[#FF2E54] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0f172a]'
              }`}
            >
              <HumanControlIcon3D className="w-3.5 h-3.5 shrink-0" />
              <span>陣容 ({players.length}/{MAX_PLAYERS})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onPlaySfx('tap');
                switchStep('rules');
              }}
              className={`flex-1 sm:flex-none justify-center min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[32px] px-3 [@media(orientation:landscape)_and_(max-height:500px)]:px-2.5 rounded-xl text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition ${
                step === 'rules'
                  ? 'bg-[#1689FF] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0f172a]'
              }`}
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
              className="game-btn game-btn-sky order-2 sm:order-none disabled:opacity-40 min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[36px] px-3 sm:px-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2.5 rounded-xl text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <PlusBadgeIcon3D className="w-4 h-4 shrink-0" />
              <span>新增角色</span>
            </button>
          ) : (
            <div className="order-2 sm:order-none px-3 py-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:py-1 min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[36px] rounded-xl bg-amber-50/90 text-[13px] font-extrabold text-amber-900 flex items-center gap-1.5 whitespace-nowrap max-w-[46vw] sm:max-w-none">
              <IslandMapIcon3D className="w-4 h-4 shrink-0" />
              <span>{activeBoard?.name ?? '陽光糖果島'}</span>
            </div>
          )}
        </div>

        {/* Step 1: 1..4 Player Pedestal Cards */}
        {step === 'players' && (
          <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 ${setupGridCols} gap-2 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1.5 overflow-y-auto min-h-0 flex-1 py-0.5 pr-0.5`}>
            {players.map((p, idx) => {
              const isSelected = idx === selectedSlotIndex;
              const canRemove = players.length > MIN_PLAYERS;
              const preset = getCharacterPreset(p.characterId);
              const presetIdx = CHARACTER_PRESETS.findIndex((c) => c.id === preset.id);
              const presetColor = getColorOption(preset.defaultColorId);

              const cycleCharacter = (delta: number) => {
                const nextPreset =
                  CHARACTER_PRESETS[
                    (presetIdx + delta + CHARACTER_PRESETS.length) %
                      CHARACTER_PRESETS.length
                  ];
                onPlaySfx('tap');
                onSelectSlot(idx);
                onUpdatePlayerCharacter(idx, nextPreset.id);
              };

              return (
                <div
                  key={p.id}
                  onClick={() => {
                    onPlaySfx('tap');
                    onSelectSlot(idx);
                  }}
                  className={`game-card-soft rounded-2xl [@media(orientation:landscape)_and_(max-height:500px)]:rounded-[18px] p-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:p-2 transition cursor-pointer flex flex-col gap-2 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1 ${
                    isSelected ? 'bg-white' : 'bg-white/80 opacity-95 hover:opacity-100'
                  }`}
                  style={
                    isSelected
                      ? {
                          borderColor: p.colorHex,
                          boxShadow: `0 8px 22px ${p.colorHex}24`,
                        }
                      : undefined
                  }
                >
                  {/* Row 1: Avatar + Name Input + Remove */}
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
                      className="min-w-0 flex-1 min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[32px] bg-slate-100/80 rounded-xl px-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2 py-1 text-base sm:text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-sm font-extrabold text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-sky-400"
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
                        className="w-11 h-11 [@media(orientation:landscape)_and_(max-height:500px)]:w-7 [@media(orientation:landscape)_and_(max-height:500px)]:h-7 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-50 flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Row 2: Character Preset Selector */}
                  <div
                    className="flex items-center justify-between gap-1 bg-slate-50/90 rounded-xl px-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-1 py-1 [@media(orientation:landscape)_and_(max-height:500px)]:py-0.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      aria-label={`切換玩家 ${idx + 1} 上一個角色`}
                      onClick={() => cycleCharacter(-1)}
                      className="w-11 h-11 [@media(orientation:landscape)_and_(max-height:500px)]:w-7 [@media(orientation:landscape)_and_(max-height:500px)]:h-7 rounded-xl bg-white shadow-xs flex items-center justify-center text-slate-600 hover:text-[#0f172a] cursor-pointer shrink-0"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: presetColor.hex }}
                      />
                      <span className="text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold text-[#0f172a] truncate">
                        {preset.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={`切換玩家 ${idx + 1} 下一個角色`}
                      onClick={() => cycleCharacter(1)}
                      className="w-11 h-11 [@media(orientation:landscape)_and_(max-height:500px)]:w-7 [@media(orientation:landscape)_and_(max-height:500px)]:h-7 rounded-xl bg-white shadow-xs flex items-center justify-center text-slate-600 hover:text-[#0f172a] cursor-pointer shrink-0"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Row 3: Control Type & AI Difficulty */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-1 bg-slate-100 p-1 [@media(orientation:landscape)_and_(max-height:500px)]:p-0.5 rounded-xl">
                      <button
                        type="button"
                        onClick={() => {
                          onPlaySfx('tap');
                          onSelectSlot(idx);
                          onUpdatePlayerControl(idx, 'human');
                        }}
                        className={`min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[30px] px-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2 py-1 rounded-lg text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                          p.controlType === 'human'
                            ? 'bg-[#FF2E54] text-white shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        <HumanControlIcon3D className="w-3.5 h-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:hidden" />
                        <span>人類</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onPlaySfx('tap');
                          onSelectSlot(idx);
                          onUpdatePlayerControl(idx, 'ai');
                        }}
                        className={`min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[30px] px-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2 py-1 rounded-lg text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                          p.controlType === 'ai'
                            ? 'bg-[#1689FF] text-white shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        <AiBotIcon3D className="w-3.5 h-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:hidden" />
                        <span>AI</span>
                      </button>
                    </div>

                    {p.controlType === 'ai' && (
                      <div className="flex items-center gap-1 bg-slate-100 p-1 [@media(orientation:landscape)_and_(max-height:500px)]:p-0.5 rounded-xl">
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
                            onClick={() => {
                              onPlaySfx('tap');
                              onUpdatePlayerDifficulty(idx, lvl.id);
                            }}
                            className={`min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[30px] px-3 [@media(orientation:landscape)_and_(max-height:500px)]:px-1.5 py-0.5 rounded-lg text-[13px] [@media(orientation:landscape)_and_(max-height:500px)]:text-xs font-extrabold cursor-pointer whitespace-nowrap ${
                              p.aiDifficulty === lvl.id
                                ? 'bg-slate-800 text-white'
                                : 'text-slate-600'
                            }`}
                          >
                            {lvl.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Row 4: Color Swatches + Wardrobe Shortcut */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1 pt-0.5 [@media(orientation:landscape)_and_(max-height:500px)]:pt-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div
                      className="flex flex-wrap items-center gap-0.5 flex-1 min-w-0"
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
                            className="w-11 h-11 [@media(orientation:landscape)_and_(max-height:500px)]:w-6 [@media(orientation:landscape)_and_(max-height:500px)]:h-6 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <span
                              className={`w-8 h-8 [@media(orientation:landscape)_and_(max-height:500px)]:w-5 [@media(orientation:landscape)_and_(max-height:500px)]:h-5 rounded-full flex items-center justify-center text-xs [@media(orientation:landscape)_and_(max-height:500px)]:text-[10px] font-black text-white transition-transform ${
                                active ? 'scale-110 ring-2 ring-slate-900 ring-offset-1' : 'opacity-85 hover:opacity-100'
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
                      className="game-btn game-btn-cream min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[30px] px-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2 py-1 rounded-xl text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <span className="w-4 h-4 rounded bg-[#FF2E54] flex items-center justify-center">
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
                className="min-h-[88px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[64px] rounded-2xl border border-sky-200/90 bg-sky-50/75 hover:bg-sky-100/80 text-sky-700 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <span className="w-8 h-8 [@media(orientation:landscape)_and_(max-height:500px)]:w-7 [@media(orientation:landscape)_and_(max-height:500px)]:h-7 rounded-full bg-sky-500 text-white flex items-center justify-center shadow-xs">
                  <PlusBadgeIcon3D className="w-5 h-5" />
                </span>
                <span className="text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold">加入第 {players.length + 1} 位</span>
              </button>
            )}
          </div>
        )}

        {/* Step 2: Board Selection & Visual Party Rules */}
        {step === 'rules' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-2 overflow-y-auto min-h-0 flex-1 pr-0.5">
            {/* Left: Board Cards (4 maps + Random + 3D Preview) */}
            <div className="md:col-span-5 flex flex-col gap-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5 px-0.5">
                <div className="text-[13px] font-extrabold text-slate-500 flex items-center gap-1">
                  <IslandMapIcon3D className="w-4 h-4" />
                  <span>選擇派對棋盤</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const picked = BoardProgressionService.pickRandomUnlockedBoardId(
                        rules.boardId,
                        progression,
                      );
                      onPlaySfx('confirm');
                      onUpdateRules(
                        PartyModeManager.getBoardSelectionRuleUpdate(picked, rules.totalRounds),
                      );
                    }}
                    className="min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[32px] px-3 [@media(orientation:landscape)_and_(max-height:500px)]:px-2 py-1 rounded-xl bg-amber-50 border border-amber-200 text-[13px] font-extrabold text-amber-900 flex items-center gap-1 cursor-pointer"
                  >
                    <Shuffle className="w-3 h-3" />
                    <span>隨機</span>
                  </button>
                  {onOpenBoardPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        onPlaySfx('tap');
                        onOpenBoardPreview(rules.boardId);
                      }}
                      className="min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[32px] px-3 [@media(orientation:landscape)_and_(max-height:500px)]:px-2 py-1 rounded-xl bg-sky-50 border border-sky-200 text-[13px] font-extrabold text-sky-900 flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>3D 預覽</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1">
                {boardConfigs.map((board) => {
                  const unlock = BoardProgressionService.getBoardUnlockStatus(
                    board.id,
                    progression,
                  );
                  const selected = rules.boardId === board.id;
                  return (
                    <button
                      key={board.id}
                      type="button"
                      disabled={!unlock.unlocked}
                      onClick={() => {
                        if (!unlock.unlocked) return;
                        onPlaySfx('tap');
                        onUpdateRules(
                          PartyModeManager.getBoardSelectionRuleUpdate(board.id, rules.totalRounds),
                        );
                      }}
                      className={`game-card-soft text-left p-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:p-1.5 rounded-2xl flex items-center justify-between gap-2 transition ${
                        selected
                          ? 'ring-2 ring-[#FF2E54] bg-rose-50/45 cursor-pointer'
                          : unlock.unlocked
                            ? 'hover:bg-white cursor-pointer'
                            : 'opacity-70 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-8 h-8 [@media(orientation:landscape)_and_(max-height:500px)]:w-6 [@media(orientation:landscape)_and_(max-height:500px)]:h-6 rounded-xl flex items-center justify-center shrink-0 text-white font-black text-[13px] shadow-xs"
                          style={{ backgroundColor: board.themeColor }}
                        >
                          {unlock.unlocked ? (
                            <IslandMapIcon3D className="w-5 h-5" />
                          ) : (
                            <Lock className="w-4 h-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="font-display text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold text-[#0f172a] truncate">
                              {board.name}
                            </span>
                            {selected && <CheckBadgeIcon3D className="w-3.5 h-3.5 shrink-0" />}
                          </div>
                          <div className="text-xs [@media(orientation:landscape)_and_(max-height:500px)]:text-[11px] font-bold text-slate-500 truncate tabular-nums">
                            {unlock.unlocked
                              ? `${board.tileCount} 格${board.recommendedRounds ? ` · 建議 ${board.recommendedRounds} 輪` : ''}`
                              : unlock.progressText}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2 [@media(orientation:landscape)_and_(max-height:500px)]:px-1.5 py-1 [@media(orientation:landscape)_and_(max-height:500px)]:py-0.5 rounded-lg text-xs [@media(orientation:landscape)_and_(max-height:500px)]:text-[11px] font-extrabold shrink-0 ${
                          !unlock.unlocked
                            ? 'bg-slate-200 text-slate-600'
                            : board.difficulty === 'easy'
                              ? 'bg-emerald-500 text-white'
                              : board.difficulty === 'normal'
                                ? 'bg-sky-500 text-white'
                                : 'bg-amber-500 text-white'
                        }`}
                      >
                        {unlock.unlocked ? board.difficultyLabel : '未解鎖'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Visual Icon Rule Toggles */}
            <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1.5 content-start">
              {/* Rounds */}
              <div className="game-card-soft p-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:p-2 rounded-2xl flex flex-col gap-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1">
                <div className="flex items-center justify-between text-[13px] font-extrabold text-[#0f172a]">
                  <span className="flex items-center gap-1.5">
                    <SparkleMagicIcon3D className="w-4 h-4" />
                    <span>總輪數</span>
                  </span>
                  <span className="text-[#FF2E54] tabular-nums">{rules.totalRounds} 輪</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {PARTY_ROUND_OPTIONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        onPlaySfx('tap');
                        onUpdateRules({ totalRounds: r });
                      }}
                      className={`game-btn min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[32px] px-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2 rounded-xl text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold cursor-pointer tabular-nums ${
                        rules.totalRounds === r ? 'game-btn-sky' : 'game-btn-cream'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Starting Coins */}
              <div className="game-card-soft p-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:p-2 rounded-2xl flex flex-col gap-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1">
                <div className="flex items-center justify-between text-[13px] font-extrabold text-[#0f172a]">
                  <span className="flex items-center gap-1.5">
                    <CoinIcon3D className="w-4 h-4" />
                    <span>起始金幣</span>
                  </span>
                  <span className="text-amber-700 tabular-nums">{rules.startingCoins}</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {STARTING_COIN_OPTIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        onPlaySfx('tap');
                        onUpdateRules({ startingCoins: c });
                      }}
                      className={`game-btn min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[32px] px-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2 rounded-xl text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold cursor-pointer tabular-nums ${
                        rules.startingCoins === c ? 'game-btn-gold' : 'game-btn-cream'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              {/* Star Price */}
              <div className="game-card-soft p-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:p-2 rounded-2xl flex flex-col gap-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1">
                <div className="flex items-center justify-between text-[13px] font-extrabold text-[#0f172a]">
                  <span className="flex items-center gap-1.5">
                    <StarIcon3D className="w-4 h-4" />
                    <span>星星價格</span>
                  </span>
                  <span className="text-amber-700 tabular-nums">{rules.starPrice} 金幣</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {STAR_PRICE_OPTIONS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => {
                        onPlaySfx('tap');
                        onUpdateRules({ starPrice: sp });
                      }}
                      className={`game-btn min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[32px] px-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2 rounded-xl text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold cursor-pointer tabular-nums ${
                        rules.starPrice === sp ? 'game-btn-gold' : 'game-btn-cream'
                      }`}
                    >
                      {sp}
                    </button>
                  ))}
                </div>
              </div>

              {/* Minigame Reward Tier */}
              <div className="game-card-soft p-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:p-2 rounded-2xl flex flex-col gap-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1">
                <div className="flex items-center justify-between text-[13px] font-extrabold text-[#0f172a]">
                  <span className="flex items-center gap-1.5">
                    <GamepadIcon3D className="w-4 h-4 bg-amber-400 rounded-md p-0.5" />
                    <span>小遊戲獎勵</span>
                  </span>
                  <span className="text-[#1689FF] tabular-nums">
                    {MINIGAME_REWARD_TIER_META[rules.minigameRewardTier].rewards.join('/')}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['light', 'standard', 'rich'] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => {
                        onPlaySfx('tap');
                        onUpdateRules({ minigameRewardTier: tier });
                      }}
                      className={`game-btn min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[32px] px-2 rounded-xl text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold cursor-pointer whitespace-nowrap ${
                        rules.minigameRewardTier === tier ? 'game-btn-sky' : 'game-btn-cream'
                      }`}
                    >
                      {MINIGAME_REWARD_TIER_META[tier].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Special Events & Final Awards Toggles */}
              <div className="game-card-soft p-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:p-2 rounded-2xl flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#0f172a]">
                  <SparkleMagicIcon3D className="w-4 h-4 shrink-0" />
                  <span>特殊事件</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onPlaySfx('tap');
                    onUpdateRules({ specialEventsEnabled: !rules.specialEventsEnabled });
                  }}
                  className={`game-btn min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[32px] px-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2.5 rounded-xl text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold cursor-pointer whitespace-nowrap ${
                    rules.specialEventsEnabled ? 'game-btn-mint' : 'game-btn-cream'
                  }`}
                >
                  {rules.specialEventsEnabled ? '開啟' : '關閉'}
                </button>
              </div>

              <div className="game-card-soft p-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:p-2 rounded-2xl flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#0f172a]">
                  <TrophyIcon3D className="w-4 h-4 shrink-0" />
                  <span>最終獎項</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onPlaySfx('tap');
                    onUpdateRules({ finalAwardsEnabled: !rules.finalAwardsEnabled });
                  }}
                  className={`game-btn min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[32px] px-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2.5 rounded-xl text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold cursor-pointer whitespace-nowrap ${
                    rules.finalAwardsEnabled ? 'game-btn-gold' : 'game-btn-cream'
                  }`}
                >
                  {rules.finalAwardsEnabled ? '開啟' : '關閉'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Footer Launch Strip */}
        <div className="flex flex-wrap [@media(orientation:landscape)_and_(max-height:500px)]:flex-nowrap items-center justify-between gap-2 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1.5 pt-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:pt-1 border-t border-slate-200/70 shrink-0">
          {/* Compact Visual Rules Summary Icons */}
          <div className="flex items-center gap-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1 flex-wrap [@media(orientation:landscape)_and_(max-height:500px)]:flex-nowrap text-[13px] [@media(orientation:landscape)_and_(max-height:500px)]:text-xs font-extrabold text-[#0f172a]">
            <span className="px-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2 py-1 [@media(orientation:landscape)_and_(max-height:500px)]:py-0.5 rounded-xl bg-sky-50/90 tabular-nums whitespace-nowrap">
              {rules.totalRounds} 輪
            </span>
            <span className="px-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2 py-1 [@media(orientation:landscape)_and_(max-height:500px)]:py-0.5 rounded-xl bg-amber-50/90 flex items-center gap-1 tabular-nums whitespace-nowrap">
              <CoinIcon3D className="w-3.5 h-3.5" />
              {rules.startingCoins}
            </span>
            <span className="px-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2 py-1 [@media(orientation:landscape)_and_(max-height:500px)]:py-0.5 rounded-xl bg-amber-50/90 flex items-center gap-1 tabular-nums whitespace-nowrap">
              <StarIcon3D className="w-3.5 h-3.5" />
              {rules.starPrice}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-slate-100/90 whitespace-nowrap hidden sm:inline [@media(orientation:landscape)_and_(max-height:500px)]:hidden">
              {MINIGAME_REWARD_TIER_META[rules.minigameRewardTier].label}獎勵
            </span>
          </div>

          <div className="flex items-center gap-2 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1.5 ml-auto shrink-0">
            {step === 'players' && (
              <button
                type="button"
                onClick={() => {
                  onPlaySfx('tap');
                  switchStep('rules');
                }}
                className="game-btn game-btn-sky min-h-[48px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[38px] px-4 [@media(orientation:landscape)_and_(max-height:500px)]:px-3 rounded-2xl text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px] font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <IslandMapIcon3D className="w-4 h-4" />
                <span>棋盤與規則</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onPlaySfx('confirm');
                onStartBoardMatch();
              }}
              className="game-btn game-btn-coral min-h-[48px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[38px] px-4 sm:px-5 [@media(orientation:landscape)_and_(max-height:500px)]:px-3.5 rounded-2xl font-display text-base [@media(orientation:landscape)_and_(max-height:500px)]:text-sm font-extrabold flex items-center gap-2 cursor-pointer whitespace-nowrap max-w-full"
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
