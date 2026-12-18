import type { BoardTileType } from '../board/types';

export function CoinIcon3D({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="coinGrad" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFF7B2" />
          <stop offset="55%" stopColor="#FFCB1F" />
          <stop offset="100%" stopColor="#EA8A00" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="17.5" r="12.5" fill="#B45309" />
      <circle cx="16" cy="15.5" r="12.5" fill="url(#coinGrad)" stroke="#FFF4BD" strokeWidth="1.5" />
      <circle cx="16" cy="15.5" r="8.6" fill="none" stroke="#C27400" strokeWidth="1.4" strokeOpacity="0.65" />
      <rect x="14.3" y="10" width="3.4" height="11" rx="1.6" fill="#FFF8D6" />
    </svg>
  );
}

export function StarIcon3D({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="starGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF7AD" />
          <stop offset="50%" stopColor="#FFD21F" />
          <stop offset="100%" stopColor="#F58200" />
        </linearGradient>
      </defs>
      <path
        d="M16 3.5l3.9 7.8 8.6 1.25-6.2 6.05 1.48 8.55L16 23.1l-7.78 4.05 1.48-8.55-6.2-6.05 8.6-1.25z"
        fill="#B45309"
        transform="translate(0, 1.5)"
      />
      <path
        d="M16 3l3.9 7.8 8.6 1.25-6.2 6.05 1.48 8.55L16 22.6l-7.78 4.05 1.48-8.55-6.2-6.05 8.6-1.25z"
        fill="url(#starGrad)"
        stroke="#FFFBE0"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="13.5" cy="11.8" r="1.4" fill="#FFFDF0" opacity="0.85" />
    </svg>
  );
}

/** Chunky rounded-square Party Dice Block icon matching our 3D RoundedBox dice */
export function DiceD10Icon3D({
  value = '10',
  className = 'w-6 h-6',
}: {
  value?: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect x="3" y="4.5" width="26" height="25" rx="7" fill="#D97706" />
      <rect
        x="3"
        y="2.5"
        width="26"
        height="25"
        rx="7"
        fill="#FFFDF7"
        stroke="#F59E0B"
        strokeWidth="1.8"
      />
      <rect x="6" y="5.5" width="20" height="19" rx="5" fill="#FF2E54" />
      <rect x="8" y="7.5" width="16" height="15" rx="4" fill="#FFFFFF" />
      <circle cx="9.8" cy="9.4" r="1" fill="#FF2E54" />
      <circle cx="22.2" cy="9.4" r="1" fill="#FF2E54" />
      <circle cx="9.8" cy="20.6" r="1" fill="#FF2E54" />
      <circle cx="22.2" cy="20.6" r="1" fill="#FF2E54" />
      <text
        x="16"
        y="18.2"
        textAnchor="middle"
        fontSize={value.length > 1 ? '8.5' : '10.5'}
        fontWeight="900"
        fill="#FF2E54"
      >
        {value}
      </text>
    </svg>
  );
}

export function DiceCubeIcon3D({ className = 'w-6 h-6' }: { className?: string }) {
  return <DiceD10Icon3D className={className} />;
}

export function RankMedalIcon({
  rank,
  className = 'w-6 h-6',
}: {
  rank: number;
  className?: string;
}) {
  const palette =
    rank === 1
      ? { rim: '#B45309', face: '#FFD21F', ribbon: '#FF2E54' }
      : rank === 2
        ? { rim: '#475569', face: '#E2E8F0', ribbon: '#1689FF' }
        : rank === 3
          ? { rim: '#7C2D12', face: '#F59E56', ribbon: '#0AC470' }
          : { rim: '#475569', face: '#CBD5E1', ribbon: '#94A3B8' };

  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M9 3h5l2 8h-5z" fill={palette.ribbon} />
      <path d="M23 3h-5l-2 8h5z" fill={palette.ribbon} opacity="0.85" />
      <circle cx="16" cy="20" r="9.5" fill={palette.rim} />
      <circle cx="16" cy="19" r="9.2" fill={palette.face} stroke="#FFFFFF" strokeWidth="1.3" />
      <text x="16" y="22.5" textAnchor="middle" fontSize="10" fontWeight="900" fill="#1E293B">
        {rank}
      </text>
    </svg>
  );
}

