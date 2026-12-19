import { RotateCcw, Shuffle, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  ALL_COSMETICS_BY_CATEGORY,
  COSMETIC_CATEGORIES,
  pickRandomUnlockedCosmetics,
  type CosmeticCategory,
  type CosmeticOption,
} from '../character/cosmetics/OutfitCatalog';
import type { CharacterAnimationId } from '../core/types';
import { createEmptyCosmetics, getColorOption, PLAYER_COLORS } from '../players/PlayerManager';
import type { PlayerConfig, PlayerCosmetics } from '../players/types';
import { AnimationDock } from './AnimationDock';
import { CosmeticThumbnail } from './CosmeticThumbnail';
import {
  BackArrowIcon3D,
  CheckBadgeIcon3D,
  LockPadlockIcon3D,
  PlayerBadgeAvatar,
  SparkleMagicIcon3D,
  UnlockGlowIcon3D,
  WardrobeIcon3D,
} from './GameIcons';

interface WardrobeScreenProps {
  players: PlayerConfig[];
  selectedSlotIndex: number;
  activeAnimation?: CharacterAnimationId;
  onSelectSlot: (slotIndex: number) => void;
  onPreviewOutfit: (cosmetics: PlayerCosmetics, accentHex: string) => void;
  onSavePlayerCosmetics: (slotIndex: number, cosmetics: PlayerCosmetics) => void;
  onTriggerPose: () => void;
  onSelectAnimation?: (anim: CharacterAnimationId) => void;
  onResetCamera?: () => void;
  onBack: () => void;
  onPlaySfx: (name: 'tap' | 'confirm') => void;
}

