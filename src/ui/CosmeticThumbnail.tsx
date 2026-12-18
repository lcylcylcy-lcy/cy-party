import type { ReactNode } from 'react';
import type { CosmeticCategory } from '../character/cosmetics/OutfitCatalog';

// Miniature SVG portraits of every cosmetic, mirroring the refined 3D models:
// stitching (dashed strokes), piping, buttons, zippers, bows, bells, gems,
// lace hems and motifs are drawn per item so the wardrobe reads at a glance.

const Star = ({ x, y, r = 4, fill = '#FFD21F' }: { x: number; y: number; r?: number; fill?: string }) => (
  <path
    d={`M${x} ${y - r}l${r * 0.32} ${r * 0.72} ${r * 0.78} ${r * 0.08}-${r * 0.58} ${r * 0.52} ${r * 0.18} ${r * 0.76}-${r * 0.7}-${r * 0.4}-${r * 0.7} ${r * 0.4} ${r * 0.18}-${r * 0.76}-${r * 0.58}-${r * 0.52} ${r * 0.78}-${r * 0.08}z`}
    fill={fill}
    stroke="#B45309"
    strokeWidth="0.7"
    strokeLinejoin="round"
  />
);
const Spark = ({ x, y, r = 3.4, fill = '#FFF7CC' }: { x: number; y: number; r?: number; fill?: string }) => (
  <path d={`M${x} ${y - r}l${r * 0.28} ${r * 0.72} ${r * 0.72} ${r * 0.28}-${r * 0.72} ${r * 0.28}-${r * 0.28} ${r * 0.72}-${r * 0.28}-${r * 0.72}-${r * 0.72}-${r * 0.28} ${r * 0.72}-${r * 0.28}z`} fill={fill} />
);
const Heart = ({ x, y, s = 5, fill = '#F43F5E' }: { x: number; y: number; s?: number; fill?: string }) => (
  <path
    d={`M${x} ${y + s * 0.85}C${x - s * 1.5} ${y} ${x - s * 0.95} ${y - s} ${x - s * 0.42} ${y - s}c${s * 0.3} 0 ${s * 0.42} ${s * 0.22} ${s * 0.42} ${s * 0.42} 0-${s * 0.2} ${s * 0.12}-${s * 0.42} ${s * 0.42}-${s * 0.42} ${s * 0.53} 0 ${s * 1.08} ${s} ${s * 0.42} ${s * 1.85}z`}
    fill={fill}
  />
);
const Bow = ({ x, y, s = 1, fill = '#FF8FAB', gem = '#E11D48' }: { x: number; y: number; s?: number; fill?: string; gem?: string }) => (
  <g>
    <path d={`M${x} ${y}l-${7 * s}-${4.5 * s}v${9 * s}zM${x} ${y}l${7 * s}-${4.5 * s}v${9 * s}z`} fill={fill} stroke="#FFFFFF" strokeWidth="1" strokeLinejoin="round" />
    <path d={`M${x - 2.5 * s} ${y + 2.5 * s}l-${1.5 * s} ${5 * s} ${3.5 * s}-${1.2 * s}zM${x + 2.5 * s} ${y + 2.5 * s}l${1.5 * s} ${5 * s}-${3.5 * s}-${1.2 * s}z`} fill={fill} opacity="0.85" />
    <circle cx={x} cy={y} r={2.3 * s} fill={fill} stroke="#FFFFFF" strokeWidth="0.8" />
    <circle cx={x} cy={y} r={1.15 * s} fill={gem} />
  </g>
);
const Bell = ({ x, y, r = 3.2 }: { x: number; y: number; r?: number }) => (
  <g>
    <circle cx={x} cy={y} r={r} fill="#FFC812" stroke="#B45309" strokeWidth="1" />
    <path d={`M${x - r * 0.75} ${y + r * 0.35}h${r * 1.5}`} stroke="#92400E" strokeWidth="1.1" strokeLinecap="round" />
    <circle cx={x - r * 0.3} cy={y - r * 0.35} r={r * 0.24} fill="#FFF7CC" />
  </g>
);
const Gem = ({ x, y, s = 3, fill = '#E11D48' }: { x: number; y: number; s?: number; fill?: string }) => (
  <path d={`M${x} ${y - s * 1.25}l${s * 0.8} ${s * 1.25}-${s * 0.8} ${s * 1.25}-${s * 0.8}-${s * 1.25}z`} fill={fill} stroke="#FFFFFF" strokeWidth="0.8" />
);
const Stitch = ({ d, stroke = '#FFF6E8' }: { d: string; stroke?: string }) => (
  <path d={d} fill="none" stroke={stroke} strokeWidth="1.3" strokeDasharray="2.6 2.2" strokeLinecap="round" />
);
const Face = ({ cy = 26, r = 9 }: { cy?: number; r?: number }) => (
  <g>
    <ellipse cx="24" cy={cy} rx={r} ry={r * 1.05} fill="#FFFFFF" />
    <circle cx={24 - r * 0.36} cy={cy - r * 0.1} r={r * 0.11} fill="#1F2937" />
    <circle cx={24 + r * 0.36} cy={cy - r * 0.1} r={r * 0.11} fill="#1F2937" />
    <path d={`M${24 - r * 0.3} ${cy + r * 0.32}a${r * 0.36} ${r * 0.3} 0 0 0 ${r * 0.6} 0`} fill="none" stroke="#1F2937" strokeWidth="1.4" strokeLinecap="round" />
    <circle cx={24 - r * 0.68} cy={cy + r * 0.3} r={r * 0.2} fill="#FFB3C7" opacity="0.85" />
    <circle cx={24 + r * 0.68} cy={cy + r * 0.3} r={r * 0.2} fill="#FFB3C7" opacity="0.85" />
  </g>
);

