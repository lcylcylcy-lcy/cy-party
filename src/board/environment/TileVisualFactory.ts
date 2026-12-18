import * as THREE from 'three';
import {
  TILE_TYPE_META,
  type BoardDefinition,
  type BoardMechanicTag,
  type BoardTileDefinition,
  type BoardTileType,
} from '../types';

export interface TilePulseEffect {
  tileId: string;
  startMs: number;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  particles: THREE.Mesh[];
  particleDirs: THREE.Vector3[];
}

export interface StarCelebrationEffect {
  startMs: number;
  origin: THREE.Vector3;
  starMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  starMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshBasicMaterial;
  sparkles: THREE.Mesh[];
  sparkleDirs: THREE.Vector3[];
}

export interface TileBuildThemeOptions {
  rimColorHex?: string;
  starRimHex?: string;
  shopRoofHex?: string;
  shopWallHex?: string;
  connectorMode: 'island' | 'cloud' | 'factory' | 'undersea' | 'carnival';
}

export interface TileVisualSuite {
  tileVisuals: Map<string, THREE.Group>;
  tileMap: Map<string, BoardTileDefinition>;
  starShopGroup: THREE.Group;
  setActiveStarTile: (tileId: string) => void;
  setBranchIndicators: (branchTileIds: string[]) => void;
  setPreviewPath: (pathTileIds: string[], endingTileIds: string[]) => void;
  refreshTileVisuals: (
    tiles: BoardTileDefinition[],
    blockedTileIds: string[],
    boostedTileIds?: string[],
  ) => void;
  triggerTilePulse: (tileId: string, colorHex?: string) => void;
  triggerStarCelebration: (worldPos: THREE.Vector3) => void;
  update: (elapsed: number, delta: number) => void;
  dispose: () => void;
}

export function createStarShape(outerR: number, innerR: number, points = 5): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

/**
 * Pure pictorial / geometric non-text tile top decal (ZERO text characters).
 * Optionally overlays a tiny geometric corner emblem for map-exclusive mechanics.
 */
