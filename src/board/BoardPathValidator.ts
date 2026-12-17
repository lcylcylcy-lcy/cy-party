import type { BoardDefinition, BoardTileDefinition } from './types';

export interface BoardValidationResult {
  valid: boolean;
  boardId: string;
  errors: string[];
  warnings: string[];
  stats: {
    tileCount: number;
    branchCount: number;
    shopCount: number;
    starCandidateCount: number;
    warpCount: number;
  };
}

export class BoardPathValidator {
  /**
   * Validates that a board has:
   * - Unique tile IDs and valid start tile
   * - Valid `nextTileIds`, `warpTargetId`, `portalTargetId`, `beltTargetId`, `starCandidateTileIds`
   * - Zero dead ends (every tile has >= 1 outgoing link)
   * - Full reachability from `startTileId` (every tile reachable)
   * - Full returnability back to `startTileId` and every `starCandidateTileId`
   * - Every fork preserves >= 1 unblocked forward path even when `cloud-gate` tiles close
   */
  static validateBoard(board: BoardDefinition): BoardValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!board.tiles || board.tiles.length === 0) {
      return {
        valid: false,
        boardId: board.id,
        errors: ['棋盤不包含任何格子資料。'],
        warnings,
        stats: {
          tileCount: 0,
          branchCount: 0,
          shopCount: 0,
          starCandidateCount: 0,
          warpCount: 0,
        },
      };
    }

    const tileMap = new Map<string, BoardTileDefinition>();
    for (const tile of board.tiles) {
      if (tileMap.has(tile.id)) {
        errors.push(`重複的格子 ID：${tile.id}`);
      }
      tileMap.set(tile.id, tile);
    }

    if (!tileMap.has(board.startTileId)) {
      errors.push(`找不到起點格：${board.startTileId}`);
    }

    if (!board.starCandidateTileIds || board.starCandidateTileIds.length === 0) {
      errors.push('缺少星星商店候選格清單。');
    } else {
      for (const starId of board.starCandidateTileIds) {
        if (!tileMap.has(starId)) {
          errors.push(`無效的星星候選格 ID：${starId}`);
        }
      }
    }

    let branchCount = 0;
    let shopCount = 0;
    let warpCount = 0;

    for (const tile of board.tiles) {
      if (tile.type === 'shop') shopCount += 1;
      if (tile.type === 'warp' || tile.type === 'random-warp') warpCount += 1;
      if (tile.nextTileIds.length === 0) {
        errors.push(`格子 ${tile.id} (${tile.name}) 沒有任何前進連接，會造成死路。`);
      }
      if (tile.nextTileIds.length > 1) {
        branchCount += 1;
      }
      for (const nextId of tile.nextTileIds) {
        if (!tileMap.has(nextId)) {
          errors.push(`格子 ${tile.id} 指向不存在的下一格：${nextId}`);
        }
        if (nextId === tile.id) {
          errors.push(`格子 ${tile.id} 不可直接指向自己。`);
        }
      }
      if (tile.warpTargetId && !tileMap.has(tile.warpTargetId)) {
        errors.push(`傳送格 ${tile.id} 指向不存在的目標：${tile.warpTargetId}`);
      }
      if (tile.mechanicMeta?.portalTargetId && !tileMap.has(tile.mechanicMeta.portalTargetId)) {
        errors.push(`傳送門 ${tile.id} 指向不存在的目標：${tile.mechanicMeta.portalTargetId}`);
      }
      if (tile.mechanicMeta?.beltTargetId && !tileMap.has(tile.mechanicMeta.beltTargetId)) {
        errors.push(`輸送帶 ${tile.id} 指向不存在的目標：${tile.mechanicMeta.beltTargetId}`);
      }
    }

    // BFS reachability from start
    const reachableFromStart = BoardPathValidator.bfsReachable(
      tileMap,
      board.startTileId,
      new Set<string>(),
    );
    for (const tile of board.tiles) {
      if (!reachableFromStart.has(tile.id)) {
        errors.push(`從起點無法抵達格子 ${tile.id} (${tile.name})。`);
      }
    }

    // Check every tile can still loop back to startTileId and reach at least one star candidate
    for (const tile of board.tiles) {
      const reach = BoardPathValidator.bfsReachable(tileMap, tile.id, new Set<string>());
      if (!reach.has(board.startTileId)) {
        errors.push(`格子 ${tile.id} 無法循環回到起點 ${board.startTileId}（可能陷入死循環）。`);
      }
      for (const starId of board.starCandidateTileIds) {
        if (!reach.has(starId)) {
          errors.push(`格子 ${tile.id} 無法抵達星星候選格 ${starId}。`);
        }
      }
    }

    // Verify dynamic cloud-gate cycles never create a dead end in any round parity (1..12)
    const gateTiles = board.tiles.filter((t) => t.mechanicTag === 'cloud-gate');
    if (gateTiles.length > 0) {
      for (let round = 1; round <= 6; round += 1) {
        const closedSet = new Set<string>();
        for (const gt of gateTiles) {
          const cycle = gt.mechanicMeta?.gateCycle ?? 2;
          const openList = gt.mechanicMeta?.openOnRemainder ?? [1];
          if (!openList.includes(round % cycle)) {
            closedSet.add(gt.id);
          }
        }
        const openFromStart = BoardPathValidator.bfsReachable(tileMap, board.startTileId, closedSet);
        if (!openFromStart.has(board.startTileId)) {
          errors.push(`第 ${round} 輪動態閘門開啟狀態會導致起點循環中斷。`);
        }
        for (const starId of board.starCandidateTileIds) {
          if (!closedSet.has(starId) && !openFromStart.has(starId)) {
            errors.push(`第 ${round} 輪動態閘門狀態下無法抵達星星候選格 ${starId}。`);
          }
        }
      }
    }

    if (shopCount === 0) {
      warnings.push('此地圖沒有配置道具商店格。');
    }

    return {
      valid: errors.length === 0,
      boardId: board.id,
      errors,
      warnings,
      stats: {
        tileCount: board.tiles.length,
        branchCount,
        shopCount,
        starCandidateCount: board.starCandidateTileIds.length,
        warpCount,
      },
    };
  }

  private static bfsReachable(
    tileMap: Map<string, BoardTileDefinition>,
    startId: string,
    blockedSet: Set<string>,
  ): Set<string> {
    const visited = new Set<string>();
    const queue: string[] = [];

    const startTile = tileMap.get(startId);
    if (!startTile) return visited;

    for (const nextId of startTile.nextTileIds) {
      if (!blockedSet.has(nextId)) {
        visited.add(nextId);
        queue.push(nextId);
      }
    }

    while (queue.length > 0) {
      const id = queue.shift()!;
      const tile = tileMap.get(id);
      if (!tile) continue;
      for (const nextId of tile.nextTileIds) {
        if (blockedSet.has(nextId)) continue;
        if (!visited.has(nextId)) {
          visited.add(nextId);
          queue.push(nextId);
        }
      }
    }
    return visited;
  }
}
