import { BoardSystem } from '../board/BoardSystem';
import type { BoardDefinition, BoardTileDefinition } from '../board/types';
import { ItemSystem, type GameItemDefinition } from '../items/ItemSystem';
import type { AiDifficulty } from './types';

import type { InteractiveEventChoice } from '../events/types/eventTypes';

export interface AiMatchContext {
  board: BoardDefinition;
  activeStarTileId: string;
  currentTileId: string;
  coins: number;
  stars: number;
  inventory: string[];
  difficulty: AiDifficulty;
  remainingSteps?: number;
  hasLuckyClover?: boolean;
  starDiscountActive?: boolean;
  usedItemThisTurn?: boolean;
  leaderStars?: number;
  richestOpponentCoins?: number;
  shopStockIds?: string[];
  blockedTileIds?: string[];
  opponentCoinsById?: Record<string, number>;
  /** Opponents with distance-to-star, for position-swap decisions. */
  opponents?: { id: string; stars: number; coins: number; distToStar: number }[];
}

export class AiController {
  private static getEffectiveStarPrice(ctx: AiMatchContext): number {
    return ctx.starDiscountActive ? Math.ceil(ctx.board.starPrice / 2) : ctx.board.starPrice;
  }

  static chooseItemBeforeRoll(ctx: AiMatchContext): string | null {
    if (ctx.inventory.length === 0 || ctx.usedItemThisTurn) return null;

    const distToStar = BoardSystem.getDistanceBetweenTiles(
      ctx.board,
      ctx.currentTileId,
      ctx.activeStarTileId,
    );
    const discountedPrice = Math.ceil(ctx.board.starPrice / 2);

    if (ctx.difficulty === 'easy') {
      return Math.random() < 0.38 ? ctx.inventory[0] : null;
    }

    if (ctx.difficulty === 'normal') {
      if (
        ctx.inventory.includes('star-discount-ticket') &&
        ctx.coins >= discountedPrice &&
        ctx.coins < ctx.board.starPrice &&
        distToStar <= 9
      ) {
        return 'star-discount-ticket';
      }
      if (ctx.inventory.includes('golden-coin-bag') && ctx.coins < ctx.board.starPrice) {
        return 'golden-coin-bag';
      }
      if (ctx.inventory.includes('coin-magnet') && (ctx.richestOpponentCoins ?? 0) >= 5 && ctx.coins < ctx.board.starPrice) {
        return 'coin-magnet';
      }
      if (
        ctx.inventory.includes('position-swap') &&
        (ctx.opponents ?? []).some(
          (o) => o.stars > ctx.stars && o.distToStar <= distToStar - 3,
        )
      ) {
        return 'position-swap';
      }
      if (ctx.inventory.includes('warp-feather') && distToStar > 9) {
        return 'warp-feather';
      }
      if (ctx.inventory.includes('turbo-ten-dice') && distToStar >= 6 && distToStar <= 11) {
        return 'turbo-ten-dice';
      }
      if (ctx.inventory.includes('double-dice') && distToStar >= 7) {
        return 'double-dice';
      }
      if (ctx.inventory.includes('dash-boots') && distToStar >= 6) {
        return 'dash-boots';
      }
      if (ctx.inventory.includes('dice-plus') && distToStar >= 4 && distToStar <= 12) {
        return 'dice-plus';
      }
      if (ctx.inventory.includes('lucky-clover') && Math.random() < 0.65) {
        return 'lucky-clover';
      }
      return null;
    }

    // Hard AI: tactical scoring across all 9 items
    if (
      ctx.inventory.includes('star-discount-ticket') &&
      distToStar <= 10 &&
      ctx.coins >= discountedPrice
    ) {
      return 'star-discount-ticket';
    }
    if (
      ctx.inventory.includes('golden-coin-bag') &&
      ctx.coins >= 12 &&
      ctx.coins < ctx.board.starPrice &&
      distToStar <= 10
    ) {
      return 'golden-coin-bag';
    }
    if (
      ctx.inventory.includes('coin-magnet') &&
      (ctx.richestOpponentCoins ?? 0) >= 5 &&
      (ctx.coins + 5 >= ctx.board.starPrice || ctx.coins < 10)
    ) {
      return 'coin-magnet';
    }
    if (
      ctx.inventory.includes('position-swap') &&
      (ctx.opponents ?? []).some(
        (o) =>
          (o.stars > ctx.stars && o.distToStar <= distToStar - 2) ||
          (distToStar >= 12 && o.distToStar <= 4),
      )
    ) {
      return 'position-swap';
    }
    if (ctx.inventory.includes('warp-feather') && distToStar > 8 && ctx.coins >= discountedPrice) {
      return 'warp-feather';
    }
    if (ctx.inventory.includes('turbo-ten-dice') && distToStar >= 6 && distToStar <= 10) {
      return 'turbo-ten-dice';
    }
    if (ctx.inventory.includes('double-dice') && distToStar >= 8) {
      return 'double-dice';
    }
    if (ctx.inventory.includes('dash-boots') && distToStar >= 6 && distToStar <= 14) {
      return 'dash-boots';
    }
    if (ctx.inventory.includes('dice-plus') && distToStar >= 5 && distToStar <= 13) {
      return 'dice-plus';
    }
    if (ctx.inventory.includes('lucky-clover')) {
      return 'lucky-clover';
    }
    if (ctx.inventory.includes('golden-coin-bag') && ctx.coins < 12) {
      return 'golden-coin-bag';
    }
    return null;
  }

