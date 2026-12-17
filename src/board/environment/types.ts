import type * as THREE from 'three';
import type { BoardTileDefinition } from '../types';

export interface ObstacleCylinder {
  x: number;
  z: number;
  radius: number;
  topY: number;
}

export interface BoardSkyLightingState {
  backgroundHex: string;
  fogHex: string;
  fogDensity: number;
  sunHex: string;
  hemiHex: string;
  rimHex: string;
  sunIntensity?: number;
  hemiIntensity?: number;
  rimIntensity?: number;
}

export interface BoardEnvironmentHandles {
  group: THREE.Group;
  tileVisuals: Map<string, THREE.Group>;
  starShopGroup: THREE.Group;
  setActiveStarTile: (tileId: string) => void;
  setBranchIndicators: (branchTileIds: string[]) => void;
  setPreviewPath: (pathTileIds: string[], endingTileIds: string[]) => void;
  setRoundTheme: (round: number, totalRounds: number) => void;
  refreshTileVisuals: (
    tiles: BoardTileDefinition[],
    blockedTileIds: string[],
    boostedTileIds?: string[],
  ) => void;
  setDynamicMechanicState?: (blockedTileIds: string[], round: number) => void;
  triggerTilePulse: (tileId: string, colorHex?: string) => void;
  triggerStarCelebration: (worldPos: THREE.Vector3) => void;
  getGroundY: (x: number, z: number) => number;
  getCameraObstacles: () => ObstacleCylinder[];
  getOverviewCamera: () => { target: THREE.Vector3; position: THREE.Vector3 };
  getLineupAnchor?: () => [number, number, number];
  getSkyLightingState: (round: number, totalRounds: number) => BoardSkyLightingState;
  update: (elapsed: number, delta: number) => void;
  dispose: () => void;
}
