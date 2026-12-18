export type ItemRarity = 'common' | 'rare' | 'party';
export type ItemCategory = 'dice' | 'coins' | 'movement' | 'disrupt' | 'special';

export interface GameItemDefinition {
  id: string;
  name: string;
  category: ItemCategory;
  categoryLabel: string;
  price: number;
  rarity: ItemRarity;
  rarityLabel: string;
  effectSummary: string;
  usageConditionText: string;
  timing: 'before-roll';
  maxPerTurn: number;
  status: 'active' | 'upcoming';
}

export interface ItemUseCheckContext {
  usedItemThisTurn: boolean;
  hasDoubleDice: boolean;
  hasTurboTenDice: boolean;
  hasLuckyClover: boolean;
  hasStarDiscount: boolean;
  opponentCount: number;
  /** 糖果盾牌已在身上（跨回合）。 */
  hasShield?: boolean;
  /** 精準骰已指定本回合步數。 */
  hasPrecisionDice?: boolean;
  /** 雙倍金幣符已在本回合生效。 */
  hasDoubleCoinTile?: boolean;
  /** 目前所在格已有香蕉皮陷阱（不分主人）。 */
  currentTileHasTrap?: boolean;
}

export const ITEM_CATEGORY_META: Record<ItemCategory, { label: string; color: string }> = {
  dice: { label: '骰子強化', color: '#1689FF' },
  coins: { label: '金幣運氣', color: '#F59F00' },
  movement: { label: '移動推進', color: '#0AC470' },
  disrupt: { label: '干擾策略', color: '#FF6A1A' },
  special: { label: '星願特權', color: '#7C3AED' },
};

