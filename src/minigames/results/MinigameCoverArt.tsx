import type { MinigameId } from '../core/types';

interface MinigameCoverArtProps {
  minigameId: MinigameId;
  className?: string;
}

export function MinigameCoverArt({ minigameId, className = 'w-14 h-14' }: MinigameCoverArtProps) {
  switch (minigameId) {
    case 'coin-rush':
      // 割草大作戰 cover (id kept for compatibility).
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgMowBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4ADE80" />
              <stop offset="100%" stopColor="#15803D" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgMowBg)" />
          <path d="M10 52c2-7 4-10 6-13 1 5 1 9 0 13zM20 52c1-8 3-12 6-15 1 6 0 11-1 15z" fill="#BBF7D0" />
          <path d="M46 52c1-6 3-9 5-11 1 4 0 8-1 11z" fill="#FDE68A" />
          <rect x="24" y="34" width="24" height="10" rx="4" fill="#FF3B30" stroke="#FFFFFF" strokeWidth="2.5" />
          <rect x="31" y="27" width="11" height="8" rx="2.5" fill="#3A4356" />
          <path d="M26 34L15 20" stroke="#E2E8F0" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M11 18h9" stroke="#3A4356" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="30" cy="47" r="5" fill="#1E293B" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="44" cy="47" r="5" fill="#1E293B" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M52 10l1.6 3.4 3.7.5-2.7 2.6.7 3.7-3.3-1.8-3.3 1.8.7-3.7-2.7-2.6 3.7-.5z" fill="#FFD21F" />
        </svg>
      );
    case 'obstacle-dodge':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgDodgeBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#16D487" />
              <stop offset="100%" stopColor="#078D7E" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgDodgeBg)" />
          <rect x="10" y="38" width="44" height="10" rx="5" fill="#FF3A5E" stroke="#FFFFFF" strokeWidth="2.5" />
          <circle cx="32" cy="22" r="8" fill="#FFFFFF" />
          <path d="M23 32c2-4 16-4 18 0" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M16 20l4-4M48 20l-4-4" stroke="#FFE14D" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'rhythm-reaction':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgRhythmBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A855F7" />
              <stop offset="100%" stopColor="#EC4899" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgRhythmBg)" />
          <path
            d="M27 17v21.5a6.5 6.5 0 1 1-4-6V20l21-4.5v19a6.5 6.5 0 1 1-4-6V14.5L27 17z"
            fill="#FFFFFF"
          />
          <circle cx="48" cy="18" r="3" fill="#FFE14D" />
          <circle cx="15" cy="24" r="2.5" fill="#7DE2FF" />
        </svg>
      );
    case 'memory-flip':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgMemBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgMemBg)" />
          <rect x="14" y="17" width="20" height="28" rx="5" fill="#FF3A5E" stroke="#FFFFFF" strokeWidth="2.5" transform="rotate(-8 24 31)" />
          <rect x="28" y="19" width="22" height="30" rx="5" fill="#FFFDF6" stroke="#1E293B" strokeWidth="2.5" transform="rotate(6 39 34)" />
          <path d="M39 27l2.2 4.5 4.8.7-3.5 3.4.8 4.8-4.3-2.3-4.3 2.3.8-4.8-3.5-3.4 4.8-.7z" fill="#FFB800" />
        </svg>
      );
    case 'bump-arena':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgBumpBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FF5277" />
              <stop offset="100%" stopColor="#E11D48" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgBumpBg)" />
          <ellipse cx="32" cy="43" rx="22" ry="8" fill="#FDBA74" stroke="#FFFFFF" strokeWidth="2.5" />
          <circle cx="23" cy="30" r="8" fill="#FFFFFF" />
          <circle cx="41" cy="30" r="8" fill="#FFE14D" />
          <path d="M29 21l3-6 3 6M27 30h10" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'candy-kart-rush':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgKartBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgKartBg)" />
          <path d="M12 46h40" stroke="#F8FAFC" strokeWidth="4" strokeDasharray="6 4" strokeLinecap="round" />
          <rect x="16" y="28" width="32" height="12" rx="5" fill="#FF3B6B" stroke="#FFFFFF" strokeWidth="2.5" />
          <circle cx="32" cy="24" r="6" fill="#FFFFFF" />
          <circle cx="22" cy="42" r="5" fill="#1E293B" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="42" cy="42" r="5" fill="#1E293B" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );
    case 'balloon-battle':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgBalloonBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F472B6" />
              <stop offset="100%" stopColor="#DB2777" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgBalloonBg)" />
          <ellipse cx="24" cy="24" rx="9" ry="11" fill="#FFD21F" stroke="#FFFFFF" strokeWidth="2" />
          <ellipse cx="40" cy="27" rx="9" ry="11" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M24 35c-1 6 1 10 0 15M40 38c1 5-1 8 0 12" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        </svg>
      );
    case 'candy-tower-defense':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgTdBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#8B5CF6" />
              <stop offset="100%" stopColor="#4C1D95" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgTdBg)" />
          <rect x="20" y="24" width="24" height="24" rx="4" fill="#F472B6" stroke="#FFFFFF" strokeWidth="2.5" />
          <path d="M18 24l4-8h20l4 8z" fill="#FFB800" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="32" cy="36" r="5" fill="#FFFFFF" />
        </svg>
      );
    case 'snow-slide':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgSnowBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#7DD3FC" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgSnowBg)" />
          <path d="M10 48L54 28v24H10z" fill="#FFFFFF" />
          <path d="M24 22l18 8M20 27l18 8" stroke="#EF4444" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="32" cy="18" r="6" fill="#FFFFFF" stroke="#0369A1" strokeWidth="2" />
        </svg>
      );
    case 'rescue-rush':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgRescueBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgRescueBg)" />
          <path d="M14 30l18-13 18 13v18H14z" fill="#FEF08A" stroke="#FFFFFF" strokeWidth="2.5" />
          <path d="M12 30l20-15 20 15" stroke="#EF4444" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <circle cx="32" cy="39" r="6" fill="#FFFFFF" />
        </svg>
      );
    case 'color-splash':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgSplashBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#C084FC" />
              <stop offset="100%" stopColor="#7C3AED" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgSplashBg)" />
          <rect x="14" y="14" width="16" height="16" rx="4" fill="#FF3B6B" stroke="#FFFFFF" strokeWidth="2" />
          <rect x="34" y="14" width="16" height="16" rx="4" fill="#FFD21F" stroke="#FFFFFF" strokeWidth="2" />
          <rect x="14" y="34" width="16" height="16" rx="4" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="2" />
          <rect x="34" y="34" width="16" height="16" rx="4" fill="#34D399" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );
    case 'memory-maze':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgMazeBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#1E3A8A" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgMazeBg)" />
          <path d="M14 46V18h20v14h16V18" stroke="#38BDF8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <circle cx="50" cy="18" r="5" fill="#FFD21F" />
        </svg>
      );
    case 'spin-platform':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgSpinBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="100%" stopColor="#BE123C" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgSpinBg)" />
          <ellipse cx="32" cy="40" rx="22" ry="9" fill="#FDE68A" stroke="#FFFFFF" strokeWidth="2.5" />
          <line x1="12" y1="30" x2="52" y2="38" stroke="#FF2E54" strokeWidth="5" strokeLinecap="round" />
          <circle cx="32" cy="24" r="6" fill="#FFFFFF" />
        </svg>
      );
    case 'cooking-rush':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgCookBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FB923C" />
              <stop offset="100%" stopColor="#C2410C" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgCookBg)" />
          <rect x="16" y="30" width="32" height="16" rx="4" fill="#FFF7ED" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M16 30c0-4 8-4 8 0s8 4 8 0 8-4 8 0 8 4 8 0" fill="#F472B6" />
          <circle cx="32" cy="20" r="4.5" fill="#FF2E54" />
        </svg>
      );
    case 'treasure-hunt':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgTreasureBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgTreasureBg)" />
          <rect x="15" y="24" width="34" height="24" rx="5" fill="#78350F" stroke="#FDE68A" strokeWidth="2.5" />
          <rect x="15" y="24" width="34" height="8" rx="3" fill="#B45309" stroke="#FDE68A" strokeWidth="2" />
          <circle cx="32" cy="34" r="4" fill="#FFD21F" />
        </svg>
      );
    case 'team-soccer':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="#16A34A" />
          <rect x="10" y="14" width="44" height="36" rx="4" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
          <line x1="32" y1="14" x2="32" y2="50" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="32" cy="32" r="8" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2" />
          <circle cx="18" cy="24" r="4" fill="#FF2E54" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="46" cy="40" r="4" fill="#2563EB" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );
    case 'team-carry':
      // 雙人拼臉大作戰 cover (id kept for compatibility).
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgFaceBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FF8FAB" />
              <stop offset="100%" stopColor="#A855F7" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgFaceBg)" />
          <ellipse cx="32" cy="33" rx="17" ry="19" fill="#FFE3C2" stroke="#FFFFFF" strokeWidth="2.5" />
          <path d="M15 28c1-11 8-17 17-17s16 6 17 17c-5-6-11-8-17-8s-12 2-17 8z" fill="#5B3A29" />
          <path d="M20 29c2-2 6-2 8 0M36 29c2-2 6-2 8 0" stroke="#5B3A29" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          <circle cx="24" cy="35" r="3.2" fill="#FFFFFF" />
          <circle cx="24" cy="35" r="1.7" fill="#14141F" />
          <ellipse cx="41" cy="35" rx="3.4" ry="2.6" fill="none" stroke="#B07B54" strokeWidth="1.8" strokeDasharray="3 2.5" />
          <path d="M25 45c3 3 11 3 14 0" stroke="#FF5C7A" strokeWidth="3" strokeLinecap="round" fill="none" />
          <ellipse cx="19" cy="42" rx="3.6" ry="2.2" fill="#FF9EBB" />
          <circle cx="50" cy="46" r="6" fill="#FFFFFF" stroke="#2563EB" strokeWidth="2.5" />
          <circle cx="50" cy="46" r="2.4" fill="#2563EB" />
          <circle cx="13" cy="52" r="4.5" fill="#FF2E54" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="52" cy="14" r="4.5" fill="#2563EB" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );
    case 'king-hunt':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="#92400E" />
          <path d="M18 26l4-10 6 7 4-9 4 9 6-7 4 10z" fill="#FFD21F" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="32" cy="38" r="9" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="2.5" />
          <circle cx="16" cy="50" r="4" fill="#2563EB" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="32" cy="52" r="4" fill="#2563EB" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="48" cy="50" r="4" fill="#2563EB" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );
    case 'king-stomp':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="#991B1B" />
          <path d="M24 18l3-7 5 5 3-6 3 6 5-5 3 7z" fill="#FFD21F" stroke="#FFFFFF" strokeWidth="2" />
          <ellipse cx="32" cy="34" rx="10" ry="7" fill="#DC2626" stroke="#FFFFFF" strokeWidth="2.5" />
          <ellipse cx="32" cy="50" rx="20" ry="6" fill="none" stroke="#FDE68A" strokeWidth="3" />
          <ellipse cx="32" cy="50" rx="12" ry="3.5" fill="none" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );
    case 'fruit-slice':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="#FF8A3D" />
          <path d="M14 44a18 18 0 0 1 36 0z" fill="#22C55E" stroke="#FFFFFF" strokeWidth="2.5" />
          <path d="M19 44a13 13 0 0 1 26 0z" fill="#FF2E54" />
          <circle cx="27" cy="38" r="1.8" fill="#1E293B" />
          <circle cx="37" cy="38" r="1.8" fill="#1E293B" />
          <path d="M12 14l34 22" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
          <path d="M42 12l6 6-4 4-6-6z" fill="#3A4356" />
          <circle cx="50" cy="48" r="5" fill="#FFC21F" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );
    case 'stack-tower':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="#00C2FF" />
          <rect x="16" y="46" width="32" height="9" rx="3" fill="#FF2E54" stroke="#FFFFFF" strokeWidth="2.5" />
          <rect x="19" y="36" width="26" height="9" rx="3" fill="#FFC21F" stroke="#FFFFFF" strokeWidth="2.5" />
          <rect x="22" y="26" width="20" height="9" rx="3" fill="#22C55E" stroke="#FFFFFF" strokeWidth="2.5" />
          <rect x="25" y="12" width="14" height="9" rx="3" fill="#A855F7" stroke="#FFFFFF" strokeWidth="2.5" />
          <line x1="32" y1="4" x2="32" y2="12" stroke="#FFFFFF" strokeWidth="2.5" strokeDasharray="3 3" />
        </svg>
      );
    case 'dubai-qmochi':
      return (
        <svg viewBox="0 0 64 64" className={className}>
          <defs>
            <linearGradient id="mgDubaiBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A7C957" />
              <stop offset="100%" stopColor="#588157" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#mgDubaiBg)" />
          <ellipse cx="32" cy="50" rx="19" ry="5" fill="#FFFFFF" />
          <ellipse cx="32" cy="36" rx="18" ry="14" fill="#5C3317" stroke="#FFFFFF" strokeWidth="2.5" />
          <ellipse cx="32" cy="29" rx="13" ry="7" fill="#6F4518" />
          <path d="M20 30c6-4 18-4 24 0M23 25c5-3 13-3 18 0" stroke="#A7C957" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          <circle cx="24" cy="33" r="2" fill="#A7C957" />
          <circle cx="34" cy="27" r="2" fill="#DDE8CB" />
          <circle cx="42" cy="34" r="2" fill="#A7C957" />
          <circle cx="29" cy="38" r="1.7" fill="#588157" />
          <path d="M48 8l1.8 3.8 4.2.6-3 3 1 4.1-4-2-4 2 1-4.1-3-3 4.2-.6z" fill="#FFD21F" />
        </svg>
      );
  }
}
