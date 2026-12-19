import { useState, type ReactNode } from 'react';
import type { ScreenId } from '../core/types';
import type { PlayerConfig } from '../players/types';
import type { SavedMatchSummary } from '../storage/MatchSaveService';
import {
  GamepadIcon3D,
  GearSettingsIcon3D,
  IslandMapIcon3D,
  PlayBadgeIcon3D,
  PlayerBadgeAvatar,
  ScrollRecordIcon3D,
  StarIcon3D,
  TrophyIcon3D,
  WardrobeIcon3D,
} from './GameIcons';

interface MainMenuProps {
  players: PlayerConfig[];
  onNavigate: (screen: ScreenId) => void;
  onPlaySfx: (name: 'tap' | 'confirm') => void;
  savedMatch?: SavedMatchSummary | null;
  onContinueSavedMatch?: () => void;
  onDeleteSavedMatch?: () => void;
}

const SECONDARY_ITEMS: {
  id: ScreenId;
  title: string;
  badgeBg: string;
  renderIcon: () => ReactNode;
}[] = [
  {
    id: 'wardrobe',
    title: '角色衣櫃',
    badgeBg: '#FF2E54',
    renderIcon: () => <WardrobeIcon3D className="w-5 h-5" />,
  },
  {
    id: 'board-select',
    title: '棋盤選擇',
    badgeBg: '#1689FF',
    renderIcon: () => <IslandMapIcon3D className="w-5 h-5" />,
  },
  {
    id: 'minigames',
    title: '小遊戲圖鑑',
    badgeBg: '#FFB800',
    renderIcon: () => <GamepadIcon3D className="w-5 h-5" />,
  },
  {
    id: 'collection',
    title: '收藏圖鑑',
    badgeBg: '#0AC470',
    renderIcon: () => <TrophyIcon3D className="w-5 h-5" />,
  },
  {
    id: 'records',
    title: '遊戲紀錄',
    badgeBg: '#7C3AED',
    renderIcon: () => <ScrollRecordIcon3D className="w-5 h-5" />,
  },
  {
    id: 'settings',
    title: '遊戲設定',
    badgeBg: '#475569',
    renderIcon: () => <GearSettingsIcon3D className="w-5 h-5" />,
  },
];

