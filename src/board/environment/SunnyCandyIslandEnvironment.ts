import * as THREE from 'three';
import { createCandyIslandEnvironment } from '../../scene/CandyIslandEnvironment';
import { BOARD_CONFIGS } from '../BoardConfig';
import type { BoardDefinition } from '../types';
import type {
  BoardEnvironmentHandles,
  BoardSkyLightingState,
  ObstacleCylinder,
} from './types';

const CANDY_ISLAND_OBSTACLES: ObstacleCylinder[] = [
  { x: -2.6, z: -11.3, radius: 2.35, topY: 5.5 },
  { x: 9.4, z: -7.8, radius: 1.45, topY: 2.7 },
  { x: -9.8, z: -7.5, radius: 1.35, topY: 2.5 },
  { x: -6.0, z: -4.6, radius: 1.1, topY: 2.2 },
  { x: 2.6, z: 3.8, radius: 0.85, topY: 2.2 },
  { x: -2.5, z: 2.2, radius: 0.85, topY: 2.2 },
  { x: 1.8, z: 0.4, radius: 0.85, topY: 2.2 },
  { x: 11.4, z: 2.4, radius: 0.85, topY: 2.1 },
  { x: -11.8, z: -5.2, radius: 0.85, topY: 2.1 },
  { x: 7.2, z: -10.8, radius: 0.85, topY: 2.6 },
  { x: -8.0, z: 9.8, radius: 0.8, topY: 2.0 },
  { x: 5.8, z: 9.6, radius: 0.8, topY: 2.0 },
];

function getCandyIslandGroundY(x: number, z: number): number {
  const dxP = x - 0.4;
  const dzP = z + 7.8;
  if (dxP * dxP + dzP * dzP < 6.0 * 6.0) return 1.35;
  const dxF = x;
  const dzF = z - 11.4;
  if (dxF * dxF + dzF * dzF < 4.3 * 4.3) return 0.58;
  const rSq = x * x + z * z;
  if (rSq < 12.6 * 12.6) return 0.58;
  if (rSq < 15.2 * 15.2) return 0.14;
  return -0.32;
}

export function createSunnyCandyIslandEnvironment(
  board: BoardDefinition,
  maxAnisotropy: number,
): BoardEnvironmentHandles {
  const base = createCandyIslandEnvironment(board, maxAnisotropy);
  const cfg = BOARD_CONFIGS['sunny-candy-island'];
  const overviewTarget = new THREE.Vector3(...cfg.overviewCamera.target);
  const overviewPos = new THREE.Vector3(...cfg.overviewCamera.position);

  const getSkyLightingState = (round: number, totalRounds: number): BoardSkyLightingState => {
    const progress = totalRounds > 1 ? (round - 1) / (totalRounds - 1) : 0;
    if (round >= totalRounds && totalRounds >= 3) {
      return {
        backgroundHex: '#2E1065',
        fogHex: '#5B21B6',
        fogDensity: 0.0085,
        sunHex: '#FDE68A',
        hemiHex: '#C4B5FD',
        rimHex: '#F472B6',
      };
    }
    if (progress >= 0.6) {
      return {
        backgroundHex: '#8B5CF6',
        fogHex: '#F9A8D4',
        fogDensity: 0.0085,
        sunHex: '#FFE4B5',
        hemiHex: '#FBCFE8',
        rimHex: '#FFE599',
      };
    }
    if (progress >= 0.3) {
      return {
        backgroundHex: '#60A5FA',
        fogHex: '#FDE68A',
        fogDensity: 0.0085,
        sunHex: '#FFE6A7',
        hemiHex: '#FDE68A',
        rimHex: '#FFE599',
      };
    }
    return {
      backgroundHex: '#6BBFFF',
      fogHex: '#96D6FF',
      fogDensity: 0.0085,
      sunHex: '#FFF5DF',
      hemiHex: '#A8DCFF',
      rimHex: '#FFE599',
    };
  };

  return {
    ...base,
    getGroundY: getCandyIslandGroundY,
    getCameraObstacles: () => CANDY_ISLAND_OBSTACLES,
    getOverviewCamera: () => ({ target: overviewTarget, position: overviewPos }),
    getLineupAnchor: () => [0, 0.58, 12.0],
    getSkyLightingState,
  };
}
