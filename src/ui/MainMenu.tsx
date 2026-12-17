import type { ReactNode } from 'react';
import type { ScreenId } from '../core/types';
import type { PlayerConfig } from '../players/types';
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
    renderIcon: () => <WardrobeIcon3D className="w-6 h-6" />,
  },
  {
    id: 'board-select',
    title: '棋盤選擇',
    badgeBg: '#1689FF',
    renderIcon: () => <IslandMapIcon3D className="w-6 h-6" />,
  },
  {
    id: 'minigames',
    title: '小遊戲圖鑑',
    badgeBg: '#FFB800',
    renderIcon: () => <GamepadIcon3D className="w-6 h-6" />,
  },
  {
    id: 'collection',
    title: '收藏圖鑑',
    badgeBg: '#0AC470',
    renderIcon: () => <TrophyIcon3D className="w-6 h-6" />,
  },
  {
    id: 'records',
    title: '遊戲紀錄',
    badgeBg: '#7C3AED',
    renderIcon: () => <ScrollRecordIcon3D className="w-6 h-6" />,
  },
  {
    id: 'settings',
    title: '遊戲設定',
    badgeBg: '#475569',
    renderIcon: () => <GearSettingsIcon3D className="w-6 h-6" />,
  },
];

export function MainMenu({ players, onNavigate, onPlaySfx }: MainMenuProps) {
  const leadPlayer = players[0];

  return (
    <div className="pointer-events-auto w-full max-w-full md:w-[376px] lg:w-[404px] max-h-full overflow-y-auto animate-pop-in">
      <div className="game-panel rounded-[30px] p-3.5 sm:p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <StarIcon3D className="w-5 h-5 shrink-0" />
            <span className="font-display text-base font-extrabold tracking-wide text-[#0f172a]">
              派對大廳
            </span>
          </div>

          {leadPlayer && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-amber-50/90 border border-amber-200/80 shadow-xs min-w-0">
              <PlayerBadgeAvatar
                colorHex={leadPlayer.colorHex}
                hatId={leadPlayer.cosmeticIds.hatId}
                slotNumber={1}
                className="w-6 h-6"
              />
              <span className="text-sm font-extrabold text-amber-950 truncate max-w-[96px]">
                {leadPlayer.name}
              </span>
            </div>
          )}
        </div>

        {/* Hero Primary CTA */}
        <button
          type="button"
          onClick={() => {
            onPlaySfx('confirm');
            onNavigate('player-setup');
          }}
          className="game-btn game-btn-coral w-full min-h-[64px] rounded-[22px] p-3.5 sm:p-4 text-left flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-white/22 border border-white/40 flex items-center justify-center shrink-0">
              <PlayBadgeIcon3D className="w-8 h-8" />
            </span>
            <div className="font-display text-[22px] font-extrabold tracking-wide leading-tight truncate">
              開始派對遊戲
            </div>
          </div>
          <div className="flex -space-x-2 shrink-0">
            {players.slice(0, 4).map((p) => (
              <span
                key={p.id}
                className="w-5 h-5 rounded-full border-2 border-white shadow-xs"
                style={{ backgroundColor: p.colorHex }}
              />
            ))}
          </div>
        </button>

        {/* Secondary Navigation Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          {SECONDARY_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onPlaySfx('tap');
                onNavigate(item.id);
              }}
              className="game-btn game-btn-cream min-h-[56px] rounded-[18px] px-3 py-2 text-left flex items-center gap-2.5 cursor-pointer min-w-0"
            >
              <span
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs ring-1 ring-white/60"
                style={{ backgroundColor: item.badgeBg }}
              >
                {item.renderIcon()}
              </span>
              <div className="font-display text-[15px] font-extrabold text-[#0f172a] truncate min-w-0">
                {item.title}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