export function WardrobeScreen({
  players,
  selectedSlotIndex,
  activeAnimation = 'idle',
  onSelectSlot,
  onPreviewOutfit,
  onSavePlayerCosmetics,
  onTriggerPose,
  onSelectAnimation,
  onResetCamera,
  onBack,
  onPlaySfx,
}: WardrobeScreenProps) {
  const safeIndex = Math.min(selectedSlotIndex, Math.max(0, players.length - 1));
  const activePlayer = players[safeIndex] ?? players[0];

  const [draftCosmetics, setDraftCosmetics] = useState<PlayerCosmetics>(
    () => ({ ...activePlayer.cosmeticIds }),
  );
  const [activeCategory, setActiveCategory] = useState<CosmeticCategory>('hat');
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<boolean>(false);
  const [actionsCollapsed, setActionsCollapsed] = useState<boolean>(true);

  useEffect(() => {
    setDraftCosmetics({ ...activePlayer.cosmeticIds });
    setLockNotice(null);
    setSavedToast(false);
  }, [activePlayer.id]);

  useEffect(() => {
    const color = getColorOption(draftCosmetics.outfitColorId ?? activePlayer.colorId);
    onPreviewOutfit(draftCosmetics, color.hex);
  }, [draftCosmetics, activePlayer.colorId, onPreviewOutfit]);

  const activeCategoryMeta =
    COSMETIC_CATEGORIES.find((c) => c.id === activeCategory) ?? COSMETIC_CATEGORIES[0];
  const items = ALL_COSMETICS_BY_CATEGORY[activeCategory];
  const currentAccent = getColorOption(draftCosmetics.outfitColorId ?? activePlayer.colorId);
  const isDirty =
    JSON.stringify(draftCosmetics) !== JSON.stringify(activePlayer.cosmeticIds);

  const handleSelectItem = (opt: CosmeticOption) => {
    if (!opt.unlocked) {
      onPlaySfx('tap');
      setLockNotice(`「${opt.label}」需先於派對解鎖`);
      return;
    }
    onPlaySfx('tap');
    setLockNotice(null);
    setSavedToast(false);
    setDraftCosmetics((prev) => ({
      ...prev,
      [activeCategoryMeta.slotKey]: opt.id === 'none' ? null : opt.id,
    }));
  };

  const handleRandomize = () => {
    onPlaySfx('confirm');
    setLockNotice(null);
    setSavedToast(false);
    setDraftCosmetics(
      pickRandomUnlockedCosmetics(draftCosmetics.outfitColorId ?? activePlayer.colorId),
    );
    onTriggerPose();
  };

  const handleClearAll = () => {
    onPlaySfx('tap');
    setLockNotice(null);
    setSavedToast(false);
    setDraftCosmetics(createEmptyCosmetics(draftCosmetics.outfitColorId ?? activePlayer.colorId));
  };

  const handleRevert = () => {
    onPlaySfx('tap');
    setLockNotice(null);
    setSavedToast(false);
    setDraftCosmetics({ ...activePlayer.cosmeticIds });
  };

  const handleSave = () => {
    onPlaySfx('confirm');
    onSavePlayerCosmetics(safeIndex, draftCosmetics);
    onTriggerPose();
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  return (
    <div className="pointer-events-auto fixed z-20 inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] mx-auto w-auto max-w-[500px] max-h-[58dvh] flex flex-col animate-pop-in landscape:inset-x-auto landscape:right-[max(0.75rem,env(safe-area-inset-right))] landscape:top-[4.25rem] landscape:bottom-[max(0.5rem,env(safe-area-inset-bottom))] landscape:mx-0 landscape:w-[43vw] landscape:max-w-[440px] landscape:max-h-[min(860px,calc(100dvh-4.75rem))]">
      <div className="game-panel rounded-[28px] p-3 sm:p-4 landscape:p-3 flex flex-col gap-2.5 landscape:gap-2 overflow-hidden flex-1 min-h-0">
        {/* Top Header */}
        <div className="flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onPlaySfx('tap');
              onBack();
            }}
            className="game-btn game-btn-cream min-h-[44px] px-3 landscape:px-2.5 rounded-2xl text-[13px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <BackArrowIcon3D className="w-4 h-4" />
            <span>返回</span>
          </button>

          <h2 className="font-display text-base sm:text-lg font-extrabold text-[#172554] flex items-center justify-center gap-1.5 min-w-0">
            <span className="w-6 h-6 rounded-lg bg-[#FF2E54] flex items-center justify-center shadow-xs">
              <WardrobeIcon3D className="w-4 h-4" />
            </span>
            <span>角色衣櫃</span>
          </h2>

          <button
            type="button"
            onClick={() => {
              onPlaySfx('tap');
              onTriggerPose();
            }}
            className="game-btn game-btn-gold min-h-[44px] px-3 landscape:px-2.5 rounded-2xl text-[13px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <SparkleMagicIcon3D className="w-4 h-4" />
            <span>擺拍</span>
          </button>
        </div>

        {/* Scrollable middle: switcher / categories / items / actions.
            Header and bottom toolbar stay pinned so 儲存 is always on screen. */}
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2.5 landscape:gap-2 pr-0.5 -mr-0.5">
        {/* Seamless Player Switcher + Color Swatches (one row in landscape) */}
        <div className="bg-slate-100/75 rounded-2xl px-2.5 py-2 landscape:py-1.5 flex flex-col landscape:flex-row landscape:items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 px-0.5 -mx-0.5 landscape:flex-1 landscape:min-w-0">
            {players.map((p, idx) => {
              const selected = idx === safeIndex;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onPlaySfx('tap');
                    onSelectSlot(idx);
                  }}
                  className={`min-h-[44px] px-3 py-1 rounded-xl text-[13px] font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0 transition ${
                    selected
                      ? 'bg-[#1689FF] text-white shadow-sm'
                      : 'bg-white text-[#172554] hover:bg-sky-50'
                  }`}
                >
                  <PlayerBadgeAvatar
                    colorHex={p.colorHex}
                    hatId={p.cosmeticIds.hatId}
                    slotNumber={idx + 1}
                    className="w-5 h-5"
                  />
                  <span className="truncate max-w-[68px]">{p.name}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap landscape:flex-nowrap items-center justify-between gap-2 px-0.5 landscape:shrink-0">
            <span className="text-[13px] font-extrabold text-slate-500 landscape:hidden">服裝配色</span>
            <div className="flex flex-wrap items-center gap-0.5" aria-label="服裝主題色">
              {PLAYER_COLORS.map((c) => {
                const active = (draftCosmetics.outfitColorId ?? activePlayer.colorId) === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    title={c.name}
                    aria-label={`服裝色 ${c.name}`}
                    onClick={() => {
                      onPlaySfx('tap');
                      setDraftCosmetics((prev) => ({ ...prev, outfitColorId: c.id }));
                    }}
                    className="w-11 h-11 landscape:w-10 landscape:h-10 rounded-full flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <span
                      className={`w-7 h-7 landscape:w-6 landscape:h-6 rounded-full transition-transform ${
                        active
                          ? 'scale-110 ring-2 ring-slate-900 ring-offset-2'
                          : 'opacity-85 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 8-Category Segmented Strip (generous vertical clearance so shadows never clip) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 landscape:py-0.5 px-0.5 -mx-0.5 shrink-0">
          {COSMETIC_CATEGORIES.map((cat) => {
            const active = cat.id === activeCategory;
            const equippedId = draftCosmetics[cat.slotKey];
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  onPlaySfx('tap');
                  setActiveCategory(cat.id);
                  setLockNotice(null);
                }}
                className={`min-h-[44px] px-3 landscape:px-2.5 rounded-xl text-[13px] font-extrabold whitespace-nowrap flex items-center gap-1.5 cursor-pointer shrink-0 transition ${
                  active
                    ? 'bg-[#FF2E54] text-white shadow-sm'
                    : 'bg-slate-100/85 text-[#172554] hover:bg-slate-200/75'
                }`}
              >
                <span>{cat.label}</span>
                {equippedId && (
                  <CheckBadgeIcon3D className="w-3.5 h-3.5 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* Cosmetic Item Grid (clean satin cards, zero rarity labels) */}
        <div className="grid grid-cols-3 gap-2 shrink-0 py-0.5 pr-0.5">
          {items.map((opt) => {
            const currentVal = draftCosmetics[activeCategoryMeta.slotKey] ?? 'none';
            const isSelected = opt.unlocked && currentVal === opt.id;

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectItem(opt)}
                className={`relative rounded-2xl p-2 pt-2.5 flex flex-col items-center text-center gap-1 cursor-pointer transition ${
                  isSelected
                    ? 'bg-rose-50/90 ring-2 ring-[#FF2E54] shadow-sm'
                    : opt.unlocked
                      ? 'game-card-soft hover:ring-1 hover:ring-sky-300'
                      : 'bg-slate-100/80 opacity-80'
                }`}
              >
                <div className="absolute top-1.5 right-1.5 flex items-center justify-end">
                  {!opt.unlocked ? (
                    <LockPadlockIcon3D className="w-3.5 h-3.5 shrink-0" />
                  ) : isSelected ? (
                    <CheckBadgeIcon3D className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <UnlockGlowIcon3D className="w-3.5 h-3.5 opacity-60 shrink-0" />
                  )}
                </div>

                <CosmeticThumbnail
                  category={activeCategory}
                  itemId={opt.id}
                  accentHex={currentAccent.hex}
                  className="w-10 h-10 landscape:w-9 landscape:h-9"
                />

                <div className="text-[13px] font-extrabold text-[#172554] leading-tight line-clamp-1 max-w-full">
                  {opt.label}
                </div>
              </button>
            );
          })}
        </div>

        {onSelectAnimation && (
          <AnimationDock
            compact
            activeAnimation={activeAnimation}
            collapsed={actionsCollapsed}
            onToggleCollapsed={() => {
              onPlaySfx('tap');
              setActionsCollapsed((c) => !c);
            }}
            onSelectAnimation={(anim) => {
              onPlaySfx('tap');
              onSelectAnimation(anim);
            }}
            onResetCamera={
              onResetCamera
                ? () => {
                    onPlaySfx('tap');
                    onResetCamera();
                  }
                : undefined
            }
          />
        )}

        </div>

        {lockNotice && (
          <div className="px-3 py-1.5 rounded-xl bg-amber-50 shrink-0 text-[13px] font-extrabold text-amber-900 flex items-center gap-1.5">
            <LockPadlockIcon3D className="w-4 h-4 shrink-0" />
            <span>{lockNotice}</span>
          </div>
        )}
        {savedToast && (
          <div className="px-3 py-1.5 rounded-xl bg-emerald-50 shrink-0 text-[13px] font-extrabold text-emerald-900 flex items-center gap-1.5">
            <CheckBadgeIcon3D className="w-4 h-4 shrink-0" />
            <span>已儲存 {activePlayer.name} 換裝</span>
          </div>
        )}

        {/* Bottom Toolbar */}
        <div className="grid grid-cols-4 gap-2 landscape:gap-1.5 pt-0.5 shrink-0">
          <button
            type="button"
            onClick={handleClearAll}
            className="game-btn game-btn-cream min-h-[44px] px-2 rounded-2xl text-[13px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>卸下</span>
          </button>

          <button
            type="button"
            onClick={handleRandomize}
            className="game-btn game-btn-sky min-h-[44px] px-2 rounded-2xl text-[13px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>隨機</span>
          </button>

          <button
            type="button"
            disabled={!isDirty}
            onClick={handleRevert}
            className="game-btn game-btn-cream disabled:opacity-45 min-h-[44px] px-2 rounded-2xl text-[13px] font-extrabold flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>還原</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="game-btn game-btn-coral min-h-[44px] px-2 rounded-2xl text-[13px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
          >
            <CheckBadgeIcon3D className="w-4 h-4" />
            <span>儲存</span>
          </button>
        </div>
      </div>
    </div>
  );
}