export function createTileGraphicTexture(
  type: BoardTileType,
  bgColor: string,
  maxAnisotropy: number,
  mechanicTag?: BoardMechanicTag,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, size, size);

    // Subtle radial gloss gradient for tactile porcelain depth
    const bgGrad = ctx.createRadialGradient(cx - 26, cy - 28, 12, cx, cy, 120);
    bgGrad.addColorStop(0, 'rgba(255,255,255,0.28)');
    bgGrad.addColorStop(1, 'rgba(15,23,42,0.14)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    // Outer stepped ring + 12 subtle radial tick marks
    ctx.beginPath();
    ctx.arc(cx, cy, 102, 0, Math.PI * 2);
    ctx.fillStyle = type === 'normal' ? '#FFFFFF' : 'rgba(255,255,255,0.26)';
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 90, cy + Math.sin(a) * 90);
      ctx.lineTo(cx + Math.cos(a) * 100, cy + Math.sin(a) * 100);
      ctx.stroke();
    }

    // Inner bright porcelain medallion
    ctx.beginPath();
    ctx.arc(cx, cy, 82, 0, Math.PI * 2);
    ctx.fillStyle = type === 'normal' ? '#FFFDF8' : 'rgba(255,255,255,0.96)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(15,23,42,0.08)';
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);

    if (type === 'start') {
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#FF2E54' : '#FFD21F';
          ctx.fillRect(-48 + c * 24, -24 + r * 24, 24, 24);
        }
      }
      ctx.strokeStyle = '#FF2E54';
      ctx.lineWidth = 6;
      ctx.strokeRect(-48, -24, 96, 48);
    } else if (type === 'coin') {
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.fillStyle = '#FFC312';
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#D97706';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#FFFBEB';
      ctx.beginPath();
      ctx.roundRect(-6, -21, 12, 42, 4);
      ctx.fill();
    } else if (type === 'minus') {
      ctx.fillStyle = '#7C3AED';
      ctx.beginPath();
      ctx.roundRect(-40, -11, 80, 22, 11);
      ctx.fill();
      ctx.strokeStyle = '#4C1D95';
      ctx.lineWidth = 4;
      ctx.stroke();
    } else if (type === 'item') {
      ctx.fillStyle = '#1689FF';
      ctx.beginPath();
      ctx.roundRect(-34, -14, 68, 48, 8);
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.roundRect(-40, -28, 80, 18, 6);
      ctx.fill();
      ctx.fillStyle = '#FFD21F';
      ctx.fillRect(-8, -28, 16, 62);
      ctx.beginPath();
      ctx.ellipse(-12, -35, 11, 7, -0.35, 0, Math.PI * 2);
      ctx.ellipse(12, -35, 11, 7, 0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'shop') {
      ctx.fillStyle = '#0AC470';
      ctx.beginPath();
      ctx.roundRect(-34, -6, 68, 42, 6);
      ctx.fill();
      ctx.fillStyle = '#FF2E54';
      ctx.beginPath();
      ctx.moveTo(-42, -6);
      ctx.lineTo(-28, -34);
      ctx.lineTo(28, -34);
      ctx.lineTo(42, -6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFDF5';
      [-20, 4].forEach((sx) => {
        ctx.fillRect(sx, -34, 10, 28);
      });
      ctx.beginPath();
      ctx.roundRect(-12, 10, 24, 26, 4);
      ctx.fill();
    } else if (type === 'thief-shop') {
      // Dark stall + bandit mask
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.roundRect(-34, -6, 68, 42, 6);
      ctx.fill();
      ctx.fillStyle = '#EC4899';
      ctx.beginPath();
      ctx.moveTo(-42, -6);
      ctx.lineTo(-28, -34);
      ctx.lineTo(28, -34);
      ctx.lineTo(42, -6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(-26, 2, 52, 16, 8);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(-12, 10, 6, 4, 0, 0, Math.PI * 2);
      ctx.ellipse(12, 10, 6, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFD21F';
      ctx.beginPath();
      ctx.arc(0, 28, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'star') {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const rad = i % 2 === 0 ? 48 : 21;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fillStyle = '#FFB800';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#B45309';
      ctx.stroke();
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.arc(-8, -10, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'warp') {
      [44, 29, 13].forEach((rad, i) => {
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.strokeStyle = i === 1 ? '#38BDF8' : '#0284C7';
        ctx.lineWidth = i === 2 ? 0 : 9;
        if (i === 2) {
          ctx.fillStyle = '#06B6D4';
          ctx.fill();
        } else {
          ctx.stroke();
        }
      });
    } else if (type === 'battle') {
      ctx.strokeStyle = '#EA580C';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-30, -30);
      ctx.lineTo(30, 30);
      ctx.moveTo(30, -30);
      ctx.lineTo(-30, 30);
      ctx.stroke();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-26, 12);
      ctx.lineTo(-12, 26);
      ctx.moveTo(26, 12);
      ctx.lineTo(12, 26);
      ctx.stroke();
    } else if (type === 'lucky') {
      ctx.fillStyle = '#10B981';
      [
        [-17, -17],
        [17, -17],
        [-17, 17],
        [17, 17],
      ].forEach(([lx, ly]) => {
        ctx.beginPath();
        ctx.arc(lx, ly, 17, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#047857';
      ctx.fillRect(-3.5, 6, 7, 30);
    } else if (type === 'event') {
      ctx.fillStyle = '#D946EF';
      ctx.beginPath();
      ctx.moveTo(0, -45);
      ctx.lineTo(38, 0);
      ctx.lineTo(0, 45);
      ctx.lineTo(-38, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'chain-bonus') {
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(0, -45);
      ctx.lineTo(38, 6);
      ctx.lineTo(15, 6);
      ctx.lineTo(15, 42);
      ctx.lineTo(-15, 42);
      ctx.lineTo(-15, 6);
      ctx.lineTo(-38, 6);
      ctx.closePath();
      ctx.fill();
    } else if (type === 'random-warp') {
      ctx.strokeStyle = '#06B6D4';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 1.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 20, Math.PI, Math.PI * 2.35);
      ctx.stroke();
      ctx.fillStyle = '#FFB800';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'coin-swap') {
      ctx.strokeStyle = '#EC4899';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-34, -16);
      ctx.lineTo(34, -16);
      ctx.lineTo(18, -32);
      ctx.moveTo(34, 16);
      ctx.lineTo(-34, 16);
      ctx.lineTo(-18, 32);
      ctx.stroke();
    } else if (type === 'item-boost') {
      ctx.fillStyle = '#3B82F6';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rad = i % 2 === 0 ? 44 : 21;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFD21F';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'route-shift') {
      ctx.strokeStyle = '#0D9488';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 36);
      ctx.lineTo(0, -2);
      ctx.lineTo(-28, -30);
      ctx.moveTo(0, -2);
      ctx.lineTo(28, -30);
      ctx.stroke();
    } else if (type === 'party-challenge') {
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.moveTo(-38, 28);
      ctx.lineTo(-28, -22);
      ctx.lineTo(-7, 4);
      ctx.lineTo(0, -35);
      ctx.lineTo(7, 4);
      ctx.lineTo(28, -22);
      ctx.lineTo(38, 28);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fillStyle = '#94A3B8';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#E2E8F0';
      ctx.fill();
    }

    // Subtle geometric ring overlay for special map-exclusive mechanics (zero text)
    if (
      mechanicTag === 'cloud-boost' ||
      mechanicTag === 'conveyor-forward' ||
      mechanicTag === 'current-boost'
    ) {
      ctx.strokeStyle = '#0EA5E9';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, 0, 67, -Math.PI * 0.75, -Math.PI * 0.25);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 67, Math.PI * 0.25, Math.PI * 0.75);
      ctx.stroke();
    } else if (mechanicTag === 'pearl-shell') {
      ctx.fillStyle = '#FFF1F2';
      ctx.strokeStyle = '#EC4899';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(46, -46, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (mechanicTag === 'gear-shift') {
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 6;
      ctx.setLineDash([11, 9]);
      ctx.beginPath();
      ctx.arc(0, 0, 68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (mechanicTag === 'factory-risk') {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.moveTo(46, -62);
      ctx.lineTo(62, -32);
      ctx.lineTo(30, -32);
      ctx.closePath();
      ctx.fill();
    } else if (mechanicTag === 'cloud-gate') {
      ctx.strokeStyle = '#F472B6';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, 0, 68, Math.PI, Math.PI * 2);
      ctx.stroke();
    } else if (mechanicTag === 'carousel-spin') {
      // Carousel ring: violet dashed circle with horse-dot studs.
      ctx.strokeStyle = '#7C3AED';
      ctx.lineWidth = 6;
      ctx.setLineDash([14, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#F472B6';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 68, Math.sin(a) * 68, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (mechanicTag === 'fireworks-jackpot') {
      // Fireworks burst in the corner.
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 5;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(44 + Math.cos(a) * 6, -44 + Math.sin(a) * 6);
        ctx.lineTo(44 + Math.cos(a) * 20, -44 + Math.sin(a) * 20);
        ctx.stroke();
      }
      ctx.fillStyle = '#FF2E54';
      ctx.beginPath();
      ctx.arc(44, -44, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSharedTileVisualSuite(options: {
  group: THREE.Group;
  board: BoardDefinition;
  maxAnisotropy: number;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
  theme: TileBuildThemeOptions;
}): TileVisualSuite {
  const { group, board, maxAnisotropy, geometries, materials, textures, theme } = options;

  const tileMap = new Map<string, BoardTileDefinition>();
  board.tiles.forEach((t) => tileMap.set(t.id, t));

  // Shared Path Connectors + Directional 3D Chevrons + Bridge Handrails
  const stoneColor =
    theme.connectorMode === 'cloud'
      ? '#F0F9FF'
      : theme.connectorMode === 'factory'
        ? '#475569'
        : theme.connectorMode === 'undersea'
          ? '#A5F3FC'
          : theme.connectorMode === 'carnival'
            ? '#DDD6FE'
            : '#FFF6E2';
  const bridgeColor =
    theme.connectorMode === 'cloud'
      ? '#F472B6'
      : theme.connectorMode === 'factory'
        ? '#F59E0B'
        : theme.connectorMode === 'undersea'
          ? '#22D3EE'
          : theme.connectorMode === 'carnival'
            ? '#A855F7'
            : '#CC7835';

  const plankMat = new THREE.MeshStandardMaterial({
    color: bridgeColor,
    roughness: theme.connectorMode === 'factory' ? 0.34 : 0.6,
    metalness: theme.connectorMode === 'factory' ? 0.45 : 0.08,
  });
  const stoneConnectorMat = new THREE.MeshStandardMaterial({
    color: stoneColor,
    roughness: theme.connectorMode === 'factory' ? 0.42 : 0.5,
  });
  const chevronArrowMat = new THREE.MeshStandardMaterial({
    color: '#FFE066',
    emissive: '#F59E0B',
    emissiveIntensity: 0.32,
    roughness: 0.22,
    metalness: 0.55,
  });
  const bridgePostMat = new THREE.MeshStandardMaterial({
    color: '#FFFBEB',
    roughness: 0.38,
    metalness: 0.14,
  });
  materials.push(plankMat, stoneConnectorMat, chevronArrowMat, bridgePostMat);

  const dotGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.09, 14);
  const bridgePlankGeo = new THREE.BoxGeometry(1.02, 0.14, 0.34);
  const bridgePostGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.36, 8);
  const chevronShape = new THREE.Shape();
  chevronShape.moveTo(0, 0.22);
  chevronShape.lineTo(0.22, -0.06);
  chevronShape.lineTo(0.11, -0.14);
  chevronShape.lineTo(0, 0.02);
  chevronShape.lineTo(-0.11, -0.14);
  chevronShape.lineTo(-0.22, -0.06);
  chevronShape.closePath();
  const chevronGeo = new THREE.ExtrudeGeometry(chevronShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  chevronGeo.center();
  chevronGeo.rotateX(Math.PI / 2);
  geometries.push(dotGeo, bridgePlankGeo, bridgePostGeo, chevronGeo);

  for (const tile of board.tiles) {
    const p1 = new THREE.Vector3(...tile.position);
    for (const nextId of tile.nextTileIds) {
      const nextTile = tileMap.get(nextId);
      if (!nextTile) continue;
      const p2 = new THREE.Vector3(...nextTile.position);
      const dist = p1.distanceTo(p2);
      const isBridgeSpan = Boolean(tile.isBridge || nextTile.isBridge);
      const steps = Math.max(3, Math.floor(dist / 0.58));
      const midStep = Math.floor(steps / 2);

      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const pos = new THREE.Vector3().lerpVectors(p1, p2, t);
        if (isBridgeSpan) {
          pos.y += Math.sin(t * Math.PI) * 0.22 + 0.05;
          const plank = new THREE.Mesh(bridgePlankGeo, plankMat);
          plank.position.copy(pos);
          plank.lookAt(p2.x, pos.y, p2.z);
          plank.castShadow = true;
          plank.receiveShadow = true;
          group.add(plank);

          if (s === 1 || s === steps - 1 || s === midStep) {
            [-0.5, 0.5].forEach((sideX) => {
              const post = new THREE.Mesh(bridgePostGeo, bridgePostMat);
              post.position.set(sideX, 0.19, 0);
              post.castShadow = true;
              plank.add(post);
            });
          }
        } else {
          pos.y += 0.06;
          const stone = new THREE.Mesh(dotGeo, stoneConnectorMat);
          stone.position.copy(pos);
          stone.receiveShadow = true;
          group.add(stone);
        }

        // Place directional 3D chevron indicator near midpoint pointing to nextTile
        if (s === midStep) {
          const chevron = new THREE.Mesh(chevronGeo, chevronArrowMat);
          chevron.position.set(pos.x, pos.y + 0.1, pos.z);
          chevron.lookAt(p2.x, pos.y + 0.1, p2.z);
          chevron.castShadow = true;
          group.add(chevron);
        }
      }
    }
  }

  // Tile Base Meshes & Cache (Multi-Tier Beveled Plinths)
  const tileVisuals = new Map<string, THREE.Group>();
  const tileBaseY = new Map<string, number>();
  const tilePreviewRings = new Map<string, THREE.Mesh>();
  const tileEndingMarkers = new Map<string, THREE.Mesh>();
  const tilePadMats = new Map<string, THREE.MeshStandardMaterial>();
  const tileDecalMats = new Map<string, THREE.MeshStandardMaterial>();
  const tileBlockedMarkers = new Map<string, THREE.Group>();
  const tileBoostHalos = new Map<string, THREE.Mesh>();
  const tileTexCache = new Map<string, THREE.CanvasTexture>();
  const rotatingProps: THREE.Object3D[] = [];

  const getCachedTileTexture = (
    type: BoardTileType,
    mechanicTag?: BoardMechanicTag,
  ): THREE.CanvasTexture => {
    const key = `${type}::${mechanicTag ?? ''}`;
    const existing = tileTexCache.get(key);
    if (existing) return existing;
    const tex = createTileGraphicTexture(
      type,
      TILE_TYPE_META[type].color,
      maxAnisotropy,
      mechanicTag,
    );
    textures.push(tex);
    tileTexCache.set(key, tex);
    return tex;
  };

  const baseFootGeo = new THREE.CylinderGeometry(0.84, 0.91, 0.14, 16);
  const padGeo = new THREE.CylinderGeometry(0.77, 0.83, 0.18, 28);
  const rimGeo = new THREE.TorusGeometry(0.78, 0.06, 12, 28);
  rimGeo.rotateX(Math.PI / 2);
  const innerRimGeo = new THREE.TorusGeometry(0.61, 0.024, 8, 24);
  innerRimGeo.rotateX(Math.PI / 2);
  const decalGeo = new THREE.CircleGeometry(0.6, 28);
  decalGeo.rotateX(-Math.PI / 2);
  const previewRingGeo = new THREE.RingGeometry(0.85, 1.04, 28);
  previewRingGeo.rotateX(-Math.PI / 2);
  const coinEmblemGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.09, 16);
  coinEmblemGeo.rotateX(Math.PI / 2);
  const crystalGeo = new THREE.OctahedronGeometry(0.24, 0);
  const giftGeo = new THREE.BoxGeometry(0.36, 0.34, 0.36);
  const ribbonGeo = new THREE.BoxGeometry(0.4, 0.08, 0.4);
  const cloverLeafGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const starShape = createStarShape(0.3, 0.14, 5);
  const starGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  starGeo.center();
  const targetConeGeo = new THREE.ConeGeometry(0.28, 0.52, 14);
  targetConeGeo.rotateX(Math.PI);
  const barrierBarGeo = new THREE.BoxGeometry(1.15, 0.14, 0.14);
  geometries.push(
    baseFootGeo,
    padGeo,
    rimGeo,
    innerRimGeo,
    decalGeo,
    previewRingGeo,
    coinEmblemGeo,
    crystalGeo,
    giftGeo,
    ribbonGeo,
    cloverLeafGeo,
    starGeo,
    targetConeGeo,
    barrierBarGeo,
  );

  const plinthFootMat = new THREE.MeshStandardMaterial({
    color: theme.connectorMode === 'factory' ? '#1E293B' : '#E2E8F0',
    roughness: 0.48,
    metalness: theme.connectorMode === 'factory' ? 0.55 : 0.12,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: theme.rimColorHex ?? '#FFFFFF',
    roughness: 0.22,
    metalness: theme.connectorMode === 'factory' ? 0.52 : 0.14,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: theme.starRimHex ?? '#FFC414',
    roughness: 0.16,
    metalness: 0.84,
  });
  const creamWallMat = new THREE.MeshStandardMaterial({
    color: theme.shopWallHex ?? '#FFF7EA',
    roughness: 0.42,
  });
  const berryRoofMat = new THREE.MeshStandardMaterial({
    color: theme.shopRoofHex ?? '#FF2E54',
    roughness: 0.28,
  });
  const candyMintMat = new THREE.MeshStandardMaterial({ color: '#0CD47E', roughness: 0.3 });
  const candyBlueMat = new THREE.MeshStandardMaterial({ color: '#1F95FF', roughness: 0.3 });
  const portalMat = new THREE.MeshStandardMaterial({
    color: '#00E1FF',
    emissive: '#00A8E8',
    emissiveIntensity: 0.65,
    roughness: 0.18,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: '#7C3AED',
    emissive: '#5B21B6',
    emissiveIntensity: 0.32,
    roughness: 0.24,
  });
  const battleMat = new THREE.MeshStandardMaterial({
    color: '#FF6A1A',
    emissive: '#EA580C',
    emissiveIntensity: 0.32,
    roughness: 0.24,
  });
  const previewPathMat = new THREE.MeshBasicMaterial({
    color: '#FFD60A',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const previewEndingMat = new THREE.MeshStandardMaterial({
    color: '#FF2E54',
    emissive: '#FF2E54',
    emissiveIntensity: 0.55,
    roughness: 0.22,
  });
  const barrierMat = new THREE.MeshStandardMaterial({
    color: '#FF2E54',
    emissive: '#B91C1C',
    emissiveIntensity: 0.38,
    roughness: 0.3,
  });
  const boostHaloMat = new THREE.MeshBasicMaterial({
    color: '#FFD21F',
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });
  materials.push(
    plinthFootMat,
    rimMat,
    goldTrimMat,
    creamWallMat,
    berryRoofMat,
    candyMintMat,
    candyBlueMat,
    portalMat,
    hazardMat,
    battleMat,
    previewPathMat,
    previewEndingMat,
    barrierMat,
    boostHaloMat,
  );

  for (const tile of board.tiles) {
    const meta = TILE_TYPE_META[tile.type];
    const tg = new THREE.Group();
    tg.name = `BoardTile_${tile.id}`;
    tg.position.set(...tile.position);
    tileBaseY.set(tile.id, tile.position[1]);

    const foot = new THREE.Mesh(baseFootGeo, plinthFootMat);
    foot.position.y = -0.02;
    foot.receiveShadow = true;
    foot.castShadow = true;
    tg.add(foot);

    const padMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(meta.color),
      roughness: 0.28,
      metalness: 0.08,
    });
    materials.push(padMat);
    tilePadMats.set(tile.id, padMat);

    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.y = 0.07;
    pad.receiveShadow = true;
    pad.castShadow = true;
    tg.add(pad);

    const rim = new THREE.Mesh(rimGeo, tile.type === 'star' || tile.type === 'start' ? goldTrimMat : rimMat);
    rim.position.y = 0.148;
    tg.add(rim);

    const innerRim = new THREE.Mesh(innerRimGeo, goldTrimMat);
    innerRim.position.y = 0.162;
    tg.add(innerRim);

    const tex = getCachedTileTexture(tile.type, tile.mechanicTag);
    const decalMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.36,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    materials.push(decalMat);
    tileDecalMats.set(tile.id, decalMat);

    const decal = new THREE.Mesh(decalGeo, decalMat);
    decal.position.y = 0.168;
    decal.renderOrder = 2;
    decal.receiveShadow = true;
    tg.add(decal);

    const boostHalo = new THREE.Mesh(previewRingGeo, boostHaloMat);
    boostHalo.position.y = 0.182;
    boostHalo.visible = false;
    tg.add(boostHalo);
    tileBoostHalos.set(tile.id, boostHalo);

    const barrierGroup = new THREE.Group();
    const bar1 = new THREE.Mesh(barrierBarGeo, barrierMat);
    bar1.rotation.y = Math.PI / 4;
    const bar2 = new THREE.Mesh(barrierBarGeo, barrierMat);
    bar2.rotation.y = -Math.PI / 4;
    barrierGroup.add(bar1, bar2);
    barrierGroup.position.y = 0.36;
    barrierGroup.visible = false;
    tg.add(barrierGroup);
    tileBlockedMarkers.set(tile.id, barrierGroup);

    const pRing = new THREE.Mesh(previewRingGeo, previewPathMat);
    pRing.position.y = 0.186;
    pRing.visible = false;
    tg.add(pRing);
    tilePreviewRings.set(tile.id, pRing);

    const endMarker = new THREE.Mesh(targetConeGeo, previewEndingMat);
    endMarker.position.y = 1.84;
    endMarker.visible = false;
    tg.add(endMarker);
    tileEndingMarkers.set(tile.id, endMarker);

    // Distinct multi-part miniature landmarks
    if (tile.type === 'start') {
      const postGeo = new THREE.CylinderGeometry(0.065, 0.075, 1.38, 12);
      const finialGeo = new THREE.SphereGeometry(0.11, 10, 8);
      const bannerGeo = new THREE.BoxGeometry(1.56, 0.36, 0.12);
      const bannerTrimGeo = new THREE.BoxGeometry(1.62, 0.08, 0.15);
      geometries.push(postGeo, finialGeo, bannerGeo, bannerTrimGeo);
      [-0.78, 0.78].forEach((px) => {
        const post = new THREE.Mesh(postGeo, goldTrimMat);
        post.position.set(px, 0.85, -0.58);
        post.castShadow = true;
        const finial = new THREE.Mesh(finialGeo, berryRoofMat);
        finial.position.set(px, 1.6, -0.58);
        tg.add(post, finial);
      });
      const banner = new THREE.Mesh(bannerGeo, berryRoofMat);
      banner.position.set(0, 1.41, -0.58);
      banner.castShadow = true;
      const trim = new THREE.Mesh(bannerTrimGeo, goldTrimMat);
      trim.position.set(0, 1.6, -0.58);
      tg.add(banner, trim);
    } else if (tile.type === 'coin') {
      const coinGroup = new THREE.Group();
      const coin = new THREE.Mesh(coinEmblemGeo, goldTrimMat);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 8, 16), creamWallMat);
      geometries.push(rim.geometry);
      coinGroup.add(coin, rim);
      coinGroup.position.set(0.66, 0.68, -0.56);
      coinGroup.userData.baseY = 0.68;
      tg.add(coinGroup);
      rotatingProps.push(coinGroup);
    } else if (tile.type === 'item') {
      const giftGroup = new THREE.Group();
      const box = new THREE.Mesh(giftGeo, candyBlueMat);
      const ribbon = new THREE.Mesh(ribbonGeo, goldTrimMat);
      ribbon.position.y = 0.15;
      const bow = new THREE.Mesh(cloverLeafGeo, goldTrimMat);
      bow.position.y = 0.25;
      giftGroup.add(box, ribbon, bow);
      giftGroup.position.set(-0.68, 0.52, -0.52);
      giftGroup.userData.baseY = 0.52;
      tg.add(giftGroup);
      rotatingProps.push(giftGroup);
    } else if (tile.type === 'minus') {
      const crystal = new THREE.Mesh(crystalGeo, hazardMat);
      crystal.position.set(0.65, 0.61, -0.52);
      crystal.userData.baseY = 0.61;
      tg.add(crystal);
      rotatingProps.push(crystal);
    } else if (tile.type === 'shop') {
      const roofGeo = new THREE.ConeGeometry(0.52, 0.4, 4);
      const roofTrimGeo = new THREE.BoxGeometry(0.76, 0.07, 0.76);
      const stallGeo = new THREE.BoxGeometry(0.58, 0.46, 0.48);
      const counterGeo = new THREE.BoxGeometry(0.64, 0.08, 0.22);
      geometries.push(roofGeo, roofTrimGeo, stallGeo, counterGeo);
      const stall = new THREE.Mesh(stallGeo, creamWallMat);
      stall.position.set(0.8, 0.39, -0.68);
      stall.castShadow = true;
      const counter = new THREE.Mesh(counterGeo, goldTrimMat);
      counter.position.set(0.8, 0.42, -0.4);
      const roof = new THREE.Mesh(roofGeo, candyMintMat);
      roof.position.set(0.8, 0.8, -0.68);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      const roofTrim = new THREE.Mesh(roofTrimGeo, berryRoofMat);
      roofTrim.position.set(0.8, 0.62, -0.68);
      const signCoin = new THREE.Mesh(coinEmblemGeo, goldTrimMat);
      signCoin.scale.setScalar(0.68);
      signCoin.position.set(0.8, 1.16, -0.68);
      signCoin.userData.baseY = 1.16;
      tg.add(stall, counter, roof, roofTrim, signCoin);
      rotatingProps.push(signCoin);
    } else if (tile.type === 'thief-shop') {
      const roofGeo = new THREE.ConeGeometry(0.52, 0.4, 4);
      const stallGeo = new THREE.BoxGeometry(0.58, 0.46, 0.48);
      const maskGeo = new THREE.BoxGeometry(0.62, 0.18, 0.05);
      geometries.push(roofGeo, stallGeo, maskGeo);
      const stall = new THREE.Mesh(stallGeo, hazardMat);
      stall.position.set(0.8, 0.39, -0.68);
      stall.castShadow = true;
      const roof = new THREE.Mesh(roofGeo, berryRoofMat);
      roof.position.set(0.8, 0.8, -0.68);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      const mask = new THREE.Mesh(maskGeo, hazardMat);
      mask.position.set(0.8, 0.52, -0.42);
      const signStar = new THREE.Mesh(starGeo, goldTrimMat);
      signStar.scale.setScalar(0.62);
      signStar.position.set(0.8, 1.16, -0.68);
      signStar.userData.baseY = 1.16;
      tg.add(stall, roof, mask, signStar);
      rotatingProps.push(signStar);
    } else if (tile.type === 'warp') {
      const portalRingGeo = new THREE.TorusGeometry(0.34, 0.055, 10, 22);
      const innerRingGeo = new THREE.TorusGeometry(0.21, 0.04, 8, 18);
      const coreGeo = new THREE.OctahedronGeometry(0.11, 0);
      geometries.push(portalRingGeo, innerRingGeo, coreGeo);
      const portalGroup = new THREE.Group();
      const outer = new THREE.Mesh(portalRingGeo, portalMat);
      const inner = new THREE.Mesh(innerRingGeo, goldTrimMat);
      inner.rotation.y = Math.PI / 2;
      const core = new THREE.Mesh(coreGeo, creamWallMat);
      portalGroup.add(outer, inner, core);
      portalGroup.position.set(-0.68, 0.72, -0.52);
      portalGroup.userData.baseY = 0.72;
      tg.add(portalGroup);
      rotatingProps.push(portalGroup);
    } else if (tile.type === 'battle') {
      const battleCrest = new THREE.Group();
      const shield = new THREE.Mesh(crystalGeo, battleMat);
      shield.scale.set(0.85, 1.15, 0.5);
      const bladeA = new THREE.Mesh(ribbonGeo, creamWallMat);
      bladeA.scale.set(1.25, 0.55, 0.2);
      bladeA.rotation.z = Math.PI / 4;
      const bladeB = new THREE.Mesh(ribbonGeo, creamWallMat);
      bladeB.scale.set(1.25, 0.55, 0.2);
      bladeB.rotation.z = -Math.PI / 4;
      const hilt = new THREE.Mesh(coinEmblemGeo, goldTrimMat);
      hilt.scale.setScalar(0.5);
      battleCrest.add(shield, bladeA, bladeB, hilt);
      battleCrest.position.set(0.68, 0.68, -0.52);
      battleCrest.userData.baseY = 0.68;
      tg.add(battleCrest);
      rotatingProps.push(battleCrest);
    } else if (tile.type === 'lucky') {
      const clover = new THREE.Group();
      [
        [-0.1, 0.1],
        [0.1, 0.1],
        [-0.1, -0.1],
        [0.1, -0.1],
      ].forEach(([lx, ly]) => {
        const leaf = new THREE.Mesh(cloverLeafGeo, candyMintMat);
        leaf.position.set(lx, ly, 0);
        clover.add(leaf);
      });
      clover.position.set(-0.65, 0.68, -0.52);
      clover.userData.baseY = 0.68;
      tg.add(clover);
      rotatingProps.push(clover);
    } else if (tile.type === 'event') {
      const charm = new THREE.Mesh(starGeo, berryRoofMat);
      charm.scale.setScalar(0.68);
      charm.position.set(-0.65, 0.66, -0.52);
      charm.userData.baseY = 0.66;
      tg.add(charm);
      rotatingProps.push(charm);
    } else if (tile.type === 'chain-bonus') {
      const stack = new THREE.Group();
      const c1 = new THREE.Mesh(coinEmblemGeo, goldTrimMat);
      const c2 = new THREE.Mesh(coinEmblemGeo, goldTrimMat);
      c2.position.y = 0.24;
      c2.scale.setScalar(0.8);
      stack.add(c1, c2);
      stack.position.set(0.66, 0.6, -0.52);
      stack.userData.baseY = 0.6;
      tg.add(stack);
      rotatingProps.push(stack);
    } else if (tile.type === 'random-warp') {
      const vortex = new THREE.Mesh(crystalGeo, portalMat);
      vortex.scale.setScalar(1.08);
      vortex.position.set(-0.66, 0.68, -0.52);
      vortex.userData.baseY = 0.68;
      tg.add(vortex);
      rotatingProps.push(vortex);
    } else if (tile.type === 'coin-swap') {
      const twin = new THREE.Group();
      const leftC = new THREE.Mesh(coinEmblemGeo, berryRoofMat);
      leftC.position.x = -0.16;
      leftC.scale.setScalar(0.75);
      const rightC = new THREE.Mesh(coinEmblemGeo, goldTrimMat);
      rightC.position.x = 0.16;
      rightC.scale.setScalar(0.75);
      twin.add(leftC, rightC);
      twin.position.set(0.66, 0.66, -0.52);
      twin.userData.baseY = 0.66;
      tg.add(twin);
      rotatingProps.push(twin);
    } else if (tile.type === 'item-boost') {
      const superGift = new THREE.Group();
      const box = new THREE.Mesh(giftGeo, candyBlueMat);
      const crownStar = new THREE.Mesh(starGeo, goldTrimMat);
      crownStar.position.y = 0.36;
      crownStar.scale.setScalar(0.62);
      superGift.add(box, crownStar);
      superGift.position.set(-0.68, 0.56, -0.52);
      superGift.userData.baseY = 0.56;
      tg.add(superGift);
      rotatingProps.push(superGift);
    } else if (tile.type === 'route-shift') {
      const vane = new THREE.Mesh(crystalGeo, candyMintMat);
      vane.scale.set(0.95, 1.35, 0.95);
      vane.position.set(0.66, 0.68, -0.52);
      vane.userData.baseY = 0.68;
      tg.add(vane);
      rotatingProps.push(vane);
    } else if (tile.type === 'party-challenge') {
      const trophyStar = new THREE.Mesh(starGeo, battleMat);
      trophyStar.scale.setScalar(0.82);
      trophyStar.position.set(-0.66, 0.7, -0.52);
      trophyStar.userData.baseY = 0.7;
      tg.add(trophyStar);
      rotatingProps.push(trophyStar);
    }

    group.add(tg);
    tileVisuals.set(tile.id, tg);
  }

  // Moving 3D Star Shop Pavilion (Multi-Tier Pedestal + Fluted Columns + Scalloped Canopy + Orbiting Micro-Stars)
  const starShopGroup = new THREE.Group();
  starShopGroup.name = 'MovingStarShopPavilion';
  const shopSubBaseGeo = new THREE.CylinderGeometry(0.74, 0.84, 0.14, 16);
  const shopBaseGeo = new THREE.CylinderGeometry(0.62, 0.72, 0.24, 16);
  const shopPostGeo = new THREE.CylinderGeometry(0.055, 0.065, 1.18, 10);
  const capitalGeo = new THREE.CylinderGeometry(0.095, 0.06, 0.1, 10);
  const shopDomeGeo = new THREE.ConeGeometry(0.78, 0.68, 10);
  const domeRimGeo = new THREE.TorusGeometry(0.76, 0.06, 10, 24);
  domeRimGeo.rotateX(Math.PI / 2);
  const bigStarGeo = new THREE.ExtrudeGeometry(createStarShape(0.42, 0.19, 5), {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 3,
  });
  bigStarGeo.center();
  const microStarGeo = new THREE.OctahedronGeometry(0.09, 0);
  const starHighlightRingGeo = new THREE.TorusGeometry(0.96, 0.06, 10, 28);
  starHighlightRingGeo.rotateX(Math.PI / 2);
  geometries.push(
    shopSubBaseGeo,
    shopBaseGeo,
    shopPostGeo,
    capitalGeo,
    shopDomeGeo,
    domeRimGeo,
    bigStarGeo,
    microStarGeo,
    starHighlightRingGeo,
  );

  const shopOffset = new THREE.Group();
  shopOffset.position.set(0.88, 0.16, -0.96);
  starShopGroup.add(shopOffset);

  const shopSubBase = new THREE.Mesh(shopSubBaseGeo, goldTrimMat);
  shopSubBase.position.y = 0.07;
  shopSubBase.castShadow = true;
  const shopBase = new THREE.Mesh(shopBaseGeo, creamWallMat);
  shopBase.position.y = 0.22;
  shopBase.castShadow = true;
  shopOffset.add(shopSubBase, shopBase);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const px = Math.cos(a) * 0.45;
    const pz = Math.sin(a) * 0.45;
    const post = new THREE.Mesh(shopPostGeo, goldTrimMat);
    post.position.set(px, 0.85, pz);
    post.castShadow = true;
    const cap = new THREE.Mesh(capitalGeo, creamWallMat);
    cap.position.set(px, 1.4, pz);
    shopOffset.add(post, cap);
  }

  const domeRim = new THREE.Mesh(domeRimGeo, goldTrimMat);
  domeRim.position.y = 1.45;
  const shopDome = new THREE.Mesh(shopDomeGeo, berryRoofMat);
  shopDome.position.y = 1.76;
  shopDome.castShadow = true;
  shopOffset.add(domeRim, shopDome);

  const starBeacon = new THREE.Mesh(bigStarGeo, goldTrimMat);
  starBeacon.position.y = 2.52;
  starBeacon.castShadow = true;
  shopOffset.add(starBeacon);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const ms = new THREE.Mesh(microStarGeo, creamWallMat);
    ms.position.set(Math.cos(a) * 0.56, 0, Math.sin(a) * 0.56);
    starBeacon.add(ms);
  }

  const starHighlightRing = new THREE.Mesh(starHighlightRingGeo, goldTrimMat);
  starHighlightRing.position.y = 0.18;
  starShopGroup.add(starHighlightRing);
  group.add(starShopGroup);

  // Branch Arrows
  const arrowGroup = new THREE.Group();
  const arrowConeGeo = new THREE.ConeGeometry(0.24, 0.46, 12);
  arrowConeGeo.rotateX(Math.PI);
  geometries.push(arrowConeGeo);
  const arrowMat = new THREE.MeshStandardMaterial({
    color: '#FFE066',
    emissive: '#F59E0B',
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });
  materials.push(arrowMat);
  const branchArrows: THREE.Mesh[] = [
    new THREE.Mesh(arrowConeGeo, arrowMat),
    new THREE.Mesh(arrowConeGeo, arrowMat),
  ];
  branchArrows.forEach((a) => {
    a.visible = false;
    arrowGroup.add(a);
  });
  group.add(arrowGroup);

  // Pulse Shockwaves & Star Celebrations
  const pulseEffects: TilePulseEffect[] = [];
  const starCelebrations: StarCelebrationEffect[] = [];
  const pulseRingGeo = new THREE.RingGeometry(0.55, 0.85, 28);
  pulseRingGeo.rotateX(-Math.PI / 2);
  const particleGeo = new THREE.SphereGeometry(0.09, 8, 6);
  geometries.push(pulseRingGeo, particleGeo);

  const triggerTilePulse = (tileId: string, colorHex = '#FFD21F') => {
    const tile = tileMap.get(tileId);
    if (!tile) return;

    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(pulseRingGeo, ringMat);
    ring.position.set(tile.position[0], tile.position[1] + 0.2, tile.position[2]);
    group.add(ring);

    const particles: THREE.Mesh[] = [];
    const particleDirs: THREE.Vector3[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(particleGeo, ringMat);
      p.position.set(tile.position[0], tile.position[1] + 0.4, tile.position[2]);
      group.add(p);
      particles.push(p);
      particleDirs.push(new THREE.Vector3(Math.cos(a) * 1.4, 1.5, Math.sin(a) * 1.4));
    }

    pulseEffects.push({
      tileId,
      startMs: performance.now(),
      ring,
      ringMat,
      particles,
      particleDirs,
    });
  };

  const triggerStarCelebration = (worldPos: THREE.Vector3) => {
    const starMat = new THREE.MeshStandardMaterial({
      color: '#FFD51F',
      emissive: '#FF9800',
      emissiveIntensity: 0.65,
      roughness: 0.14,
      metalness: 0.85,
      transparent: true,
      opacity: 1,
    });
    const starMesh = new THREE.Mesh(bigStarGeo, starMat);
    starMesh.position.set(worldPos.x, worldPos.y + 1.25, worldPos.z);
    starMesh.scale.setScalar(0.95);
    group.add(starMesh);

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#FFE066',
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(pulseRingGeo, ringMat);
    ringMesh.position.set(worldPos.x, worldPos.y + 0.1, worldPos.z);
    group.add(ringMesh);

    const sparkles: THREE.Mesh[] = [];
    const sparkleDirs: THREE.Vector3[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const s = new THREE.Mesh(particleGeo, ringMat);
      s.position.set(worldPos.x, worldPos.y + 1.15, worldPos.z);
      group.add(s);
      sparkles.push(s);
      sparkleDirs.push(
        new THREE.Vector3(Math.cos(a) * 2.1, 1.7 + (i % 3) * 0.4, Math.sin(a) * 2.1),
      );
    }

    starCelebrations.push({
      startMs: performance.now(),
      origin: worldPos.clone(),
      starMesh,
      ringMesh,
      starMat,
      ringMat,
      sparkles,
      sparkleDirs,
    });
  };

  const desiredStarShopPos = new THREE.Vector3();
  const setActiveStarTile = (tileId: string) => {
    const t = tileMap.get(tileId);
    if (t) {
      desiredStarShopPos.set(...t.position);
      if (starShopGroup.position.lengthSq() === 0) {
        starShopGroup.position.copy(desiredStarShopPos);
      }
    }
  };
  setActiveStarTile(board.starCandidateTileIds[0] ?? board.startTileId);

  const setBranchIndicators = (branchTileIds: string[]) => {
    branchArrows.forEach((arrow, i) => {
      const targetId = branchTileIds[i];
      const targetTile = targetId ? tileMap.get(targetId) : undefined;
      if (targetTile) {
        arrow.visible = true;
        arrow.position.set(
          targetTile.position[0],
          targetTile.position[1] + 1.45,
          targetTile.position[2],
        );
        arrow.userData.baseY = targetTile.position[1] + 1.45;
      } else {
        arrow.visible = false;
      }
    });
  };

  const setPreviewPath = (pathTileIds: string[], endingTileIds: string[]) => {
    const pathSet = new Set(pathTileIds);
    const endingSet = new Set(endingTileIds);
    for (const [id, ring] of tilePreviewRings.entries()) {
      ring.visible = pathSet.has(id);
    }
    for (const [id, marker] of tileEndingMarkers.entries()) {
      marker.visible = endingSet.has(id);
    }
  };

  const refreshTileVisuals = (
    tiles: BoardTileDefinition[],
    blockedTileIds: string[],
    boostedTileIds: string[] = [],
  ) => {
    const blockedSet = new Set(blockedTileIds);
    const boostedSet = new Set(boostedTileIds);
    for (const tile of tiles) {
      tileMap.set(tile.id, tile);
      const padMat = tilePadMats.get(tile.id);
      const decalMat = tileDecalMats.get(tile.id);
      const meta = TILE_TYPE_META[tile.type];
      if (padMat && meta) {
        padMat.color.set(meta.color);
      }
      if (decalMat) {
        const tex = getCachedTileTexture(tile.type, tile.mechanicTag);
        if (decalMat.map !== tex) {
          decalMat.map = tex;
          decalMat.needsUpdate = true;
        }
      }
      const barrier = tileBlockedMarkers.get(tile.id);
      if (barrier) {
        barrier.visible = blockedSet.has(tile.id);
      }
      const halo = tileBoostHalos.get(tile.id);
      if (halo) {
        halo.visible = boostedSet.has(tile.id);
      }
    }
  };

  const update = (elapsed: number, delta: number) => {
    const dt = Math.min(delta, 0.05);
    const now = performance.now();

    starShopGroup.position.lerp(desiredStarShopPos, 1 - Math.exp(-5 * dt));
    starBeacon.rotation.y = elapsed * 1.5;
    starBeacon.position.y = 2.35 + Math.sin(elapsed * 2.5) * 0.14;

    for (const prop of rotatingProps) {
      prop.rotation.y = elapsed * 1.55;
      const baseY = prop.userData.baseY as number | undefined;
      if (baseY !== undefined) {
        prop.position.y = baseY + Math.sin(elapsed * 2.2 + prop.position.x) * 0.06;
      }
    }

    for (const arrow of branchArrows) {
      if (arrow.visible) {
        const baseY = arrow.userData.baseY as number;
        arrow.position.y = baseY + Math.sin(elapsed * 5.2) * 0.16;
      }
    }

    for (const marker of tileEndingMarkers.values()) {
      if (marker.visible) {
        marker.position.y = 1.82 + Math.sin(elapsed * 6) * 0.18;
        marker.rotation.y = elapsed * 2.5;
      }
    }

    for (let i = pulseEffects.length - 1; i >= 0; i--) {
      const fx = pulseEffects[i];
      const t = Math.min(1, (now - fx.startMs) / 620);
      const tg = tileVisuals.get(fx.tileId);
      const baseY = tileBaseY.get(fx.tileId);
      if (tg && baseY !== undefined) {
        tg.position.y = baseY - Math.sin(t * Math.PI) * 0.14;
      }

      fx.ring.scale.setScalar(1 + t * 1.65);
      fx.ringMat.opacity = (1 - t) * 0.88;

      const tile = tileMap.get(fx.tileId);
      if (tile) {
        fx.particles.forEach((p, idx) => {
          const dir = fx.particleDirs[idx];
          p.position.set(
            tile.position[0] + dir.x * t,
            tile.position[1] + 0.25 + dir.y * t - 1.6 * t * t,
            tile.position[2] + dir.z * t,
          );
          p.scale.setScalar(Math.max(0.01, 1 - t));
        });
      }

      if (t >= 1) {
        if (tg && baseY !== undefined) tg.position.y = baseY;
        group.remove(fx.ring);
        fx.particles.forEach((p) => group.remove(p));
        fx.ringMat.dispose();
        pulseEffects.splice(i, 1);
      }
    }

    for (let i = starCelebrations.length - 1; i >= 0; i--) {
      const sc = starCelebrations[i];
      const t = Math.min(1, (now - sc.startMs) / 1450);
      const easeOut = 1 - Math.pow(1 - t, 3);
      sc.starMesh.position.y = sc.origin.y + 1.2 + easeOut * 1.65;
      sc.starMesh.rotation.y = elapsed * 5.2;
      const popScale = t < 0.25 ? 0.5 + (t / 0.25) * 0.9 : 1.4 - (t - 0.25) * 0.45;
      sc.starMesh.scale.setScalar(Math.max(0.05, popScale));
      sc.starMat.opacity = t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.28) : 1;

      sc.ringMesh.scale.setScalar(1 + easeOut * 2.4);
      sc.ringMat.opacity = Math.max(0, (1 - t) * 0.9);

      sc.sparkles.forEach((sp, idx) => {
        const dir = sc.sparkleDirs[idx];
        sp.position.set(
          sc.origin.x + dir.x * easeOut,
          sc.origin.y + 1.1 + dir.y * easeOut - 1.8 * t * t,
          sc.origin.z + dir.z * easeOut,
        );
        sp.scale.setScalar(Math.max(0.01, 1.15 * (1 - t)));
      });

      if (t >= 1) {
        group.remove(sc.starMesh);
        group.remove(sc.ringMesh);
        sc.sparkles.forEach((sp) => group.remove(sp));
        sc.starMat.dispose();
        sc.ringMat.dispose();
        starCelebrations.splice(i, 1);
      }
    }
  };

  const dispose = () => {
    for (const fx of pulseEffects) fx.ringMat.dispose();
    for (const sc of starCelebrations) {
      sc.starMat.dispose();
      sc.ringMat.dispose();
    }
  };

  return {
    tileVisuals,
    tileMap,
    starShopGroup,
    setActiveStarTile,
    setBranchIndicators,
    setPreviewPath,
    refreshTileVisuals,
    triggerTilePulse,
    triggerStarCelebration,
    update,
    dispose,
  };
}
