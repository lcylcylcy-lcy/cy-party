import type {
  AiDifficulty,
  CharacterPreset,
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

export const CHARACTER_PRESETS: CharacterPreset[] = [
  {
    id: 'coco-party',
    name: '可可星',
    tagline: '派對慶典隊長',
    defaultColorId: 'coral',
    defaultCosmetics: {
      hatId: 'party-cone',
      outfitId: 'vest-jacket',
      pantsId: 'party-shorts',
      shoesId: 'sport-sneakers',
      accessoryId: null,
      backId: null,
      handId: 'party-flag',
      specialId: null,
    },
  },
  {
    id: 'pipi-berry',
    name: '皮皮莓',
    tagline: '糖果探險家',
    defaultColorId: 'sky',
    defaultCosmetics: {
      hatId: 'candy-beret',
      outfitId: 'neck-scarf',
      pantsId: 'striped-pants',
      shoesId: 'star-boots',
      accessoryId: null,
      backId: 'mini-backpack',
      handId: null,
      specialId: null,
    },
  },
  {
    id: 'kiki-royal',
    name: '琪琪皇',
    tagline: '星光小王子',
    defaultColorId: 'sunny',
    defaultCosmetics: {
      hatId: 'crown',
      outfitId: 'star-cape',
      pantsId: 'royal-trousers',
      shoesId: 'wing-shoes',
      accessoryId: null,
      backId: null,
      handId: 'star-wand',
      specialId: 'floating-halo',
    },
  },
  {
    id: 'momo-bunny',
    name: '桃桃兔',
    tagline: '甜蜜跳跳兔',
    defaultColorId: 'mint',
    defaultCosmetics: {
      hatId: 'bunny-ears',
      outfitId: 'bow-tie',
      pantsId: 'party-shorts',
      shoesId: 'sport-sneakers',
      accessoryId: null,
      backId: 'angel-wings',
      handId: 'candy-lollipop',
      specialId: null,
    },
  },
  {
    id: 'leo-dash',
    name: '雷歐風',
    tagline: '閃電衝刺手',
    defaultColorId: 'tangerine',
    defaultCosmetics: {
      hatId: null,
      outfitId: 'vest-jacket',
      pantsId: 'party-shorts',
      shoesId: 'wing-shoes',
      accessoryId: 'visor-goggles',
      backId: 'windup-key',
      handId: null,
      specialId: 'orbit-stars',
    },
  },
  {
    id: 'luna-glow',
    name: '露娜夢',
    tagline: '星空魔術師',
    defaultColorId: 'lavender',
    defaultCosmetics: {
      hatId: 'candy-beret',
      outfitId: 'star-cape',
      pantsId: 'royal-trousers',
      shoesId: 'star-boots',
      accessoryId: 'round-glasses',
      backId: null,
      handId: 'star-wand',
      specialId: 'floating-halo',
    },
  },
];

export function getCharacterPreset(characterId?: string | null): CharacterPreset {
  return CHARACTER_PRESETS.find((c) => c.id === characterId) ?? CHARACTER_PRESETS[0];
}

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
    createPlayerSlot(0, '玩家 1', PLAYER_COLORS[0], 'human', 'normal', CHARACTER_PRESETS[0].id),
    createPlayerSlot(1, '玩家 2', PLAYER_COLORS[1], 'ai', 'normal', CHARACTER_PRESETS[1].id),
  ];
}

export function createPlayerSlot(
  slotIndex: number,
  name: string,
  color: PlayerColorOption,
  controlType: PlayerControlType = 'human',
  aiDifficulty: AiDifficulty = 'normal',
  characterId?: string,
): PlayerConfig {
  const preset = characterId
    ? getCharacterPreset(characterId)
    : CHARACTER_PRESETS[slotIndex % CHARACTER_PRESETS.length];
  return {
    id: `player-${slotIndex + 1}-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`,
    slotIndex,
    name,
    characterId: preset.id,
    colorId: color.id,
    colorHex: color.hex,
    controlType,
    aiDifficulty,
    cosmeticIds: {
      ...preset.defaultCosmetics,
      outfitColorId: color.id,
    },
  };
}

export function normalizePlayerConfig(p: Partial<PlayerConfig>, idx: number): PlayerConfig {
  const defaultPreset = CHARACTER_PRESETS[idx % CHARACTER_PRESETS.length];
  const preset = p.characterId ? getCharacterPreset(p.characterId) : defaultPreset;
  const color = getColorOption(p.colorId ?? PLAYER_COLORS[idx % PLAYER_COLORS.length].id);
  const rawCosmetics = (p.cosmeticIds ?? {}) as Partial<PlayerCosmetics>;
  return {
    id: p.id ?? `player-${idx + 1}`,
    slotIndex: idx,
    name: p.name?.trim() ? p.name.trim() : `玩家 ${idx + 1}`,
    characterId: preset.id,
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
            : preset.defaultCosmetics.hatId ?? null,
      outfitId:
        rawCosmetics.outfitId === 'naidan-suit'
          ? null
          : rawCosmetics.outfitId !== undefined
            ? rawCosmetics.outfitId
            : preset.defaultCosmetics.outfitId ?? null,
      pantsId:
        rawCosmetics.pantsId !== undefined
          ? rawCosmetics.pantsId
          : preset.defaultCosmetics.pantsId ?? null,
      shoesId:
        rawCosmetics.shoesId !== undefined
          ? rawCosmetics.shoesId
          : preset.defaultCosmetics.shoesId ?? null,
      accessoryId:
        rawCosmetics.accessoryId !== undefined
          ? rawCosmetics.accessoryId
          : preset.defaultCosmetics.accessoryId ?? null,
      backId:
        rawCosmetics.backId !== undefined
          ? rawCosmetics.backId
          : preset.defaultCosmetics.backId ?? null,
      handId:
        rawCosmetics.handId !== undefined
          ? rawCosmetics.handId
          : preset.defaultCosmetics.handId ?? null,
      specialId:
        rawCosmetics.specialId !== undefined
          ? rawCosmetics.specialId
          : preset.defaultCosmetics.specialId ?? null,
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

export function pickNextUnusedCharacter(existingPlayers: PlayerConfig[]): CharacterPreset {
  const usedIds = new Set(existingPlayers.map((p) => p.characterId));
  return (
    CHARACTER_PRESETS.find((c) => !usedIds.has(c.id)) ??
    CHARACTER_PRESETS[existingPlayers.length % CHARACTER_PRESETS.length]
  );
}
