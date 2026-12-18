import type { PlayerCosmetics } from '../../players/types';

export type CosmeticCategory =
  | 'hat'
  | 'outfit'
  | 'pants'
  | 'shoes'
  | 'accessory'
  | 'back'
  | 'hand'
  | 'special';

export type CosmeticRarity = 'common' | 'rare' | 'epic';

export interface CosmeticOption {
  id: string;
  label: string;
  category: CosmeticCategory;
  rarity: CosmeticRarity;
  unlocked: boolean;
  unlockHint?: string;
}

export interface CosmeticCategoryMeta {
  id: CosmeticCategory;
  label: string;
  slotKey: keyof Omit<PlayerCosmetics, 'outfitColorId'>;
}

export const COSMETIC_CATEGORIES: CosmeticCategoryMeta[] = [
  { id: 'hat', label: '頭飾', slotKey: 'hatId' },
  { id: 'outfit', label: '上衣', slotKey: 'outfitId' },
  { id: 'pants', label: '褲子', slotKey: 'pantsId' },
  { id: 'shoes', label: '鞋子', slotKey: 'shoesId' },
  { id: 'accessory', label: '眼鏡', slotKey: 'accessoryId' },
  { id: 'back', label: '背飾', slotKey: 'backId' },
  { id: 'hand', label: '手持物', slotKey: 'handId' },
  { id: 'special', label: '特殊配件', slotKey: 'specialId' },
];

export const RARITY_META: Record<
  CosmeticRarity,
  { label: string; badgeBg: string; badgeText: string }
> = {
  common: { label: '經典', badgeBg: '#E2E8F0', badgeText: '#334155' },
  rare: { label: '稀有', badgeBg: '#FEF08A', badgeText: '#854D0E' },
  epic: { label: '限定', badgeBg: '#FBCFE8', badgeText: '#9D174D' },
};

export const HAT_OPTIONS: CosmeticOption[] = [
  { id: 'none', label: '無頭飾', category: 'hat', rarity: 'common', unlocked: true },
  { id: 'party-cone', label: '派對尖帽', category: 'hat', rarity: 'common', unlocked: true },
  { id: 'crown', label: '黃金皇冠', category: 'hat', rarity: 'rare', unlocked: true },
  { id: 'candy-beret', label: '糖果貝雷帽', category: 'hat', rarity: 'common', unlocked: true },
  { id: 'bunny-ears', label: '萌萌兔耳', category: 'hat', rarity: 'epic', unlocked: true },
  { id: 'frog-cap', label: '呱呱青蛙帽', category: 'hat', rarity: 'common', unlocked: true },
  { id: 'cat-ear-headband', label: '貓耳髮箍', category: 'hat', rarity: 'rare', unlocked: true },
  { id: 'mushroom-cap', label: '蘑菇帽', category: 'hat', rarity: 'rare', unlocked: true },
  { id: 'oyster-baby-hood', label: '牡蠣寶寶頭套', category: 'hat', rarity: 'epic', unlocked: true },
  { id: 'naidan-hood', label: '奶蛋頭套', category: 'hat', rarity: 'epic', unlocked: true },
  { id: 'beyblade-hood', label: '藍色陀螺頭套', category: 'hat', rarity: 'epic', unlocked: true },
  { id: 'dumpling-hood', label: '金餃子頭套', category: 'hat', rarity: 'epic', unlocked: true },
  {
    id: 'wizard-hat',
    label: '星辰巫師帽',
    category: 'hat',
    rarity: 'epic',
    unlocked: false,
    unlockHint: '達成 3 顆星星勝利解鎖',
  },
];

