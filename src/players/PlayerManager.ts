import type {
  AiDifficulty,
  PlayerColorOption,
  PlayerConfig,
  PlayerControlType,
  PlayerCosmetics,
} from './types';

export const PLAYER_COLORS: PlayerColorOption[] = [
  {
    id: 'coral',
    name: '派對紅',
    hex: '#FF2E54',
    softBg: '#FFE8ED',
    ringHex: '#FF6B86',
  },
  {
    id: 'sky',
    name: '閃耀藍',
    hex: '#1689FF',
    softBg: '#E6F2FF',
    ringHex: '#59ADFF',
  },
  {
    id: 'sunny',
    name: '皇冠黃',
    hex: '#FFB800',
    softBg: '#FFF6D6',
    ringHex: '#FFD54F',
  },
  {
    id: 'mint',
    name: '翡翠綠',
    hex: '#0AC470',
    softBg: '#E2FAEE',
    ringHex: '#4DE59E',
  },
  {
    id: 'lavender',
    name: '魔幻紫',
    hex: '#7C3AED',
    softBg: '#F1E8FF',
    ringHex: '#A78BFA',
  },
  {
    id: 'tangerine',
    name: '活力橘',
    hex: '#FF6A1A',
    softBg: '#FFEDE3',
    ringHex: '#FF985C',
  },
];

/**
 * Neutral starting outfit for brand-new players (appearance is name +
 * color + wardrobe cosmetics only). Existing saves keep their cosmetics.
 */
export const DEFAULT_COSMETICS: Omit<PlayerCosmetics, 'outfitColorId'> = {
  hatId: null,
  outfitId: 'vest-jacket',
  pantsId: 'party-shorts',
  shoesId: 'sport-sneakers',
  accessoryId: null,
  backId: null,
  handId: null,
  specialId: null,
};

export const MIN_PLAYERS = 1;
export const MAX_PLAYERS = 4;

export function createEmptyCosmetics(outfitColorId: string | null = 'coral'): PlayerCosmetics {
  return {
    hatId: null,
    outfitId: null,
    pantsId: null,
    shoesId: null,
    accessoryId: null,
    backId: null,
    handId: null,
    specialId: null,
    outfitColorId,
  };
}

export function getColorOption(colorId: string): PlayerColorOption {
  return PLAYER_COLORS.find((c) => c.id === colorId) ?? PLAYER_COLORS[0];
}

export function createDefaultPlayers(): PlayerConfig[] {
  return [
    createPlayerSlot(0, '玩家 1', PLAYER_COLORS[0], 'human', 'normal'),
    createPlayerSlot(1, '玩家 2', PLAYER_COLORS[1], 'ai', 'normal'),
  ];
}

export function createPlayerSlot(
  slotIndex: number,
  name: string,
  color: PlayerColorOption,
  controlType: PlayerControlType = 'human',
  aiDifficulty: AiDifficulty = 'normal',
): PlayerConfig {
  return {
    id: `player-${slotIndex + 1}-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`,
    slotIndex,
    name,
    colorId: color.id,
    colorHex: color.hex,
    controlType,
    aiDifficulty,
    cosmeticIds: {
      ...DEFAULT_COSMETICS,
      outfitColorId: color.id,
    },
  };
}

export function normalizePlayerConfig(p: Partial<PlayerConfig>, idx: number): PlayerConfig {
  // Legacy saves may carry a characterId from the removed preset system;
  // it is ignored and their saved cosmetics below are preserved as-is.
  const color = getColorOption(p.colorId ?? PLAYER_COLORS[idx % PLAYER_COLORS.length].id);
  const rawCosmetics = (p.cosmeticIds ?? {}) as Partial<PlayerCosmetics>;
  return {
    id: p.id ?? `player-${idx + 1}`,
    slotIndex: idx,
    name: p.name?.trim() ? p.name.trim() : `玩家 ${idx + 1}`,
    colorId: color.id,
    colorHex: color.hex,
    controlType: p.controlType === 'ai' ? 'ai' : 'human',
    aiDifficulty:
      p.aiDifficulty === 'easy' || p.aiDifficulty === 'hard' ? p.aiDifficulty : 'normal',
    cosmeticIds: {
      // Legacy: 奶蛋 moved from a full-body outfit ('naidan-suit') to a
      // head hood ('naidan-hood'); migrate old saves, keep their clothes.
      hatId:
        rawCosmetics.outfitId === 'naidan-suit'
          ? 'naidan-hood'
          : rawCosmetics.hatId !== undefined
            ? rawCosmetics.hatId
            : DEFAULT_COSMETICS.hatId ?? null,
      outfitId:
        rawCosmetics.outfitId === 'naidan-suit'
          ? null
          : rawCosmetics.outfitId !== undefined
            ? rawCosmetics.outfitId
            : DEFAULT_COSMETICS.outfitId ?? null,
      pantsId:
        rawCosmetics.pantsId !== undefined
          ? rawCosmetics.pantsId
          : DEFAULT_COSMETICS.pantsId ?? null,
      shoesId:
        rawCosmetics.shoesId !== undefined
          ? rawCosmetics.shoesId
          : DEFAULT_COSMETICS.shoesId ?? null,
      accessoryId:
        rawCosmetics.accessoryId !== undefined
          ? rawCosmetics.accessoryId
          : DEFAULT_COSMETICS.accessoryId ?? null,
      backId:
        rawCosmetics.backId !== undefined
          ? rawCosmetics.backId
          : DEFAULT_COSMETICS.backId ?? null,
      handId:
        rawCosmetics.handId !== undefined
          ? rawCosmetics.handId
          : DEFAULT_COSMETICS.handId ?? null,
      specialId:
        rawCosmetics.specialId !== undefined
          ? rawCosmetics.specialId
          : DEFAULT_COSMETICS.specialId ?? null,
      outfitColorId: rawCosmetics.outfitColorId ?? color.id,
    },
  };
}

export function pickNextUnusedColor(existingPlayers: PlayerConfig[]): PlayerColorOption {
  const usedIds = new Set(existingPlayers.map((p) => p.colorId));
  return (
    PLAYER_COLORS.find((c) => !usedIds.has(c.id)) ??
    PLAYER_COLORS[existingPlayers.length % PLAYER_COLORS.length]
  );
}

