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
      <div className="flex-1 min-h-0 p-1 flex flex-col gap-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:gap-2">
        <div className="flex items-center justify-between gap-2 px-1 shrink-0"><div className="app-glass-chip flex items-center gap-2 pl-2 pr-3 py-1 rounded-full">
          <div className="flex items-center gap-2 min-w-0">
            <StarIcon3D className="w-5 h-5 [@media(orientation:landscape)_and_(max-height:500px)]:w-4 [@media(orientation:landscape)_and_(max-height:500px)]:h-4 shrink-0" />
            <span className="app-title text-base [@media(orientation:landscape)_and_(max-height:500px)]:text-sm">
              派對大廳
            </span>
            </div>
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
          <div className="grid grid-cols-2 gap-2 [@media(orientation:landscape)_and_(max-height:500px)]:gap-1.5 shrink-0">
            {SECONDARY_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onPlaySfx('tap');
                  onNavigate(item.id);
                }}
                className="game-btn min-h-[52px] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-[44px] rounded-[18px] px-3 py-2 flex items-center gap-2.5 text-left text-white min-w-0"
                style={{ background: `linear-gradient(180deg, ${item.badgeBg} 0%, ${item.badgeBg}DD 100%)`, boxShadow: `0 4px 0 ${item.badgeBg}88, 0 10px 20px rgba(15,23,42,0.22), inset 0 1px 0 rgba(255,255,255,0.45)` }}
              >
                <span className="w-9 h-9 [@media(orientation:landscape)_and_(max-height:500px)]:w-8 [@media(orientation:landscape)_and_(max-height:500px)]:h-8 rounded-[12px] bg-white/25 border border-white/40 flex items-center justify-center shrink-0">
                  {item.renderIcon()}
                </span>
                <span className="font-display text-[15px] [@media(orientation:landscape)_and_(max-height:500px)]:text-[13.5px] font-extrabold truncate min-w-0" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.25)' }}>
                  {item.title}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