export const OUTFIT_OPTIONS: CosmeticOption[] = [
  { id: 'none', label: '純白原版', category: 'outfit', rarity: 'common', unlocked: true },
  { id: 'vest-jacket', label: '派對背心', category: 'outfit', rarity: 'common', unlocked: true },
  { id: 'neck-scarf', label: '元氣領巾', category: 'outfit', rarity: 'common', unlocked: true },
  { id: 'star-cape', label: '星星披風', category: 'outfit', rarity: 'rare', unlocked: true },
  { id: 'bow-tie', label: '紳士領結', category: 'outfit', rarity: 'common', unlocked: true },
  { id: 'sailor-collar', label: '水手領上衣', category: 'outfit', rarity: 'common', unlocked: true },
  { id: 'candy-hoodie', label: '糖果連帽衫', category: 'outfit', rarity: 'rare', unlocked: true },
  { id: 'rainbow-sweater', label: '彩虹毛衣', category: 'outfit', rarity: 'epic', unlocked: true },
  { id: 'shark-suit', label: '鯊魚裝（整套）', category: 'outfit', rarity: 'epic', unlocked: true },
  { id: 'caterpillar-suit', label: '毛毛蟲裝（整套）', category: 'outfit', rarity: 'epic', unlocked: true },
  { id: 'rainbow-horn-suit', label: '彩虹角少女裝（整套）', category: 'outfit', rarity: 'epic', unlocked: true },
  { id: 'moon-warrior-suit', label: '月亮戰士裝（整套）', category: 'outfit', rarity: 'epic', unlocked: true },
  { id: 'black-cat-suit', label: '黑貓少女裝（整套）', category: 'outfit', rarity: 'epic', unlocked: true },
  { id: 'guava-suit', label: '芭樂裝（整套）', category: 'outfit', rarity: 'epic', unlocked: true },
  { id: 'wizard-robe-suit', label: '藍袍巫師裝（整套）', category: 'outfit', rarity: 'epic', unlocked: true },
  { id: 'zombie-suit', label: '殭屍裝（整套）', category: 'outfit', rarity: 'epic', unlocked: true },
  { id: 'lichung-boy-shirt', label: '壢中男生制服', category: 'outfit', rarity: 'epic', unlocked: true },
  { id: 'lichung-girl-shirt', label: '壢中女生制服', category: 'outfit', rarity: 'epic', unlocked: true },
  { id: 'lichung-polo', label: '壢中運動 Polo', category: 'outfit', rarity: 'epic', unlocked: true },
  { id: 'lichung-track-jacket', label: '壢中運動外套', category: 'outfit', rarity: 'epic', unlocked: true },
  { id: 'lichung-long-sleeve', label: '壢中長袖運動上衣', category: 'outfit', rarity: 'epic', unlocked: true },
  {
    id: 'royal-tunic',
    label: '慶典禮服',
    category: 'outfit',
    rarity: 'epic',
    unlocked: false,
    unlockHint: '收集 100 枚金幣解鎖',
  },
];

export const PANTS_OPTIONS: CosmeticOption[] = [
  { id: 'none', label: '純白下身', category: 'pants', rarity: 'common', unlocked: true },
  { id: 'party-shorts', label: '活力短褲', category: 'pants', rarity: 'common', unlocked: true },
  { id: 'striped-pants', label: '雙色條紋褲', category: 'pants', rarity: 'rare', unlocked: true },
  { id: 'royal-trousers', label: '黃金鑲邊褲', category: 'pants', rarity: 'rare', unlocked: true },
  { id: 'bubble-shorts', label: '泡泡糖短褲', category: 'pants', rarity: 'common', unlocked: true },
  { id: 'mint-cargo', label: '薄荷工裝褲', category: 'pants', rarity: 'common', unlocked: true },
  { id: 'star-pajama', label: '星星睡褲', category: 'pants', rarity: 'rare', unlocked: true },
  { id: 'lichung-trousers', label: '壢中制服長褲', category: 'pants', rarity: 'epic', unlocked: true },
  { id: 'lichung-skirt', label: '壢中百褶裙', category: 'pants', rarity: 'epic', unlocked: true },
  { id: 'lichung-shorts', label: '壢中運動短褲', category: 'pants', rarity: 'epic', unlocked: true },
  { id: 'lichung-track-pants', label: '壢中運動長褲', category: 'pants', rarity: 'epic', unlocked: true },
];

export const SHOES_OPTIONS: CosmeticOption[] = [
  { id: 'none', label: '純白球鞋', category: 'shoes', rarity: 'common', unlocked: true },
  { id: 'sport-sneakers', label: '彩色運動鞋', category: 'shoes', rarity: 'common', unlocked: true },
  { id: 'star-boots', label: '黃金星星靴', category: 'shoes', rarity: 'rare', unlocked: true },
  { id: 'wing-shoes', label: '飛翼跑鞋', category: 'shoes', rarity: 'epic', unlocked: true },
  { id: 'strawberry-shoes', label: '草莓鞋', category: 'shoes', rarity: 'common', unlocked: true },
  { id: 'rocket-boots', label: '火箭靴', category: 'shoes', rarity: 'rare', unlocked: true },
  { id: 'cloud-slippers', label: '雲朵拖鞋', category: 'shoes', rarity: 'epic', unlocked: true },
];