  private static scoreTileLanding(tile: BoardTileDefinition, ctx: AiMatchContext): number {
    const effectiveStarPrice = AiController.getEffectiveStarPrice(ctx);
    let mechanicBonus = 0;
    if (tile.mechanicTag === 'cloud-boost' || tile.mechanicTag === 'current-boost') {
      mechanicBonus += 4.5;
    } else if (tile.mechanicTag === 'conveyor-forward') {
      mechanicBonus += 4.0;
    } else if (tile.mechanicTag === 'pearl-shell') {
      mechanicBonus += 6.5;
    } else if (tile.mechanicTag === 'factory-risk') {
      mechanicBonus += ctx.coins >= effectiveStarPrice ? 1.5 : 4.5;
    }

    switch (tile.type) {
      case 'star':
        return (tile.id === ctx.activeStarTileId && ctx.coins >= effectiveStarPrice ? 20 : 3) + mechanicBonus;
      case 'lucky':
        return 7.5 + mechanicBonus;
      case 'coin':
        return (tile.coinDelta ?? 5) + (ctx.hasLuckyClover ? 5 : 0) + mechanicBonus;
      case 'chain-bonus':
        return 7.0 + mechanicBonus;
      case 'item':
        return (ctx.inventory.length < 3 ? 6.5 : 2.5) + mechanicBonus;
      case 'item-boost':
        return (ctx.inventory.length < 3 ? 8.0 : 5.5) + mechanicBonus;
      case 'shop':
        return ctx.coins >= 10 && ctx.inventory.length < 3 ? 5 : 1;
      case 'thief-shop':
        return ctx.coins >= 40 && (ctx.leaderStars ?? 0) > ctx.stars ? 9 : 6;
      case 'battle':
      case 'party-challenge':
        return ctx.coins >= 6 ? 3.5 : 1.0;
      case 'warp': {
        const targetId = tile.warpTargetId ?? tile.mechanicMeta?.portalTargetId;
        const warpDist = targetId
          ? BoardSystem.getDistanceBetweenTiles(
              ctx.board,
              targetId,
              ctx.activeStarTileId,
              ctx.blockedTileIds ?? [],
            )
          : 99;
        return warpDist <= 8 ? 6.0 : 1.8;
      }
      case 'random-warp':
        return 3.0;
      case 'coin-swap':
        return (ctx.richestOpponentCoins ?? 0) > ctx.coins ? 6.5 : 0.5;
      case 'route-shift':
        return 4.5;
      case 'event':
        return 2.5 + mechanicBonus;
      case 'start':
        return 4.5;
      case 'minus':
        return ctx.hasLuckyClover ? 1 : -6.5;
      default:
        return mechanicBonus;
    }
  }

