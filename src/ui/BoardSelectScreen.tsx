import { Cloud, Cog, Compass, Lock, Moon, Shuffle, Sparkles, Unlock, Waves } from 'lucide-react';
import { BoardRegistry } from '../board/BoardRegistry';
import type { BoardDifficulty, BoardFeatureTag } from '../board/types';
import {
  BoardProgressionService,
  type PlayerProgressionData,
} from '../progression/BoardProgressionService';
import {
  BackArrowIcon3D,
  CheckBadgeIcon3D,
  CrossedSwordsIcon3D,
  IslandMapIcon3D,
  PlayBadgeIcon3D,
  ShopAwningIcon3D,
  StarIcon3D,
} from './GameIcons';

interface BoardSelectScreenProps {
  inspectedBoardId: string;
  selectedRulesBoardId: string;
  progression: PlayerProgressionData;
  onInspectBoard: (boardId: string) => void;
  onSelectCameraPreset: (
    target: [number, number, number],
    position: [number, number, number],
  ) => void;
  onConfirmBoardToSetup: (boardId: string) => void;
  onBack: () => void;
  onPlaySfx: (name: 'tap' | 'confirm') => void;
}

const DIFFICULTY_STYLES: Record<BoardDifficulty, string> = {
  easy: 'bg-emerald-500 text-white',
  normal: 'bg-sky-500 text-white',
  hard: 'bg-amber-500 text-white',
};

function renderFeatureIcon(icon: BoardFeatureTag['icon']) {
  switch (icon) {
    case 'star':
      return <StarIcon3D className="w-3.5 h-3.5 shrink-0" />;
    case 'shop':
      return <ShopAwningIcon3D className="w-3.5 h-3.5 shrink-0" />;
    case 'duel':
      return <CrossedSwordsIcon3D className="w-3.5 h-3.5 shrink-0" />;
    case 'cloud':
      return <Cloud className="w-3.5 h-3.5 text-sky-500 shrink-0" />;
    case 'gear':
      return <Cog className="w-3.5 h-3.5 text-amber-600 shrink-0" />;
    case 'pearl':
      return <Sparkles className="w-3.5 h-3.5 text-pink-500 shrink-0" />;
    case 'portal':
      return <Waves className="w-3.5 h-3.5 text-cyan-600 shrink-0" />;
    case 'moon':
      return <Moon className="w-3.5 h-3.5 text-violet-600 shrink-0" />;
    case 'bridge':
    default:
      return <Compass className="w-3.5 h-3.5 text-indigo-500 shrink-0" />;
  }
}

