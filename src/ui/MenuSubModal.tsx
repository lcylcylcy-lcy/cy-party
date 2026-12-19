import { useEffect, useState } from 'react';
import { Lock, Maximize, Minimize, Trash2 } from 'lucide-react';
import type { GameRecordEntry, GameSettings, ScreenId } from '../core/types';
import { ITEM_CATEGORY_META, ItemSystem } from '../items/ItemSystem';
import type { MinigameCategory, MinigameId } from '../minigames/core/types';
import { MinigameSystem } from '../minigames/MinigameSystem';
import { MinigameCoverArt } from '../minigames/results/MinigameCoverArt';
import type { PlayerConfig } from '../players/types';
import {
  BoardProgressionService,
  type PlayerProgressionData,
} from '../progression/BoardProgressionService';
import {
  AiBotIcon3D,
  BackArrowIcon3D,
  CameraModeIcon3D,
  CheckBadgeIcon3D,
  CoinIcon3D,
  GamepadIcon3D,
  GearSettingsIcon3D,
  HumanControlIcon3D,
  ItemArtIcon,
  MusicNoteIcon3D,
  PlayerBadgeAvatar,
  RankMedalIcon,
  ScrollRecordIcon3D,
  SoundSpeakerIcon3D,
  SparkleMagicIcon3D,
  TrophyIcon3D,
} from './GameIcons';

interface MenuSubModalProps {
  screen: Exclude<
    ScreenId,
    'main-menu' | 'player-setup' | 'board-game' | 'wardrobe' | 'board-select' | 'online'
  >;
  settings: GameSettings;
  records: GameRecordEntry[];
  savedPlayers: PlayerConfig[];
  progression?: PlayerProgressionData;
  onUpdateSettings: (next: GameSettings) => void;
  onClearRecords: () => void;
  onLaunchPracticeMinigame: (id: MinigameId) => void;
  onBack: () => void;
  onPlaySfx: (name: 'tap' | 'confirm') => void;
}

const SCREEN_TITLES: Record<MenuSubModalProps['screen'], string> = {
  minigames: '小遊戲圖鑑',
  collection: '收藏圖鑑',
  records: '遊戲紀錄',
  settings: '遊戲設定',
};

