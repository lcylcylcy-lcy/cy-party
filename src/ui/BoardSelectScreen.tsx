import { Cloud, Cog, Compass, Moon, Shuffle, Sparkles, Waves } from 'lucide-react';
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
  progression: _progression,
  onInspectBoard,
  onSelectCameraPreset,
  onConfirmBoardToSetup,
  onBack,
  onPlaySfx,
}: BoardSelectScreenProps) {
  const configs = BoardRegistry.getAllConfigs();
  const activeConfig =
    configs.find((c) => c.id === inspectedBoardId) ?? configs[0];
  const handlePickRandom = () => {
    const picked = BoardProgressionService.pickRandomUnlockedBoardId(inspectedBoardId);
    onPlaySfx('confirm');
    onInspectBoard(picked);
  };

  return (
    <div className="pointer-events-none w-full h-full min-h-0 flex flex-col gap-2 animate-pop-in">
      {/* Top bar: back + random (left thumb), camera presets (right thumb).
          The centre stays open so the 3D island preview is never covered.
          Safe-area insets come from the parent shell (px-safe/pt/pb-safe). */}
      <div className="flex flex-wrap [@media(orientation:landscape)_and_(max-height:500px)]:flex-nowrap items-center justify-between gap-2 shrink-0">
        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              onPlaySfx('tap');
              onBack();
            }}
            className="app-pill-btn game-btn game-btn-cream min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[38px] px-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-3 text-[13px] whitespace-nowrap"
          >
            <BackArrowIcon3D className="w-4 h-4 shrink-0" />
            <span>返回大廳</span>
          </button>

          <button
            type="button"
            onClick={handlePickRandom}
            className="app-pill-btn game-btn game-btn-gold min-h-[44px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[38px] px-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-3 text-[13px] whitespace-nowrap"
          >
            <Shuffle className="w-4 h-4 shrink-0" />
            <span>隨機地圖</span>
          </button>
        </div>

        <div className="pointer-events-auto app-glass-chip rounded-full p-1 flex flex-nowrap items-center gap-1 max-w-full min-w-0 overflow-x-auto no-scrollbar [@media(orientation:landscape)_and_(max-height:500px)]:overflow-visible">
          <span className="app-section-label hidden lg:inline px-1.5 shrink-0">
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
              className="app-pill-btn game-btn game-btn-cream min-h-[40px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[34px] px-3 [@media(orientation:landscape)_and_(max-height:500px)]:px-2.5 text-[13px] [@media(orientation:landscape)_and_(max-height:500px)]:text-[12px] whitespace-nowrap shrink-0"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom edge panels: narrow board list on the left, compact detail
          on the right, 3D preview open in the middle. Landscape fits one
          screen with no scrolling. */}
      <div className="flex-1 min-h-0 flex flex-col [@media(orientation:landscape)_and_(max-height:500px)]:flex-row [@media(orientation:landscape)_and_(max-height:500px)]:items-end [@media(orientation:landscape)_and_(max-height:500px)]:justify-between gap-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-2 overflow-y-auto [@media(orientation:landscape)_and_(max-height:500px)]:overflow-visible">
        {/* Board list */}
        <div className="pointer-events-auto game-panel app-sheet p-3 [@media(orientation:landscape)_and_(max-height:500px)]:p-2 w-full [@media(orientation:landscape)_and_(max-height:500px)]:w-[196px] shrink-0">
          <div className="flex items-center justify-between gap-2 px-1 pb-2 [@media(orientation:landscape)_and_(max-height:500px)]:pb-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <IslandMapIcon3D className="w-5 h-5 [@media(orientation:landscape)_and_(max-height:500px)]:w-4 [@media(orientation:landscape)_and_(max-height:500px)]:h-4 shrink-0" />
              <h2 className="app-title text-sm [@media(orientation:landscape)_and_(max-height:500px)]:text-[13px]">
                棋盤選擇
              </h2>
            </div>
            <span className="app-chip bg-white/70 text-[#172554]/60 tabular-nums">
              {configs.length} 張
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 [@media(orientation:landscape)_and_(max-height:500px)]:grid-cols-1 gap-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-0 [@media(orientation:landscape)_and_(max-height:500px)]:divide-y [@media(orientation:landscape)_and_(max-height:500px)]:divide-[color:var(--hairline)]">
            {configs.map((cfg) => {
              const isInspected = cfg.id === activeConfig.id;
              const isRulesSelected = cfg.id === selectedRulesBoardId;

              return (
                <button
                  key={cfg.id}
                  type="button"
                  aria-pressed={isInspected}
                  onClick={() => {
                    onPlaySfx('tap');
                    onInspectBoard(cfg.id);
                  }}
                  className="app-selectable text-left rounded-[16px] [@media(orientation:landscape)_and_(max-height:500px)]:rounded-[12px] p-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-2 [@media(orientation:landscape)_and_(max-height:500px)]:py-1.5 flex flex-col [@media(orientation:landscape)_and_(max-height:500px)]:flex-row [@media(orientation:landscape)_and_(max-height:500px)]:items-center gap-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-2 min-h-[84px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[40px] min-w-0 border border-transparent"
                  style={
                    isInspected
                      ? {
                          borderColor: cfg.themeColor,
                          backgroundColor: `${cfg.themeColor}14`,
                          boxShadow: `0 0 0 1.5px ${cfg.themeColor}`,
                        }
                      : { backgroundColor: 'rgba(255,255,255,0.55)' }
                  }
                >
                  <span className="flex items-center gap-1.5 [@media(orientation:landscape)_and_(max-height:500px)]:contents">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cfg.themeColor }}
                    />
                    <span className={`app-chip [@media(orientation:landscape)_and_(max-height:500px)]:order-3 [@media(orientation:landscape)_and_(max-height:500px)]:ml-auto ${DIFFICULTY_STYLES[cfg.difficulty]}`}>
                      {cfg.difficultyLabel}
                    </span>
                  </span>

                  <span className="min-w-0 [@media(orientation:landscape)_and_(max-height:500px)]:flex-1">
                    <span className="app-title block text-[13px] [@media(orientation:landscape)_and_(max-height:500px)]:truncate">
                      {cfg.name}
                    </span>
                    <span className="block text-[11px] font-bold text-[#172554]/55 tabular-nums [@media(orientation:landscape)_and_(max-height:500px)]:hidden">
                      {cfg.tileCount} 格 · 固定 {cfg.fixedRounds} 輪
                    </span>
                  </span>

                  {isRulesSelected ? (
                    <span className="flex items-center gap-1 text-[11px] font-extrabold text-emerald-700 whitespace-nowrap [@media(orientation:landscape)_and_(max-height:500px)]:order-2 shrink-0">
                      <CheckBadgeIcon3D className="w-3.5 h-3.5 shrink-0" />
                      <span className="[@media(orientation:landscape)_and_(max-height:500px)]:hidden">已選用</span>
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold text-[#172554]/45 tabular-nums whitespace-nowrap [@media(orientation:landscape)_and_(max-height:500px)]:hidden">
                      起始 {cfg.startingCoins} 金幣
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Inspected board detail + CTA (bottom-right thumb) */}
        <div className="pointer-events-auto game-panel app-sheet w-full [@media(orientation:landscape)_and_(max-height:500px)]:w-[308px] shrink-0 overflow-hidden flex flex-col">
          <div className="p-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:p-3 pb-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:pb-2 flex flex-col gap-2 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1.5">
            <div className="min-w-0">
              <div className="app-section-label [@media(orientation:landscape)_and_(max-height:500px)]:hidden pb-0.5">
                地圖詳情
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: activeConfig.themeColor }}
                />
                <h3 className="app-title text-base [@media(orientation:landscape)_and_(max-height:500px)]:text-[15px]">
                  {activeConfig.name}
                </h3>
                <span className={`app-chip ${DIFFICULTY_STYLES[activeConfig.difficulty]}`}>
                  {activeConfig.difficultyLabel}
                </span>
              </div>
              <p className="app-subtitle truncate pt-0.5">{activeConfig.subtitle}</p>
            </div>

            {/* Fixed values as one row of chips, not stat cards. */}
            <div className="flex flex-wrap items-center gap-1 tabular-nums">
              {[
                `${activeConfig.tileCount} 格`,
                `固定 ${activeConfig.fixedRounds} 輪`,
                `起始 ${activeConfig.startingCoins}`,
                `星星 ${activeConfig.starPrice}`,
              ].map((stat) => (
                <span
                  key={stat}
                  className="app-chip bg-white/75 border border-[color:var(--hairline)] text-[#172554]"
                >
                  {stat}
                </span>
              ))}
            </div>

            <p className="text-[12px] [@media(orientation:landscape)_and_(max-height:500px)]:text-[11.5px] font-bold text-[#172554]/65 leading-snug line-clamp-2">
              {activeConfig.mechanicSummary}
            </p>

            <div className="flex flex-wrap items-center gap-1">
              {activeConfig.features.map((feat) => (
                <span
                  key={feat.label}
                  className="app-chip bg-white/70 border border-[color:var(--hairline)] text-[#172554]"
                >
                  {renderFeatureIcon(feat.icon)}
                  <span>{feat.label}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="app-footer-bar px-3.5 [@media(orientation:landscape)_and_(max-height:500px)]:px-3 py-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:py-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onPlaySfx('confirm');
                onConfirmBoardToSetup(activeConfig.id);
              }}
              className="app-pill-btn game-btn game-btn-coral w-full min-h-[48px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[42px] px-4 font-display text-base [@media(orientation:landscape)_and_(max-height:500px)]:text-[15px]"
            >
              <PlayBadgeIcon3D className="w-5 h-5 shrink-0" />
              <span className="truncate">選用「{activeConfig.name}」</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
