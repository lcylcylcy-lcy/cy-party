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
        return <GamepadIcon3D className="w-7 h-7" />;
      case 'collection':
        return <TrophyIcon3D className="w-7 h-7" />;
      case 'records':
        return <ScrollRecordIcon3D className="w-7 h-7" />;
      case 'settings':
        return <GearSettingsIcon3D className="w-7 h-7" />;
    }
  };

  return (
    <div className="pointer-events-auto fixed z-20 inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] mx-auto w-auto max-w-[520px] max-h-[76dvh] flex flex-col animate-pop-in landscape:inset-x-auto landscape:right-[max(0.75rem,env(safe-area-inset-right))] landscape:top-[4.25rem] landscape:bottom-[max(0.5rem,env(safe-area-inset-bottom))] landscape:mx-0 landscape:w-[48vw] landscape:max-w-[500px] landscape:max-h-[min(860px,calc(100dvh-4.75rem))]">
      <div className="game-panel rounded-[30px] p-3.5 sm:p-5 landscape:p-3.5 flex flex-col gap-3 landscape:gap-2.5 overflow-hidden flex-1 min-h-0">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onPlaySfx('tap');
              onBack();
            }}
            className="game-btn game-btn-cream min-h-[44px] px-3.5 rounded-xl text-[13px] font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <BackArrowIcon3D className="w-4 h-4" />
            <span>返回</span>
          </button>

          <div className="flex items-center gap-2 text-right">
            <h2 className="font-display text-base sm:text-lg landscape:text-base font-extrabold text-[#172554] leading-tight whitespace-nowrap">
              {title}
            </h2>
            <span className="w-10 h-10 landscape:w-9 landscape:h-9 rounded-2xl bg-[#1689FF]/12 border-2 border-slate-200 flex items-center justify-center shrink-0">
              {renderIcon()}
            </span>
          </div>
        </div>

        <div className="space-y-3 landscape:space-y-2 overflow-y-auto pr-1 -mr-1 flex-1 min-h-0">

          {screen === 'minigames' && (
            <div className="space-y-2.5">
              {/* Compact Category Filter Strip */}
              <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar pb-1 -mx-0.5 px-0.5">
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
                      className={`min-h-[44px] px-2.5 rounded-xl text-[13px] font-extrabold cursor-pointer transition shrink-0 whitespace-nowrap ${
                        active
                          ? 'bg-[#1689FF] text-white shadow-xs'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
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
                  className="game-card-soft p-2.5 sm:p-3 rounded-2xl flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MinigameCoverArt minigameId={mg.id} className="w-12 h-12 shrink-0" />
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-extrabold text-[#0f172a] truncate">
                        {mg.name}
                      </h3>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1">
                        <span
                          className="px-2 py-0.5 rounded-lg text-white text-[11px] font-extrabold"
                          style={{ backgroundColor: mg.accentHex }}
                        >
                          {mg.categoryLabel}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-extrabold">
                          {mg.minPlayers}-{mg.maxPlayers}人
                        </span>
                        {mg.teamMode && (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-extrabold">
                            試玩自動補 AI 到 4 人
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
                    className="game-btn game-btn-coral min-h-[44px] px-3.5 rounded-xl text-[13px] font-extrabold shrink-0 cursor-pointer"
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
                <h3 className="font-display text-sm font-extrabold text-[#172554] mb-2">
                  派對道具圖鑑（{items.length} 種）
                </h3>
                <div className="space-y-2">
                  {items.map((item) => {
                    const catMeta = ITEM_CATEGORY_META[item.category];
                    return (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-2xl bg-white border-2 border-slate-200/80 flex items-center gap-3 shadow-sm"
                      >
                        <span className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
                          <ItemArtIcon itemId={item.id} className="w-8 h-8" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-display text-sm font-extrabold text-[#172554]">
                                {item.name}
                              </span>
                              <span
                                className="px-1.5 py-0.5 rounded-md text-[11px] font-extrabold text-white"
                                style={{ backgroundColor: catMeta.color }}
                              >
                                {item.categoryLabel}
                              </span>
                              <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-extrabold">
                                {item.rarityLabel}
                              </span>
                            </div>
                            <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 text-[13px] font-extrabold tabular-nums flex items-center gap-1 shrink-0">
                              <CoinIcon3D className="w-3.5 h-3.5" />
                              <span>{item.price}</span>
                            </span>
                          </div>
                          <p className="text-[13px] font-medium text-slate-600 mt-1">
                            {item.effectSummary}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="font-display text-sm font-extrabold text-[#172554] mb-2">
                  成就獎章
                </h3>
                <div className="space-y-2 mb-3">
                  {achievements.map((ach) => (
                    <div
                      key={ach.id}
                      className={`p-2.5 rounded-2xl border-2 flex items-center justify-between gap-2.5 shadow-sm ${
                        ach.unlocked
                          ? 'bg-emerald-50 border-emerald-300'
                          : 'bg-white border-slate-200/80'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                          {ach.unlocked ? (
                            <CheckBadgeIcon3D className="w-5 h-5" />
                          ) : (
                            <Lock className="w-4 h-4 text-slate-400" />
                          )}
                        </span>
                        <div className="font-display text-sm font-extrabold text-[#172554] truncate">
                          {ach.title}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[13px] font-extrabold text-[#172554] tabular-nums shrink-0">
                        {Math.min(ach.currentValue, ach.targetValue)}/{ach.targetValue}
                      </span>
                    </div>
                  ))}
                </div>

                <h3 className="font-display text-sm font-extrabold text-[#172554] mb-2">
                  榮譽獎章
                </h3>
                <div className="space-y-2">
                  {awards.map((award, idx) => (
                    <div
                      key={award.id}
                      className="p-2.5 rounded-2xl bg-white border-2 border-slate-200/80 flex items-center gap-2.5 shadow-sm"
                    >
                      <RankMedalIcon rank={idx + 1} className="w-8 h-8 shrink-0" />
                      <div className="font-display text-sm font-extrabold text-[#172554]">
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
                <h3 className="font-display text-sm font-extrabold text-[#172554] mb-2">
                  目前派對名單
                </h3>
                <div className="space-y-1.5">
                  {savedPlayers.map((p, idx) => (
                    <div
                      key={p.id}
                      className="px-3 py-2 rounded-2xl bg-white border-2 border-slate-200/80 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5">
                        <PlayerBadgeAvatar
                          colorHex={p.colorHex}
                          hatId={p.cosmeticIds.hatId}
                          slotNumber={idx + 1}
                          className="w-7 h-7 shrink-0"
                        />
                        <span className="text-sm font-extrabold text-[#172554]">{p.name}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-[13px] font-extrabold text-slate-600 flex items-center gap-1">
                        {p.controlType === 'human' ? (
                          <HumanControlIcon3D className="w-3.5 h-3.5 text-[#FF2E54]" />
                        ) : (
                          <AiBotIcon3D className="w-3.5 h-3.5 text-[#1689FF]" />
                        )}
                        <span>{p.controlType === 'human' ? '人類玩家' : 'AI 電腦'}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-display text-sm font-extrabold text-[#172554] mb-2">
                  歷史派對戰績
                </h3>
                {records.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-white border-2 border-slate-200 text-center flex flex-col items-center gap-2">
                    <TrophyIcon3D className="w-10 h-10 opacity-75" />
                    <div className="text-sm font-extrabold text-[#172554]">尚無對戰紀錄</div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {records.map((rec) => (
                      <div
                        key={rec.id}
                        className="p-3 rounded-2xl bg-white border-2 border-slate-200 flex items-center justify-between gap-2 shadow-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <RankMedalIcon rank={1} className="w-8 h-8 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-display text-sm font-extrabold text-[#172554] truncate">
                              冠軍：{rec.winnerName}
                            </div>
                            <div className="text-[13px] font-bold text-slate-500">
                              {rec.boardName} · {rec.playerCount} 人 · {rec.turns} 輪
                            </div>
                          </div>
                        </div>
                        <span className="text-[13px] font-bold text-slate-400 shrink-0">
                          {rec.playedAt}
                        </span>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        onPlaySfx('tap');
                        onClearRecords();
                      }}
                      className="game-btn game-btn-cream w-full min-h-[44px] rounded-xl text-rose-600 text-[13px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>清除對戰紀錄</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {screen === 'settings' && (
            <div className="space-y-2.5">
              {/* Master Volume */}
              <div className="game-card-soft p-3 landscape:p-2.5 rounded-2xl space-y-1.5">
                <div className="flex items-center justify-between text-[13px] sm:text-sm font-extrabold text-[#0f172a]">
                  <span className="flex items-center gap-2">
                    <SoundSpeakerIcon3D enabled={settings.masterVolume > 0} className="w-5 h-5 shrink-0" />
                    <span>主音量</span>
                  </span>
                  <span className="tabular-nums text-[#FF2E54]">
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
                  className="w-full h-11 landscape:h-9 accent-[#FF2E54] cursor-pointer"
                />
              </div>

              {/* BGM Toggle + Volume */}
              <div className="game-card-soft p-3 landscape:p-2.5 rounded-2xl space-y-2 landscape:space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <MusicNoteIcon3D className="w-5 h-5 shrink-0" />
                    <span className="font-display text-[13px] sm:text-sm font-extrabold text-[#0f172a]">背景音樂</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onPlaySfx('tap');
                      onUpdateSettings({ ...settings, bgmEnabled: !settings.bgmEnabled });
                    }}
                    className={`game-btn min-h-[44px] px-3.5 rounded-xl text-[13px] font-extrabold cursor-pointer ${
                      settings.bgmEnabled ? 'game-btn-sky' : 'game-btn-cream'
                    }`}
                  >
                    {settings.bgmEnabled ? '開啟' : '靜音'}
                  </button>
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
                    className="flex-1 min-w-0 h-11 landscape:h-9 accent-[#1689FF] cursor-pointer disabled:opacity-45"
                  />
                  <span className="text-[13px] font-extrabold tabular-nums text-[#1689FF] w-10 text-right">
                    {Math.round(settings.bgmVolume * 100)}%
                  </span>
                </div>
              </div>

              {/* SFX Toggle + Volume */}
              <div className="game-card-soft p-3 landscape:p-2.5 rounded-2xl space-y-2 landscape:space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <SoundSpeakerIcon3D enabled={settings.sfxEnabled} className="w-5 h-5 shrink-0" />
                    <span className="font-display text-[13px] sm:text-sm font-extrabold text-[#0f172a]">派對音效</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onPlaySfx('tap');
                      onUpdateSettings({ ...settings, sfxEnabled: !settings.sfxEnabled });
                    }}
                    className={`game-btn min-h-[44px] px-3.5 rounded-xl text-[13px] font-extrabold cursor-pointer ${
                      settings.sfxEnabled ? 'game-btn-mint' : 'game-btn-cream'
                    }`}
                  >
                    {settings.sfxEnabled ? '開啟' : '靜音'}
                  </button>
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
                    className="flex-1 min-w-0 h-11 landscape:h-9 accent-[#0AC470] cursor-pointer disabled:opacity-45"
                  />
                  <span className="text-[13px] font-extrabold tabular-nums text-[#0AC470] w-10 text-right">
                    {Math.round(settings.sfxVolume * 100)}%
                  </span>
                </div>
              </div>

              {/* 3D Quality (Low / Medium / High) */}
              <div className="game-card-soft p-3 landscape:p-2.5 rounded-2xl flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GearSettingsIcon3D className="w-5 h-5 shrink-0" />
                  <span className="font-display text-[13px] sm:text-sm font-extrabold text-[#0f172a]">3D 畫質</span>
                </div>
                <div className="flex items-center gap-1">
                  {(['low', 'medium', 'high'] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        onPlaySfx('tap');
                        onUpdateSettings({ ...settings, graphicsQuality: q });
                      }}
                      className={`game-btn min-h-[44px] px-2.5 rounded-xl text-[13px] font-extrabold cursor-pointer ${
                        settings.graphicsQuality === q ? 'game-btn-coral' : 'game-btn-cream'
                      }`}
                    >
                      {q === 'low' ? '低' : q === 'medium' ? '中' : '高'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Effects Quality (Low / Medium / High) */}
              <div className="game-card-soft p-3 landscape:p-2.5 rounded-2xl flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SparkleMagicIcon3D className="w-5 h-5 shrink-0" />
                  <span className="font-display text-[13px] sm:text-sm font-extrabold text-[#0f172a]">特效品質</span>
                </div>
                <div className="flex items-center gap-1">
                  {(['low', 'medium', 'high'] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        onPlaySfx('tap');
                        onUpdateSettings({ ...settings, effectsQuality: q });
                      }}
                      className={`game-btn min-h-[44px] px-2.5 rounded-xl text-[13px] font-extrabold cursor-pointer ${
                        settings.effectsQuality === q ? 'game-btn-gold' : 'game-btn-cream'
                      }`}
                    >
                      {q === 'low' ? '低' : q === 'medium' ? '中' : '高'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Camera Shake */}
              <div className="game-card-soft p-3 landscape:p-2.5 rounded-2xl flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CameraModeIcon3D className="w-5 h-5 shrink-0" />
                  <span className="font-display text-[13px] sm:text-sm font-extrabold text-[#0f172a]">鏡頭晃動</span>
                </div>
                <div className="flex items-center gap-1">
                  {(['off', 'subtle', 'normal'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        onPlaySfx('tap');
                        onUpdateSettings({ ...settings, cameraShake: lvl });
                      }}
                      className={`game-btn min-h-[44px] px-2.5 rounded-xl text-[13px] font-extrabold cursor-pointer ${
                        settings.cameraShake === lvl ? 'game-btn-sky' : 'game-btn-cream'
                      }`}
                    >
                      {lvl === 'off' ? '關閉' : lvl === 'subtle' ? '輕微' : '標準'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Toggles: Stage Auto Rotate, Control Hints, Haptics */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onPlaySfx('tap');
                    onUpdateSettings({ ...settings, autoRotateStage: !settings.autoRotateStage });
                  }}
                  className={`game-btn min-h-[44px] px-2 rounded-2xl text-[13px] font-extrabold cursor-pointer ${
                    settings.autoRotateStage ? 'game-btn-sky' : 'game-btn-cream'
                  }`}
                >
                  舞台旋轉：{settings.autoRotateStage ? '開' : '關'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onPlaySfx('tap');
                    onUpdateSettings({ ...settings, showControlHints: !settings.showControlHints });
                  }}
                  className={`game-btn min-h-[44px] px-2 rounded-2xl text-[13px] font-extrabold cursor-pointer ${
                    settings.showControlHints ? 'game-btn-mint' : 'game-btn-cream'
                  }`}
                >
                  操作提示：{settings.showControlHints ? '開' : '關'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onPlaySfx('tap');
                    onUpdateSettings({ ...settings, hapticsEnabled: !settings.hapticsEnabled });
                  }}
                  className={`game-btn min-h-[44px] px-2 rounded-2xl text-[13px] font-extrabold cursor-pointer ${
                    settings.hapticsEnabled ? 'game-btn-gold' : 'game-btn-cream'
                  }`}
                >
                  震動回饋：{settings.hapticsEnabled ? '開' : '關'}
                </button>
              </div>

              {/* Fullscreen */}
              <div className="game-card-soft p-3 landscape:p-2.5 rounded-2xl flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {isFullscreen ? (
                    <Minimize className="w-5 h-5 shrink-0 text-[#0f172a]" />
                  ) : (
                    <Maximize className="w-5 h-5 shrink-0 text-[#0f172a]" />
                  )}
                  <span className="font-display text-[13px] sm:text-sm font-extrabold text-[#0f172a]">
                    全螢幕
                  </span>
                  {!fullscreenSupported && (
                    <span className="text-[11px] font-bold text-[#64748b]">
                      此裝置瀏覽器不支援，可加入主畫面開啟
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={!fullscreenSupported}
                  onClick={toggleFullscreen}
                  className={`game-btn min-h-[44px] px-3.5 rounded-xl text-[13px] font-extrabold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    isFullscreen ? 'game-btn-coral' : 'game-btn-cream'
                  }`}
                >
                  {isFullscreen ? '離開全螢幕' : '進入全螢幕'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
