import {
  CoinIcon3D,
  ItemArtIcon,
  PlayerBadgeAvatar,
  RankMedalIcon,
  StarIcon3D,
} from './GameIcons';

export interface TurnBannerEvent {
  id: number;
  playerName: string;
  colorHex: string;
  hatId?: string | null;
  slotNumber: number;
  isAi: boolean;
  round: number;
  totalRounds: number;
}

export interface CoinBurstEvent {
  id: number;
  delta: number;
  label: string;
}

export interface StarBurstEvent {
  id: number;
  playerName: string;
  colorHex: string;
}

export interface ItemBurstEvent {
  id: number;
  itemId: string;
  actionLabel: string;
  itemName: string;
}

export interface RankChangeBannerEvent {
  id: number;
  playerName: string;
  colorHex: string;
  previousRank: number;
  newRank: number;
}

interface BoardEffectsOverlayProps {
  turnBanner: TurnBannerEvent | null;
  coinBurst: CoinBurstEvent | null;
  starBurst: StarBurstEvent | null;
  itemBurst: ItemBurstEvent | null;
  rankChangeBanner?: RankChangeBannerEvent | null;
}

export function BoardEffectsOverlay({
  turnBanner,
  coinBurst,
  starBurst,
  itemBurst,
  rankChangeBanner,
}: BoardEffectsOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-25 overflow-hidden">
      {/* Turn Cut-In Banner */}
      {turnBanner && (
        <div className="absolute inset-x-0 top-[34%] landscape:top-[20%] flex justify-center px-2">
        <div
          key={turnBanner.id}
          className="animate-turn-cutin max-w-full flex items-center gap-3 landscape:gap-2.5 px-5 landscape:px-4 py-3 landscape:py-2.5 rounded-2xl ring-1 ring-white/50 shadow-2xl"
          style={{
            background: `linear-gradient(135deg, ${turnBanner.colorHex} 0%, #0f172a 140%)`,
          }}
        >
          <PlayerBadgeAvatar
            colorHex={turnBanner.colorHex}
            hatId={turnBanner.hatId}
            slotNumber={turnBanner.slotNumber}
            className="w-11 h-11 landscape:w-9 landscape:h-9 shrink-0 drop-shadow"
          />
          <div className="text-white pr-2 min-w-0">
            <div className="text-[13px] font-extrabold uppercase tracking-wider text-white/90">
              第 {turnBanner.round} / {turnBanner.totalRounds} 輪 · {turnBanner.isAi ? 'AI 行動' : '玩家回合'}
            </div>
            <div className="font-display text-lg landscape:text-xl font-extrabold leading-tight truncate">
              {turnBanner.playerName}
            </div>
          </div>
        </div>
        </div>
      )}

      {/* Brief Rank Climb Toast */}
      {rankChangeBanner && (
        <div
          key={rankChangeBanner.id}
          className="animate-pop-in game-panel absolute top-[calc(env(safe-area-inset-top)+8rem)] landscape:top-[calc(env(safe-area-inset-top)+3.5rem)] right-[max(0.75rem,env(safe-area-inset-right))] max-w-[calc(100vw-1.5rem)] flex items-center gap-2 px-3.5 py-2 rounded-2xl text-[#0f172a]"
        >
          <RankMedalIcon rank={rankChangeBanner.newRank} className="w-6 h-6 shrink-0" />
          <div className="text-[13px] font-extrabold truncate">
            <span style={{ color: rankChangeBanner.colorHex }}>
              {rankChangeBanner.playerName}
            </span>{' '}
            第 {rankChangeBanner.newRank} 名 ↑
          </div>
        </div>
      )}

      {/* Coin Gain / Loss Flying Pop */}
      {coinBurst && (
        <div className="absolute inset-x-0 top-[44%] landscape:top-[40%] flex justify-center px-2">
        <div
          key={coinBurst.id}
          className={`animate-coin-fly max-w-full flex items-center gap-2 px-4 py-2 rounded-2xl ring-1 ring-white/75 shadow-2xl ${
            coinBurst.delta >= 0
              ? 'bg-gradient-to-b from-[#FFE066] to-[#F59E0B] text-[#422006]'
              : 'bg-gradient-to-b from-[#8B5CF6] to-[#6D28D9] text-white'
          }`}
        >
          <CoinIcon3D className="w-7 h-7 shrink-0" />
          <div className="font-display text-lg landscape:text-xl font-extrabold tabular-nums whitespace-nowrap">
            {coinBurst.delta >= 0 ? `+${coinBurst.delta}` : coinBurst.delta} {coinBurst.label}
          </div>
        </div>
        </div>
      )}

      {/* Item Acquire / Use / Purchase Flying Pop */}
      {itemBurst && (
        <div className="absolute inset-x-0 top-[22%] landscape:top-[16%] flex justify-center px-2">
        <div
          key={itemBurst.id}
          className="animate-pop-in game-panel max-w-full flex items-center gap-3 landscape:gap-2.5 px-4 py-2.5 landscape:py-2 rounded-2xl text-[#0f172a]"
        >
          <span className="w-11 h-11 rounded-xl bg-sky-50 flex items-center justify-center shrink-0 shadow-xs">
            <ItemArtIcon itemId={itemBurst.itemId} className="w-8 h-8" />
          </span>
          <div className="pr-1 min-w-0">
            <div className="text-[13px] font-extrabold text-[#1471e6]">{itemBurst.actionLabel}</div>
            <div className="font-display text-base landscape:text-lg font-extrabold leading-tight truncate">
              {itemBurst.itemName}
            </div>
          </div>
        </div>
        </div>
      )}

      {/* Star Celebration Burst */}
      {starBurst && (
        <div className="absolute inset-x-0 top-[28%] landscape:top-[14%] flex justify-center px-2">
        <div
          key={starBurst.id}
          className="animate-star-burst flex flex-col items-center max-w-full"
        >
          <div className="relative flex flex-col items-center gap-1.5 px-5 landscape:px-6 py-5 landscape:py-3 max-w-full rounded-[30px] bg-gradient-to-b from-[#FFF7B8] via-[#FFD84A] to-[#F59E0B] ring-2 ring-white/85 shadow-[0_18px_46px_rgba(245,158,11,0.48)] text-[#422006]">
            <div className="flex items-center gap-2.5">
              <StarIcon3D className="w-11 h-11 landscape:w-9 landscape:h-9 drop-shadow shrink-0" />
              <span className="font-display text-xl landscape:text-2xl font-extrabold whitespace-nowrap">
                獲得閃亮星星！
              </span>
              <StarIcon3D className="w-11 h-11 landscape:w-9 landscape:h-9 drop-shadow shrink-0" />
            </div>
            <div className="px-3.5 py-1 rounded-xl bg-white/92 text-[13px] font-extrabold text-[#0f172a] shadow-xs max-w-full truncate">
              {starBurst.playerName} +1 ★
            </div>
          </div>
        </div>
        </div>
      )}
    </div>
  );
}