export function TileTypeIcon({
  type,
  className = 'w-6 h-6',
}: {
  type: BoardTileType;
  className?: string;
}) {
  switch (type) {
    case 'star':
      return <StarIcon3D className={className} />;
    case 'coin':
    case 'start':
      return <CoinIcon3D className={className} />;
    case 'minus':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="12.5" fill="#7C3AED" stroke="#EDE9FE" strokeWidth="1.5" />
          <path d="M10.5 16h11" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    case 'item':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <rect x="6" y="12" width="20" height="14" rx="3" fill="#1689FF" stroke="#DBEAFE" strokeWidth="1.4" />
          <rect x="4.5" y="9" width="23" height="5" rx="2" fill="#38BDF8" />
          <rect x="14" y="9" width="4" height="17" fill="#FFD21F" />
          <path d="M16 9c-2.5-4-6-3-4.5 0M16 9c2.5-4 6-3 4.5 0" stroke="#FFD21F" strokeWidth="2.2" fill="none" />
        </svg>
      );
    case 'shop':
      return <ShopAwningIcon3D className={className} />;
    case 'thief-shop':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="12.5" fill="#1E293B" stroke="#FCE7F3" strokeWidth="1.5" />
          <path d="M7 13.5c3-2.6 15-2.6 18 0-1 3.4-4.4 5-9 5s-8-1.6-9-5z" fill="#EC4899" />
          <circle cx="12" cy="14.6" r="1.7" fill="#FFFFFF" />
          <circle cx="20" cy="14.6" r="1.7" fill="#FFFFFF" />
          <path d="M16 20.5l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.2-2.4 1.2.5-2.6-1.9-1.8 2.6-.4z" fill="#FFD21F" />
        </svg>
      );
    case 'warp':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="12" fill="#06B6D4" stroke="#CFFAFE" strokeWidth="1.5" />
          <circle cx="16" cy="16" r="7.5" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeDasharray="6 3" />
          <circle cx="16" cy="16" r="3" fill="#FFFBEB" />
        </svg>
      );
    case 'battle':
      return <CrossedSwordsIcon3D className={className} />;
    case 'lucky':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="12.5" fill="#10B981" stroke="#D1FAE5" strokeWidth="1.5" />
          <circle cx="13" cy="13" r="3.4" fill="#A7F3D0" />
          <circle cx="19" cy="13" r="3.4" fill="#A7F3D0" />
          <circle cx="13" cy="19" r="3.4" fill="#A7F3D0" />
          <circle cx="19" cy="19" r="3.4" fill="#A7F3D0" />
        </svg>
      );
    case 'event':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="12.5" fill="#D946EF" stroke="#FAE8FF" strokeWidth="1.5" />
          <path
            d="M13 12.2a3.2 3.2 0 1 1 4.8 2.8c-1.1.6-1.8 1.3-1.8 2.5v.8"
            stroke="#FFFFFF"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="16" cy="22.4" r="1.7" fill="#FFFFFF" />
        </svg>
      );
    case 'chain-bonus':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="12.5" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="1.5" />
          <path d="M11 19l5-8 5 8h-3.5v5h-3v-5z" fill="#FFFFFF" />
          <circle cx="22.5" cy="9.5" r="3" fill="#FFD21F" stroke="#FFFFFF" strokeWidth="1.2" />
        </svg>
      );
    case 'random-warp':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="12.5" fill="#06B6D4" stroke="#CFFAFE" strokeWidth="1.5" />
          <path d="M10 12c2.5-3 9.5-3 12 0M22 20c-2.5 3-9.5 3-12 0" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <circle cx="16" cy="16" r="3.2" fill="#FFE066" />
        </svg>
      );
    case 'coin-swap':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="12.5" fill="#EC4899" stroke="#FCE7F3" strokeWidth="1.5" />
          <path d="M9 12.5h13l-2.8-2.8M23 19.5H10l2.8 2.8" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    case 'item-boost':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="12.5" fill="#3B82F6" stroke="#DBEAFE" strokeWidth="1.5" />
          <path d="M16 7l2.2 4.8 5.2.6-3.8 3.6 1 5.2-4.6-2.5-4.6 2.5 1-5.2-3.8-3.6 5.2-.6z" fill="#FFD21F" />
        </svg>
      );
    case 'route-shift':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="12.5" fill="#14B8A6" stroke="#CCFBF1" strokeWidth="1.5" />
          <path d="M16 24V15m0 0l-5.5-5.5M16 15l5.5-5.5" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    case 'party-challenge':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="12.5" fill="#F43F5E" stroke="#FFE4E6" strokeWidth="1.5" />
          <path d="M8 21l2.5-8 5.5 4 5.5-4 2.5 8z" fill="#FFD21F" stroke="#FFFFFF" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="11" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2.4" />
          <circle cx="16" cy="16" r="4.5" fill="#94A3B8" />
        </svg>
      );
  }
}