export const ACTIVE_ITEMS: GameItemDefinition[] = [
  {
    id: 'dice-plus',
    name: '加三魔骰',
    category: 'dice',
    categoryLabel: '骰子強化',
    price: 6,
    rarity: 'common',
    rarityLabel: '常見',
    timing: 'before-roll',
    maxPerTurn: 1,
    usageConditionText: '擲骰前可使用（每回合限用 1 件道具）',
    effectSummary: '本回合擲骰總點數額外 +3 步，精準踩點或搶先過彎。',
    status: 'active',
  },
  {
    id: 'double-dice',
    name: '雙倍加速骰',
    category: 'dice',
    categoryLabel: '骰子強化',
    price: 8,
    rarity: 'rare',
    rarityLabel: '稀有',
    timing: 'before-roll',
    maxPerTurn: 1,
    usageConditionText: '擲骰前可使用（不可與高點骰同時生效）',
    effectSummary: '本回合改擲兩顆 1～10 骰子，點數相加大幅衝刺！',
    status: 'active',
  },
  {
    id: 'turbo-ten-dice',
    name: '黃金高點骰',
    category: 'dice',
    categoryLabel: '骰子強化',
    price: 11,
    rarity: 'party',
    rarityLabel: '派對',
    timing: 'before-roll',
    maxPerTurn: 1,
    usageConditionText: '擲骰前可使用（不可與雙倍骰同時生效）',
    effectSummary: '本回合改擲高點魔骰，擲出點數保證落在 6～10 之間！',
    status: 'active',
  },
  {
    id: 'golden-coin-bag',
    name: '閃亮金幣袋',
    category: 'coins',
    categoryLabel: '金幣運氣',
    price: 5,
    rarity: 'common',
    rarityLabel: '常見',
    timing: 'before-roll',
    maxPerTurn: 1,
    usageConditionText: '擲骰前立刻開啟領取金幣',
    effectSummary: '立刻打開袋子獲得 +8 枚金幣，快速湊齊買星資金！',
    status: 'active',
  },
  {
    id: 'lucky-clover',
    name: '幸運四葉草',
    category: 'coins',
    categoryLabel: '金幣運氣',
    price: 9,
    rarity: 'rare',
    rarityLabel: '稀有',
    timing: 'before-roll',
    maxPerTurn: 1,
    usageConditionText: '擲骰前可使用（尚未持有四葉草守護時）',
    effectSummary: '本回合抵銷負面格扣錢，若踩到正面金幣格額外 +5 金幣！',
    status: 'active',
  },
  {
    id: 'dash-boots',
    name: '彈跳衝刺靴',
    category: 'movement',
    categoryLabel: '移動推進',
    price: 7,
    rarity: 'common',
    rarityLabel: '常見',
    timing: 'before-roll',
    maxPerTurn: 1,
    usageConditionText: '擲骰前可使用，兼顧步數與金幣紅利',
    effectSummary: '本回合擲骰結果額外 +5 步，並立刻獲得 +2 枚跑酷金幣！',
    status: 'active',
  },
  {
    id: 'warp-feather',
    name: '星光傳送羽',
    category: 'movement',
    categoryLabel: '移動推進',
    price: 12,
    rarity: 'party',
    rarityLabel: '派對',
    timing: 'before-roll',
    maxPerTurn: 1,
    usageConditionText: '擲骰前可使用，立刻飛往星星商店附近再擲骰',
    effectSummary: '直接飛往距離目前星星商店最近的安全路線格附近！',
    status: 'active',
  },
  {
    id: 'coin-magnet',
    name: '糖果吸金磁鐵',
    category: 'disrupt',
    categoryLabel: '干擾策略',
    price: 10,
    rarity: 'rare',
    rarityLabel: '稀有',
    timing: 'before-roll',
    maxPerTurn: 1,
    usageConditionText: '擲骰前可使用，向金幣最多的對手吸取金幣',
    effectSummary: '向金幣最多的對手吸取最多 5 枚金幣歸己所有（單人則獲 +6 金幣）！',
    status: 'active',
  },
  {
    id: 'position-swap',
    name: '位置交換鏡',
    category: 'disrupt',
    categoryLabel: '干擾策略',
    price: 13,
    rarity: 'party',
    rarityLabel: '派對',
    timing: 'before-roll',
    maxPerTurn: 1,
    usageConditionText: '擲骰前可使用，選擇一位對手交換棋盤位置',
    effectSummary: '與指定對手互換棋盤位置！把領先者換到你身後，自己站上他的好位置再擲骰。',
    status: 'active',
  },
  {
    id: 'star-discount-ticket',
    name: '星願折價券',
    category: 'special',
    categoryLabel: '星願特權',
    price: 14,
    rarity: 'party',
    rarityLabel: '派對',
    timing: 'before-roll',
    maxPerTurn: 1,
    usageConditionText: '擲骰前可使用（本回合購買星星即享半價）',
    effectSummary: '本回合經過或抵達星星商店時，只需半價（10 金幣）即可買下星星！',
    status: 'active',
  },
  {
    id: 'banana-peel',
    name: '香蕉皮陷阱',
    category: 'disrupt',
    categoryLabel: '干擾策略',
    price: 6,
    rarity: 'common',
    rarityLabel: '常見',
    timing: 'before-roll',
    maxPerTurn: 1,
    usageConditionText: '擲骰前放在自己腳下（該格尚無陷阱、且有對手時）',
    effectSummary: '在目前格子放香蕉皮！下一個經過該格的對手滑倒，掉 5 枚金幣給你（自己經過沒事）。',
    status: 'active',
  },
  {
    id: 'double-coin-charm',
    name: '雙倍金幣符',
    category: 'coins',
    categoryLabel: '金幣運氣',
    price: 6,
    rarity: 'common',
    rarityLabel: '常見',
    timing: 'before-roll',
    maxPerTurn: 1,
    usageConditionText: '擲骰前可使用（本回合尚未啟動時）',
    effectSummary: '本回合若停在金幣格，領到的金幣直接雙倍！賭一把落點。',
    status: 'active',
  },
  {
    id: 'candy-shield',
    name: '糖果盾牌',
    category: 'coins',
    categoryLabel: '金幣運氣',
    price: 8,
    rarity: 'rare',
    rarityLabel: '稀有',
    timing: 'before-roll',
    maxPerTurn: 1,
    usageConditionText: '擲骰前裝備（尚未持有盾牌時；跨回合保留）',
    effectSummary: '裝備後保留到觸發為止：抵銷一次被吸金、黑市偷金幣、香蕉皮或負面格的扣錢。',
    status: 'active',
  },
  {
    id: 'precision-dice',
    name: '精準骰',
    category: 'dice',
    categoryLabel: '骰子強化',
    price: 9,
    rarity: 'rare',
    rarityLabel: '稀有',
    timing: 'before-roll',
    maxPerTurn: 1,
    usageConditionText: '擲骰前自己選 1～5 步（不可與其他骰子模式同時生效）',
    effectSummary: '不靠運氣！自己指定本回合走 1～5 步，精準停在星店或好格子上。',
    status: 'active',
  },
  {
    id: 'coin-rain',
    name: '金幣雨紅包',
    category: 'coins',
    categoryLabel: '金幣運氣',
    price: 11,
    rarity: 'party',
    rarityLabel: '派對',
    timing: 'before-roll',
    maxPerTurn: 1,
    usageConditionText: '擲骰前立刻灑紅包（對手也會分到一點）',
    effectSummary: '天降紅包雨：自己立刻 +12 金幣，每位對手也 +4 金幣——自己拿最多，但小心幫對手湊齊買星錢！',
    status: 'active',
  },
];