  static chooseBranch(ctx: AiMatchContext, optionTileIds: string[]): string {
    const blockedSet = new Set(ctx.blockedTileIds ?? []);
    const openOptions = optionTileIds.filter((id) => !blockedSet.has(id));
    const pool = openOptions.length > 0 ? openOptions : optionTileIds;

    if (pool.length <= 1) return pool[0];

    if (ctx.difficulty === 'easy') {
      const idx = Math.floor(Math.random() * pool.length);
      return pool[idx];
    }

    const steps = Math.max(1, ctx.remainingSteps ?? 1);
    const effectiveStarPrice = AiController.getEffectiveStarPrice(ctx);

    const scoreOption = (nextId: string): number => {
      const preview = BoardSystem.evaluateBranchPreview(
        ctx.board,
        nextId,
        steps,
        ctx.activeStarTileId,
        '',
        ctx.blockedTileIds ?? [],
      );

      let score = 0;
      if (preview.passesStarShop) {
        score += ctx.coins >= effectiveStarPrice ? 24 : 3;
      }
      if (preview.passesStart) {
        score += 4;
      }

      if (preview.possibleEndings.length > 0) {
        const avgEndingScore =
          preview.possibleEndings.reduce(
            (sum, t) => sum + AiController.scoreTileLanding(t, ctx),
            0,
          ) / preview.possibleEndings.length;
        score += avgEndingScore;

        const minStarDist = Math.min(
          ...preview.possibleEndings.map((t) =>
            BoardSystem.getDistanceBetweenTiles(
              ctx.board,
              t.id,
              ctx.activeStarTileId,
              ctx.blockedTileIds ?? [],
            ),
          ),
        );
        score -= minStarDist * 1.9;
      } else {
        const dist = BoardSystem.getDistanceBetweenTiles(
          ctx.board,
          nextId,
          ctx.activeStarTileId,
          ctx.blockedTileIds ?? [],
        );
        score -= dist * 2;
      }

      return score;
    };

    if (ctx.difficulty === 'normal' && Math.random() < 0.2) {
      return pool[Math.floor(Math.random() * pool.length)];
    }

    let bestId = pool[0];
    let bestScore = -Infinity;
    for (const id of pool) {
      const s = scoreOption(id);
      if (s > bestScore) {
        bestScore = s;
        bestId = id;
      }
    }
    return bestId;
  }

  static chooseInteractiveEventOption(
    ctx: AiMatchContext,
    options: InteractiveEventChoice[],
  ): InteractiveEventChoice {
    if (options.length <= 1) return options[0];

    if (ctx.difficulty === 'easy') {
      return options[Math.floor(Math.random() * options.length)];
    }

    const effectiveStarPrice = AiController.getEffectiveStarPrice(ctx);
    const acceptOpt = options.find((o) => o.kind === 'accept-swap');
    const declineOpt = options.find((o) => o.kind === 'decline-swap');
    if (acceptOpt && declineOpt) {
      const mappedCoins = acceptOpt.targetPlayerId
        ? ctx.opponentCoinsById?.[acceptOpt.targetPlayerId]
        : undefined;
      const targetCoins: number =
        typeof mappedCoins === 'number' ? mappedCoins : (ctx.richestOpponentCoins ?? 0);
      // Accept swap if opponent has noticeably more coins, or AI desperately needs coins
      if (targetCoins > ctx.coins + 1 || (ctx.coins < effectiveStarPrice && targetCoins >= ctx.coins)) {
        return acceptOpt;
      }
      return declineOpt;
    }

    const helpOpt = options.find((o) => o.kind === 'help-lagging');
    const disruptOpt = options.find((o) => o.kind === 'disrupt-leader');
    if (helpOpt && disruptOpt) {
      const leaderStars = ctx.leaderStars ?? ctx.stars;
      const behindLeader = ctx.stars < leaderStars || (ctx.richestOpponentCoins ?? 0) >= 12;
      if (ctx.difficulty === 'hard') {
        return behindLeader ? disruptOpt : helpOpt;
      }
      return behindLeader && Math.random() < 0.72 ? disruptOpt : helpOpt;
    }

    const safeCaramelOpt = options.find((o) => o.kind === 'safe-caramel');
    const riskOverdriveOpt = options.find((o) => o.kind === 'risk-overdrive');
    if (safeCaramelOpt && riskOverdriveOpt) {
      if (ctx.coins >= effectiveStarPrice - 4) {
        return safeCaramelOpt;
      }
      if (ctx.difficulty === 'hard') {
        return riskOverdriveOpt;
      }
      return Math.random() < 0.55 ? riskOverdriveOpt : safeCaramelOpt;
    }

    return options[0];
  }