export function BoardSelectScreen({
  inspectedBoardId,
  selectedRulesBoardId,
  progression,
  onInspectBoard,
  onSelectCameraPreset,
  onConfirmBoardToSetup,
  onBack,
  onPlaySfx,
}: BoardSelectScreenProps) {
  const configs = BoardRegistry.getAllConfigs();
  const activeConfig =
    configs.find((c) => c.id === inspectedBoardId) ?? configs[0];
  const activeUnlock = BoardProgressionService.getBoardUnlockStatus(
    activeConfig.id,
    progression,
  );

  const handlePickRandom = () => {
    const picked = BoardProgressionService.pickRandomUnlockedBoardId(
      inspectedBoardId,
      progression,
    );
    onPlaySfx('confirm');
    onInspectBoard(picked);
  };

  return (
    <div className="pointer-events-none w-full h-full min-h-0 flex flex-col justify-between gap-2 animate-pop-in">
      {/* Top Bar: Back + 3D Camera Presets + Random Map (leaves center 3D island totally open!) */}
      <div className="flex flex-wrap landscape:flex-nowrap items-center justify-between gap-2 shrink-0">
        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onPlaySfx('tap');
              onBack();
            }}
            className="game-btn game-btn-cream min-h-[44px] px-3 landscape:px-2.5 rounded-2xl text-[13px] font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <BackArrowIcon3D className="w-4 h-4 shrink-0" />
            <span>返回大廳</span>
          </button>

          <button
            type="button"
            onClick={handlePickRandom}
            className="game-btn game-btn-gold min-h-[44px] px-3 landscape:px-2.5 rounded-2xl text-[13px] font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Shuffle className="w-4 h-4 shrink-0" />
            <span>隨機地圖</span>
          </button>
        </div>

        {/* 3D Camera Angle Preset Strip */}
        <div className="pointer-events-auto game-panel rounded-2xl p-1 flex flex-nowrap items-center gap-1 max-w-full min-w-0 overflow-x-auto no-scrollbar">
          <span className="hidden lg:inline px-2 text-[13px] font-extrabold text-slate-500 shrink-0">
            3D 視角
          </span>
          {activeConfig.previewPresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onPlaySfx('tap');
                onSelectCameraPreset(preset.target, preset.position);
              }}
              className="game-btn game-btn-cream min-h-[44px] px-2.5 rounded-xl text-[13px] font-extrabold cursor-pointer whitespace-nowrap shrink-0"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Docked Interactive Map Selector & Details Strip */}
      <div className="pointer-events-auto grid grid-cols-1 md:grid-cols-12 gap-2.5 items-stretch min-h-0 overflow-y-auto">
        {/* Left/Bottom: 4 Board Cards Strip */}
        <div className="md:col-span-7 game-panel rounded-[28px] p-3 landscape:p-2.5 min-h-0 md:overflow-y-auto">
          <div className="flex items-center justify-between gap-2 mb-2 landscape:mb-1.5 px-1">
            <div className="flex items-center gap-1.5">
              <IslandMapIcon3D className="w-5 h-5 shrink-0" />
              <h2 className="font-display text-sm sm:text-base font-extrabold text-[#0f172a]">
                棋盤選擇
              </h2>
            </div>
            <span className="text-[13px] font-extrabold text-slate-500 tabular-nums">
              {progression.unlockedBoardIds.length}/{configs.length}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {configs.map((cfg) => {
              const unlock = BoardProgressionService.getBoardUnlockStatus(
                cfg.id,
                progression,
              );
              const isInspected = cfg.id === activeConfig.id;
              const isRulesSelected = cfg.id === selectedRulesBoardId;

              return (
                <button
                  key={cfg.id}
                  type="button"
                  onClick={() => {
                    onPlaySfx('tap');
                    onInspectBoard(cfg.id);
                  }}
                  className={`game-card-soft text-left p-2.5 landscape:p-2 rounded-2xl transition cursor-pointer flex flex-col justify-between gap-1.5 landscape:gap-1 min-h-[90px] landscape:min-h-[74px] ${
                    isInspected ? 'bg-amber-50/75 shadow-md' : 'bg-white/95 hover:bg-white'
                  }`}
                  style={
                    isInspected
                      ? { borderColor: cfg.themeColor, boxShadow: `0 6px 18px ${cfg.themeColor}26` }
                      : undefined
                  }
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: cfg.themeColor }}
                    />
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[11px] font-extrabold whitespace-nowrap ${DIFFICULTY_STYLES[cfg.difficulty]}`}
                    >
                      {cfg.difficultyLabel}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="font-display text-sm font-extrabold text-[#0f172a] truncate">
                      {cfg.name}
                    </div>
                    <div className="text-[11px] font-bold text-slate-500 tabular-nums mt-0.5">
                      {cfg.tileCount} 格 · 固定 {cfg.fixedRounds} 輪
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1 pt-0.5">
                    {!unlock.unlocked ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-rose-600">
                        <Lock className="w-3 h-3 shrink-0" />
                        <span className="truncate">{unlock.progressText}</span>
                      </span>
                    ) : isRulesSelected ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700">
                        <CheckBadgeIcon3D className="w-3.5 h-3.5 shrink-0" />
                        <span>已選用</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-sky-700">
                        <Unlock className="w-3 h-3 shrink-0" />
                        <span>已解鎖</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right/Bottom: Concise Inspected Board Card & CTA */}
        <div className="md:col-span-5 game-panel rounded-[28px] p-3.5 landscape:p-3 flex flex-col gap-2.5 landscape:gap-2 min-h-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              <h3 className="font-display text-base sm:text-lg font-extrabold text-[#0f172a] truncate">
                {activeConfig.name}
              </h3>
              <span
                className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold shrink-0 ${DIFFICULTY_STYLES[activeConfig.difficulty]}`}
              >
                {activeConfig.difficultyLabel}
              </span>
            </div>
            <span className="px-2.5 py-1 rounded-xl bg-slate-100 text-[13px] font-extrabold text-[#0f172a] tabular-nums shrink-0">
              {activeConfig.tileCount} 格 · 固定 {activeConfig.fixedRounds} 輪
            </span>
          </div>

          <p className="text-xs landscape:text-[11px] font-bold text-slate-500 leading-snug">
            {activeConfig.mechanicSummary}
          </p>
          <p className="text-xs landscape:text-[11px] font-extrabold text-slate-600 tabular-nums leading-snug">
            固定規則：{activeConfig.fixedRounds} 輪 · 起始 {activeConfig.startingCoins} 金幣 ·
            星星 {activeConfig.starPrice} 金幣
          </p>

          {/* Feature Icons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {activeConfig.features.map((feat) => (
              <span
                key={feat.label}
                className="game-card-soft inline-flex items-center gap-1 px-2.5 landscape:px-2 py-1 landscape:py-0.5 rounded-xl text-[13px] font-extrabold text-[#0f172a]"
              >
                {renderFeatureIcon(feat.icon)}
                <span>{feat.label}</span>
              </span>
            ))}
          </div>

          {/* Lock Progress or Launch Button */}
          {activeUnlock.unlocked ? (
            <button
              type="button"
              onClick={() => {
                onPlaySfx('confirm');
                onConfirmBoardToSetup(activeConfig.id);
              }}
              className="game-btn game-btn-coral w-full min-h-[48px] landscape:min-h-[44px] rounded-2xl font-display text-base font-extrabold flex items-center justify-center gap-2 cursor-pointer px-3 mt-auto shrink-0"
            >
              <PlayBadgeIcon3D className="w-5 h-5 shrink-0" />
              <span>選用「{activeConfig.name}」</span>
            </button>
          ) : (
            <div className="p-2.5 rounded-2xl bg-rose-50/90 space-y-1.5 mt-auto shrink-0">
              <div className="flex items-center justify-between text-[13px] font-extrabold text-rose-700">
                <span className="flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>未解鎖</span>
                </span>
                <span className="tabular-nums">{activeUnlock.progressText}</span>
              </div>
              <div className="w-full h-2 rounded-full bg-rose-100 overflow-hidden">
                <div
                  className="h-full bg-rose-500 transition-all"
                  style={{ width: `${Math.round(activeUnlock.progressRatio * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