export class ItemSystem {
  static getAllItems(): GameItemDefinition[] {
    return ACTIVE_ITEMS;
  }

  static getShopInventory(): GameItemDefinition[] {
    return ACTIVE_ITEMS;
  }

  static getById(itemId: string): GameItemDefinition | undefined {
    return ACTIVE_ITEMS.find((item) => item.id === itemId);
  }

  static canUseItem(
    itemId: string,
    ctx: ItemUseCheckContext,
  ): { allowed: boolean; reason?: string } {
    const def = ItemSystem.getById(itemId);
    if (!def) return { allowed: false, reason: '找不到此道具資料' };

    if (ctx.usedItemThisTurn) {
      return { allowed: false, reason: '本回合已使用過 1 件道具，請擲骰前進！' };
    }
    if (itemId === 'double-dice' && (ctx.hasDoubleDice || ctx.hasTurboTenDice || ctx.hasPrecisionDice)) {
      return { allowed: false, reason: '本回合已有其他骰子模式強化生效中' };
    }
    if (itemId === 'turbo-ten-dice' && (ctx.hasDoubleDice || ctx.hasTurboTenDice || ctx.hasPrecisionDice)) {
      return { allowed: false, reason: '本回合已有其他骰子模式強化生效中' };
    }
    if (itemId === 'precision-dice' && (ctx.hasDoubleDice || ctx.hasTurboTenDice || ctx.hasPrecisionDice)) {
      return { allowed: false, reason: '本回合已有其他骰子模式強化生效中' };
    }
    if (itemId === 'candy-shield' && ctx.hasShield) {
      return { allowed: false, reason: '糖果盾牌已在身上，先等它擋下一次再裝新的' };
    }
    if (itemId === 'double-coin-charm' && ctx.hasDoubleCoinTile) {
      return { allowed: false, reason: '雙倍金幣符已在本回合生效中' };
    }
    if (itemId === 'banana-peel' && ctx.opponentCount < 1) {
      return { allowed: false, reason: '沒有對手會踩到陷阱' };
    }
    if (itemId === 'banana-peel' && ctx.currentTileHasTrap) {
      return { allowed: false, reason: '這一格已經有香蕉皮了，換一格再放' };
    }
    if (itemId === 'lucky-clover' && ctx.hasLuckyClover) {
      return { allowed: false, reason: '幸運四葉草守護已在生效中' };
    }
    if (itemId === 'position-swap' && ctx.opponentCount < 1) {
      return { allowed: false, reason: '沒有對手可以交換位置' };
    }
    if (itemId === 'star-discount-ticket' && ctx.hasStarDiscount) {
      return { allowed: false, reason: '星願折價券已在本回合生效中' };
    }
    return { allowed: true };
  }

  /**
   * Generate a fair, balanced rotating shop assortment (4 distinct items):
   * - 1 affordable Common item (<= 7 coins)
   * - 2 Rare / mid-tier items
   * - 1 Party / high-impact item
   */
  static rollShopStock(count = 4, roundSeed?: number): string[] {
    const commons = ACTIVE_ITEMS.filter((i) => i.rarity === 'common');
    const rares = ACTIVE_ITEMS.filter((i) => i.rarity === 'rare');
    const parties = ACTIVE_ITEMS.filter((i) => i.rarity === 'party');

    const pickFrom = (arr: GameItemDefinition[], offset: number): GameItemDefinition => {
      const idx =
        roundSeed !== undefined
          ? Math.abs(roundSeed + offset) % arr.length
          : Math.floor(Math.random() * arr.length);
      return arr[idx];
    };

    const chosen = new Set<string>();
    chosen.add(pickFrom(commons, 0).id);
    chosen.add(pickFrom(rares, 1).id);
    chosen.add(pickFrom(parties, 2).id);

    const remainingPool = ACTIVE_ITEMS.filter((i) => !chosen.has(i.id));
    while (chosen.size < Math.min(count, ACTIVE_ITEMS.length) && remainingPool.length > 0) {
      const pickIdx =
        roundSeed !== undefined
          ? Math.abs(roundSeed * 3 + chosen.size) % remainingPool.length
          : Math.floor(Math.random() * remainingPool.length);
      const [picked] = remainingPool.splice(pickIdx, 1);
      chosen.add(picked.id);
    }

    return Array.from(chosen);
  }

  static pickRandomItem(): GameItemDefinition {
    const idx = Math.floor(Math.random() * ACTIVE_ITEMS.length);
    return ACTIVE_ITEMS[idx];
  }

  static getPlannedItems(): GameItemDefinition[] {
    return ACTIVE_ITEMS;
  }
}
