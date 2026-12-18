import type { CosmeticCategory } from '../character/cosmetics/OutfitCatalog';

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
  if (itemId === 'none') {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <circle cx="24" cy="24" r="16" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="4 3" />
        <path d="M18 18l12 12M30 18L18 30" stroke="#94A3B8" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    );
  }

  // Hat
  if (category === 'hat') {
    if (itemId === 'party-cone') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M12 36L24 10l12 26z" fill={accentHex} stroke="#FFFFFF" strokeWidth="2" strokeLinejoin="round" />
          <ellipse cx="24" cy="36" rx="13" ry="3.5" fill="#FFF8EA" stroke="#E2E8F0" strokeWidth="1.2" />
          <circle cx="24" cy="9" r="3.8" fill="#FFD23F" />
        </svg>
      );
    }
    if (itemId === 'crown') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path
            d="M10 34l3-17 7 7 4-9 4 9 7-7 3 17z"
            fill="#FFD21F"
            stroke="#B45309"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="28" r="2.6" fill={accentHex} />
          <circle cx="16.5" cy="29" r="2" fill="#38BDF8" />
          <circle cx="31.5" cy="29" r="2" fill="#38BDF8" />
        </svg>
      );
    }
    if (itemId === 'candy-beret') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <ellipse cx="24" cy="27" rx="16" ry="8.5" fill={accentHex} stroke="#FFFFFF" strokeWidth="1.8" />
          <path d="M24 15v5" stroke="#FFF8EA" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="24" cy="34" rx="12" ry="2.6" fill="#FFF8EA" />
        </svg>
      );
    }
    if (itemId === 'bunny-ears') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <ellipse cx="17.5" cy="19" rx="4.5" ry="12" fill="#FFFFFF" stroke={accentHex} strokeWidth="2.2" />
          <ellipse cx="30.5" cy="19" rx="4.5" ry="12" fill="#FFFFFF" stroke={accentHex} strokeWidth="2.2" />
          <ellipse cx="17.5" cy="20" rx="2.1" ry="7.5" fill={accentHex} opacity="0.65" />
          <ellipse cx="30.5" cy="20" rx="2.1" ry="7.5" fill={accentHex} opacity="0.65" />
          <path d="M11 35a13 8 0 0 1 26 0" fill="none" stroke={accentHex} strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    }
    if (itemId === 'beyblade-hood') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <circle cx="24" cy="24" r="15" fill="none" stroke="#2563EB" strokeWidth="7" />
          <circle cx="24" cy="24" r="15" fill="none" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="5 4" />
          <path d="M24 3l4 8h-8zM24 45l-4-8h8zM3 24l8-4v8zM45 24l-8 4v-8z" fill="#1E3A8A" />
          <path d="M9 9l7 3-5 5zM39 39l-7-3 5-5zM39 9l-3 7-5-5zM9 39l3-7 5 5z" fill="#FFD21F" />
          <circle cx="24" cy="24" r="7" fill="#FFFFFF" />
        </svg>
      );
    }
    if (itemId === 'dumpling-hood') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <ellipse cx="24" cy="26" rx="17" ry="16" fill="#E8A33D" />
          <ellipse cx="24" cy="27" rx="11" ry="11.5" fill="#FFFFFF" />
          <circle cx="9" cy="20" r="4.5" fill="#F6C453" /><circle cx="14" cy="12" r="4.5" fill="#F6C453" />
          <circle cx="24" cy="9" r="4.5" fill="#F6C453" /><circle cx="34" cy="12" r="4.5" fill="#F6C453" />
          <circle cx="39" cy="20" r="4.5" fill="#F6C453" /><circle cx="40" cy="31" r="4.5" fill="#E8A33D" />
          <circle cx="8" cy="31" r="4.5" fill="#E8A33D" /><circle cx="14" cy="40" r="4.5" fill="#E8A33D" />
          <circle cx="34" cy="40" r="4.5" fill="#E8A33D" />
        </svg>
      );
    }
    if (itemId === 'oyster-baby-hood') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M8 22a16 12 0 0 1 32 0l-4 3a13 9 0 0 0-24 0z" fill="#E8D8C8" stroke="#C9AE94" strokeWidth="1.8" />
          <path d="M10 30a14 11 0 0 0 28 0l-3-4a11 8 0 0 1-22 0z" fill="#FFD9E8" stroke="#E8D8C8" strokeWidth="1.8" />
          <circle cx="24" cy="27" r="7.5" fill="#FFFFFF" />
          <circle cx="18.5" cy="29" r="2.2" fill="#FF8FAB" />
          <circle cx="29.5" cy="29" r="2.2" fill="#FF8FAB" />
          <circle cx="24" cy="38" r="4" fill="#FFF6FB" stroke="#F9A8D4" strokeWidth="1.4" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <path d="M12 33L24 9l12 24z" fill="#7C3AED" stroke="#DDD6FE" strokeWidth="1.8" />
        <ellipse cx="24" cy="34" rx="17" ry="4" fill="#6D28D9" />
        <circle cx="24" cy="22" r="2.8" fill="#FDE047" />
      </svg>
    );
  }

  // Outfit
  if (category === 'outfit') {
    if (itemId === 'neck-scarf') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <ellipse cx="24" cy="21" rx="13" ry="6.5" fill="none" stroke={accentHex} strokeWidth="6" />
          <path d="M27 24l7 13-5 2-6-13z" fill={accentHex} stroke="#FFFFFF" strokeWidth="1.2" />
        </svg>
      );
    }
    if (itemId === 'bow-tie') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M9 17l13 7-13 7zM39 17l-13 7 13 7z" fill={accentHex} stroke="#FFFFFF" strokeWidth="1.4" />
          <circle cx="24" cy="24" r="4" fill="#FFD23F" />
        </svg>
      );
    }
    if (itemId === 'star-cape') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M14 14h20l6 24H8z" fill={accentHex} stroke="#FFD23F" strokeWidth="2" strokeLinejoin="round" />
          <path d="M24 20l2 4 4.5.6-3.2 3.1.8 4.4-4.1-2.1-4.1 2.1.8-4.4-3.2-3.1 4.5-.6z" fill="#FFFBEB" />
        </svg>
      );
    }
    if (itemId === 'shark-suit') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M24 3l4 7h-8z" fill="#4E84B8" />
          <ellipse cx="24" cy="25" rx="16" ry="18" fill="#6FA8D8" />
          <ellipse cx="24" cy="26" rx="10" ry="11.5" fill="#FFFFFF" />
          <path d="M15 18l2.5 4L20 18l2 4 2-4 2 4 2.5-4 2.5 4L34 18" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinejoin="round" />
          <circle cx="13" cy="14" r="2" fill="#0F172A" />
          <circle cx="35" cy="14" r="2" fill="#0F172A" />
          <circle cx="24" cy="34" r="1.8" fill="#4E84B8" />
          <circle cx="24" cy="40" r="1.8" fill="#4E84B8" />
          <ellipse cx="7" cy="38" rx="4" ry="6" fill="#6FA8D8" />
          <ellipse cx="41" cy="38" rx="4" ry="6" fill="#6FA8D8" />
        </svg>
      );
    }
    if (itemId === 'naidan-suit') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <ellipse cx="24" cy="26" rx="16" ry="19" fill="#FFC93C" />
          <ellipse cx="24" cy="29" rx="9.5" ry="11" fill="#FFFFFF" />
          <circle cx="16" cy="15" r="4" fill="#5FA83C" /><circle cx="32" cy="15" r="4" fill="#5FA83C" />
          <circle cx="16" cy="15" r="2" fill="#0F172A" /><circle cx="32" cy="15" r="2" fill="#0F172A" />
          <path d="M20 22a4 3 0 0 0 8 0" fill="none" stroke="#B97A1E" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    }
    if (itemId === 'rainbow-horn-suit') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M14 22L6 4l12 8zM34 22l8-18-12 8z" fill="#FB923C" />
          <path d="M15 20L10 8l9 6zM33 20l5-12-9 6z" fill="#EC4899" />
          <ellipse cx="24" cy="24" rx="12" ry="13" fill="#F9A8C9" />
          <ellipse cx="24" cy="25" rx="8" ry="9" fill="#FFFFFF" />
          <circle cx="13" cy="24" r="3.5" fill="#FFFFFF" stroke="#DB2777" strokeWidth="2" />
          <circle cx="35" cy="24" r="3.5" fill="#FFFFFF" stroke="#DB2777" strokeWidth="2" />
          <path d="M14 34l10 6 10-6-3 10H17z" fill="#C084FC" />
          <path d="M17 37h14l2 7H15z" fill="#60A5FA" />
          <path d="M15 31l9 5-9 5zM33 31l-9 5 9 5z" fill="#F43F5E" />
        </svg>
      );
    }
    if (itemId === 'moon-warrior-suit') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M10 16v28M38 16v28" stroke="#F7D154" strokeWidth="6" strokeLinecap="round" />
          <circle cx="11" cy="11" r="6" fill="#F7D154" /><circle cx="37" cy="11" r="6" fill="#F7D154" />
          <circle cx="11" cy="11" r="2.6" fill="#E11D48" /><circle cx="37" cy="11" r="2.6" fill="#E11D48" />
          <ellipse cx="24" cy="22" rx="12" ry="12" fill="#F7D154" />
          <ellipse cx="24" cy="24" rx="8.5" ry="9" fill="#FFFFFF" />
          <path d="M17 17a8 6 0 0 1 14 0" fill="none" stroke="#FFC812" strokeWidth="2.5" />
          <circle cx="24" cy="18" r="2.4" fill="#E11D48" />
          <path d="M14 33h20l4 11H10z" fill="#2B3A8F" />
          <path d="M16 31l8 5-8 5zM32 31l-8 5 8 5z" fill="#F43F5E" />
        </svg>
      );
    }
    if (itemId === 'black-cat-suit') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M12 18L10 4l11 7zM36 18l2-14-11 7z" fill="#23232B" />
          <path d="M13 15l-1-7 6 4zM35 15l1-7-6 4z" fill="#FF8FAB" />
          <ellipse cx="24" cy="25" rx="14" ry="16" fill="#23232B" />
          <ellipse cx="24" cy="24" rx="8.5" ry="9.5" fill="#FFFFFF" />
          <path d="M13 34l11 6-11 6zM35 34l-11 6 11 6z" fill="#23232B" stroke="#475569" strokeWidth="1.2" />
          <circle cx="19" cy="38" r="1.8" fill="#E11D48" /><circle cx="29" cy="38" r="1.8" fill="#E11D48" />
          <path d="M40 42c5-2 5-8 2-11" fill="none" stroke="#23232B" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    }
    if (itemId === 'guava-suit') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M24 8c1-4 4-6 7-6" fill="none" stroke="#4E7A1E" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M28 4l9-2-4 7z" fill="#34B36B" />
          <ellipse cx="24" cy="27" rx="15" ry="18" fill="#A8D93A" />
          <ellipse cx="24" cy="29" rx="9" ry="11" fill="#FFFFFF" />
          <circle cx="11" cy="20" r="3" fill="#C4E86B" /><circle cx="37" cy="26" r="3" fill="#C4E86B" />
          <circle cx="13" cy="38" r="3" fill="#C4E86B" /><circle cx="34" cy="12" r="2.6" fill="#C4E86B" />
        </svg>
      );
    }
    if (itemId === 'wizard-robe-suit') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M14 20L26 2l4 10 9-3-6 9z" fill="#2563A8" />
          <ellipse cx="24" cy="21" rx="16" ry="4" fill="#1B4A7A" />
          <ellipse cx="22" cy="26" rx="8" ry="8" fill="#FFFFFF" />
          <path d="M14 29l8 15 8-15-3 15H17z" fill="#F1F5F9" />
          <path d="M12 34h20l4 11H8z" fill="#2563A8" />
          <path d="M40 12v30" stroke="#9A5B33" strokeWidth="3" strokeLinecap="round" />
          <circle cx="40" cy="10" r="5" fill="#FDE68A" stroke="#F59E0B" strokeWidth="2" />
        </svg>
      );
    }
    if (itemId === 'zombie-suit') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <ellipse cx="24" cy="21" rx="14" ry="14" fill="#7FA85C" />
          <ellipse cx="24" cy="23" rx="9" ry="9.5" fill="#FFFFFF" />
          <path d="M16 9l2-5 3 5M26 8l3-5 2 6" fill="none" stroke="#2F3A2A" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M30 14l6 3M36 14l-6 3" stroke="#334155" strokeWidth="2" strokeLinecap="round" />
          <path d="M12 33h24v7H12z" fill="#C93A3A" />
          <path d="M14 40h9v6h-9zM25 40h9v6h-9z" fill="#3B4A8F" />
          <rect x="15" y="35" width="7" height="6" fill="#E8D8C8" transform="rotate(-8 18 38)" />
        </svg>
      );
    }
    if (itemId === 'caterpillar-suit') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M16 14C12 9 9 8 7 8M32 14c4-5 7-6 9-6" stroke="#FFF8EA" strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx="7" cy="8" r="5" fill="#FFD21F" />
          <circle cx="41" cy="8" r="5" fill="#FFD21F" />
          <ellipse cx="24" cy="27" rx="16" ry="16" fill="#F725A7" />
          <ellipse cx="24" cy="28" rx="10" ry="11" fill="#FFFFFF" />
          <circle cx="11" cy="31" r="4.5" fill="#F43F3F" />
          <circle cx="37" cy="31" r="4.5" fill="#F43F3F" />
          <circle cx="10" cy="41" r="4" fill="#FFD21F" />
          <circle cx="38" cy="41" r="4" fill="#FFD21F" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <path
          d="M15 11h18l5 7-4 4v16H14V22l-4-4z"
          fill={accentHex}
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="22" r="2" fill="#FFD23F" />
        <circle cx="24" cy="29" r="2" fill="#FFD23F" />
      </svg>
    );
  }

  // Pants
  if (category === 'pants') {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <path
          d="M14 12h20l3 24h-9l-4-12-4 12h-9z"
          fill={itemId === 'royal-trousers' ? '#1E3A8A' : accentHex}
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {itemId === 'striped-pants' && (
          <path d="M16 22h16M15 29h18" stroke="#FFFFFF" strokeWidth="2.4" />
        )}
        {itemId === 'royal-trousers' && (
          <rect x="14" y="12" width="20" height="4" rx="1" fill="#FFD23F" />
        )}
      </svg>
    );
  }

  // Shoes
  if (category === 'shoes') {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <path
          d="M12 20h10v8c6 0 13 2 13 6H12z"
          fill={itemId === 'star-boots' ? '#F59E0B' : accentHex}
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <rect x="11" y="34" width="25" height="3.5" rx="1.5" fill="#F8FAFC" />
        {itemId === 'wing-shoes' && (
          <path d="M13 22l-6-4 3 6z" fill="#FFFBEB" stroke="#FFD23F" strokeWidth="1.2" />
        )}
      </svg>
    );
  }

  // Accessory
  if (category === 'accessory') {
    if (itemId === 'star-shades') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="7" y="18" width="14" height="10" rx="3" fill="#0F172A" stroke="#FFD23F" strokeWidth="2" />
          <rect x="27" y="18" width="14" height="10" rx="3" fill="#0F172A" stroke="#FFD23F" strokeWidth="2" />
          <path d="M21 21h6" stroke="#FFD23F" strokeWidth="2.5" />
        </svg>
      );
    }
    if (itemId === 'visor-goggles') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="7" y="17" width="34" height="13" rx="6.5" fill="#0EA5E9" stroke={accentHex} strokeWidth="2.5" />
          <path d="M12 22h18" stroke="#E0F2FE" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <circle cx="15" cy="24" r="7.5" fill="#E0F2FE" fillOpacity="0.65" stroke={accentHex} strokeWidth="2.6" />
        <circle cx="33" cy="24" r="7.5" fill="#E0F2FE" fillOpacity="0.65" stroke={accentHex} strokeWidth="2.6" />
        <path d="M22.5 24h3" stroke={accentHex} strokeWidth="2.6" />
      </svg>
    );
  }

  // Back
  if (category === 'back') {
    if (itemId === 'angel-wings') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M22 25C15 12 6 12 7 21c1 6 8 9 15 6z" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="2" />
          <path d="M26 25c7-13 16-13 15-4-1 6-8 9-15 6z" fill="#FFFFFF" stroke="#BAE6FD" strokeWidth="2" />
        </svg>
      );
    }
    if (itemId === 'windup-key') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <circle cx="17" cy="18" r="6" fill="none" stroke="#F59E0B" strokeWidth="4" />
          <circle cx="31" cy="18" r="6" fill="none" stroke="#F59E0B" strokeWidth="4" />
          <path d="M24 20v17" stroke="#F59E0B" strokeWidth="4.5" strokeLinecap="round" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <rect x="13" y="13" width="22" height="24" rx="7" fill={accentHex} stroke="#FFFFFF" strokeWidth="2" />
        <rect x="16" y="23" width="16" height="9" rx="3" fill="#FFF8EA" />
      </svg>
    );
  }

  // Hand
  if (category === 'hand') {
    if (itemId === 'party-flag') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M16 10v28" stroke="#EAB308" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M17 11l19 6-19 7z" fill={accentHex} stroke="#FFFFFF" strokeWidth="1.5" />
        </svg>
      );
    }
    if (itemId === 'star-wand') {
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M12 36L27 21" stroke="#F59E0B" strokeWidth="3.5" strokeLinecap="round" />
          <path
            d="M31 10l2.6 5.2 5.7.8-4.1 4 1 5.6-5.2-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z"
            fill="#FFD21F"
            stroke="#B45309"
            strokeWidth="1.3"
          />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <path d="M24 24v15" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="24" cy="17" r="9" fill={accentHex} stroke="#FFFFFF" strokeWidth="2" />
        <path d="M19 17a5 5 0 0 1 10 0" stroke="#FFF8EA" strokeWidth="2.5" fill="none" />
      </svg>
    );
  }

  // Special
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <ellipse
        cx="24"
        cy="20"
        rx="14"
        ry="5.5"
        fill="none"
        stroke={itemId === 'champion-aura' ? '#FF2E54' : '#FFD21F'}
        strokeWidth="4"
      />
      <circle cx="12" cy="30" r="3" fill="#FFD21F" />
      <circle cx="36" cy="30" r="3" fill="#38BDF8" />
    </svg>
  );
}