  static shouldBuyStar(ctx: AiMatchContext): boolean {
    return ctx.coins >= AiController.getEffectiveStarPrice(ctx);
  }

  static chooseShopPurchase(ctx: AiMatchContext): string | null {
    if (ctx.inventory.length >= 3) return null;

    const stockPool =
      ctx.shopStockIds && ctx.shopStockIds.length > 0
        ? ctx.shopStockIds
            .map((id) => ItemSystem.getById(id))
            .filter((item): item is GameItemDefinition => Boolean(item))
        : ItemSystem.getShopInventory();

    const shopItems = stockPool.filter((item) => item.price <= ctx.coins);
    if (shopItems.length === 0) return null;

    if (ctx.difficulty === 'easy') {
      if (Math.random() < 0.5) return null;
      return shopItems[Math.floor(Math.random() * shopItems.length)].id;
    }

    const distToStar = BoardSystem.getDistanceBetweenTiles(
      ctx.board,
      ctx.currentTileId,
      ctx.activeStarTileId,
    );
    const effectiveStarPrice = AiController.getEffectiveStarPrice(ctx);

    if (ctx.difficulty === 'hard') {
      const reserveNeeded = distToStar <= 10 ? effectiveStarPrice : 0;
      const affordableWithReserve = shopItems.filter(
        (item) => ctx.coins - item.price >= reserveNeeded,
      );
      if (affordableWithReserve.length === 0) return null;
      return AiController.pickBestShopItem(affordableWithReserve);
    }

    if (ctx.coins >= effectiveStarPrice + 2 || (distToStar > 8 && ctx.coins >= 10)) {
      return AiController.pickBestShopItem(shopItems);
    }
    return null;
  }

  /**
   * Thief shop (factory): steal a star for 40 when behind and able to
   * pay, otherwise steal coins from the richest opponent for free.
   */
  static chooseThiefAction(ctx: AiMatchContext): {
    action: 'coins' | 'star' | 'leave';
    targetPlayerId?: string;
  } {
    const opponents = ctx.opponents ?? [];
    if (opponents.length === 0) return { action: 'leave' };
    const starTarget = [...opponents]
      .filter((o) => o.stars > 0)
      .sort((a, b) => b.stars - a.stars || b.coins - a.coins)[0];
    const coinTarget = [...opponents].sort((a, b) => b.coins - a.coins)[0];

    if (ctx.difficulty === 'easy') {
      if (Math.random() < 0.25) return { action: 'leave' };
      if (starTarget && ctx.coins >= 40 && Math.random() < 0.35) {
        return { action: 'star', targetPlayerId: starTarget.id };
      }
      return coinTarget && coinTarget.coins > 0
        ? { action: 'coins', targetPlayerId: coinTarget.id }
        : { action: 'leave' };
    }

    const behindLeader = (ctx.leaderStars ?? 0) > ctx.stars;
    if (starTarget && ctx.coins >= 40 && behindLeader) {
      return { action: 'star', targetPlayerId: starTarget.id };
    }
    if (
      ctx.difficulty === 'hard' &&
      starTarget &&
      ctx.coins >= 55 &&
      starTarget.stars >= ctx.stars
    ) {
      return { action: 'star', targetPlayerId: starTarget.id };
    }
    if (coinTarget && coinTarget.coins >= 5) {
      return { action: 'coins', targetPlayerId: coinTarget.id };
    }
    return { action: 'leave' };
  }

  private static pickBestShopItem(candidates: GameItemDefinition[]): string {
    const priority = [
      'star-discount-ticket',
      'position-swap',
      'warp-feather',
      'turbo-ten-dice',
      'double-dice',
      'coin-magnet',
      'lucky-clover',
      'dash-boots',
      'dice-plus',
      'golden-coin-bag',
    ];
    for (const id of priority) {
      const found = candidates.find((c) => c.id === id);
      if (found) return found.id;
    }
    return candidates[0].id;
  }
}