export const ACCESSORY_OPTIONS: CosmeticOption[] = [
  { id: 'none', label: '無眼鏡', category: 'accessory', rarity: 'common', unlocked: true },
  { id: 'star-shades', label: '派對墨鏡', category: 'accessory', rarity: 'rare', unlocked: true },
  { id: 'round-glasses', label: '學院圓框', category: 'accessory', rarity: 'common', unlocked: true },
  { id: 'visor-goggles', label: '星際護目鏡', category: 'accessory', rarity: 'epic', unlocked: true },
  { id: 'heart-shades', label: '愛心墨鏡', category: 'accessory', rarity: 'rare', unlocked: true },
  { id: 'star-glasses', label: '星星眼鏡', category: 'accessory', rarity: 'epic', unlocked: true },
  { id: 'cat-eye-glasses', label: '貓眼眼鏡', category: 'accessory', rarity: 'common', unlocked: true },
];

export const BACK_OPTIONS: CosmeticOption[] = [
  { id: 'none', label: '無背飾', category: 'back', rarity: 'common', unlocked: true },
  { id: 'mini-backpack', label: '糖果小書包', category: 'back', rarity: 'common', unlocked: true },
  { id: 'angel-wings', label: '小天使翅膀', category: 'back', rarity: 'epic', unlocked: true },
  { id: 'windup-key', label: '發條金鑰匙', category: 'back', rarity: 'rare', unlocked: true },
  { id: 'butterfly-wings', label: '蝴蝶翅膀', category: 'back', rarity: 'epic', unlocked: true },
  { id: 'rocket-jetpack', label: '火箭背包', category: 'back', rarity: 'rare', unlocked: true },
  { id: 'turtle-shell', label: '烏龜殼背包', category: 'back', rarity: 'common', unlocked: true },
];

export const HAND_OPTIONS: CosmeticOption[] = [
  { id: 'none', label: '空手', category: 'hand', rarity: 'common', unlocked: true },
  { id: 'party-flag', label: '慶典小旗幟', category: 'hand', rarity: 'common', unlocked: true },
  { id: 'star-wand', label: '星星魔法棒', category: 'hand', rarity: 'rare', unlocked: true },
  { id: 'candy-lollipop', label: '巨大棒棒糖', category: 'hand', rarity: 'epic', unlocked: true },
  { id: 'bubble-wand', label: '泡泡棒', category: 'hand', rarity: 'common', unlocked: true },
  { id: 'ice-cream', label: '雙球冰淇淋', category: 'hand', rarity: 'rare', unlocked: true },
  { id: 'toy-microphone', label: '玩具麥克風', category: 'hand', rarity: 'rare', unlocked: true },
];

export const SPECIAL_OPTIONS: CosmeticOption[] = [
  { id: 'none', label: '無特殊配件', category: 'special', rarity: 'common', unlocked: true },
  { id: 'floating-halo', label: '星光浮動環', category: 'special', rarity: 'epic', unlocked: true },
  { id: 'orbit-stars', label: '雙星環繞', category: 'special', rarity: 'rare', unlocked: true },
  { id: 'rainbow-orbit', label: '彩虹光環', category: 'special', rarity: 'epic', unlocked: true },
  { id: 'bubble-orbit', label: '泡泡環繞', category: 'special', rarity: 'rare', unlocked: true },
  { id: 'mini-planets', label: '小行星環繞', category: 'special', rarity: 'epic', unlocked: true },
  {
    id: 'champion-aura',
    label: '冠軍光芒環',
    category: 'special',
    rarity: 'epic',
    unlocked: false,
    unlockHint: '獲得 1 場派對冠軍解鎖',
  },
];

export const ALL_COSMETICS_BY_CATEGORY: Record<CosmeticCategory, CosmeticOption[]> = {
  hat: HAT_OPTIONS,
  outfit: OUTFIT_OPTIONS,
  pants: PANTS_OPTIONS,
  shoes: SHOES_OPTIONS,
  accessory: ACCESSORY_OPTIONS,
  back: BACK_OPTIONS,
  hand: HAND_OPTIONS,
  special: SPECIAL_OPTIONS,
};

export function pickRandomUnlockedCosmetics(
  currentColorId: string | null,
): PlayerCosmetics {
  const pickFrom = (list: CosmeticOption[]): string | null => {
    const unlocked = list.filter((o) => o.unlocked);
    const chosen = unlocked[Math.floor(Math.random() * unlocked.length)];
    return chosen && chosen.id !== 'none' ? chosen.id : null;
  };
  return {
    hatId: pickFrom(HAT_OPTIONS),
    outfitId: pickFrom(OUTFIT_OPTIONS),
    pantsId: pickFrom(PANTS_OPTIONS),
    shoesId: pickFrom(SHOES_OPTIONS),
    accessoryId: pickFrom(ACCESSORY_OPTIONS),
    backId: pickFrom(BACK_OPTIONS),
    handId: pickFrom(HAND_OPTIONS),
    specialId: pickFrom(SPECIAL_OPTIONS),
    outfitColorId: currentColorId ?? 'coral',
  };
}
