import { BoardLoader } from './BoardLoader';
import { BoardRegistry } from './BoardRegistry';
import type {
  BoardDefinition,
  BoardEnvironmentConfig,
  BoardThemeDefinition,
  BoardTileDefinition,
  BranchPreviewOption,
} from './types';

export class BoardSystem {
  static getPlayableBoard(boardId = 'sunny-candy-island'): BoardDefinition {
    return BoardLoader.loadBoard(boardId).definition;
  }

  static getBoardConfig(boardId = 'sunny-candy-island'): BoardEnvironmentConfig {
    return BoardRegistry.getConfig(boardId);
  }

  static getTileMap(board: BoardDefinition): Map<string, BoardTileDefinition> {
    const map = new Map<string, BoardTileDefinition>();
    for (const tile of board.tiles) {
      map.set(tile.id, tile);
    }
    return map;
  }

  /**
   * Trace the exact reachable path and final landing tile(s) from choosing
   * `optionTileId` as the next step when `remainingSteps` steps remain.
   * Respects optional `blockedTileIds` so dynamic gates are previewed accurately.
   */
  static evaluateBranchPreview(
    board: BoardDefinition,
    optionTileId: string,
    remainingSteps: number,
    activeStarTileId: string,
    label = '',
    blockedTileIds: string[] = [],
  ): BranchPreviewOption {
    const tileMap = BoardSystem.getTileMap(board);
    const blockedSet = new Set(blockedTileIds);
    const steps = Math.max(1, remainingSteps);
    const pathSet = new Set<string>();
    const pathTileIds: string[] = [];
    const endingIds = new Set<string>();

    let passesStart = false;
    let passesStarShop = false;

    const visitQueue: { tileId: string; stepDepth: number }[] = [
      { tileId: optionTileId, stepDepth: 1 },
    ];
    const visitedStates = new Set<string>([`${optionTileId}:${1}`]);

    while (visitQueue.length > 0) {
      const { tileId, stepDepth } = visitQueue.shift()!;
      const tile = tileMap.get(tileId);
      if (!tile) continue;

      if (!pathSet.has(tileId)) {
        pathSet.add(tileId);
        pathTileIds.push(tileId);
      }

      if (tileId === board.startTileId) passesStart = true;
      if (tileId === activeStarTileId) passesStarShop = true;

      const openNextIds = tile.nextTileIds.filter((id) => !blockedSet.has(id));
      const candidateIds = openNextIds.length > 0 ? openNextIds : tile.nextTileIds;

      if (stepDepth >= steps || candidateIds.length === 0) {
        endingIds.add(tileId);
        continue;
      }

      for (const nextId of candidateIds) {
        const key = `${nextId}:${stepDepth + 1}`;
        if (!visitedStates.has(key)) {
          visitedStates.add(key);
          visitQueue.push({ tileId: nextId, stepDepth: stepDepth + 1 });
        }
      }
    }

    const possibleEndings = Array.from(endingIds)
      .map((id) => tileMap.get(id))
      .filter((t): t is BoardTileDefinition => Boolean(t));

    return {
      optionTileId,
      label: label || tileMap.get(optionTileId)?.name || '選擇路線',
      remainingSteps: steps,
      pathTileIds,
      possibleEndings,
      isAmbiguous: possibleEndings.length > 1,
      passesStart,
      passesStarShop,
    };
  }

  static evaluateBranchPreviews(
    board: BoardDefinition,
    optionTileIds: string[],
    branchLabels: Record<string, string> | undefined,
    remainingSteps: number,
    activeStarTileId: string,
    blockedTileIds: string[] = [],
  ): BranchPreviewOption[] {
    return optionTileIds.map((id) =>
      BoardSystem.evaluateBranchPreview(
        board,
        id,
        remainingSteps,
        activeStarTileId,
        branchLabels?.[id] ?? '',
        blockedTileIds,
      ),
    );
  }

  static getDistanceBetweenTiles(
    board: BoardDefinition,
    fromId: string,
    toId: string,
    blockedTileIds: string[] = [],
  ): number {
    if (fromId === toId) return 0;
    const tileMap = BoardSystem.getTileMap(board);
    const blockedSet = new Set(blockedTileIds);
    const visited = new Set<string>([fromId]);
    const queue: { id: string; dist: number }[] = [{ id: fromId, dist: 0 }];

    while (queue.length > 0) {
      const current = queue.shift()!;
      const tile = tileMap.get(current.id);
      if (!tile) continue;
      const openNextIds = tile.nextTileIds.filter((id) => !blockedSet.has(id));
      const candidateIds = openNextIds.length > 0 ? openNextIds : tile.nextTileIds;
      for (const nextId of candidateIds) {
        if (nextId === toId) return current.dist + 1;
        if (!visited.has(nextId)) {
          visited.add(nextId);
          queue.push({ id: nextId, dist: current.dist + 1 });
        }
      }
    }
    return 99;
  }

  /**
   * Shortest tile-to-tile distance ignoring travel direction (edges are
   * walked both ways). Unlike getDistanceBetweenTiles (directed steps a
   * player still has to walk), this measures board-segment proximity: a
   * tile two edges behind a player is "nearby" even though reaching it
   * takes almost a full lap. Returns 99 when unreachable.
   */
  static getUndirectedDistanceBetweenTiles(
    board: BoardDefinition,
    fromId: string,
    toId: string,
  ): number {
    if (fromId === toId) return 0;
    const adjacency = new Map<string, string[]>();
    for (const tile of board.tiles) {
      if (!adjacency.has(tile.id)) adjacency.set(tile.id, []);
      for (const nextId of tile.nextTileIds) {
        adjacency.get(tile.id)!.push(nextId);
        if (!adjacency.has(nextId)) adjacency.set(nextId, []);
        adjacency.get(nextId)!.push(tile.id);
      }
    }
    if (!adjacency.has(fromId) || !adjacency.has(toId)) return 99;
    const visited = new Set<string>([fromId]);
    const queue: { id: string; dist: number }[] = [{ id: fromId, dist: 0 }];
    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const nextId of adjacency.get(current.id) ?? []) {
        if (nextId === toId) return current.dist + 1;
        if (!visited.has(nextId)) {
          visited.add(nextId);
          queue.push({ id: nextId, dist: current.dist + 1 });
        }
      }
    }
    return 99;
  }

  static getPlannedBoards(): BoardThemeDefinition[] {
    return BoardRegistry.getThemeSummaries();
  }
}