/** Distinct, Cohesive 3D-Styled Item Illustrations (15 items) */
export function ItemArtIcon({
  itemId,
  className = 'w-7 h-7',
}: {
  itemId: string;
  className?: string;
}) {
  if (itemId === 'double-dice') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M11 4l7.5 6.5L16 20 6 20l-2.5-9.5z" fill="#DBEAFE" stroke="#1689FF" strokeWidth="1.5" strokeLinejoin="round" />
        <circle cx="11" cy="13" r="3.2" fill="#1689FF" />
        <path d="M21 9l7.5 6.5L26 26l-10 0-2.5-10.5z" fill="#FFE4E6" stroke="#FF2E54" strokeWidth="1.6" strokeLinejoin="round" />
        <circle cx="21" cy="18" r="3.4" fill="#FF2E54" />
        <text x="21" y="20.4" textAnchor="middle" fontSize="6.2" fontWeight="900" fill="#FFFFFF">
          x2
        </text>
      </svg>
    );
  }
  if (itemId === 'turbo-ten-dice') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M16 3L27 11.5 23 25H9L5 11.5z" fill="#FFF7B2" stroke="#F59E0B" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M16 3l6 10.5-6 8.5-6-8.5z" fill="#FFD21F" stroke="#B45309" strokeWidth="1.2" strokeLinejoin="round" />
        <circle cx="16" cy="14" r="5.5" fill="#B45309" />
        <text x="16" y="16.4" textAnchor="middle" fontSize="6.5" fontWeight="900" fill="#FFFDF0">
          6+
        </text>
      </svg>
    );
  }
  if (itemId === 'dice-plus') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M14 4l9.5 7.5-3 10.5H7.5l-3-10.5z" fill="#FFF7ED" stroke="#FF6A1A" strokeWidth="1.7" strokeLinejoin="round" />
        <circle cx="14" cy="14" r="4.2" fill="#FF6A1A" />
        <circle cx="24" cy="23.5" r="6.5" fill="#0AC470" stroke="#FFFFFF" strokeWidth="1.5" />
        <text x="24" y="26" textAnchor="middle" fontSize="7.4" fontWeight="900" fill="#FFFFFF">
          +3
        </text>
      </svg>
    );
  }
  if (itemId === 'dash-boots') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M6 12l4-4 5 5 5-4 4 6-6 3-2 4H6z" fill="#0AC470" stroke="#ECFDF5" strokeWidth="1.4" strokeLinejoin="round" />
        <rect x="6" y="21" width="18" height="4.5" rx="2" fill="#FFD21F" stroke="#B45309" strokeWidth="1.2" />
        <path d="M21 9l6-2-2 5 4 2-6 1" fill="none" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (itemId === 'golden-coin-bag') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M11 6l3 4h4l3-4-2 5h-6z" fill="#EA580C" />
        <path
          d="M9 12c-3 3.5-4 8-3 12 1 3 5 4.5 10 4.5s9-1.5 10-4.5c1-4 0-8.5-3-12z"
          fill="#FFB800"
          stroke="#92400E"
          strokeWidth="1.4"
        />
        <rect x="11" y="10" width="10" height="3" rx="1.5" fill="#FF2E54" />
        <circle cx="16" cy="20" r="5" fill="#FFF7B2" stroke="#B45309" strokeWidth="1.2" />
        <rect x="15" y="17.2" width="2" height="5.6" rx="1" fill="#B45309" />
      </svg>
    );
  }
  if (itemId === 'lucky-clover') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <circle cx="11.5" cy="11" r="5.2" fill="#10B981" stroke="#ECFDF5" strokeWidth="1.1" />
        <circle cx="20.5" cy="11" r="5.2" fill="#10B981" stroke="#ECFDF5" strokeWidth="1.1" />
        <circle cx="11.5" cy="19.5" r="5.2" fill="#059669" stroke="#ECFDF5" strokeWidth="1.1" />
        <circle cx="20.5" cy="19.5" r="5.2" fill="#059669" stroke="#ECFDF5" strokeWidth="1.1" />
        <circle cx="16" cy="15.2" r="2.6" fill="#FFD21F" />
        <path d="M16 19.5c0 4 1 6.5 3.5 8.5" stroke="#047857" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      </svg>
    );
  }
  if (itemId === 'warp-feather') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path
          d="M26 5C16.5 6 9 13 6.5 25.5c4.5-.8 8.5-2.4 11.8-5.7C21.8 16.3 25 11.2 26 5z"
          fill="#38BDF8"
          stroke="#E0F2FE"
          strokeWidth="1.4"
        />
        <path d="M5.5 26.5L22 10" stroke="#0369A1" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="23.5" cy="8.5" r="2.6" fill="#FFD21F" />
      </svg>
    );
  }
  if (itemId === 'coin-magnet') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M8 10v8a8 8 0 0 0 16 0v-8" fill="none" stroke="#FF2E54" strokeWidth="5.2" strokeLinecap="butt" />
        <rect x="5.4" y="6.5" width="5.2" height="4.5" rx="1" fill="#E2E8F0" stroke="#475569" strokeWidth="1" />
        <rect x="21.4" y="6.5" width="5.2" height="4.5" rx="1" fill="#E2E8F0" stroke="#475569" strokeWidth="1" />
        <circle cx="16" cy="9" r="3.8" fill="#FFD21F" stroke="#B45309" strokeWidth="1.2" />
      </svg>
    );
  }
  if (itemId === 'star-discount-ticket') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect x="4" y="8" width="24" height="16" rx="3.5" fill="#7C3AED" stroke="#EDE9FE" strokeWidth="1.5" />
        <circle cx="4" cy="16" r="2.5" fill="#FFFFFF" />
        <circle cx="28" cy="16" r="2.5" fill="#FFFFFF" />
        <path d="M12 11l1.5 3.1 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.4 3.4-.5z" fill="#FFD21F" />
        <text x="21.5" y="19" textAnchor="middle" fontSize="6.8" fontWeight="900" fill="#FFFBEB">
          50%
        </text>
      </svg>
    );
  }
  if (itemId === 'position-swap') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <ellipse cx="16" cy="14" rx="9" ry="11" fill="#FCE7F3" stroke="#EC4899" strokeWidth="2.4" />
        <path d="M11 10.5h9l-2.6-2.6M21 17.5h-9l2.6 2.6" stroke="#DB2777" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <rect x="14.4" y="24.5" width="3.2" height="5" rx="1.4" fill="#B45309" />
      </svg>
    );
  }
  if (itemId === 'banana-peel') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M16 8c-1 6-5 10-11 12 4.5 1.5 8.5.5 11-3 2.5 3.5 6.5 4.5 11 3C21 18 17 14 16 8z" fill="#FFD21F" stroke="#B45309" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M16 8c.5 4.5 2 8 4.5 10.5M16 8c-.5 4.5-2 8-4.5 10.5" stroke="#F59F00" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <rect x="14.6" y="3.5" width="2.8" height="5" rx="1.3" fill="#65A30D" />
        <path d="M7 25.5c3 1.8 6 2.6 9 2.6s6-.8 9-2.6" stroke="#B45309" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </svg>
    );
  }
  if (itemId === 'candy-shield') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M16 3l10 3.5V15c0 7-4.5 11.5-10 14C10.5 26.5 6 22 6 15V6.5z" fill="#38BDF8" stroke="#0369A1" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M16 6.2l7 2.5V15c0 5.2-3.2 8.8-7 10.8C12.2 23.8 9 20.2 9 15V8.7z" fill="#E0F2FE" />
        <path d="M16 10l1.7 3.5 3.8.5-2.8 2.7.7 3.8-3.4-1.8-3.4 1.8.7-3.8-2.8-2.7 3.8-.5z" fill="#FF2E54" />
      </svg>
    );
  }
  if (itemId === 'precision-dice') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <circle cx="16" cy="16" r="12.5" fill="none" stroke="#FF2E54" strokeWidth="2.2" />
        <circle cx="16" cy="16" r="8" fill="none" stroke="#FF8FA3" strokeWidth="1.8" />
        <path d="M16 5.5l7 5.5-2.2 7.5H11.2L9 11z" fill="#FFF7ED" stroke="#FF6A1A" strokeWidth="1.5" strokeLinejoin="round" transform="translate(0 3)" />
        <circle cx="16" cy="16" r="2.6" fill="#FF2E54" stroke="#FFFFFF" strokeWidth="1.2" />
      </svg>
    );
  }
  if (itemId === 'double-coin-charm') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <circle cx="12" cy="13" r="8" fill="#FFD21F" stroke="#B45309" strokeWidth="1.6" />
        <circle cx="12" cy="13" r="4.6" fill="#FFF7B2" stroke="#F59F00" strokeWidth="1.2" />
        <circle cx="21" cy="20" r="8" fill="#FFB800" stroke="#92400E" strokeWidth="1.6" />
        <text x="21" y="23.2" textAnchor="middle" fontSize="7.5" fontWeight="900" fill="#7C2D12">
          x2
        </text>
      </svg>
    );
  }
  if (itemId === 'coin-rain') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M8 4v4M16 2.5V7M24 4v4" stroke="#F59F00" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="8" cy="10.5" r="2.6" fill="#FFD21F" stroke="#B45309" strokeWidth="1.1" />
        <circle cx="24" cy="10.5" r="2.6" fill="#FFD21F" stroke="#B45309" strokeWidth="1.1" />
        <rect x="7" y="13" width="18" height="15" rx="3" fill="#E11D48" stroke="#881337" strokeWidth="1.5" />
        <path d="M7 16.5l9 6 9-6" fill="none" stroke="#FECDD3" strokeWidth="1.8" strokeLinejoin="round" />
        <circle cx="16" cy="21.5" r="3.6" fill="#FFD21F" stroke="#B45309" strokeWidth="1.2" />
      </svg>
    );
  }
  return <CoinIcon3D className={className} />;
}

