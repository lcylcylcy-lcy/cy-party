import type { BoardDefinition } from '../types';
import { createCandyFactoryEnvironment } from './CandyFactoryEnvironment';
import { createCloudKingdomEnvironment } from './CloudKingdomEnvironment';
import { createMoonlightCarnivalEnvironment } from './MoonlightCarnivalEnvironment';
import { createPearlKingdomEnvironment } from './PearlKingdomEnvironment';
import { createSunnyCandyIslandEnvironment } from './SunnyCandyIslandEnvironment';
import type { BoardEnvironmentHandles } from './types';

export function createBoardEnvironment(
  board: BoardDefinition,
  maxAnisotropy: number,
): BoardEnvironmentHandles {
  switch (board.id) {
    case 'dreamy-cloud-kingdom':
      return createCloudKingdomEnvironment(board, maxAnisotropy);
    case 'mystery-candy-factory':
      return createCandyFactoryEnvironment(board, maxAnisotropy);
    case 'undersea-pearl-kingdom':
      return createPearlKingdomEnvironment(board, maxAnisotropy);
    case 'moonlight-carnival':
      return createMoonlightCarnivalEnvironment(board, maxAnisotropy);
    case 'sunny-candy-island':
    default:
      return createSunnyCandyIslandEnvironment(board, maxAnisotropy);
  }
}
