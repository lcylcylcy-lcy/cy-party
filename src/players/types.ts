export type PlayerControlType = 'human' | 'ai';
export type AiDifficulty = 'easy' | 'normal' | 'hard';

export interface PlayerColorOption {
  id: string;
  name: string;
  hex: string;
  softBg: string;
  ringHex: string;
}

export interface PlayerCosmetics {
  hatId: string | null;
  outfitId: string | null;
  pantsId: string | null;
  shoesId: string | null;
  accessoryId: string | null;
  backId: string | null;
  handId: string | null;
  specialId: string | null;
  outfitColorId: string | null;
}

export interface CharacterPreset {
  id: string;
  name: string;
  tagline: string;
  defaultColorId: string;
  defaultCosmetics: Omit<PlayerCosmetics, 'outfitColorId'>;
}

export interface PlayerConfig {
  id: string;
  slotIndex: number;
  name: string;
  characterId: string;
  colorId: string;
  colorHex: string;
  controlType: PlayerControlType;
  aiDifficulty: AiDifficulty;
  cosmeticIds: PlayerCosmetics;
}