export function EventArtIcon({
  eventId,
  className = 'w-10 h-10',
}: {
  eventId: string;
  className?: string;
}) {
  switch (eventId) {
    case 'candy-fireworks':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="13" fill="#FFF1F2" stroke="#FF2E54" strokeWidth="1.6" />
          <path d="M16 5v5M16 22v5M5 16h5M22 16h5M8.5 8.5l3.5 3.5M20 20l3.5 3.5M23.5 8.5L20 12M12 20l-3.5 3.5" stroke="#FF2E54" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="16" cy="16" r="4" fill="#FFD21F" />
        </svg>
      );
    case 'sea-breeze-tax':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="13" fill="#F5F3FF" stroke="#7C3AED" strokeWidth="1.6" />
          <path d="M7 13h13a3 3 0 1 0-3-3M6 18h16a3 3 0 1 1-3 3M9 23h8" fill="none" stroke="#7C3AED" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'drift-bottle-item':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="13" fill="#ECFEFF" stroke="#06B6D4" strokeWidth="1.6" />
          <rect x="13" y="6" width="6" height="4" rx="1" fill="#D97706" />
          <path d="M12 10h8l2 5v10a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V15z" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.2" />
          <circle cx="16" cy="19" r="2.8" fill="#FFD21F" />
        </svg>
      );
    case 'coin-swap-whirlwind':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="13" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.6" />
          <path d="M9 12h14l-3-3M23 20H9l3 3" fill="none" stroke="#D97706" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="16" cy="16" r="3" fill="#FFD21F" />
        </svg>
      );
    case 'boost-wind':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="13" fill="#ECFDF5" stroke="#0AC470" strokeWidth="1.6" />
          <path d="M8 16h12M16 10l6 6-6 6" fill="none" stroke="#059669" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'seagull-treasure':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="13" fill="#FFFBEB" stroke="#F59E0B" strokeWidth="1.6" />
          <rect x="8" y="13" width="16" height="11" rx="2.5" fill="#B45309" />
          <path d="M8 15h16" stroke="#FFD21F" strokeWidth="3" />
          <circle cx="16" cy="16" r="2.2" fill="#FFF7B2" />
        </svg>
      );
    case 'party-stipend':
      return <CoinIcon3D className={className} />;
    case 'interactive-swap-duel':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="13" fill="#FCE7F3" stroke="#EC4899" strokeWidth="1.8" />
          <path d="M9 12.5h13l-2.8-2.8M23 19.5H10l2.8 2.8" stroke="#DB2777" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    case 'interactive-gift-or-tease':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="13" fill="#FAF5FF" stroke="#D946EF" strokeWidth="1.8" />
          <path d="M16 9c-2.5-3.2-7-1-5.5 2.5C12 14.5 16 18 16 18s4-3.5 5.5-6.5C23 8 18.5 5.8 16 9z" fill="#FF2E54" />
          <circle cx="16" cy="22.5" r="2.5" fill="#FFD21F" />
        </svg>
      );
    case 'chain-gold-zone':
      return <CoinIcon3D className={className} />;
    case 'chain-bridge-shift':
      return (
        <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="13" fill="#CCFBF1" stroke="#14B8A6" strokeWidth="1.8" />
          <path d="M16 24V15m0 0l-5.5-5.5M16 15l5.5-5.5" stroke="#0F766E" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    case 'chain-discount-market':
      return <ShopAwningIcon3D className={className} />;
    case 'party-roll-challenge':
      return <CrossedSwordsIcon3D className={className} />;
    default:
      return <StarIcon3D className={className} />;
  }
}