export function CosmeticThumbnail({
  category,
  itemId,
  accentHex,
  className = 'w-11 h-11',
}: {
  category: CosmeticCategory;
  itemId: string;
  accentHex: string;
  className?: string;
}) {
  const gid = `cg-${category}-${itemId}`;
  const wrap = (body: ReactNode) => (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.55" />
          <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.14" />
        </linearGradient>
      </defs>
      {body}
      <rect x="2" y="2" width="44" height="44" rx="10" fill={`url(#${gid})`} pointerEvents="none" />
    </svg>
  );

  if (itemId === 'none') {
    return wrap(
      <>
        <circle cx="24" cy="24" r="16" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="4 3" />
        <path d="M18 18l12 12M30 18L18 30" stroke="#94A3B8" strokeWidth="2.6" strokeLinecap="round" />
      </>,
    );
  }

  // --------------------------------------------------------------- Hats
  if (category === 'hat') {
    switch (itemId) {
      case 'party-cone':
        return wrap(<>
          <path d="M12 37L24 9l12 28z" fill={accentHex} stroke="#FFFFFF" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M16.5 27h15M19.5 19h9" stroke="#FFF6E8" strokeWidth="2.6" strokeLinecap="round" />
          <Stitch d="M13.5 34.5h21" stroke="#FFC812" />
          <ellipse cx="24" cy="37.5" rx="13" ry="3.4" fill="#FFF8EA" stroke="#E2E8F0" />
          <circle cx="24" cy="8" r="4.4" fill="#FF8FAB" />
          <Spark x={21} y={6} r={2.4} />
          <Star x={29} y={30} r={3.4} />
          <Bell x={38} y={41} r={3} />
        </>);
      case 'crown':
        return wrap(<>
          <path d="M9 35l2.5-18 7.5 7.5L24 13l5 11.5L36.5 17 39 35z" fill="#FFD21F" stroke="#B45309" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M9 35h30v4H9z" fill="#F59E0B" stroke="#B45309" strokeWidth="1.4" />
          <circle cx="11.5" cy="15.5" r="2.2" fill="#FFF6FB" stroke="#F9A8D4" />
          <circle cx="24" cy="11" r="2.4" fill="#FFF6FB" stroke="#F9A8D4" />
          <circle cx="36.5" cy="15.5" r="2.2" fill="#FFF6FB" stroke="#F9A8D4" />
          <Gem x={24} y={29} s={3.4} />
          <Gem x={15} y={30} s={2.6} fill="#2563EB" />
          <Gem x={33} y={30} s={2.6} fill="#10B981" />
          <path d="M24 2v6M21 5h6" stroke="#FFC812" strokeWidth="2.2" strokeLinecap="round" />
          <Stitch d="M11 37h26" stroke="#FFF7CC" />
        </>);
      case 'candy-beret':
        return wrap(<>
          <ellipse cx="23" cy="27" rx="17" ry="9" fill={accentHex} stroke="#FFFFFF" strokeWidth="1.8" />
          <ellipse cx="23" cy="34.5" rx="12.5" ry="2.8" fill="#FFF8EA" />
          <Stitch d="M11.5 31.5a12.5 3 0 0 0 23 0" />
          <path d="M24 14.5v5" stroke="#FFF8EA" strokeWidth="3.4" strokeLinecap="round" />
          <circle cx="24" cy="13.5" r="2.2" fill="#FFF6FB" stroke="#F9A8D4" />
          <circle cx="15" cy="24" r="4.6" fill="#FF8FAB" />
          <path d="M15 21a3 3 0 0 1 3 3 2 2 0 0 1-4 0" fill="none" stroke="#FFF6E8" strokeWidth="1.7" />
          <Bow x={36} y={30} s={0.85} />
          <Bell x={38} y={39} r={2.8} />
        </>);
      case 'bunny-ears':
        return wrap(<>
          <ellipse cx="16.5" cy="17" rx="5" ry="13" fill="#FFFFFF" stroke={accentHex} strokeWidth="2" transform="rotate(-9 16.5 17)" />
          <ellipse cx="31.5" cy="17" rx="5" ry="13" fill="#FFFFFF" stroke={accentHex} strokeWidth="2" transform="rotate(9 31.5 17)" />
          <ellipse cx="16.5" cy="18" rx="2.3" ry="8.5" fill="#FFB3C7" transform="rotate(-9 16.5 18)" />
          <ellipse cx="31.5" cy="18" rx="2.3" ry="8.5" fill="#FFB3C7" transform="rotate(9 31.5 18)" />
          <Stitch d="M14 9v15M34 9v15" stroke="#FF8FAB" />
          <circle cx="13.5" cy="4.5" r="2" fill="#FFF6FB" stroke="#F9A8D4" />
          <circle cx="34.5" cy="4.5" r="2" fill="#FFF6FB" stroke="#F9A8D4" />
          <path d="M10 38a14 9 0 0 1 28 0" fill="none" stroke={accentHex} strokeWidth="3.4" strokeLinecap="round" />
          <Bow x={33} y={34} s={0.9} />
          <Heart x={14} y={35} s={3.6} />
          <Bell x={24} y={41} r={3} />
        </>);
      case 'frog-cap':
        return wrap(<>
          <ellipse cx="24" cy="29" rx="17" ry="12" fill="#2FD3A6" stroke="#FFFFFF" strokeWidth="1.8" />
          <Stitch d="M9 34a15 7 0 0 0 30 0" />
          <circle cx="15" cy="17" r="6" fill="#2FD3A6" />
          <circle cx="33" cy="17" r="6" fill="#2FD3A6" />
          <circle cx="15" cy="17" r="4.4" fill="#FFFFFF" />
          <circle cx="33" cy="17" r="4.4" fill="#FFFFFF" />
          <circle cx="15" cy="17.5" r="2.3" fill="#0F172A" />
          <circle cx="33" cy="17.5" r="2.3" fill="#0F172A" />
          <circle cx="14.2" cy="16.4" r="0.9" fill="#FFFFFF" />
          <circle cx="32.2" cy="16.4" r="0.9" fill="#FFFFFF" />
          <path d="M17 31a8 5.5 0 0 0 14 0" fill="none" stroke="#065F46" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 2" />
          <circle cx="11" cy="30" r="3.4" fill="#FF8FAB" opacity="0.9" />
          <circle cx="37" cy="30" r="3.4" fill="#FF8FAB" opacity="0.9" />
          <path d="M26 15c2-5 6-7 9-6-1 4-4 7-9 6z" fill="#34B36B" />
        </>);
      case 'cat-ear-headband':
        return wrap(<>
          <path d="M12 24L10 6l12 8zM36 24l2-18-12 8z" fill={accentHex} stroke="#FFFFFF" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M13.5 19L12.5 10l6.5 4.5zM34.5 19l1-9-6.5 4.5z" fill="#FF8FAB" />
          <path d="M10 40a14.5 13 0 0 1 28 0" fill="none" stroke={accentHex} strokeWidth="3.6" strokeLinecap="round" />
          <Star x={24} y={27} r={4.6} />
          <Bow x={13} y={17} s={0.8} fill="#F43F5E" gem="#FFC812" />
          <Gem x={35} y={26} s={2.6} fill="#9333EA" />
          <Heart x={35} y={35} s={3.2} fill="#FF8FAB" />
          <Bell x={24} y={42} r={3.2} />
        </>);
      case 'mushroom-cap':
        return wrap(<>
          <path d="M5 30a19 15 0 0 1 38 0z" fill="#F43F5E" stroke="#FFFFFF" strokeWidth="1.8" />
          <ellipse cx="24" cy="31" rx="17" ry="3.6" fill="#FFF6E8" />
          <path d="M12 33.5v2.5M19 34.5v2.5M26 34.5v2.5M33 33.5v2.5" stroke="#E8D8C8" strokeWidth="2" strokeLinecap="round" />
          <Stitch d="M8 28.5a17 4 0 0 0 32 0" />
          <ellipse cx="24" cy="18" rx="5" ry="3.4" fill="#FFFFFF" />
          <ellipse cx="13" cy="24" rx="4" ry="2.8" fill="#FFFFFF" />
          <ellipse cx="35" cy="23" rx="4.4" ry="3" fill="#FFFFFF" />
          <ellipse cx="29" cy="12.5" rx="3" ry="2.2" fill="#FFFFFF" />
          <path d="M18 12c-1-4 1-7 4-8 1 3.5-1 7-4 8z" fill="#34B36B" />
          <circle cx="36" cy="14" r="3.6" fill="#E11D48" />
          <circle cx="38.5" cy="12.5" r="1.7" fill="#1F2937" />
          <circle cx="35" cy="13" r="0.8" fill="#1F2937" />
        </>);
      case 'oyster-baby-hood':
        return wrap(<>
          <ellipse cx="24" cy="24" rx="17" ry="16" fill="#FFF3E0" stroke="#8A6D5C" strokeWidth="3" />
          <ellipse cx="24" cy="31" rx="13" ry="8" fill="#F3DFC8" />
          <circle cx="17" cy="20" r="2" fill="#2B2430" />
          <circle cx="31" cy="20" r="2" fill="#2B2430" />
          <ellipse cx="12.5" cy="27" rx="3" ry="1.8" fill="#FF9EBB" />
          <ellipse cx="35.5" cy="27" rx="3" ry="1.8" fill="#FF9EBB" />
          <circle cx="24" cy="30" r="5.5" fill="none" stroke="#FFC93C" strokeWidth="3" />
          <circle cx="24" cy="30" r="3.6" fill="#FFFFFF" />
          <circle cx="24" cy="30" r="1.8" fill="#FFD968" />
        </>);
      case 'beyblade-hood':
        return wrap(<>
          <circle cx="24" cy="24" r="16" fill="#2563EB" />
          <circle cx="24" cy="24" r="16" fill="none" stroke="#1E40AF" strokeWidth="5" />
          <circle cx="24" cy="24" r="18.5" fill="none" stroke="#CBD5E1" strokeWidth="2.4" strokeDasharray="6 5" />
          <circle cx="24" cy="13" r="3.4" fill="#FFC812" />
          <circle cx="18" cy="23" r="2" fill="#2B2430" />
          <circle cx="30" cy="23" r="2" fill="#2B2430" />
          <path d="M19 29a6 6 0 0 0 10 0" fill="none" stroke="#2B2430" strokeWidth="1.8" strokeLinecap="round" />
          <ellipse cx="13.5" cy="28" rx="2.8" ry="1.7" fill="#FF9EBB" />
          <ellipse cx="34.5" cy="28" rx="2.8" ry="1.7" fill="#FF9EBB" />
        </>);
      case 'dumpling-hood':
        return wrap(<>
          <ellipse cx="24" cy="25" rx="17" ry="16" fill="#E8A33D" />
          <ellipse cx="24" cy="20" rx="15" ry="12" fill="#F6C453" />
          <path d="M10 16a16 13 0 0 1 28 0" fill="none" stroke="#B97A1E" strokeWidth="3.4" strokeLinecap="round" />
          <circle cx="18" cy="25" r="2" fill="#2B2430" />
          <circle cx="30" cy="25" r="2" fill="#2B2430" />
          <path d="M19 31a6 6 0 0 0 10 0" fill="none" stroke="#2B2430" strokeWidth="1.8" strokeLinecap="round" />
          <ellipse cx="13" cy="30" rx="2.8" ry="1.7" fill="#FF9EBB" />
          <ellipse cx="35" cy="30" rx="2.8" ry="1.7" fill="#FF9EBB" />
        </>);
      default: // wizard-hat
        return wrap(<>
          <path d="M13 34L23 6l3 9 10-4-5 10 3 13z" fill="#8B5CF6" stroke="#DDD6FE" strokeWidth="1.7" strokeLinejoin="round" />
          <ellipse cx="24" cy="35.5" rx="17.5" ry="4.2" fill="#6D28D9" />
          <Stitch d="M8 35.5a16.5 3.6 0 0 0 33 0" stroke="#FFC812" />
          <path d="M15 31h18" stroke="#FFC812" strokeWidth="3.4" strokeLinecap="round" />
          <Gem x={24} y={31} s={2.8} fill="#9333EA" />
          <path d="M19 15a5.5 5.5 0 1 0 4 9 7 7 0 0 1-4-9z" fill="#FFD21F" />
          <Star x={29} y={22} r={3.6} />
          <Spark x={15} y={24} r={2.8} />
          <path d="M35 12v6" stroke="#FFC812" strokeWidth="1.6" strokeDasharray="2 2" />
          <Star x={35} y={21} r={3.2} />
        </>);
    }
  }

  // --------------------------------------------------------------- Outfits
  if (category === 'outfit') {
    switch (itemId) {
      case 'vest-jacket':
        return wrap(<>
          <path d="M15 9h18l6 8-4.5 4v18H13.5V21L9 17z" fill={accentHex} stroke="#FFFFFF" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M18 9l6 8 6-8M24 17v22" fill="none" stroke="#FFF6E8" strokeWidth="2" />
          <Stitch d="M20.5 19v18M27.5 19v18M14.5 36.5h19" />
          <circle cx="24" cy="23" r="2" fill="#FFC812" stroke="#B45309" />
          <circle cx="24" cy="30" r="2" fill="#FFC812" stroke="#B45309" />
          <rect x="14.5" y="29" width="6.5" height="5.5" rx="1" fill="#00000022" stroke="#FFF6E8" strokeWidth="1.2" />
          <rect x="27" y="29" width="6.5" height="5.5" rx="1" fill="#00000022" stroke="#FFF6E8" strokeWidth="1.2" />
          <path d="M20 26c2.5 2.5 5.5 2.5 8 0" fill="none" stroke="#FFC812" strokeWidth="1.6" strokeDasharray="2.4 2" />
          <Star x={17.5} y={14.5} r={3.2} />
        </>);
      case 'neck-scarf':
        return wrap(<>
          <ellipse cx="24" cy="19" rx="13.5" ry="7" fill="none" stroke={accentHex} strokeWidth="6.5" />
          <ellipse cx="24" cy="16.5" rx="13.5" ry="7" fill="none" stroke="#FFF6E8" strokeWidth="1.8" strokeDasharray="3 2.6" />
          <ellipse cx="24" cy="21.5" rx="13.5" ry="7" fill="none" stroke="#FFC812" strokeWidth="1.8" />
          <path d="M27 23l7.5 14-5.5 2.5L22.5 26z" fill={accentHex} stroke="#FFFFFF" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M29 34l-1.5 5M32 32.5l-.5 5M35 31l.5 5" stroke="#FFF6E8" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="29" cy="40.5" r="1.6" fill="#FFC812" /><circle cx="32" cy="39" r="1.6" fill="#FFC812" /><circle cx="35.5" cy="37.5" r="1.6" fill="#FFC812" />
          <circle cx="27" cy="23" r="3.6" fill="#00000026" />
          <Star x={14} y={19} r={3.6} />
        </>);
      case 'star-cape':
        return wrap(<>
          <path d="M15 11h18l7 27a26 6 0 0 1-32 0z" fill={accentHex} stroke="#FFD23F" strokeWidth="2" strokeLinejoin="round" />
          <path d="M9 38a26 6 0 0 0 30 0" fill="none" stroke="#FFC812" strokeWidth="2.6" strokeDasharray="4.5 3.4" strokeLinecap="round" />
          <Star x={24} y={25} r={6} fill="#FFFBEB" />
          <Star x={15} y={33} r={3.4} fill="#FFFBEB" />
          <Star x={33} y={33} r={3.4} fill="#FFFBEB" />
          <path d="M31 14a4.5 4.5 0 1 0 3.2 7.4A5.6 5.6 0 0 1 31 14z" fill="#FFD21F" />
          <path d="M14 12c3.5 3 16.5 3 20 0" fill="none" stroke="#FFC812" strokeWidth="2" strokeDasharray="2.6 2.2" />
          <Gem x={24} y={12.5} s={3} />
        </>);
      case 'bow-tie':
        return wrap(<>
          <path d="M8 15l14 8-14 8zM40 15l-14 8 14 8z" fill={accentHex} stroke="#FFFFFF" strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="15" cy="20" r="1.7" fill="#FFF6E8" /><circle cx="17" cy="27" r="1.4" fill="#FFF6E8" />
          <circle cx="33" cy="20" r="1.7" fill="#FFF6E8" /><circle cx="31" cy="27" r="1.4" fill="#FFF6E8" />
          <Stitch d="M11 23h9M28 23h9" />
          <rect x="20.5" y="18.5" width="7" height="9" rx="3" fill="#FFD23F" stroke="#B45309" strokeWidth="1.3" />
          <path d="M12 38h24" stroke={accentHex} strokeWidth="4.5" strokeLinecap="round" />
          <rect x="20.5" y="35" width="7" height="6" rx="1.4" fill="none" stroke="#FFC812" strokeWidth="2" />
          <circle cx="24" cy="33" r="1.8" fill="#FFC812" />
          <Spark x={38} y={38} r={2.8} fill="#FFD21F" />
        </>);
      case 'sailor-collar':
        return wrap(<>
          <path d="M15 12h18l5 7-4 4v17H14V23l-4-4z" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M13 10h22l-3.5 11h-15z" fill="#38BDF8" />
          <path d="M14.5 13h19M15.5 17h17" stroke="#FFFFFF" strokeWidth="1.8" />
          <Stitch d="M18 22v15M30 22v15" stroke="#38BDF8" />
          <Bow x={24} y={24} s={1.05} fill="#FF8FAB" />
          <Bell x={24} y={32.5} r={2.8} />
          <path d="M14 40a10 3 0 0 0 20 0" fill="none" stroke="#38BDF8" strokeWidth="3" strokeDasharray="4.4 3.2" strokeLinecap="round" />
          <Star x={31.5} y={34} r={3.2} fill="#38BDF8" />
          <circle cx="17" cy="35" r="1.7" fill="#FFC812" />
        </>);
      case 'candy-hoodie':
        return wrap(<>
          <path d="M16 13a8 7 0 0 1 16 0l5 6-4 4v17H15V23l-4-4z" fill={accentHex} stroke="#FFFFFF" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M18.5 13a5.5 4.5 0 0 1 11 0" fill="none" stroke="#FFF6E8" strokeWidth="2.4" />
          <path d="M24 16v13" stroke="#334155" strokeWidth="2.6" strokeDasharray="2.2 1.8" />
          <rect x="22.4" y="28" width="3.2" height="4.4" rx="1" fill="#FFC812" stroke="#B45309" />
          <path d="M20 17l-1.5 7M28 17l1.5 7" stroke="#FFF6E8" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="18.3" cy="25.5" r="1.8" fill="#FFC812" /><circle cx="29.7" cy="25.5" r="1.8" fill="#FFC812" />
          <path d="M16.5 33h15l-2 7h-11z" fill="#FFF8EA" stroke="#E2E8F0" strokeWidth="1.3" />
          <Stitch d="M18 34.5l2 4M30 34.5l-2 4" stroke="#FF8FAB" />
          <Stitch d="M15.5 40.5h17" />
          <circle cx="17" cy="20" r="3.4" fill="#FF8FAB" />
          <path d="M17 17.8a2.2 2.2 0 0 1 2.2 2.2 1.4 1.4 0 0 1-2.8 0" fill="none" stroke="#FFF6E8" strokeWidth="1.4" />
          <Heart x={31.5} y={20} s={3} fill="#FF8FAB" />
        </>);
      case 'rainbow-sweater':
        return wrap(<>
          <path d="M15 10h18l6 8-4.5 4v18H13.5V22L9 18z" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M13.5 17h21M13.5 23h21M13.5 29h21M13.5 35h21" stroke="#FF8FAB" strokeWidth="4.6" />
          <path d="M13.5 20h21" stroke="#FF9F1C" strokeWidth="4.6" />
          <path d="M13.5 26h21" stroke="#2FD3A6" strokeWidth="4.6" />
          <path d="M13.5 32h21" stroke="#38BDF8" strokeWidth="4.6" />
          <Stitch d="M14 15.2h20M14 21.2h20M14 27.2h20M14 33.2h20" />
          <Heart x={24} y={24.5} s={5.2} />
          <ellipse cx="16.5" cy="38" rx="4.6" ry="2.4" fill="#FFFFFF" />
          <ellipse cx="31.5" cy="14" rx="4.2" ry="2.2" fill="#FFFFFF" />
          <path d="M14 41a10 3 0 0 0 20 0" fill="none" stroke="#FFB3C7" strokeWidth="3" strokeDasharray="4.4 3.2" strokeLinecap="round" />
          <Bow x={34} y={11} s={0.75} />
        </>);
      case 'shark-suit':
        return wrap(<>
          <path d="M24 1l4.5 8h-9z" fill="#41719E" />
          <ellipse cx="24" cy="26" rx="16.5" ry="19" fill="#5B93C4" />
          <Face cy={19} r={9.6} />
          <path d="M14.8 15.5l2.4 4 2.3-4.4 2.3 4.4 2.2-4.4 2.2 4.4 2.3-4.4 2.3 4.4 2.4-4" fill="none" stroke="#FFFFFF" strokeWidth="2.8" strokeLinejoin="round" />
          <circle cx="11.5" cy="11" r="2" fill="#0F172A" />
          <circle cx="36.5" cy="11" r="2" fill="#0F172A" />
          <ellipse cx="24" cy="38" rx="8.6" ry="7.6" fill="#FFFFFF" />
          <circle cx="24" cy="34.5" r="1.7" fill="#5B93C4" />
          <circle cx="24" cy="39.5" r="1.7" fill="#5B93C4" />
          <ellipse cx="6.5" cy="38" rx="4" ry="6.5" fill="#5B93C4" />
          <ellipse cx="41.5" cy="38" rx="4" ry="6.5" fill="#5B93C4" />
        </>);
      case 'caterpillar-suit':
        return wrap(<>
          <path d="M16 13C12 7.5 9 6.5 6.5 6.5M32 13c4-5.5 7-6.5 9.5-6.5" stroke="#FFF8EA" strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx="6.5" cy="6.5" r="5.4" fill="#FFD21F" />
          <circle cx="41.5" cy="6.5" r="5.4" fill="#FFD21F" />
          <ellipse cx="24" cy="27" rx="16.5" ry="17" fill="#F725A7" />
          <Face cy={21} r={10} />
          <circle cx="11" cy="27" r="5" fill="#F43F3F" />
          <circle cx="37" cy="27" r="5" fill="#F43F3F" />
          <ellipse cx="24" cy="39.5" rx="8.4" ry="6" fill="#FFFFFF" />
          <circle cx="8" cy="42" r="4.4" fill="#FFD21F" />
          <circle cx="40" cy="42" r="4.4" fill="#FFD21F" />
        </>);
      case 'naidan-hood':
        return wrap(<>
          <path d="M13 40l11-4 11 4 3 8H10z" fill="#7DD3FC" />
          <path d="M24 2c7 0 13.5 8.5 14.5 19.5C39.2 32.5 32.5 40 24 40S8.8 32.5 9.5 21.5C10.5 10.5 17 2 24 2z" fill="#FFB81C" />
          <circle cx="16.5" cy="17" r="4.6" fill="#5FA83C" /><circle cx="31.5" cy="17" r="4.6" fill="#5FA83C" />
          <circle cx="16.5" cy="17" r="2.4" fill="#0F172A" /><circle cx="31.5" cy="17" r="2.4" fill="#0F172A" />
          <circle cx="15.5" cy="15.8" r="1" fill="#FFFFFF" /><circle cx="30.5" cy="15.8" r="1" fill="#FFFFFF" />
          <path d="M20.5 25a3.8 2.6 0 0 0 7 0" fill="none" stroke="#B97A1E" strokeWidth="2" strokeLinecap="round" />
        </>);
      case 'rainbow-horn-suit':
        return wrap(<>
          <path d="M14 23L5 3l13 9zM34 23l9-20-13 9z" fill="#FB923C" />
          <path d="M15 20.5L9.5 7l9.5 6.5zM33 20.5L38.5 7 29 13.5z" fill="#EC4899" />
          <path d="M10 12l5 3M38 12l-5 3M13 17l4.5 2.6M35 17l-4.5 2.6" stroke="#FFF6E8" strokeWidth="1.7" strokeLinecap="round" />
          <ellipse cx="24" cy="24" rx="12.5" ry="13.5" fill="#F9A8C9" />
          <Face cy={25} r={8.2} />
          <circle cx="12.5" cy="24" r="3.8" fill="#FFFFFF" stroke="#DB2777" strokeWidth="2" />
          <circle cx="35.5" cy="24" r="3.8" fill="#FFFFFF" stroke="#DB2777" strokeWidth="2" />
          <circle cx="12.5" cy="24" r="1.8" fill="#DB2777" />
          <circle cx="35.5" cy="24" r="1.8" fill="#DB2777" />
          <path d="M13 35l11 6 11-6-2.5 8h-17z" fill="#F9A8D4" />
          <path d="M15.5 39.5h17l2 6.5h-21z" fill="#C084FC" />
          <path d="M13.5 46h21" stroke="#60A5FA" strokeWidth="3" strokeDasharray="4.4 3.2" strokeLinecap="round" />
          <Bow x={24} y={35} s={1.05} fill="#F43F5E" />
          <Star x={8} y={33} r={3} />
          <Star x={40} y={33} r={3} />
        </>);
      case 'moon-warrior-suit':
        return wrap(<>
          <path d="M9.5 15v29M38.5 15v29" stroke="#F7D154" strokeWidth="6.5" strokeLinecap="round" />
          <circle cx="10.5" cy="10.5" r="6.2" fill="#F7D154" /><circle cx="37.5" cy="10.5" r="6.2" fill="#F7D154" />
          <circle cx="10.5" cy="10.5" r="2.7" fill="#E11D48" /><circle cx="37.5" cy="10.5" r="2.7" fill="#E11D48" />
          <ellipse cx="24" cy="21.5" rx="12.5" ry="12.5" fill="#F7D154" />
          <Face cy={23.5} r={8.4} />
          <path d="M16.5 16.5a8.5 6.5 0 0 1 15 0" fill="none" stroke="#FFC812" strokeWidth="2.6" />
          <path d="M16.5 16.5c2.5 2.2 12.5 2.2 15 0" fill="none" stroke="#FFC812" strokeWidth="1.5" strokeDasharray="2.4 2" />
          <Gem x={24} y={17.5} s={2.8} />
          <path d="M13.5 33h21l4 12h-29z" fill="#2B3A8F" />
          <path d="M18 33.5L16.5 44M24 33.5V44.5M30 33.5L31.5 44" stroke="#FFF6E8" strokeWidth="1.4" strokeDasharray="2.6 2.2" />
          <path d="M10.5 45.5h27" stroke="#FFFFFF" strokeWidth="2.8" strokeDasharray="4.4 3.2" strokeLinecap="round" />
          <path d="M14 30.5h20" stroke="#2B3A8F" strokeWidth="4" />
          <path d="M14 29.2h20M14 31.8h20" stroke="#FFFFFF" strokeWidth="1.3" />
          <Bow x={24} y={32.5} s={1} fill="#F43F5E" />
          <Bow x={9.5} y={43} s={0.7} fill="#F43F5E" />
          <Bow x={38.5} y={43} s={0.7} fill="#F43F5E" />
        </>);
      case 'black-cat-suit':
        return wrap(<>
          <path d="M12 18L10 3l11.5 7.5zM36 18l2-15-11.5 7.5z" fill="#23232B" />
          <path d="M13.2 14.5L12.2 7l6.3 4.2zM34.8 14.5l1-7.5-6.3 4.2z" fill="#FF8FAB" />
          <ellipse cx="24" cy="25" rx="14.5" ry="16.5" fill="#23232B" />
          <Face cy={24} r={8.6} />
          <path d="M12 36l12 6.5L12 49zM36 36L24 42.5 36 49z" fill="#23232B" stroke="#475569" strokeWidth="1.2" transform="translate(0 -3)" />
          <path d="M11 45a13 3.4 0 0 0 26 0" fill="none" stroke="#FFB3C7" strokeWidth="3" strokeDasharray="4.4 3.2" strokeLinecap="round" />
          <path d="M16 31.5c2.5 2.4 13.5 2.4 16 0" fill="none" stroke="#F43F5E" strokeWidth="3" />
          <Bell x={24} y={35.5} r={3.4} />
          <Gem x={13} y={20} s={2.4} />
          <Gem x={35} y={20} s={2.4} />
          <path d="M41 43c5.5-2 5.5-9 2-12.5" fill="none" stroke="#23232B" strokeWidth="3.6" strokeLinecap="round" />
          <Bow x={43} y={29} s={0.7} fill="#F43F5E" />
          <ellipse cx="7" cy="38" rx="3.6" ry="5" fill="#23232B" />
          <ellipse cx="7" cy="39.5" rx="1.8" ry="2.6" fill="#FF8FAB" />
        </>);
      case 'guava-suit':
        return wrap(<>
          <path d="M24 9c1-4.5 4-6.5 7.5-6.5" fill="none" stroke="#4E7A1E" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M28.5 4.5L38 2l-4.5 7.5z" fill="#34B36B" />
          <path d="M30 5l5-1.8" stroke="#2E7D32" strokeWidth="1.4" />
          <ellipse cx="24" cy="27.5" rx="15.5" ry="18.5" fill="#A8D93A" />
          <Face cy={28} r={9.2} />
          <Stitch d="M14.8 28a9.2 9.7 0 0 1 18.4 0 9.2 9.7 0 0 1-18.4 0" />
          <circle cx="10.5" cy="20" r="3.2" fill="#C4E86B" /><circle cx="37.5" cy="26" r="3.2" fill="#C4E86B" />
          <circle cx="12.5" cy="38" r="3.2" fill="#C4E86B" /><circle cx="34" cy="12.5" r="2.8" fill="#C4E86B" />
          <g fill="#FFB3C7">
            <circle cx="9" cy="13" r="2.6" /><circle cx="13.5" cy="10.5" r="2.6" /><circle cx="14.5" cy="15.5" r="2.6" />
            <circle cx="10.5" cy="17.5" r="2.6" /><circle cx="7" cy="16.5" r="2.6" />
          </g>
          <circle cx="10.8" cy="14" r="2" fill="#FFD21F" />
          <ellipse cx="20" cy="40" rx="1.4" ry="2" fill="#7CB342" />
          <ellipse cx="27" cy="42" rx="1.4" ry="2" fill="#7CB342" />
          <Bow x={36} y={40} s={0.8} />
        </>);
      case 'wizard-robe-suit':
        return wrap(<>
          <path d="M13.5 20L25.5 1.5l4 10.5 9.5-3.5-6.5 9.5z" fill="#2563A8" />
          <ellipse cx="23" cy="21" rx="16.5" ry="4.2" fill="#1B4A7A" />
          <Stitch d="M8 21a15.5 3.8 0 0 0 30 0" stroke="#FFC812" />
          <Star x={20} y={13} r={3.4} />
          <ellipse cx="21" cy="26" rx="8" ry="8" fill="#FFFFFF" />
          <path d="M13 28.5L21 45l8-16.5-3 16.5H16z" fill="#F1F5F9" />
          <path d="M17.5 31v10M21 32v11M24.5 31v10" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="21" cy="44.5" r="2.2" fill="none" stroke="#FFC812" strokeWidth="1.6" />
          <path d="M9 35h24l4 11H5z" fill="#2563A8" />
          <path d="M8 39.5h26" stroke="#9A5B33" strokeWidth="3.6" />
          <rect x="18" y="37" width="6" height="5" rx="1.2" fill="none" stroke="#FFC812" strokeWidth="1.8" />
          <path d="M7 45.5h28" stroke="#FFC812" strokeWidth="1.6" strokeDasharray="2.8 2.2" />
          <path d="M30 36a4 4 0 1 0 2.8 6.6A5 5 0 0 1 30 36z" fill="#FFD21F" />
          <path d="M41 13v31" stroke="#9A5B33" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="41" cy="10.5" r="5.4" fill="#FDE68A" stroke="#F59E0B" strokeWidth="2" />
          <Spark x={39.5} y={8.5} r={2.4} fill="#FFFFFF" />
          <path d="M41 17v5" stroke="#FFC812" strokeWidth="1.6" strokeDasharray="2 2" />
          <path d="M38.5 25a3.4 3.4 0 1 0 2.4 5.6A4.2 4.2 0 0 1 38.5 25z" fill="#FFD21F" />
        </>);
      case 'zombie-suit':
        return wrap(<>
          <ellipse cx="24" cy="20.5" rx="14.5" ry="14.5" fill="#7FA85C" />
          <Face cy={22} r={9.2} />
          <path d="M15.5 8.5L17.5 3l3 5M25.5 7.5L28.5 2.5l2 6" fill="none" stroke="#2F3A2A" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M30 13l6.5 3.5M36.5 13L30 16.5" stroke="#334155" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M11.5 26l5 2.5M14 24.5l-.5 5" stroke="#334155" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="5.5" y="27" width="5" height="3.4" rx="1" fill="#D7DEE8" stroke="#64748B" />
          <rect x="37.5" y="27" width="5" height="3.4" rx="1" fill="#D7DEE8" stroke="#64748B" />
          <path d="M11 33.5h26V41H11z" fill="#C93A3A" />
          <path d="M13 41l2.5-3 2.5 3 2.5-3 2.5 3 2.5-3 2.5 3 2.5-3 2.5 3" fill="none" stroke="#A82E2E" strokeWidth="2.2" />
          <Stitch d="M28 34.5l6 5M14 39h7" />
          <rect x="14.5" y="35" width="7.5" height="6" fill="#E8D8C8" transform="rotate(-8 18 38)" />
          <path d="M13.5 42h9.5v5h-9.5zM25 42h9.5v5H25z" fill="#3B4A8F" />
          <Stitch d="M14 44.5h8.5M25.5 44.5H34" />
          <Star x={30} y={44.5} r={2.4} fill="#E8D8C8" />
        </>);
      case 'lichung-boy-shirt':
        return wrap(<>
          <path d="M16 9h16l7 7-4.5 4.5V40h-21V20.5L9 16z" fill="#EDE4D3" stroke="#C4B294" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M17 8l7 7 7-7-2.5-2.5h-9z" fill="#DCCDB2" stroke="#B8A888" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M24 15v25" stroke="#C4B294" strokeWidth="2" />
          <circle cx="24" cy="20" r="1.4" fill="#FFFFFF" stroke="#B8A888" />
          <circle cx="24" cy="26" r="1.4" fill="#FFFFFF" stroke="#B8A888" />
          <circle cx="24" cy="32" r="1.4" fill="#FFFFFF" stroke="#B8A888" />
          <rect x="27.5" y="19" width="6.5" height="7.5" rx="0.8" fill="#E3D7BF" stroke="#C4B294" strokeWidth="1.1" />
          <path d="M29.2 20.6h3.1v2.6c0 1.4-1.5 2.2-1.55 2.2s-1.55-.8-1.55-2.2z" fill="#FFF7E6" stroke="#B91C1C" strokeWidth="1.1" />
          <path d="M13.5 37h21" stroke="#C4B294" strokeWidth="1.6" strokeDasharray="2.6 2" />
        </>);
      case 'lichung-girl-shirt':
        return wrap(<>
          <path d="M16 9h16l7 7-4.5 4.5V40h-21V20.5L9 16z" fill="#B7D3A8" stroke="#8FB57E" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M17.5 7.5a7 4.6 0 0 0 13 0l-2 4.5a8.5 5 0 0 1-9 0z" fill="#D3E6C6" stroke="#8FB57E" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M24 15v25" stroke="#8FB57E" strokeWidth="2" />
          <circle cx="24" cy="20" r="1.4" fill="#FFFFFF" stroke="#8FB57E" />
          <circle cx="24" cy="26" r="1.4" fill="#FFFFFF" stroke="#8FB57E" />
          <circle cx="24" cy="32" r="1.4" fill="#FFFFFF" stroke="#8FB57E" />
          <rect x="27.5" y="19" width="6.5" height="7.5" rx="0.8" fill="#A5C795" stroke="#8FB57E" strokeWidth="1.1" />
          <path d="M29.2 20.6h3.1v2.6c0 1.4-1.5 2.2-1.55 2.2s-1.55-.8-1.55-2.2z" fill="#FFF7E6" stroke="#B91C1C" strokeWidth="1.1" />
          <path d="M13.5 37h21" stroke="#8FB57E" strokeWidth="1.6" strokeDasharray="2.6 2" />
        </>);
      case 'lichung-polo':
        return wrap(<>
          <path d="M16 9h16l7 7-4.5 4.5V40h-21V20.5L9 16z" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M17 8l7 7 7-7-2.5-2.5h-9z" fill="#1D4ED8" stroke="#1E40AF" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M24 15v7" stroke="#94A3B8" strokeWidth="2" />
          <circle cx="24" cy="18" r="1.3" fill="#1D4ED8" />
          <path d="M10.5 14.5l4 3.8M37.5 14.5l-4 3.8" stroke="#1D4ED8" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M28.5 21h4M28.5 23.4h4" stroke="#1E2A4A" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M13.5 37h21" stroke="#CBD5E1" strokeWidth="1.6" strokeDasharray="2.6 2" />
        </>);
      case 'lichung-track-jacket':
        return wrap(<>
          <path d="M16 10h16l6.5 9-4 4v17h-21V23l-4-4z" fill="#1D4ED8" stroke="#1E40AF" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M16 10h16l6.5 9-4 4-6.5-4.5h-8L13.5 23l-4-4z" fill="#F8FAFC" />
          <rect x="19" y="5.5" width="10" height="5.5" rx="1.6" fill="#1D4ED8" stroke="#1E40AF" strokeWidth="1.2" />
          <path d="M24 11v29" stroke="#1E2A4A" strokeWidth="2.2" strokeDasharray="2.2 1.8" />
          <rect x="22.6" y="13" width="2.8" height="4" rx="0.8" fill="#FFC812" />
          <path d="M28.5 15.5h4M28.5 17.9h4" stroke="#1E2A4A" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M13.5 37h21" stroke="#93C5FD" strokeWidth="1.8" strokeDasharray="2.6 2" />
        </>);
      case 'lichung-long-sleeve':
        return wrap(<>
          <path d="M16 10h16l6 12-5 2v16H15V24l-5-2z" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M18 8.5a6.5 4 0 0 0 12 0" fill="none" stroke="#94A3B8" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M12 14l4.5 2M36 14l-4.5 2M11 17.5l4.5 2M37 17.5l-4.5 2" stroke="#1E2A4A" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M28.5 20h4M28.5 22.4h4" stroke="#1E2A4A" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M15 37h18" stroke="#CBD5E1" strokeWidth="1.6" strokeDasharray="2.6 2" />
        </>);
      default: // royal-tunic
        return wrap(<>
          <path d="M15 10h18l6 8-4.5 4v18H13.5V22L9 18z" fill="#8B5CF6" stroke="#DDD6FE" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M17 10a7.5 4.5 0 0 0 14 0" fill="none" stroke="#FFC812" strokeWidth="3" />
          <ellipse cx="13" cy="15" rx="5" ry="3.6" fill="#FFC812" stroke="#B45309" />
          <ellipse cx="35" cy="15" rx="5" ry="3.6" fill="#FFC812" stroke="#B45309" />
          <path d="M9.5 18.5v4M13 19v4.5M16.5 18.5v4M31.5 18.5v4M35 19v4.5M38.5 18.5v4" stroke="#FFC812" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M28 16l-9 22h6l9-22z" fill="#F43F5E" opacity="0.92" />
          <path d="M15 19c4.5 3.5 13.5 3.5 18 0" fill="none" stroke="#FFC812" strokeWidth="1.7" strokeDasharray="2.6 2.2" />
          <Gem x={24} y={20} s={3.6} fill="#2563EB" />
          <Gem x={24} y={28.5} s={3} />
          <circle cx="17.5" cy="33" r="1.8" fill="#FFC812" />
          <circle cx="30.5" cy="33" r="1.8" fill="#FFC812" />
          <Stitch d="M14.5 37.5h19" stroke="#FFC812" />
          <path d="M15.5 24a4 4 0 1 0 2.8 6.6A5 5 0 0 1 15.5 24z" fill="#FFD21F" />
        </>);
    }
  }

  // --------------------------------------------------------------- Pants
  if (category === 'pants') {
    const fill =
      itemId === 'royal-trousers' ? '#5B4BC4'
      : itemId === 'bubble-shorts' ? '#FF8FAB'
      : itemId === 'mint-cargo' ? '#2FD3A6'
      : itemId === 'star-pajama' ? '#8B5CF6'
      : itemId === 'lichung-trousers' ? '#1E2A4A'
      : itemId === 'lichung-skirt' ? '#232323'
      : itemId === 'lichung-shorts' || itemId === 'lichung-track-pants' ? '#1D4ED8'
      : accentHex;
    const basePath =
      itemId === 'lichung-skirt'
        ? 'M14 11h20l5 27H9z'
        : itemId === 'lichung-shorts'
          ? 'M13.5 11h21l2.5 17H26L24 21l-2 7H11z'
          : 'M13.5 11h21l3.5 26h-10L24 24l-4 13H10z';
    return wrap(<>
      <path d={basePath} fill={fill} stroke="#FFFFFF" strokeWidth="1.9" strokeLinejoin="round" />
      {itemId === 'party-shorts' && (<>
        <rect x="13.5" y="11" width="21" height="4.6" fill="#FFF8EA" />
        <rect x="21" y="11.4" width="6" height="4" rx="1.2" fill="none" stroke="#FFC812" strokeWidth="1.9" />
        <path d="M24 16.5v7" stroke="#334155" strokeWidth="2.2" strokeDasharray="2 1.7" />
        <path d="M16 11v4.6M20 11v4.6M28 11v4.6M32 11v4.6" stroke="#00000030" strokeWidth="2.4" />
        <rect x="13.5" y="21" width="6" height="5.5" rx="1" fill="#00000022" stroke="#FFF6E8" strokeWidth="1.2" />
        <rect x="28.5" y="21" width="6" height="5.5" rx="1" fill="#00000022" stroke="#FFF6E8" strokeWidth="1.2" />
        <Stitch d="M11.5 33.5h7.5M29 33.5h7.5" />
        <Star x={16} y={30} r={2.8} />
        <Star x={32} y={30} r={2.8} />
      </>)}
      {itemId === 'striped-pants' && (<>
        <path d="M12.8 18h22.4M11.8 25h24.4M10.8 32h26.4" stroke="#FFFFFF" strokeWidth="3.4" />
        <path d="M12.3 21.5h23.4M11.3 28.5h25.4" stroke="#FF8FAB" strokeWidth="3" />
        <rect x="13.5" y="11" width="21" height="4" fill="#FF8FAB" />
        <Bow x={24} y={13} s={0.85} fill="#FFF8EA" gem="#FFC812" />
        <Stitch d="M13 17v18M35 17v18" />
        <circle cx="15" cy="35" r="1.7" fill="#FFC812" />
        <circle cx="33" cy="35" r="1.7" fill="#FFC812" />
      </>)}
      {itemId === 'royal-trousers' && (<>
        <rect x="13.5" y="11" width="21" height="5" fill="#FFC812" />
        <Stitch d="M14.5 18h19" stroke="#FFC812" />
        <rect x="20.5" y="11.3" width="7" height="4.4" rx="1.2" fill="none" stroke="#92400E" strokeWidth="1.8" />
        <Gem x={24} y={13.5} s={2.2} />
        <path d="M13.8 17L11.5 36M34.2 17l2.3 19" stroke="#FFC812" strokeWidth="2.6" strokeLinecap="round" />
        <Stitch d="M19.5 18l-1 17M28.5 18l1 17" />
        <path d="M10.8 33.5h8.4M28.8 33.5h8.4" stroke="#F2B8A0" strokeWidth="2.4" />
        <Gem x={15} y={36.5} s={2.2} fill="#2563EB" />
        <Gem x={33} y={36.5} s={2.2} fill="#2563EB" />
      </>)}
      {itemId === 'bubble-shorts' && (<>
        <ellipse cx="16.5" cy="27" rx="7.5" ry="9" fill="#FF8FAB" />
        <ellipse cx="31.5" cy="27" rx="7.5" ry="9" fill="#FF8FAB" />
        <path d="M13 12.5a11.5 3 0 0 0 22 0" fill="none" stroke="#FFFFFF" strokeWidth="3.2" strokeDasharray="4.4 3.2" strokeLinecap="round" />
        <Bow x={24} y={13.5} s={0.95} fill="#F43F5E" />
        <path d="M15 19c3 2.6 15 2.6 18 0" fill="none" stroke="#FFC812" strokeWidth="1.6" strokeDasharray="2.6 2.2" />
        <Heart x={24} y={23} s={3.4} fill="#FFB3C7" />
        <circle cx="15" cy="24" r="1.8" fill="#FFFFFF" /><circle cx="19" cy="31" r="1.8" fill="#FFFFFF" />
        <circle cx="33" cy="24" r="1.8" fill="#FFFFFF" /><circle cx="29" cy="31" r="1.8" fill="#FFFFFF" />
        <path d="M9.5 35.5a7.5 3 0 0 0 14 0M24.5 35.5a7.5 3 0 0 0 14 0" fill="none" stroke="#FFFFFF" strokeWidth="3.2" strokeDasharray="4.2 3" strokeLinecap="round" />
        <Heart x={10.5} y={28} s={2.8} />
        <Heart x={37.5} y={28} s={2.8} />
      </>)}
      {itemId === 'mint-cargo' && (<>
        <rect x="13.5" y="11" width="21" height="4.6" fill="#FFF8EA" />
        <rect x="21" y="11.4" width="6" height="4" rx="1.2" fill="none" stroke="#FFC812" strokeWidth="1.9" />
        <path d="M16 11v4.6M20 11v4.6M28 11v4.6M32 11v4.6" stroke="#34B36B" strokeWidth="2.6" />
        <path d="M24 16.5v7" stroke="#065F46" strokeWidth="2.2" strokeDasharray="2 1.7" />
        <rect x="10.5" y="22" width="7.5" height="9" rx="1.4" fill="#34B36B" stroke="#FFF6E8" strokeWidth="1.3" />
        <rect x="30" y="22" width="7.5" height="9" rx="1.4" fill="#34B36B" stroke="#FFF6E8" strokeWidth="1.3" />
        <path d="M10.5 25h7.5M30 25h7.5" stroke="#FFF8EA" strokeWidth="2.6" />
        <circle cx="14.2" cy="25" r="1.6" fill="#FFC812" />
        <circle cx="33.8" cy="25" r="1.6" fill="#FFC812" />
        <Stitch d="M12 34h7M29 34h7" />
        <Star x={19.5} y={31} r={2.6} fill="#FFFFFF" />
        <circle cx="38.5" cy="17" r="3" fill="none" stroke="#D7DEE8" strokeWidth="1.8" />
        <Bell x={38.5} y={23.5} r={2.7} />
      </>)}
      {itemId === 'star-pajama' && (<>
        <rect x="13.5" y="11" width="21" height="4.6" fill="#FFF8EA" />
        <Bow x={24} y={13.2} s={0.85} fill="#FFFFFF" gem="#FFC812" />
        <path d="M17 19a4.4 4.4 0 1 0 3.1 7.3A5.5 5.5 0 0 1 17 19z" fill="#FFD21F" />
        <path d="M31 19a4.4 4.4 0 1 0 3.1 7.3A5.5 5.5 0 0 1 31 19z" fill="#FFD21F" />
        <Star x={24} y={21} r={3.4} />
        <Star x={15.5} y={30} r={3} />
        <Star x={32.5} y={30} r={3} />
        <Spark x={20} y={27} r={2.6} />
        <Spark x={28.5} y={34} r={2.6} />
        <ellipse cx="15" cy="34.5" rx="4.4" ry="2.2" fill="#FFFFFF" />
        <ellipse cx="33" cy="34.5" rx="4.4" ry="2.2" fill="#FFFFFF" />
        <Stitch d="M11.5 36.8h7.5M29 36.8h7.5" />
      </>)}
      {itemId === 'lichung-trousers' && (<>
        <rect x="13.5" y="11" width="21" height="4.6" fill="#16203A" />
        <rect x="21.8" y="11.6" width="4.4" height="3.4" rx="0.8" fill="none" stroke="#CBD5E1" strokeWidth="1.5" />
        <path d="M16 11v4.6M20 11v4.6M28 11v4.6M32 11v4.6" stroke="#0F172A" strokeWidth="2.2" />
        <path d="M17.5 18l-1.8 18M30.5 18l1.8 18" stroke="#3D4E78" strokeWidth="1.8" />
        <path d="M11 34.5h8M29 34.5h8" stroke="#3D4E78" strokeWidth="2" />
      </>)}
      {itemId === 'lichung-skirt' && (<>
        <rect x="14" y="11" width="20" height="4.4" fill="#171717" />
        <path d="M18 15.5L15.5 38M21.5 15.5L20.5 38M24 15.5V38M26.5 15.5l1 22.5M30 15.5L32.5 38" stroke="#4B5563" strokeWidth="1.9" />
        <path d="M9.8 35.5h28.4" stroke="#4B5563" strokeWidth="1.8" strokeDasharray="2.6 2" />
      </>)}
      {itemId === 'lichung-shorts' && (<>
        <rect x="13.5" y="11" width="21" height="4.6" fill="#1E40AF" />
        <rect x="29" y="17" width="3.6" height="2.8" fill="#FFFFFF" />
        <path d="M26.5 21.5l3.8 3.4 3.8-3.4M26.5 25l3.8 3.4 3.8-3.4" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M11.5 26h9M27.5 26h9" stroke="#93C5FD" strokeWidth="1.7" strokeDasharray="2.6 2" />
      </>)}
      {itemId === 'lichung-track-pants' && (<>
        <rect x="13.5" y="11" width="21" height="4.6" fill="#1E40AF" />
        <rect x="29" y="17" width="3.6" height="2.8" fill="#FFFFFF" />
        <path d="M12.5 18l-1.6 18M35.5 18l1.6 18" stroke="#93C5FD" strokeWidth="1.8" />
        <path d="M11 34.5h8M29 34.5h8" stroke="#93C5FD" strokeWidth="2" />
      </>)}
    </>);
  }

  // --------------------------------------------------------------- Shoes
  if (category === 'shoes') {
    const fill =
      itemId === 'star-boots' ? '#F59E0B'
      : itemId === 'strawberry-shoes' ? '#FF8FAB'
      : itemId === 'rocket-boots' ? '#38BDF8'
      : itemId === 'cloud-slippers' ? '#FFFFFF'
      : accentHex;
    return wrap(<>
      <path d="M13 15h11v10c6.5.5 13 3 13 7.5H13z" fill={fill} stroke="#FFFFFF" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M13 27.5c7-1 17-.5 24 2" fill="none" stroke="#FFF6E8" strokeWidth="1.7" strokeDasharray="2.8 2.2" />
      <rect x="11.5" y="32.5" width="27" height="4.6" rx="2.2" fill="#F8FAFC" stroke="#E2E8F0" />
      <rect x="11.5" y="36.6" width="27" height="3" rx="1.5" fill={itemId === 'star-boots' ? '#FF9F1C' : '#FF8FAB'} />
      <path d="M14 15v6" stroke="#FFF6E8" strokeWidth="3" strokeLinecap="round" />
      {itemId === 'sport-sneakers' && (<>
        <path d="M25 17l5 3.5M30 17l-5 3.5M26.5 21.5l5 3.5M31.5 21.5l-5 3.5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
        <path d="M14 25c6-2.5 12-2 17 1" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
        <Spark x={18} y={20} r={3} fill="#FFD21F" />
        <path d="M24 15.5h2" stroke="#00000030" strokeWidth="3.4" strokeLinecap="round" />
      </>)}
      {itemId === 'star-boots' && (<>
        <rect x="12.5" y="8" width="12" height="9" rx="2" fill="#FFC812" stroke="#B45309" strokeWidth="1.4" />
        <path d="M12.5 10.5h12" stroke="#F2B8A0" strokeWidth="2.4" />
        <Star x={18.5} y={13.5} r={3.8} fill="#FFF7CC" />
        <path d="M14 20c3.5 2.4 7.5 2.4 11 0" fill="none" stroke="#FFC812" strokeWidth="1.6" strokeDasharray="2.6 2.2" />
        <Gem x={31} y={26} s={2.6} />
        <Star x={18} y={25} r={3.4} fill="#FFF7CC" />
      </>)}
      {itemId === 'wing-shoes' && (<>
        <path d="M14 22C8 14 3.5 13 2.5 15c1 4.5 6 8 11.5 7z" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1.6" />
        <path d="M14 26C9.5 20.5 5.5 20 4.8 21.8c.8 3.6 4.8 5.8 9.2 4.2z" fill="#38BDF8" />
        <path d="M13 19C9.5 13.5 6 12.5 5 14c.8 3.4 4.4 5.6 8 5z" fill="#E0F2FE" />
        <path d="M25 17l5 3.5M30 17l-5 3.5M26.5 21.5l5 3.5M31.5 21.5l-5 3.5" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" />
        <Star x={33} y={29} r={3.2} />
        <Gem x={18} y={24} s={2.4} fill="#2563EB" />
      </>)}
      {itemId === 'strawberry-shoes' && (<>
        <ellipse cx="20" cy="22" rx="1.5" ry="2.1" fill="#FFF6E8" />
        <ellipse cx="27" cy="25" rx="1.5" ry="2.1" fill="#FFF6E8" />
        <ellipse cx="33" cy="28.5" rx="1.5" ry="2.1" fill="#FFF6E8" />
        <ellipse cx="17" cy="28" rx="1.5" ry="2.1" fill="#FFF6E8" />
        <path d="M18.5 15c-2-4.5-6-6-9-5 1 4 4.5 6.5 9 5zM18.5 15c0-5 2.5-8 5.5-8.5.5 4.5-1.5 8-5.5 8.5zM18.5 15c2.5-4 6.5-5 9.5-3.5-1.5 3.8-5.5 5.5-9.5 3.5z" fill="#34B36B" />
        <Bow x={28} y={19} s={0.8} fill="#F43F5E" />
        <Spark x={23} y={19} r={2.4} fill="#FFFFFF" />
      </>)}
      {itemId === 'rocket-boots' && (<>
        <path d="M13 24l-7 3 7 3.5z" fill="#F43F5E" />
        <path d="M12 28.5L4 31l8 2.8z" fill="#FF9F1C" />
        <path d="M10.5 30.5L5.5 31l5 1.2z" fill="#FFD21F" />
        <rect x="11" y="23.5" width="4.5" height="10" rx="2" fill="#D7DEE8" stroke="#64748B" />
        <path d="M24 16.5c3 3.5 6 5.5 10 6.5" fill="none" stroke="#F43F5E" strokeWidth="3" strokeLinecap="round" />
        <circle cx="19" cy="21" r="4" fill="#0EA5E9" stroke="#FFC812" strokeWidth="1.8" />
        <Spark x={17.8} y={19.8} r={1.9} fill="#FFFFFF" />
        <path d="M26 19l4.5 3M30.5 19L26 22" stroke="#FF9F1C" strokeWidth="2" strokeLinecap="round" />
        <circle cx="15.5" cy="17" r="1.2" fill="#D7DEE8" />
        <circle cx="15.5" cy="30" r="1.2" fill="#D7DEE8" />
      </>)}
      {itemId === 'cloud-slippers' && (<>
        <circle cx="17" cy="22" r="6" fill="#FFFFFF" />
        <circle cx="25" cy="19" r="7" fill="#FFFFFF" />
        <circle cx="32.5" cy="23" r="5.6" fill="#FFFFFF" />
        <circle cx="21" cy="26" r="5.4" fill="#FFFFFF" />
        <path d="M15 17a11 7 0 0 1 18 1" fill="none" stroke="#38BDF8" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M16.5 14.5a11 7 0 0 1 15 .8" fill="none" stroke="#FFD21F" strokeWidth="2.4" strokeLinecap="round" />
        <Star x={25} y={20.5} r={4} />
        <circle cx="17" cy="25" r="2.4" fill="#FFB3C7" opacity="0.9" />
        <circle cx="33" cy="27" r="2.2" fill="#FFB3C7" opacity="0.9" />
        <Stitch d="M13 35h24" stroke="#FFB3C7" />
      </>)}
    </>);
  }

  // --------------------------------------------------------------- Glasses
  if (category === 'accessory') {
    const temples = (color: string) => (<>
      <path d="M7 21L3 19M41 21l4-2" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="7.5" cy="21" r="1.7" fill="#FFC812" />
      <circle cx="40.5" cy="21" r="1.7" fill="#FFC812" />
      <ellipse cx="21.5" cy="27.5" rx="1.5" ry="2.4" fill="#FFF8EA" />
      <ellipse cx="26.5" cy="27.5" rx="1.5" ry="2.4" fill="#FFF8EA" />
    </>);
    switch (itemId) {
      case 'star-shades':
        return wrap(<>
          {temples('#FFC812')}
          <rect x="6.5" y="17" width="15" height="11" rx="3.5" fill="#0F172A" stroke="#FFD23F" strokeWidth="2.2" />
          <rect x="26.5" y="17" width="15" height="11" rx="3.5" fill="#0F172A" stroke="#FFD23F" strokeWidth="2.2" />
          <path d="M21.5 20.5h5" stroke="#FFD23F" strokeWidth="2.6" />
          <path d="M9.5 25l6-6M29.5 25l6-6" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.75" />
          <Star x={7} y={15} r={3.4} />
          <Star x={41} y={15} r={3.4} />
          <Gem x={24} y={19} s={2.4} />
        </>);
      case 'round-glasses':
        return wrap(<>
          {temples(accentHex)}
          <circle cx="14.5" cy="23" r="8" fill="#E0F2FE" fillOpacity="0.6" stroke={accentHex} strokeWidth="2.7" />
          <circle cx="33.5" cy="23" r="8" fill="#E0F2FE" fillOpacity="0.6" stroke={accentHex} strokeWidth="2.7" />
          <path d="M22.5 22h3" stroke={accentHex} strokeWidth="2.7" />
          <Spark x={11.5} y={19.5} r={2.6} fill="#FFFFFF" />
          <Spark x={30.5} y={19.5} r={2.6} fill="#FFFFFF" />
          <path d="M7 26c-1.5 5 .5 9 3.5 11" fill="none" stroke="#FFC812" strokeWidth="1.6" strokeDasharray="2.6 2.2" />
          <Star x={11.5} y={40} r={3.2} />
        </>);
      case 'visor-goggles':
        return wrap(<>
          <rect x="6" y="16" width="36" height="14" rx="7" fill="#0EA5E9" stroke={accentHex} strokeWidth="2.6" />
          <path d="M11 21.5h19" stroke="#E0F2FE" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M7 18.5h34M7 27.5h34" stroke="#FFC812" strokeWidth="1.7" />
          <circle cx="6.5" cy="23" r="3.6" fill="#FFC812" stroke="#B45309" />
          <circle cx="41.5" cy="23" r="3.6" fill="#FFC812" stroke="#B45309" />
          <Gem x={6.5} y={23} s={2} fill="#2563EB" />
          <Gem x={41.5} y={23} s={2} fill="#2563EB" />
          <Star x={24} y={12.5} r={3.8} />
          <Spark x={34} y={25.5} r={2.7} fill="#22D3EE" />
        </>);
      case 'heart-shades':
        return wrap(<>
          {temples('#FF8FAB')}
          <Heart x={14.5} y={23} s={8.6} fill="#FF8FAB" />
          <Heart x={33.5} y={23} s={8.6} fill="#FF8FAB" />
          <Heart x={14.5} y={23.4} s={6.9} fill="#0F172A" />
          <Heart x={33.5} y={23.4} s={6.9} fill="#0F172A" />
          <path d="M21.5 21h5" stroke="#FF8FAB" strokeWidth="2.6" />
          <circle cx="11.5" cy="20" r="1.6" fill="#FFFFFF" opacity="0.85" />
          <circle cx="30.5" cy="20" r="1.6" fill="#FFFFFF" opacity="0.85" />
          <Heart x={6.5} y={14.5} s={3.4} fill="#FF8FAB" />
          <Heart x={41.5} y={14.5} s={3.4} fill="#FF8FAB" />
          <Bow x={24} y={15.5} s={0.7} />
        </>);
      case 'star-glasses':
        return wrap(<>
          {temples('#FFC812')}
          <Star x={14.5} y={23} r={10} />
          <Star x={33.5} y={23} r={10} />
          <circle cx="14.5" cy="23" r="3.6" fill="#0F172A" />
          <circle cx="33.5" cy="23" r="3.6" fill="#0F172A" />
          <path d="M22 21.5h4" stroke="#FFC812" strokeWidth="2.6" />
          <Spark x={6.5} y={13} r={3} fill="#FFD21F" />
          <Spark x={41.5} y={13} r={3} fill="#FFD21F" />
          <Gem x={14.5} y={33.5} s={2.3} fill="#9333EA" />
          <Gem x={33.5} y={33.5} s={2.3} fill="#9333EA" />
          <path d="M16 31c4 3.5 12 3.5 16 0" fill="none" stroke="#FFC812" strokeWidth="1.6" strokeDasharray="2.6 2.2" />
          <path d="M22.5 36a3.6 3.6 0 1 0 2.5 6 4.4 4.4 0 0 1-2.5-6z" fill="#FFD21F" />
        </>);
      default: // cat-eye-glasses
        return wrap(<>
          {temples('#FF8FAB')}
          <ellipse cx="14.5" cy="23.5" rx="8.6" ry="6" fill="#E0F2FE" fillOpacity="0.65" stroke="#FF8FAB" strokeWidth="2.7" transform="rotate(-14 14.5 23.5)" />
          <ellipse cx="33.5" cy="23.5" rx="8.6" ry="6" fill="#E0F2FE" fillOpacity="0.65" stroke="#FF8FAB" strokeWidth="2.7" transform="rotate(14 33.5 23.5)" />
          <path d="M6.5 19.5L3 14.5l6.5 1.5zM41.5 19.5L45 14.5l-6.5 1.5z" fill="#FF8FAB" />
          <path d="M22.5 22h3" stroke="#FF8FAB" strokeWidth="2.6" />
          <Gem x={4.5} y={15} s={2.3} />
          <Gem x={43.5} y={15} s={2.3} />
          <circle cx="11.5" cy="20.5" r="1.5" fill="#FFFFFF" opacity="0.9" />
          <circle cx="30.5" cy="20.5" r="1.5" fill="#FFFFFF" opacity="0.9" />
          <Heart x={9} y={32.5} s={3} fill="#FF8FAB" />
          <Heart x={39} y={32.5} s={3} fill="#FF8FAB" />
          <Bow x={24} y={16} s={0.65} />
        </>);
    }
  }

  // --------------------------------------------------------------- Back
  if (category === 'back') {
    switch (itemId) {
      case 'mini-backpack':
        return wrap(<>
          <path d="M17 12a7 5.5 0 0 1 14 0" fill="none" stroke="#8A5632" strokeWidth="3.2" />
          <rect x="12" y="12" width="24" height="27" rx="8" fill={accentHex} stroke="#FFFFFF" strokeWidth="1.9" />
          <path d="M12.5 20a11.5 6.5 0 0 1 23 0l-2 5h-19z" fill="#00000022" />
          <path d="M24 21v13" stroke="#FFF8EA" strokeWidth="2.4" strokeDasharray="2.2 1.8" />
          <rect x="22.4" y="32.5" width="3.2" height="4.4" rx="1" fill="#FFC812" stroke="#B45309" />
          <rect x="15.5" y="27" width="17" height="9.5" rx="3.5" fill="#FFF8EA" />
          <Stitch d="M17.5 29.5h13M17.5 34h13" stroke="#FF8FAB" />
          <rect x="7.5" y="24" width="6" height="9" rx="2.4" fill="#FFF8EA" stroke="#E2E8F0" />
          <rect x="34.5" y="24" width="6" height="9" rx="2.4" fill="#FFF8EA" stroke="#E2E8F0" />
          <Heart x={24} y={17.5} s={3.8} fill="#FF8FAB" />
          <path d="M34 16c2 4 2.5 8 2 12" fill="none" stroke="#FFC812" strokeWidth="1.6" strokeDasharray="2.6 2.2" />
          <Bell x={36.5} y={31.5} r={3} />
        </>);
      case 'angel-wings':
        return wrap(<>
          <path d="M22 27C14 11 4.5 9.5 5.5 18.5c.8 7 8.5 11 16.5 8.5z" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1.9" />
          <path d="M26 27c8-16 17.5-17.5 16.5-8.5-.8 7-8.5 11-16.5 8.5z" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="1.9" />
          <path d="M21 30C15.5 20.5 8 19 8.5 25c.5 5 6.5 7.5 12.5 5z" fill="#E0F2FE" />
          <path d="M27 30c5.5-9.5 13-11 12.5-5-.5 5-6.5 7.5-12.5 5z" fill="#E0F2FE" />
          <path d="M20 24C15 17 10 15 8 16M28 24c5-7 10-9 12-8M19.5 28.5C15.5 24 11.5 23 10 24M28.5 28.5c4-4.5 8-5.5 9.5-4.5" fill="none" stroke="#BAE6FD" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M22 33c-4-5.5-9.5-6.5-10.5-4 .8 3.6 5.5 5.4 10.5 4zM26 33c4-5.5 9.5-6.5 10.5-4-.8 3.6-5.5 5.4-10.5 4z" fill="#FFF6E8" />
          <Gem x={20} y={25} s={2.4} fill="#2563EB" />
          <Gem x={28} y={25} s={2.4} fill="#2563EB" />
          <Heart x={24} y={29} s={4} fill="#FF8FAB" />
          <Spark x={6} y={10} r={3} fill="#FFD21F" />
          <Spark x={42} y={10} r={3} fill="#FFD21F" />
        </>);
      case 'windup-key':
        return wrap(<>
          <circle cx="24" cy="24" r="17" fill="none" stroke="#FFC812" strokeWidth="1.6" strokeDasharray="3 3" opacity="0.65" />
          <ellipse cx="15.5" cy="16.5" rx="8" ry="5.4" fill="#FFC812" stroke="#B45309" strokeWidth="1.7" transform="rotate(-38 15.5 16.5)" />
          <ellipse cx="32.5" cy="31.5" rx="8" ry="5.4" fill="#FFC812" stroke="#B45309" strokeWidth="1.7" transform="rotate(-38 32.5 31.5)" />
          <ellipse cx="15.5" cy="16.5" rx="4.4" ry="2.6" fill="#F2B8A0" transform="rotate(-38 15.5 16.5)" />
          <ellipse cx="32.5" cy="31.5" rx="4.4" ry="2.6" fill="#F2B8A0" transform="rotate(-38 32.5 31.5)" />
          <path d="M19 19l10 10" stroke="#B45309" strokeWidth="4.4" strokeLinecap="round" />
          <circle cx="24" cy="24" r="5" fill="#F2B8A0" stroke="#B45309" strokeWidth="1.6" />
          <Gem x={24} y={24} s={3.2} />
          <path d="M35 36c2 2.4 3 4.5 3.2 6.5" fill="none" stroke="#FFC812" strokeWidth="1.6" strokeDasharray="2.6 2.2" />
          <Star x={39} y={45} r={3.2} />
        </>);
      case 'butterfly-wings':
        return wrap(<>
          <ellipse cx="14" cy="17" rx="11" ry="7.5" fill="#FF8FAB" transform="rotate(-32 14 17)" />
          <ellipse cx="34" cy="17" rx="11" ry="7.5" fill="#FF8FAB" transform="rotate(32 34 17)" />
          <ellipse cx="15.5" cy="32" rx="9" ry="6.4" fill="#38BDF8" transform="rotate(28 15.5 32)" />
          <ellipse cx="32.5" cy="32" rx="9" ry="6.4" fill="#38BDF8" transform="rotate(-28 32.5 32)" />
          <path d="M23 22L8 11M25 22l15-11M23 27l-13 8M25 27l13 8" stroke="#FFF6E8" strokeWidth="1.5" strokeDasharray="2.8 2.2" />
          <circle cx="11" cy="14" r="3" fill="#FFFFFF" />
          <circle cx="37" cy="14" r="3" fill="#FFFFFF" />
          <circle cx="16" cy="21" r="2.4" fill="#9333EA" />
          <circle cx="32" cy="21" r="2.4" fill="#9333EA" />
          <circle cx="14" cy="33" r="2.2" fill="#FFD21F" />
          <circle cx="34" cy="33" r="2.2" fill="#FFD21F" />
          <ellipse cx="24" cy="26" rx="3.6" ry="10" fill="#8B5CF6" />
          <circle cx="24" cy="14.5" r="4" fill="#8B5CF6" />
          <path d="M22 11.5C19.5 7.5 16.5 6 14 6.5M26 11.5c2.5-4 5.5-5.5 8-5" fill="none" stroke="#8B5CF6" strokeWidth="2" strokeLinecap="round" />
          <circle cx="13.5" cy="6.5" r="2.1" fill="#FFF6FB" stroke="#F9A8D4" />
          <circle cx="34.5" cy="6.5" r="2.1" fill="#FFF6FB" stroke="#F9A8D4" />
          <Gem x={24} y={24} s={2.6} fill="#9333EA" />
          <Spark x={5} y={27} r={2.8} fill="#FF7EB6" />
          <Spark x={43} y={27} r={2.8} fill="#FF7EB6" />
        </>);
      case 'rocket-jetpack':
        return wrap(<>
          <path d="M24 3l6.5 9h-13z" fill="#FF9F1C" />
          <rect x="15.5" y="11" width="17" height="24" rx="8" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.8" />
          <rect x="8" y="16" width="7" height="17" rx="3.5" fill="#FFF8EA" stroke="#E2E8F0" />
          <rect x="33" y="16" width="7" height="17" rx="3.5" fill="#FFF8EA" stroke="#E2E8F0" />
          <path d="M16 17h16M16 30h16" stroke="#F43F5E" strokeWidth="2.6" />
          <circle cx="24" cy="23.5" r="5.4" fill="#0EA5E9" stroke="#FFC812" strokeWidth="2" />
          <Spark x={22.2} y={21.6} r={2.2} fill="#FFFFFF" />
          <path d="M13 33l-5 7 7.5-1.5zM35 33l5 7-7.5-1.5z" fill="#F43F5E" />
          <circle cx="18.5" cy="13.5" r="1.2" fill="#D7DEE8" />
          <circle cx="29.5" cy="13.5" r="1.2" fill="#D7DEE8" />
          <circle cx="29" cy="31" r="3" fill="#FFF8EA" stroke="#64748B" />
          <path d="M29 31l1.8-1.8" stroke="#F43F5E" strokeWidth="1.6" strokeLinecap="round" />
          <Star x={19} y={31} r={2.8} />
          <path d="M18.5 36.5L24 47l5.5-10.5z" fill="#FF9F1C" />
          <path d="M21 37l3 6.5 3-6.5z" fill="#FFD21F" />
          <path d="M9.5 34l2 6 2-6zM34.5 34l2 6 2-6z" fill="#FF9F1C" />
        </>);
      default: // turtle-shell
        return wrap(<>
          <ellipse cx="24" cy="24" rx="16.5" ry="18" fill="#34B36B" stroke="#FFFFFF" strokeWidth="1.9" />
          <ellipse cx="24" cy="24" rx="13.5" ry="15" fill="none" stroke="#2FD3A6" strokeWidth="3" />
          <Stitch d="M10.5 24a13.5 15 0 0 1 27 0 13.5 15 0 0 1-27 0" />
          <path d="M24 15l6 3.5v7L24 29l-6-3.5v-7z" fill="#2FD3A6" stroke="#065F46" strokeWidth="1.4" />
          <path d="M13 15.5l4.5 2.6v5.2L13 26l-4.5-2.7v-5.2zM35 15.5l4.5 2.6v5.2L35 26l-4.5-2.7v-5.2zM17 31.5l4.5 2.6v5.2L17 42l-4.5-2.7v-5.2zM31 31.5l4.5 2.6v5.2L31 42l-4.5-2.7v-5.2z" fill="#34B36B" stroke="#2FD3A6" strokeWidth="1.3" transform="translate(0 -3.5)" />
          <ellipse cx="24" cy="22" rx="4.6" ry="3" fill="#FFB3C7" />
          <path d="M28 7c1.5-3.5 4.5-5 7.5-4.5C35 6 32 8 28 7z" fill="#2FD3A6" />
          <rect x="4.5" y="21" width="5" height="11" rx="2.4" fill="#8A5632" transform="rotate(12 7 26)" />
          <rect x="38.5" y="21" width="5" height="11" rx="2.4" fill="#8A5632" transform="rotate(-12 41 26)" />
          <rect x="4.8" y="24.5" width="4.4" height="3.6" rx="1" fill="none" stroke="#FFC812" strokeWidth="1.6" />
          <rect x="38.8" y="24.5" width="4.4" height="3.6" rx="1" fill="none" stroke="#FFC812" strokeWidth="1.6" />
        </>);
    }
  }

  // --------------------------------------------------------------- Hand
  if (category === 'hand') {
    switch (itemId) {
      case 'party-flag':
        return wrap(<>
          <path d="M15 6v37" stroke="#EAB308" strokeWidth="3.6" strokeLinecap="round" />
          <circle cx="15" cy="5" r="3" fill="#FFC812" stroke="#B45309" />
          <path d="M16.5 8c7-2.5 13 2 20-.5-1 6.5-1 10 0 16-7 2.5-13-2-20 .5z" fill={accentHex} stroke="#FFFFFF" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M16.5 12c6.5-2 12 2 19-.2" fill="none" stroke="#FFF6E8" strokeWidth="1.8" strokeDasharray="2.8 2.2" />
          <Star x={26} y={15.5} r={4.4} fill="#FFFBEB" />
          <path d="M36 23.5l1 5M33 24.5l.5 5M39 22l1.5 5" stroke="#FFC812" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M12.8 33h4.4M12.8 37.5h4.4" stroke="#8A5632" strokeWidth="2.8" strokeLinecap="round" />
          <Bow x={15} y={28} s={0.8} />
        </>);
      case 'star-wand':
        return wrap(<>
          <path d="M11 39L26.5 23.5" stroke="#FFF8EA" strokeWidth="4" strokeLinecap="round" />
          <path d="M14.5 35.5l3-3M18.5 31.5l3-3" stroke="#FF8FAB" strokeWidth="2.6" strokeLinecap="round" />
          <Star x={32} y={15} r={11.5} />
          <circle cx="32" cy="15" r="8.6" fill="none" stroke={accentHex} strokeWidth="1.8" strokeDasharray="3.4 2.8" />
          <Gem x={32} y={15} s={3.4} />
          <path d="M24 24l-4.5 10 5-2 1.5 5.5z" fill="#FFB3C7" />
          <path d="M28 25.5l1 11 3.5-4.5 4 3.5z" fill="#7DD3FC" />
          <Bow x={25.5} y={24.5} s={0.8} />
          <Spark x={13} y={12} r={3.4} fill="#FFD21F" />
          <Spark x={43} y={28} r={3} fill="#FFD21F" />
          <Spark x={19} y={6} r={2.6} fill="#FFD21F" />
        </>);
      case 'candy-lollipop':
        return wrap(<>
          <path d="M24 25v18" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
          <path d="M21.8 32h4.4M21.8 37h4.4" stroke="#FF8FAB" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="24" cy="16" r="12" fill={accentHex} stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="24" cy="16" r="9" fill="none" stroke="#FF8FAB" strokeWidth="2.8" />
          <circle cx="24" cy="16" r="5.8" fill="none" stroke="#FFF6E8" strokeWidth="2.6" />
          <circle cx="24" cy="16" r="2.8" fill="#F43F5E" />
          <path d="M24 7.5a8.5 8.5 0 0 1 8.5 8.5 6 6 0 0 1-6 6 3.8 3.8 0 0 1-3.8-3.8" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
          <Spark x={15.5} y={9.5} r={2.6} fill="#FFFFFF" />
          <Spark x={33} y={22.5} r={2.4} fill="#FFFFFF" />
          <Bow x={24} y={28.5} s={0.95} />
        </>);
      case 'bubble-wand':
        return wrap(<>
          <path d="M24 27v16" stroke="#FFF8EA" strokeWidth="4" strokeLinecap="round" />
          <circle cx="24" cy="34" r="2.6" fill="#FF8FAB" />
          <circle cx="24" cy="39.5" r="2.6" fill="#38BDF8" />
          <circle cx="24" cy="16.5" r="10.5" fill="#BAE6FD" fillOpacity="0.35" stroke="#FF8FAB" strokeWidth="3" />
          <Heart x={24} y={16.5} s={6.4} fill="#FF8FAB" />
          <circle cx="38.5" cy="9" r="5.4" fill="#BAE6FD" fillOpacity="0.45" stroke="#7DD3FC" strokeWidth="1.6" />
          <circle cx="36.8" cy="7.2" r="1.5" fill="#FFFFFF" />
          <circle cx="9.5" cy="12" r="4" fill="#BAE6FD" fillOpacity="0.45" stroke="#7DD3FC" strokeWidth="1.5" />
          <circle cx="8.2" cy="10.6" r="1.1" fill="#FFFFFF" />
          <circle cx="40" cy="22" r="3" fill="#BAE6FD" fillOpacity="0.45" stroke="#7DD3FC" strokeWidth="1.4" />
          <Spark x={33} y={17} r={2.6} fill="#FFFFFF" />
          <Bow x={24} y={28} s={0.75} fill="#7DD3FC" />
        </>);
      case 'ice-cream':
        return wrap(<>
          <path d="M15.5 25h17L24 45z" fill="#C98A4B" stroke="#9A5B33" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M17.5 29.5h13M19.5 34h9M18 26l6.5 13M30 26l-6.5 13" stroke="#9A5B33" strokeWidth="1.4" />
          <circle cx="24" cy="20" r="9.5" fill="#FF8FAB" />
          <path d="M15.5 25a3.2 3.2 0 0 0 5.5 0 3.2 3.2 0 0 0 6 0 3.2 3.2 0 0 0 5.5 0" fill="none" stroke="#FFB3C7" strokeWidth="3" strokeLinecap="round" />
          <circle cx="25.5" cy="11.5" r="7.6" fill="#FFFFFF" stroke="#F1F5F9" strokeWidth="1.4" />
          <rect x="31" y="2.5" width="4" height="13" rx="2" fill="#E8C39A" stroke="#C98A4B" transform="rotate(24 33 9)" />
          <circle cx="25.5" cy="4.8" r="3.6" fill="#F43F5E" />
          <path d="M26.5 2c1.2-1.8 3-2.2 4.5-1.8" fill="none" stroke="#34B36B" strokeWidth="1.7" strokeLinecap="round" transform="translate(0 2)" />
          <circle cx="24.3" cy="3.6" r="1.1" fill="#FFFFFF" />
          <path d="M19 10l3 1.6M28 13l3-1.4M18 19l3 1.4M28.5 21l3-1.2M23 16.5l2.6 1.8" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M21.5 13.5l2.6-1.6M26 24l2.8 1.2" stroke="#FFD21F" strokeWidth="2.2" strokeLinecap="round" />
          <Bow x={24} y={29} s={0.7} />
        </>);
      default: // toy-microphone
        return wrap(<>
          <rect x="19.5" y="24" width="9" height="19" rx="4.5" fill="#8B5CF6" stroke="#FFFFFF" strokeWidth="1.7" />
          <path d="M19.8 33h8.4M19.8 38h8.4" stroke="#FFC812" strokeWidth="2.4" />
          <circle cx="24" cy="28.5" r="2.1" fill="#F43F5E" stroke="#FFFFFF" strokeWidth="1" />
          <circle cx="24" cy="15" r="10.5" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.9" />
          <path d="M14.5 11.5a10.5 10.5 0 0 1 19 0M13.8 16.5a10.5 10.5 0 0 0 20.4 0M15.5 21a10.5 10.5 0 0 0 17 0" fill="none" stroke="#D7DEE8" strokeWidth="1.7" />
          <path d="M24 4.8v20.4" stroke="#D7DEE8" strokeWidth="1.4" opacity="0.8" />
          <Star x={24} y={15} r={4.6} />
          <circle cx="9" cy="11" r="3" fill="#FF8FAB" />
          <path d="M11.8 11V4.5l5 1.8" fill="none" stroke="#FF8FAB" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="39" cy="13" r="3" fill="#38BDF8" />
          <path d="M41.8 13V6.5l5 1.8" fill="none" stroke="#38BDF8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" transform="translate(-2 1)" />
          <Spark x={8} y={22} r={2.8} fill="#FFD21F" />
          <Spark x={41} y={24} r={2.8} fill="#FFD21F" />
          <path d="M21 44l-1 3.5M24 44.5V48M27 44l1 3.5" stroke="#8B5CF6" strokeWidth="2" strokeLinecap="round" />
        </>);
    }
  }

  // --------------------------------------------------------------- Special
  switch (itemId) {
    case 'floating-halo':
      return wrap(<>
        <ellipse cx="24" cy="17" rx="15" ry="5.6" fill="none" stroke="#FFD21F" strokeWidth="4.4" />
        <ellipse cx="24" cy="17" rx="11.5" ry="3.9" fill="none" stroke="#FFF3B0" strokeWidth="2" />
        <Spark x={9.5} y={17} r={3.2} fill="#FFD21F" />
        <Spark x={38.5} y={17} r={3.2} fill="#FFD21F" />
        <Spark x={24} y={11.8} r={3} fill="#FFD21F" />
        <Gem x={24} y={22.8} s={2.8} />
        <path d="M36 20.5c1.5 3.5 2 6.5 1.8 9.5" fill="none" stroke="#FFC812" strokeWidth="1.6" strokeDasharray="2.6 2.2" />
        <Star x={37.5} y={33.5} r={3.6} />
        <circle cx="24" cy="36" r="8.5" fill="#F1F5F9" />
        <circle cx="21" cy="35" r="1.2" fill="#1F2937" /><circle cx="27" cy="35" r="1.2" fill="#1F2937" />
        <path d="M21.5 39a3 2.4 0 0 0 5 0" fill="none" stroke="#1F2937" strokeWidth="1.4" strokeLinecap="round" />
      </>);
    case 'orbit-stars':
      return wrap(<>
        <ellipse cx="24" cy="24" rx="19" ry="8" fill="none" stroke="#FFC812" strokeWidth="1.7" strokeDasharray="3.4 2.8" transform="rotate(-14 24 24)" />
        <Star x={8} y={29} r={7.5} />
        <Star x={40} y={19} r={7.5} fill="#FF8FAB" />
        <Gem x={8} y={29} s={2.6} />
        <Gem x={40} y={19} s={2.6} fill="#2563EB" />
        <path d="M21 7a5.5 5.5 0 1 0 3.8 9.2A6.8 6.8 0 0 1 21 7z" fill="#FFD21F" />
        <Spark x={16} y={36} r={3} fill="#FFFFFF" />
        <Spark x={33} y={38} r={2.7} fill="#FFD21F" />
        <Spark x={43} y={34} r={2.6} fill="#FFFFFF" />
        <circle cx="24" cy="26" r="7.5" fill="#F1F5F9" />
        <circle cx="21.4" cy="25" r="1.1" fill="#1F2937" /><circle cx="26.6" cy="25" r="1.1" fill="#1F2937" />
        <path d="M21.8 28.6a2.8 2.2 0 0 0 4.4 0" fill="none" stroke="#1F2937" strokeWidth="1.3" strokeLinecap="round" />
      </>);
    case 'rainbow-orbit':
      return wrap(<>
        <ellipse cx="24" cy="24" rx="20" ry="8.6" fill="none" stroke="#38BDF8" strokeWidth="2.8" transform="rotate(-13 24 24)" />
        <ellipse cx="24" cy="24" rx="17" ry="7" fill="none" stroke="#2FD3A6" strokeWidth="2.8" transform="rotate(-13 24 24)" />
        <ellipse cx="24" cy="24" rx="14" ry="5.5" fill="none" stroke="#FFD21F" strokeWidth="2.8" transform="rotate(-13 24 24)" />
        <ellipse cx="24" cy="24" rx="11" ry="4.1" fill="none" stroke="#FF8FAB" strokeWidth="2.8" transform="rotate(-13 24 24)" />
        <ellipse cx="6.5" cy="29.5" rx="5.6" ry="3.2" fill="#FFFFFF" />
        <ellipse cx="41.5" cy="18.5" rx="5.6" ry="3.2" fill="#FFFFFF" />
        <Star x={12} y={12} r={3.6} />
        <Star x={37} y={36} r={3.6} />
        <Heart x={24} y={9.5} s={4} fill="#FF8FAB" />
        <circle cx="24" cy="26" r="7" fill="#F1F5F9" />
        <circle cx="21.6" cy="25" r="1.05" fill="#1F2937" /><circle cx="26.4" cy="25" r="1.05" fill="#1F2937" />
        <path d="M22 28.4a2.6 2.1 0 0 0 4 0" fill="none" stroke="#1F2937" strokeWidth="1.3" strokeLinecap="round" />
      </>);
    case 'bubble-orbit':
      return wrap(<>
        <circle cx="10" cy="15" r="6" fill="#BAE6FD" fillOpacity="0.45" stroke="#7DD3FC" strokeWidth="1.7" />
        <circle cx="38" cy="12" r="5" fill="#BAE6FD" fillOpacity="0.45" stroke="#7DD3FC" strokeWidth="1.7" />
        <circle cx="41" cy="30" r="6.4" fill="#BAE6FD" fillOpacity="0.45" stroke="#7DD3FC" strokeWidth="1.7" />
        <circle cx="8" cy="33" r="4.6" fill="#BAE6FD" fillOpacity="0.45" stroke="#7DD3FC" strokeWidth="1.6" />
        <circle cx="24" cy="8.5" r="4.2" fill="#BAE6FD" fillOpacity="0.45" stroke="#7DD3FC" strokeWidth="1.6" />
        <Heart x={24} y={8.5} s={2.8} fill="#FFB3C7" />
        <circle cx="7.8" cy="12.8" r="1.7" fill="#FFFFFF" />
        <circle cx="36.2" cy="10.2" r="1.4" fill="#FFFFFF" />
        <circle cx="38.6" cy="27.4" r="1.8" fill="#FFFFFF" />
        <circle cx="6.4" cy="31.4" r="1.3" fill="#FFFFFF" />
        <circle cx="15" cy="40" r="3" fill="#FFF6FB" stroke="#F9A8D4" strokeWidth="1.3" />
        <circle cx="34" cy="41" r="2.6" fill="#FFF6FB" stroke="#F9A8D4" strokeWidth="1.3" />
        <Spark x={17} y={14} r={2.8} fill="#22D3EE" />
        <Spark x={32} y={20} r={2.6} fill="#FF7EB6" />
        <circle cx="24" cy="26" r="7.5" fill="#F1F5F9" />
        <circle cx="21.4" cy="25" r="1.1" fill="#1F2937" /><circle cx="26.6" cy="25" r="1.1" fill="#1F2937" />
        <path d="M21.8 28.6a2.8 2.2 0 0 0 4.4 0" fill="none" stroke="#1F2937" strokeWidth="1.3" strokeLinecap="round" />
      </>);
    case 'mini-planets':
      return wrap(<>
        <circle cx="13" cy="16" r="8" fill="#8B5CF6" />
        <path d="M5.5 13.5a8 8 0 0 1 15 0M5.8 19a8 8 0 0 0 14.4 0" fill="none" stroke="#FF8FAB" strokeWidth="2.2" />
        <ellipse cx="13" cy="17" rx="12" ry="3.6" fill="none" stroke="#FFC812" strokeWidth="2.4" transform="rotate(-16 13 17)" />
        <circle cx="36" cy="31" r="6.6" fill="#FF9F1C" />
        <circle cx="33.8" cy="29" r="1.7" fill="#C2610F" />
        <circle cx="38.6" cy="33.4" r="1.4" fill="#C2610F" />
        <circle cx="37.5" cy="27.8" r="1.1" fill="#C2610F" />
        <ellipse cx="36" cy="31.5" rx="9.6" ry="2.9" fill="none" stroke="#D7DEE8" strokeWidth="2" transform="rotate(-14 36 31.5)" />
        <circle cx="42" cy="12" r="3" fill="#22D3EE" />
        <path d="M44 9.5L47 3M41 9L42.5 2.5M45 12.5l3-2" stroke="#22D3EE" strokeWidth="2" strokeLinecap="round" opacity="0.75" />
        <circle cx="8" cy="36" r="3.2" fill="#FFF8EA" stroke="#E2E8F0" />
        <Star x={27} y={9} r={3.6} />
        <Spark x={20} y={38} r={3} fill="#FFD21F" />
        <Spark x={44} y={42} r={2.7} fill="#FFD21F" />
        <circle cx="24" cy="25" r="6.8" fill="#F1F5F9" />
        <circle cx="21.7" cy="24" r="1" fill="#1F2937" /><circle cx="26.3" cy="24" r="1" fill="#1F2937" />
        <path d="M22 27.2a2.5 2 0 0 0 4 0" fill="none" stroke="#1F2937" strokeWidth="1.2" strokeLinecap="round" />
      </>);
    default: // champion-aura
      return wrap(<>
        <ellipse cx="24" cy="18" rx="15.5" ry="5.8" fill="none" stroke="#FF2E54" strokeWidth="4.6" />
        <ellipse cx="24" cy="18" rx="11.8" ry="4" fill="none" stroke="#FFC812" strokeWidth="2.2" />
        <path d="M9 15c-2.5-3-2.5-6.5-.5-9 2.8 1.8 3.8 5.2 2.8 8.5zM39 15c2.5-3 2.5-6.5.5-9-2.8 1.8-3.8 5.2-2.8 8.5zM13.5 11.5c-1-3.8.5-7 3-8.5 2 2.6 1.8 6.2-.2 9zM34.5 11.5c1-3.8-.5-7-3-8.5-2 2.6-1.8 6.2.2 9z" fill="#FFC812" />
        <Gem x={24} y={24} s={3} />
        <Gem x={8.5} y={18} s={2.5} fill="#2563EB" />
        <Gem x={39.5} y={18} s={2.5} fill="#2563EB" />
        <Star x={24} y={6.5} r={4.6} />
        <Spark x={12} y={27} r={3} fill="#FFD21F" />
        <Spark x={36} y={27} r={3} fill="#FFD21F" />
        <Bow x={24} y={31} s={0.9} fill="#F43F5E" />
        <circle cx="24" cy="40" r="6.4" fill="#F1F5F9" />
        <circle cx="21.9" cy="39.2" r="1" fill="#1F2937" /><circle cx="26.1" cy="39.2" r="1" fill="#1F2937" />
        <path d="M22.2 42.2a2.4 1.9 0 0 0 3.6 0" fill="none" stroke="#1F2937" strokeWidth="1.2" strokeLinecap="round" />
      </>);
  }
}