export function MainMenu({
  players,
  onNavigate,
  onPlaySfx,
  savedMatch,
  onContinueSavedMatch,
  onDeleteSavedMatch,
}: MainMenuProps) {
  const leadPlayer = players[0];
  const [choosingMode, setChoosingMode] = useState(false);

  return (
    <div className="pointer-events-auto w-full max-w-full md:w-[376px] lg:w-[404px] [@media(orientation:landscape)_and_(max-height:500px)]:w-[min(360px,43vw)] max-h-full flex animate-pop-in">
      {/* Floating glass sheet on the right edge (thumb side); sized to fit
          a landscape phone in one screen with no scrolling, so the 3D
          lobby stays visible on the left. Safe-area insets come from the
          parent shell (px-safe / pt-safe / pb-safe). */}
      <div className="game-panel app-sheet flex-1 min-h-0 p-3.5 sm:p-4 [@media(orientation:landscape)_and_(max-height:500px)]:p-2.5 flex flex-col gap-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1.5">
        <div className="flex items-center justify-between gap-2 px-1 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <StarIcon3D className="w-5 h-5 [@media(orientation:landscape)_and_(max-height:500px)]:w-4 [@media(orientation:landscape)_and_(max-height:500px)]:h-4 shrink-0" />
            <span className="app-title text-base [@media(orientation:landscape)_and_(max-height:500px)]:text-sm">
              派對大廳
            </span>
          </div>

          {leadPlayer && (
            <div className="app-glass-chip flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full min-w-0">
              <PlayerBadgeAvatar
                colorHex={leadPlayer.colorHex}
                hatId={leadPlayer.cosmeticIds.hatId}
                slotNumber={1}
                className="w-6 h-6 [@media(orientation:landscape)_and_(max-height:500px)]:w-5 [@media(orientation:landscape)_and_(max-height:500px)]:h-5 shrink-0"
              />
              <span className="text-[13px] font-extrabold text-[#172554] truncate max-w-[96px]">
                {leadPlayer.name}
              </span>
            </div>
          )}
        </div>

        {/* Continue saved match (autosave checkpoint) */}
        {savedMatch && onContinueSavedMatch && (
          <div className="flex items-stretch gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onPlaySfx('confirm');
                onContinueSavedMatch();
              }}
              className="game-btn game-btn-gold flex-1 min-w-0 min-h-[56px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[46px] rounded-[20px] px-3.5 py-2 [@media(orientation:landscape)_and_(max-height:500px)]:py-1.5 text-left flex items-center gap-3"
            >
              <span className="w-10 h-10 [@media(orientation:landscape)_and_(max-height:500px)]:w-8 [@media(orientation:landscape)_and_(max-height:500px)]:h-8 rounded-[14px] bg-white/25 border border-white/40 flex items-center justify-center shrink-0">
                <PlayBadgeIcon3D className="w-7 h-7 [@media(orientation:landscape)_and_(max-height:500px)]:w-6 [@media(orientation:landscape)_and_(max-height:500px)]:h-6" />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-lg [@media(orientation:landscape)_and_(max-height:500px)]:text-base font-extrabold leading-tight truncate">
                  繼續遊戲
                </span>
                <span className="block text-[12px] font-bold opacity-80 truncate tabular-nums">
                  {savedMatch.boardName}・第 {savedMatch.currentRound}/{savedMatch.totalRounds} 輪
                  {savedMatch.currentPlayerName ? `・輪到 ${savedMatch.currentPlayerName}` : ''}
                </span>
              </span>
            </button>
            {onDeleteSavedMatch && (
              <button
                type="button"
                aria-label="刪除存檔"
                title="刪除存檔"
                onClick={() => {
                  onPlaySfx('tap');
                  onDeleteSavedMatch();
                }}
                className="app-icon-btn w-11 shrink-0 font-display font-extrabold text-base text-[#172554]/45"
              >
                ✕
              </button>
            )}
          </div>
        )}

        {/* Hero Primary CTA */}
        <button
          type="button"
          aria-expanded={choosingMode}
          onClick={() => {
            onPlaySfx('confirm');
            setChoosingMode((v) => !v);
          }}
          className="game-btn game-btn-coral w-full shrink-0 min-h-[64px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[50px] rounded-[20px] px-3.5 py-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:py-2 text-left flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-3 min-w-0">
            <span className="w-11 h-11 [@media(orientation:landscape)_and_(max-height:500px)]:w-9 [@media(orientation:landscape)_and_(max-height:500px)]:h-9 rounded-[14px] bg-white/20 border border-white/40 flex items-center justify-center shrink-0">
              <PlayBadgeIcon3D className="w-8 h-8 [@media(orientation:landscape)_and_(max-height:500px)]:w-7 [@media(orientation:landscape)_and_(max-height:500px)]:h-7" />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-[21px] [@media(orientation:landscape)_and_(max-height:500px)]:text-lg font-extrabold leading-tight truncate">
                開始派對遊戲
              </span>
              <span className="block text-[11.5px] font-bold text-white/85 leading-tight truncate">
                單機同屏或連線對戰
              </span>
            </span>
          </span>
          <span className="flex items-center gap-2 shrink-0">
            <span className="flex -space-x-2">
              {players.slice(0, 4).map((p) => (
                <span
                  key={p.id}
                  className="w-5 h-5 rounded-full border-2 border-white shadow-xs"
                  style={{ backgroundColor: p.colorHex }}
                />
              ))}
            </span>
            <span
              aria-hidden="true"
              className={`text-white/90 text-sm font-black transition-transform duration-200 ${choosingMode ? 'rotate-180' : ''}`}
            >
              ▾
            </span>
          </span>
        </button>

        {choosingMode && (
          <div className="grid grid-cols-2 gap-2 shrink-0 animate-pop-in">
            <button
              type="button"
              onClick={() => { onPlaySfx('confirm'); onNavigate('player-setup'); }}
              className="game-btn game-btn-coral min-h-[54px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[48px] rounded-[20px] px-3 py-2 text-left min-w-0"
            >
              <span className="block font-display text-[16px] font-extrabold leading-tight">單機同屏</span>
              <span className="block text-[11px] font-bold opacity-85 leading-tight">朋友共用一支手機</span>
            </button>
            <button
              type="button"
              onClick={() => { onPlaySfx('confirm'); onNavigate('online'); }}
              className="game-btn game-btn-mint min-h-[54px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[48px] rounded-[20px] px-3 py-2 text-left min-w-0"
            >
              <span className="block font-display text-[16px] font-extrabold leading-tight">連線對戰</span>
              <span className="block text-[11px] font-bold opacity-90 leading-tight">各自手機，房間碼加入</span>
            </button>
          </div>
        )}

        {/* Secondary navigation: two iOS-style grouped lists. While choosing
            a mode the list folds away so the sheet stays short, reveals the
            3D lobby behind it, and fits a landscape phone with no scrolling. */}
        {!choosingMode && (
          <>
            <div className="app-section-label shrink-0 pt-0.5 [@media(orientation:landscape)_and_(max-height:500px)]:hidden">
              更多功能
            </div>
            <div className="grid grid-cols-2 gap-2 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1.5 items-start shrink-0">
            {[SECONDARY_ITEMS.slice(0, 3), SECONDARY_ITEMS.slice(3)].map((column, colIdx) => (
              <div key={colIdx} className="app-group flex flex-col">
                {column.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onPlaySfx('tap');
                      onNavigate(item.id);
                    }}
                    className="app-row app-selectable w-full text-left min-w-0"
                  >
                    <span
                      className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 ring-1 ring-white/60"
                      style={{ backgroundColor: item.badgeBg }}
                    >
                      {item.renderIcon()}
                    </span>
                    <span className="text-[14px] font-extrabold text-[#172554] truncate min-w-0">
                      {item.title}
                    </span>
                    <span aria-hidden="true" className="ml-auto shrink-0 text-[#172554]/30 font-black">
                      ›
                    </span>
                  </button>
                ))}
              </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