export function PlayerBadgeAvatar({
  colorHex,
  hatId,
  slotNumber,
  className = 'w-9 h-9',
}: {
  colorHex: string;
  hatId?: string | null;
  slotNumber: number;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <circle cx="20" cy="21" r="16" fill={colorHex} />
      <circle cx="20" cy="22" r="11" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
      {hatId === 'party-cone' && (
        <path d="M13 14L20 3l7 11z" fill={colorHex} stroke="#FFFFFF" strokeWidth="1.5" />
      )}
      {hatId === 'crown' && (
        <path d="M12 14l2.5-7 5.5 4 5.5-4 2.5 7z" fill="#FFD21F" stroke="#B45309" strokeWidth="1.2" />
      )}
      {hatId === 'bunny-ears' && (
        <>
          <ellipse cx="15" cy="7.5" rx="2.8" ry="6" fill="#FFFFFF" stroke={colorHex} strokeWidth="1.5" />
          <ellipse cx="25" cy="7.5" rx="2.8" ry="6" fill="#FFFFFF" stroke={colorHex} strokeWidth="1.5" />
        </>
      )}
      {hatId === 'candy-beret' && (
        <ellipse cx="20" cy="11.5" rx="9" ry="4" fill={colorHex} stroke="#FFFFFF" strokeWidth="1.3" />
      )}
      {hatId === 'wizard-hat' && (
        <path d="M10 14h20l-10-11z" fill="#7C3AED" stroke="#FDE047" strokeWidth="1.3" />
      )}
      {hatId === 'naidan-hood' && (
        <>
          <path d="M20 2c6 0 11 7 11.8 16C32.4 26.5 27 32 20 32S7.6 26.5 8.2 18C9 9 14 2 20 2z" fill="#FFB81C" />
          <circle cx="14.5" cy="15" r="2.8" fill="#5FA83C" />
          <circle cx="25.5" cy="15" r="2.8" fill="#5FA83C" />
          <circle cx="14.5" cy="15" r="1.4" fill="#0F172A" />
          <circle cx="25.5" cy="15" r="1.4" fill="#0F172A" />
          <path d="M17.5 21a2.8 1.9 0 0 0 5 0" fill="none" stroke="#B97A1E" strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
      {hatId === 'oyster-baby-hood' && (
        <>
          <path d="M6 16a14 10 0 0 1 28 0l-3 2a11 8 0 0 0-22 0z" fill="#E8D8C8" stroke="#C9AE94" strokeWidth="1.2" />
          <circle cx="20" cy="7" r="3" fill="#FFF6FB" stroke="#F9A8D4" strokeWidth="1" />
        </>
      )}
      <circle cx="31" cy="31" r="7" fill="#0F172A" stroke="#FFFFFF" strokeWidth="1.5" />
      <text x="31" y="34" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#FFFFFF">
        P{slotNumber}
      </text>
    </svg>
  );
}

/* ==================== App-Wide Cohesive 3D-Toy Icons ==================== */

export function LogoCrownStarIcon3D({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M4 23l2.5-12 6.5 5 3-7 3 7 6.5-5L28 23z" fill="#FFD21F" stroke="#FFFBEB" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="5" y="23" width="22" height="4" rx="2" fill="#F59E0B" />
      <circle cx="16" cy="7" r="2.2" fill="#FFFFFF" />
    </svg>
  );
}

export function PlayBadgeIcon3D({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="#FFFFFF" opacity="0.24" />
      <path d="M12 9.5l12 6.5-12 6.5z" fill="#FFFFFF" stroke="#FFE4E6" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

export function WardrobeIcon3D({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M11 6l5 3 5-3 6 5-3.5 4.5-2.5-1.8V26H11V13.7L8.5 15.5 5 11z"
        fill="#FFFFFF"
        stroke="#FFE4E6"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="15" r="1.4" fill="#FF2E54" />
      <circle cx="16" cy="20" r="1.4" fill="#FF2E54" />
    </svg>
  );
}

export function IslandMapIcon3D({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <ellipse cx="16" cy="24" rx="12" ry="4.5" fill="#FDE68A" />
      <ellipse cx="16" cy="22" rx="9.5" ry="3.5" fill="#22C55E" />
      <rect x="14.5" y="13" width="3" height="9" rx="1" fill="#92400E" />
      <circle cx="16" cy="11" r="5.5" fill="#FF70A6" stroke="#FFFFFF" strokeWidth="1.2" />
      <circle cx="24" cy="8" r="2.6" fill="#FFD21F" />
    </svg>
  );
}

export function GamepadIcon3D({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M8 11h16a5 5 0 0 1 4.5 7.2l-1.5 3.3A3.5 3.5 0 0 1 21 22l-2-2h-6l-2 2a3.5 3.5 0 0 1-6-0.5L3.5 18.2A5 5 0 0 1 8 11z"
        fill="#FFFFFF"
        stroke="#FEF3C7"
        strokeWidth="1.2"
      />
      <path d="M9.5 14v4M7.5 16h4" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="21" cy="15" r="1.5" fill="#FF2E54" />
      <circle cx="24" cy="17.5" r="1.5" fill="#1689FF" />
    </svg>
  );
}

export function TrophyIcon3D({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M8 8h16v6a8 8 0 0 1-16 0z" fill="#FFD21F" stroke="#FFFBEB" strokeWidth="1.3" />
      <path d="M8 10H4.5a3 3 0 0 0 3 4.5M24 10h3.5a3 3 0 0 1-3 4.5" fill="none" stroke="#F59E0B" strokeWidth="2.2" />
      <rect x="14" y="20" width="4" height="5" fill="#F59E0B" />
      <rect x="10" y="24.5" width="12" height="3.5" rx="1.5" fill="#B45309" />
    </svg>
  );
}

export function ScrollRecordIcon3D({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect x="7" y="5" width="18" height="22" rx="4" fill="#FFFFFF" stroke="#E9D5FF" strokeWidth="1.3" />
      <path d="M11 11h10M11 16h10M11 21h6" stroke="#7C3AED" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="22" cy="22" r="4.5" fill="#FFD21F" stroke="#FFFFFF" strokeWidth="1.2" />
    </svg>
  );
}

export function GearSettingsIcon3D({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M14 4h4l1 3.2 2.9 1.2 2.8-1.6 2.8 2.8-1.6 2.8 1.2 2.9 3.2 1v4l-3.2 1-1.2 2.9 1.6 2.8-2.8 2.8-2.8-1.6-2.9 1.2-1 3.2h-4l-1-3.2-2.9-1.2-2.8 1.6-2.8-2.8 1.6-2.8-1.2-2.9-3.2-1v-4l3.2-1 1.2-2.9-1.6-2.8 2.8-2.8 2.8 1.6 2.9-1.2z"
        fill="#FFFFFF"
        stroke="#CBD5E1"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="16" r="4.8" fill="#475569" />
    </svg>
  );
}

export function SoundSpeakerIcon3D({
  enabled = true,
  className = 'w-5 h-5',
}: {
  enabled?: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M5 12h5.5L18 6.5v19L10.5 20H5z"
        fill={enabled ? '#1689FF' : '#94A3B8'}
        stroke="#FFFFFF"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {enabled ? (
        <>
          <path d="M21.5 11.5a6.5 6.5 0 0 1 0 9" fill="none" stroke="#1689FF" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M24.8 8.5a10.5 10.5 0 0 1 0 15" fill="none" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : (
        <path d="M21 12l7 8M28 12l-7 8" stroke="#EF4444" strokeWidth="2.6" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function MusicNoteIcon3D({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M13 22V8l12-2.5v14" fill="none" stroke="#FF2E54" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="10" cy="23" r="4.2" fill="#FF2E54" />
      <circle cx="22" cy="20.5" r="4.2" fill="#FF6A1A" />
    </svg>
  );
}

export function CameraModeIcon3D({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect x="4" y="9" width="24" height="17" rx="4.5" fill="#1689FF" stroke="#DBEAFE" strokeWidth="1.3" />
      <path d="M10 9l2-3.5h8L22 9z" fill="#38BDF8" />
      <circle cx="16" cy="17.5" r="5" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.4" />
      <circle cx="16" cy="17.5" r="2.2" fill="#1689FF" />
    </svg>
  );
}

export function BackArrowIcon3D({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M15 6L5 16l10 10v-6h12v-8H15z"
        fill="#172554"
        stroke="#FFFFFF"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CheckBadgeIcon3D({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="#0AC470" stroke="#FFFFFF" strokeWidth="1.5" />
      <path d="M10 16.5l4.2 4.2 8-8.5" fill="none" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CloseXIcon3D({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.5" />
      <path d="M11 11l10 10M21 11l-10 10" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function LockPadlockIcon3D({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M10 14V10a6 6 0 0 1 12 0v4" fill="none" stroke="#64748B" strokeWidth="3.2" strokeLinecap="round" />
      <rect x="7" y="13.5" width="18" height="14" rx="4" fill="#94A3B8" stroke="#E2E8F0" strokeWidth="1.2" />
      <circle cx="16" cy="20" r="2" fill="#334155" />
    </svg>
  );
}

export function UnlockGlowIcon3D({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M10 14V10a6 6 0 0 1 11.5-2" fill="none" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
      <rect x="7" y="13.5" width="18" height="14" rx="4" fill="#FFD21F" stroke="#FFFBEB" strokeWidth="1.3" />
      <path d="M16 17l1.2 2.4 2.6.4-1.9 1.8.4 2.6-2.3-1.2-2.3 1.2.4-2.6-1.9-1.8 2.6-.4z" fill="#B45309" />
    </svg>
  );
}

export function HumanControlIcon3D({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="10" r="6" fill="currentColor" />
      <path d="M6 27c0-5.5 4.5-9 10-9s10 3.5 10 9z" fill="currentColor" />
    </svg>
  );
}

export function AiBotIcon3D({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <line x1="16" y1="3" x2="16" y2="8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="16" cy="3" r="2" fill="#FFD21F" />
      <rect x="6" y="8" width="20" height="17" rx="5" fill="currentColor" />
      <circle cx="12" cy="16" r="2.2" fill="#FFFFFF" />
      <circle cx="20" cy="16" r="2.2" fill="#FFFFFF" />
      <rect x="11" y="20.5" width="10" height="2" rx="1" fill="#FFFFFF" />
    </svg>
  );
}

export function BackpackIcon3D({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M12 7a4 4 0 0 1 8 0" fill="none" stroke="#0369A1" strokeWidth="2.8" />
      <rect x="6" y="8" width="20" height="20" rx="6" fill="#1689FF" stroke="#DBEAFE" strokeWidth="1.4" />
      <rect x="9" y="16" width="14" height="9" rx="3" fill="#38BDF8" />
      <rect x="13" y="14.5" width="6" height="3" rx="1.2" fill="#FFD21F" />
    </svg>
  );
}

export function ShopAwningIcon3D({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M6 12h20v15H6z" fill="#10B981" stroke="#D1FAE5" strokeWidth="1.4" />
      <path d="M3.5 12l3-6.5h19l3 6.5z" fill="#FF2E54" />
      <path d="M9 12l1.5-6.5M16 12V5.5M23 12l-1.5-6.5" stroke="#FFFFFF" strokeWidth="2.2" />
      <rect x="12.5" y="17.5" width="7" height="9.5" rx="1.5" fill="#FFFBEB" />
    </svg>
  );
}

export function CrossedSwordsIcon3D({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="#FF6A1A" stroke="#FFEDD5" strokeWidth="1.4" />
      <path d="M9 23L22 10M23 23L10 10" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M9 19l4 4M23 19l-4 4" stroke="#FFD21F" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function CompassSignpostIcon3D({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="12.5" fill="#1689FF" stroke="#DBEAFE" strokeWidth="1.4" />
      <path d="M16 7l3.5 9-3.5 9-3.5-9z" fill="#FFFFFF" />
      <path d="M16 7l3.5 9H12.5z" fill="#FF2E54" />
      <circle cx="16" cy="16" r="2" fill="#FFD21F" />
    </svg>
  );
}

export function RotatePhoneIcon3D({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect x="7" y="10" width="18" height="12" rx="3" fill="#F59E0B" stroke="#FFFBEB" strokeWidth="1.4" />
      <circle cx="22" cy="16" r="1.4" fill="#FFFBEB" />
      <path d="M11 6a10 10 0 0 1 11 1.5" fill="none" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function SparkleMagicIcon3D({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M16 3l3.2 9.8L29 16l-9.8 3.2L16 29l-3.2-9.8L3 16l9.8-3.2z" fill="#FFD21F" stroke="#FFFBEB" strokeWidth="1.2" />
    </svg>
  );
}

export function PlusBadgeIcon3D({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="currentColor" opacity="0.2" />
      <path d="M16 8v16M8 16h16" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" />
    </svg>
  );
}