function ToggleSwitch({
  checked,
  onClick,
  label,
}: {
  checked: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onClick}
      className="app-selectable relative w-12 h-9 shrink-0 rounded-full"
    >
      <span
        className={`absolute inset-x-0 top-1/2 -translate-y-1/2 h-7 rounded-full transition-colors duration-200 ${
          checked ? 'bg-[#34c759]' : 'bg-[#172554]/20'
        }`}
      >
        <span
          className={`absolute top-[2px] left-[2px] w-6 h-6 rounded-full bg-white shadow-[0_2px_6px_rgba(15,23,42,0.25)] transition-transform duration-200 ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}

export function MenuSubModal({
  screen,
  settings,
  records,
  savedPlayers,
  progression,
  onUpdateSettings,
  onClearRecords,
  onLaunchPracticeMinigame,
  onBack,
  onPlaySfx,
}: MenuSubModalProps) {
  const [minigameFilter, setMinigameFilter] = useState<'all' | MinigameCategory>('all');
  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  );
  const fullscreenSupported =
    typeof document !== 'undefined' &&
    typeof document.documentElement.requestFullscreen === 'function';

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = async () => {
    onPlaySfx('tap');
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // 部分瀏覽器會拒絕全螢幕請求，靜默忽略即可
    }
  };
  const title = SCREEN_TITLES[screen];
  const minigames = MinigameSystem.getCatalog();
  const filteredMinigames =
    minigameFilter === 'all'
      ? minigames
      : minigames.filter((mg) => {
          if (minigameFilter === 'competition') {
            return (
              mg.category === 'competition' ||
              mg.category === 'all-vs-all' ||
              mg.category === 'brawl'
            );
          }
          if (minigameFilter === 'rhythm') return mg.category === 'rhythm';
          return mg.category === minigameFilter;
        });

  const MINIGAME_FILTERS: { id: 'all' | MinigameCategory; label: string }[] = [
    { id: 'all', label: `全部 (${minigames.length})` },
    { id: 'racing', label: '競速' },
    { id: 'competition', label: '競技' },
    { id: 'survival', label: '生存' },
    { id: 'strategy', label: '策略' },
    { id: 'memory', label: '記憶' },
    { id: 'cooperative', label: '合作' },
    { id: 'exploration', label: '探索' },
    { id: 'rhythm', label: '節奏' },
  ];
  const items = ItemSystem.getAllItems();
  const achievements = BoardProgressionService.getAchievements(progression);
  const awards = [
    { id: 'star-king', name: '星星大師' },
    { id: 'coin-tycoon', name: '糖果大富翁' },
    { id: 'minigame-ace', name: '迷你遊戲王' },
  ];

  const renderIcon = () => {
    switch (screen) {
      case 'minigames':
        return <GamepadIcon3D className="w-6 h-6" />;
      case 'collection':
        return <TrophyIcon3D className="w-6 h-6" />;
      case 'records':
        return <ScrollRecordIcon3D className="w-6 h-6" />;
      case 'settings':
        return <GearSettingsIcon3D className="w-6 h-6" />;
    }
  };

  return (
    <div
      className={`pointer-events-auto fixed z-20 left-[max(0.5rem,env(safe-area-inset-left))] right-[max(0.5rem,env(safe-area-inset-right))] bottom-[max(0.5rem,env(safe-area-inset-bottom))] mx-auto w-auto max-w-[480px] max-h-[72dvh] flex flex-col animate-pop-in landscape:inset-x-auto landscape:right-[max(0.75rem,env(safe-area-inset-right))] landscape:top-[max(0.5rem,env(safe-area-inset-top))] landscape:bottom-[max(0.5rem,env(safe-area-inset-bottom))] landscape:mx-0 landscape:max-h-none ${
        screen === 'settings'
          ? 'landscape:w-[min(648px,calc(100vw-1.25rem))] landscape:max-w-[calc(100vw-1.25rem)]'
          : screen === 'records'
            ? 'landscape:w-[min(440px,54vw)]'
            : 'landscape:w-[min(400px,48vw)]'
      }`}
    >
      <div
        className="game-panel app-sheet p-3.5 sm:p-5 landscape:p-3 flex flex-col gap-3 landscape:gap-2 overflow-hidden flex-1 min-h-0"
        style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.72), rgba(248,250,255,0.6))' }}
      >
        <div className="flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onPlaySfx('tap');
              onBack();
            }}
            className="app-pill-btn game-btn game-btn-cream min-h-[44px] landscape:min-h-[40px] px-3.5 text-[13px] shrink-0"
          >
            <BackArrowIcon3D className="w-4 h-4" />
            <span>返回</span>
          </button>

          <div className="flex items-center gap-2 text-right">
            <h2 className="app-title text-[17px] landscape:text-[16px] whitespace-nowrap">
              {title}
            </h2>
            <span className="w-10 h-10 landscape:w-8 landscape:h-8 rounded-[12px] bg-white/70 border border-[#172554]/10 shadow-sm flex items-center justify-center shrink-0">
              {renderIcon()}
            </span>
          </div>
        </div>

        <div
          className={`space-y-3 landscape:space-y-2.5 overflow-y-auto overscroll-contain no-scrollbar flex-1 min-h-0 min-w-0 ${
            screen === 'settings' || screen === 'records' ? 'landscape:overflow-hidden' : ''
          }`}
        >

          {screen === 'minigames' && (
            <div className="space-y-2.5">
              {/* Compact Category Filter Strip */}
              <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar overscroll-x-contain pb-1 -mx-0.5 px-0.5">
                {MINIGAME_FILTERS.map((tab) => {
                  const active = minigameFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        onPlaySfx('tap');
                        setMinigameFilter(tab.id);
                      }}
                      aria-pressed={active}
                      className={`app-pill-btn app-selectable min-h-[38px] landscape:min-h-[36px] px-3 text-[13px] shrink-0 whitespace-nowrap ${
                        active
                          ? 'bg-[#1689FF] text-white shadow-[0_4px_14px_rgba(22,137,255,0.35)]'
                          : 'bg-white/55 text-[#172554] shadow-sm hover:bg-white/80'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {filteredMinigames.map((mg) => (
                <div
                  key={mg.id}
                  className="app-card p-2 sm:p-2.5 flex items-center justify-between gap-2.5" style={{ background: 'rgba(255,255,255,0.5)' }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MinigameCoverArt minigameId={mg.id} className="w-11 h-11 shrink-0 rounded-[12px] overflow-hidden" />
                    <div className="min-w-0">
                      <h3 className="app-title text-[15px] truncate">
                        {mg.name}
                      </h3>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1">
                        <span
                          className="app-chip text-white"
                          style={{ backgroundColor: mg.accentHex }}
                        >
                          {mg.categoryLabel}
                        </span>
                        <span className="app-chip bg-[#172554]/6 text-slate-600">
                          {mg.minPlayers}-{mg.maxPlayers}人
                        </span>
                        {mg.teamMode && (
                          <span className="app-chip bg-amber-100 text-amber-800">
                            試玩補 AI
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onPlaySfx('confirm');
                      onLaunchPracticeMinigame(mg.id);
                    }}
                    className="app-pill-btn game-btn game-btn-coral min-h-[44px] landscape:min-h-[40px] px-3.5 text-[13px] shrink-0"
                  >
                    試玩
                  </button>
                </div>
              ))}
            </div>
          )}

          {screen === 'collection' && (
            <>
              <div>
                <h3 className="app-section-label mb-1.5">
                  派對道具圖鑑（{items.length} 種）
                </h3>
                <div className="app-group" style={{ background: 'rgba(255,255,255,0.5)' }}>
                  {items.map((item) => {
                    const catMeta = ITEM_CATEGORY_META[item.category];
                    return (
                      <div
                        key={item.id}
                        className="app-row"
                      >
                        <span className="w-10 h-10 rounded-[12px] bg-sky-50/80 border border-sky-100 flex items-center justify-center shrink-0">
                          <ItemArtIcon itemId={item.id} className="w-8 h-8" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="app-title text-[15px]">
                                {item.name}
                              </span>
                              <span
                                className="app-chip text-white"
                                style={{ backgroundColor: catMeta.color }}
                              >
                                {item.categoryLabel}
                              </span>
                              <span className="app-chip bg-[#172554]/6 text-slate-600">
                                {item.rarityLabel}
                              </span>
                            </div>
                            <span className="app-chip bg-amber-100 text-amber-800 text-[12.5px] tabular-nums shrink-0">
                              <CoinIcon3D className="w-3.5 h-3.5" />
                              <span>{item.price}</span>
                            </span>
                          </div>
                          <p className="app-subtitle mt-0.5 line-clamp-1">
                            {item.effectSummary}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="app-section-label mb-1.5">
                  成就獎章
                </h3>
                <div className="app-group mb-3" style={{ background: 'rgba(255,255,255,0.5)' }}>
                  {achievements.map((ach) => (
                    <div
                      key={ach.id}
                      className={`app-row justify-between ${
                        ach.unlocked ? 'bg-emerald-50/80' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-[10px] bg-white border border-[#172554]/10 shadow-sm flex items-center justify-center shrink-0">
                          {ach.unlocked ? (
                            <CheckBadgeIcon3D className="w-5 h-5" />
                          ) : (
                            <Lock className="w-4 h-4 text-slate-400" />
                          )}
                        </span>
                        <div className="app-title text-[15px] truncate">
                          {ach.title}
                        </div>
                      </div>
                      <span className="app-chip bg-white/85 border border-[#172554]/10 text-[12.5px] text-[#172554] tabular-nums shrink-0">
                        {Math.min(ach.currentValue, ach.targetValue)}/{ach.targetValue}
                      </span>
                    </div>
                  ))}
                </div>

                <h3 className="app-section-label mb-1.5">
                  榮譽獎章
                </h3>
                <div className="app-group" style={{ background: 'rgba(255,255,255,0.5)' }}>
                  {awards.map((award, idx) => (
                    <div
                      key={award.id}
                      className="app-row"
                    >
                      <RankMedalIcon rank={idx + 1} className="w-8 h-8 shrink-0" />
                      <div className="app-title text-[15px]">
                        {award.name}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {screen === 'records' && (
            <>
              <div>
                <h3 className="app-section-label mb-1.5">目前派對名單</h3>
                <div className="flex flex-wrap gap-1.5">
                  {savedPlayers.map((p, idx) => (
                    <span
                      key={p.id}
                      className="app-glass-chip inline-flex items-center gap-1.5 rounded-full pl-1.5 pr-2.5 py-1"
                    >
                      <PlayerBadgeAvatar
                        colorHex={p.colorHex}
                        hatId={p.cosmeticIds.hatId}
                        slotNumber={idx + 1}
                        className="w-6 h-6 shrink-0"
                      />
                      <span className="text-[13px] font-extrabold text-[#172554]">{p.name}</span>
                      {p.controlType === 'human' ? (
                        <HumanControlIcon3D className="w-3.5 h-3.5 text-[#FF2E54]" />
                      ) : (
                        <AiBotIcon3D className="w-3.5 h-3.5 text-[#1689FF]" />
                      )}
                      <span className="text-[11px] font-extrabold text-slate-500">
                        {p.controlType === 'human' ? '人類' : 'AI'}
                      </span>
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <h3 className="app-section-label">歷史派對戰績</h3>
                  {records.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onPlaySfx('tap');
                        onClearRecords();
                      }}
                      className="app-pill-btn game-btn game-btn-cream min-h-[32px] px-2.5 text-[12px] text-rose-600 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>清除</span>
                    </button>
                  )}
                </div>
                {records.length === 0 ? (
                  <div
                    className="app-card p-4 text-center flex flex-col items-center gap-1.5"
                    style={{ background: 'rgba(255,255,255,0.5)' }}
                  >
                    <TrophyIcon3D className="w-9 h-9 opacity-75" />
                    <div className="app-title text-[15px]">尚無對戰紀錄</div>
                  </div>
                ) : (
                  <>
                    <div className="app-group" style={{ background: 'rgba(255,255,255,0.5)' }}>
                      {records.slice(0, 4).map((rec) => (
                        <div key={rec.id} className="app-row justify-between" style={{ minHeight: 40 }}>
                          <div className="flex items-center gap-2 min-w-0">
                            <RankMedalIcon rank={1} className="w-7 h-7 shrink-0" />
                            <div className="min-w-0">
                              <div className="app-title text-[14px] truncate">
                                冠軍：{rec.winnerName}
                              </div>
                              <div className="app-subtitle truncate">
                                {rec.boardName} · {rec.playerCount} 人 · {rec.turns} 輪
                              </div>
                            </div>
                          </div>
                          <span className="text-[12px] font-bold text-slate-400 tabular-nums shrink-0">
                            {rec.playedAt}
                          </span>
                        </div>
                      ))}
                    </div>
                    {records.length > 4 && (
                      <div className="app-subtitle text-center mt-1.5">
                        另有 {records.length - 4} 筆更早紀錄
                      </div>
                    )}
                  </>
                )}
              </div>
            </>
          )}

          {screen === 'settings' && (
            <div className="grid landscape:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-3 landscape:gap-2.5 min-w-0 items-start">
              {/* Audio */}
              <div className="min-w-0">
                <h3 className="app-section-label mb-1.5">音訊</h3>
                <div className="app-group" style={{ background: 'rgba(255,255,255,0.5)' }}>
                  {/* Master Volume */}
                  <div className="app-row">
                    <div className="flex-1 min-w-0 py-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          <SoundSpeakerIcon3D enabled={settings.masterVolume > 0} className="w-5 h-5 shrink-0" />
                          <span className="text-[13.5px] font-extrabold text-[#172554]">主音量</span>
                        </span>
                        <span className="app-chip bg-rose-50/90 text-[#FF2E54] tabular-nums shrink-0">
                          {Math.round(settings.masterVolume * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        aria-label="主音量"
                        value={settings.masterVolume}
                        onChange={(e) =>
                          onUpdateSettings({ ...settings, masterVolume: Number(e.target.value) })
                        }
                        className="w-full h-8 accent-[#FF2E54] cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* BGM Toggle + Volume */}
                  <div className="app-row">
                    <div className="flex-1 min-w-0 py-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          <MusicNoteIcon3D className="w-5 h-5 shrink-0" />
                          <span className="text-[13.5px] font-extrabold text-[#172554]">背景音樂</span>
                        </span>
                        <ToggleSwitch
                          checked={settings.bgmEnabled}
                          label="背景音樂"
                          onClick={() => {
                            onPlaySfx('tap');
                            onUpdateSettings({ ...settings, bgmEnabled: !settings.bgmEnabled });
                          }}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          aria-label="背景音樂音量"
                          disabled={!settings.bgmEnabled}
                          value={settings.bgmVolume}
                          onChange={(e) =>
                            onUpdateSettings({ ...settings, bgmVolume: Number(e.target.value) })
                          }
                          className="flex-1 min-w-0 h-8 accent-[#1689FF] cursor-pointer disabled:opacity-45"
                        />
                        <span className="text-[13px] font-extrabold tabular-nums text-[#1689FF] w-10 text-right shrink-0">
                          {Math.round(settings.bgmVolume * 100)}%
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* SFX Toggle + Volume */}
                  <div className="app-row">
                    <div className="flex-1 min-w-0 py-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          <SoundSpeakerIcon3D enabled={settings.sfxEnabled} className="w-5 h-5 shrink-0" />
                          <span className="text-[13.5px] font-extrabold text-[#172554]">派對音效</span>
                        </span>
                        <ToggleSwitch
                          checked={settings.sfxEnabled}
                          label="派對音效"
                          onClick={() => {
                            onPlaySfx('tap');
                            onUpdateSettings({ ...settings, sfxEnabled: !settings.sfxEnabled });
                          }}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          aria-label="派對音效音量"
                          disabled={!settings.sfxEnabled}
                          value={settings.sfxVolume}
                          onChange={(e) =>
                            onUpdateSettings({ ...settings, sfxVolume: Number(e.target.value) })
                          }
                          className="flex-1 min-w-0 h-8 accent-[#0AC470] cursor-pointer disabled:opacity-45"
                        />
                        <span className="text-[13px] font-extrabold tabular-nums text-[#0AC470] w-10 text-right shrink-0">
                          {Math.round(settings.sfxVolume * 100)}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3 landscape:space-y-2.5 min-w-0">
                {/* Graphics */}
                <div>
                  <h3 className="app-section-label mb-1.5">畫面</h3>
                  <div className="app-group" style={{ background: 'rgba(255,255,255,0.5)' }}>
                    {/* 3D Quality (Low / Medium / High) */}
                    <div className="app-row" style={{ minHeight: 42 }}>
                      <span className="flex items-center gap-1.5 w-[78px] landscape:w-[74px] shrink-0">
                        <GearSettingsIcon3D className="w-[18px] h-[18px] shrink-0" />
                        <span className="text-[13px] font-extrabold text-[#172554] whitespace-nowrap">3D 畫質</span>
                      </span>
                      <div className="app-seg flex-1 min-w-0" role="group" aria-label="3D 畫質">
                        {(['low', 'medium', 'high'] as const).map((q) => (
                          <button
                            key={q}
                            type="button"
                            data-active={settings.graphicsQuality === q}
                            aria-pressed={settings.graphicsQuality === q}
                            onClick={() => {
                              onPlaySfx('tap');
                              onUpdateSettings({ ...settings, graphicsQuality: q });
                            }}
                          >
                            {q === 'low' ? '低' : q === 'medium' ? '中' : '高'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Effects Quality (Low / Medium / High) */}
                    <div className="app-row" style={{ minHeight: 42 }}>
                      <span className="flex items-center gap-1.5 w-[78px] landscape:w-[74px] shrink-0">
                        <SparkleMagicIcon3D className="w-[18px] h-[18px] shrink-0" />
                        <span className="text-[13px] font-extrabold text-[#172554] whitespace-nowrap">特效品質</span>
                      </span>
                      <div className="app-seg flex-1 min-w-0" role="group" aria-label="特效品質">
                        {(['low', 'medium', 'high'] as const).map((q) => (
                          <button
                            key={q}
                            type="button"
                            data-active={settings.effectsQuality === q}
                            aria-pressed={settings.effectsQuality === q}
                            onClick={() => {
                              onPlaySfx('tap');
                              onUpdateSettings({ ...settings, effectsQuality: q });
                            }}
                          >
                            {q === 'low' ? '低' : q === 'medium' ? '中' : '高'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Camera Shake */}
                    <div className="app-row" style={{ minHeight: 42 }}>
                      <span className="flex items-center gap-1.5 w-[78px] landscape:w-[74px] shrink-0">
                        <CameraModeIcon3D className="w-[18px] h-[18px] shrink-0" />
                        <span className="text-[13px] font-extrabold text-[#172554] whitespace-nowrap">鏡頭晃動</span>
                      </span>
                      <div className="app-seg flex-1 min-w-0" role="group" aria-label="鏡頭晃動">
                        {(['off', 'subtle', 'normal'] as const).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            data-active={settings.cameraShake === lvl}
                            aria-pressed={settings.cameraShake === lvl}
                            onClick={() => {
                              onPlaySfx('tap');
                              onUpdateSettings({ ...settings, cameraShake: lvl });
                            }}
                          >
                            {lvl === 'off' ? '關閉' : lvl === 'subtle' ? '輕微' : '標準'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Display & Controls */}
                <div>
                  <h3 className="app-section-label mb-1.5">顯示與操作</h3>
                  <div className="flex gap-1.5 min-w-0">
                    {(
                      [
                        { label: '舞台旋轉', checked: settings.autoRotateStage, toggle: () => onUpdateSettings({ ...settings, autoRotateStage: !settings.autoRotateStage }), onClass: 'bg-[#1689FF] text-white shadow-[0_4px_14px_rgba(22,137,255,0.35)]' },
                        { label: '操作提示', checked: settings.showControlHints, toggle: () => onUpdateSettings({ ...settings, showControlHints: !settings.showControlHints }), onClass: 'bg-[#09aa61] text-white shadow-[0_4px_14px_rgba(9,170,97,0.35)]' },
                        { label: '震動回饋', checked: settings.hapticsEnabled, toggle: () => onUpdateSettings({ ...settings, hapticsEnabled: !settings.hapticsEnabled }), onClass: 'bg-[#f59e0b] text-white shadow-[0_4px_14px_rgba(245,158,11,0.35)]' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.label}
                        type="button"
                        aria-pressed={t.checked}
                        onClick={() => {
                          onPlaySfx('tap');
                          t.toggle();
                        }}
                        className={`app-pill-btn app-selectable flex-1 min-w-0 min-h-[38px] px-1 text-[12.5px] whitespace-nowrap ${
                          t.checked ? t.onClass : 'bg-white/55 text-[#172554] shadow-sm'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${t.checked ? 'bg-white' : 'bg-[#172554]/25'}`} />
                        <span>{t.label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Fullscreen */}
                  <div
                    className="app-group mt-2"
                    style={{ background: 'rgba(255,255,255,0.5)' }}
                  >
                    <div className="app-row" style={{ minHeight: 46 }}>
                      <span className="flex items-center gap-2 flex-1 min-w-0">
                        {isFullscreen ? (
                          <Minimize className="w-5 h-5 shrink-0 text-[#172554]" />
                        ) : (
                          <Maximize className="w-5 h-5 shrink-0 text-[#172554]" />
                        )}
                        <span className="min-w-0">
                          <span className="block text-[13.5px] font-extrabold text-[#172554]">全螢幕</span>
                          {!fullscreenSupported && (
                            <span className="app-subtitle block truncate">
                              此裝置瀏覽器不支援，可加入主畫面開啟
                            </span>
                          )}
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={!fullscreenSupported}
                        onClick={toggleFullscreen}
                        className={`app-pill-btn game-btn min-h-[38px] px-3 text-[13px] shrink-0 disabled:cursor-not-allowed ${
                          isFullscreen ? 'game-btn-coral' : 'game-btn-cream'
                        }`}
                      >
                        {isFullscreen ? '離開' : '進入'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
