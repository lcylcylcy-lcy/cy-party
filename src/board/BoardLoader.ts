import { BoardPathValidator, type BoardValidationResult } from './BoardPathValidator';
import { BoardRegistry } from './BoardRegistry';
import type { BoardDefinition, BoardEnvironmentConfig, BoardTileDefinition } from './types';

export interface LoadedBoardRuntime {
  definition: BoardDefinition;
  config: BoardEnvironmentConfig;
  validation: BoardValidationResult;
}

export class BoardLoader {
  static cloneTiles(tiles: BoardTileDefinition[]): BoardTileDefinition[] {
    return tiles.map((t) => ({
      ...t,
      position: [...t.position] as [number, number, number],
      nextTileIds: [...t.nextTileIds],
      branchLabels: t.branchLabels ? { ...t.branchLabels } : undefined,
      mechanicMeta: t.mechanicMeta
        ? {
            ...t.mechanicMeta,
            openOnRemainder: t.mechanicMeta.openOnRemainder
              ? [...t.mechanicMeta.openOnRemainder]
              : undefined,
          }
        : undefined,
    }));
  }

  static loadBoard(boardId: string, starPriceOverride?: number): LoadedBoardRuntime {
    const baseDef = BoardRegistry.getBoard(boardId);
    const config = BoardRegistry.getConfig(baseDef.id);
    const definition: BoardDefinition = {
      ...baseDef,
      starPrice:
        typeof starPriceOverride === 'number' && Number.isFinite(starPriceOverride)
          ? starPriceOverride
          : baseDef.starPrice,
      starCandidateTileIds: [...baseDef.starCandidateTileIds],
      tiles: BoardLoader.cloneTiles(baseDef.tiles),
    };
    const validation = BoardPathValidator.validateBoard(definition);
    return {
      definition,
      config,
      validation,
    };
  }

  static validateAllRegisteredBoards(): BoardValidationResult[] {
    return BoardRegistry.getAllBoards().map((board) => BoardPathValidator.validateBoard(board));
  }
}
