import * as THREE from 'three';
import { BOARD_CONFIGS } from '../BoardConfig';
import type { BoardDefinition } from '../types';
import { createSharedTileVisualSuite } from './TileVisualFactory';
import type {
  BoardEnvironmentHandles,
  BoardSkyLightingState,
  ObstacleCylinder,
} from './types';

const UNDERSEA_OBSTACLES: ObstacleCylinder[] = [
  { x: -3.4, z: -13.4, radius: 2.4, topY: 5.9 },
  { x: 12.6, z: -7.2, radius: 1.5, topY: 3.1 },
  { x: -12.6, z: -5.8, radius: 1.4, topY: 2.9 },
  { x: 3.8, z: -3.2, radius: 1.25, topY: 2.2 },
];

function getPearlKingdomGroundY(x: number, z: number): number {
  const dxPalace = x + 6.2;
  const dzPalace = z + 7.8;
  if ((dxPalace * dxPalace) / (8.6 * 8.6) + (dzPalace * dzPalace) / (5.6 * 5.6) < 1) return 0.72;
  const dxNe = x - 7.4;
  const dzNe = z + 7.2;
  if ((dxNe * dxNe) / (8.2 * 8.2) + (dzNe * dzNe) / (5.8 * 5.8) < 1) return 0.79;
  const dxSe = x - 9.2;
  const dzSe = z - 5.2;
  if ((dxSe * dxSe) / (6.6 * 6.6) + (dzSe * dzSe) / (6.2 * 6.2) < 1) return 0.59;
  const dxSouth = x - 0.8;
  const dzSouth = z - 8.2;
  if ((dxSouth * dxSouth) / (6.8 * 6.8) + (dzSouth * dzSouth) / (5.2 * 5.2) < 1) return 0.59;
  const dxWest = x + 9.8;
  const dzWest = z - 5.8;
  if ((dxWest * dxWest) / (6.8 * 6.8) + (dzWest * dzWest) / (6.6 * 6.6) < 1) return 0.45;
  return -0.35;
}

export function createPearlKingdomEnvironment(
  board: BoardDefinition,
  maxAnisotropy: number,
): BoardEnvironmentHandles {
  const group = new THREE.Group();
  group.name = 'UnderseaPearlKingdomRoot';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  // 1. Deep Ocean Abyssal Gradient Dome
  const skyGeo = new THREE.SphereGeometry(82, 32, 24);
  geometries.push(skyGeo);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#0284C7') },
      midColor: { value: new THREE.Color('#0E7490') },
      bottomColor: { value: new THREE.Color('#0F172A') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = mix(bottomColor, midColor, smoothstep(-0.2, 0.25, h));
        col = mix(col, topColor, smoothstep(0.25, 0.8, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  materials.push(skyMat);
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // 2. Deep Ocean Trench Seabed + Three Sculpted Coral Reef Peninsulas (Starfish / Horseshoe Atoll)
  const seaFloorGeo = new THREE.CircleGeometry(70, 52);
  seaFloorGeo.rotateX(-Math.PI / 2);
  geometries.push(seaFloorGeo);

  const seaFloorMat = new THREE.MeshStandardMaterial({ color: '#0B3660', roughness: 0.88 });
  const abyssTrenchMat = new THREE.MeshStandardMaterial({
    color: '#0F172A',
    emissive: '#0891B2',
    emissiveIntensity: 0.14,
    roughness: 0.72,
  });
  const pearlSandMat = new THREE.MeshStandardMaterial({ color: '#BAE6FD', roughness: 0.65 });
  const coralPinkMat = new THREE.MeshStandardMaterial({ color: '#FB7185', roughness: 0.4 });
  const coralTealMat = new THREE.MeshStandardMaterial({
    color: '#2DD4BF',
    emissive: '#0D9488',
    emissiveIntensity: 0.24,
    roughness: 0.36,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#A855F7',
    emissive: '#7E22CE',
    emissiveIntensity: 0.55,
    roughness: 0.16,
  });
  const pearlMat = new THREE.MeshPhysicalMaterial({
    color: '#FFF1F2',
    roughness: 0.12,
    metalness: 0.15,
    clearcoat: 1.0,
  });
  const kelpMat = new THREE.MeshStandardMaterial({ color: '#10B981', roughness: 0.55 });
  materials.push(
    seaFloorMat,
    abyssTrenchMat,
    pearlSandMat,
    coralPinkMat,
    coralTealMat,
    crystalMat,
    pearlMat,
    kelpMat,
  );

  const seaFloor = new THREE.Mesh(seaFloorGeo, seaFloorMat);
  seaFloor.position.y = -0.45;
  seaFloor.receiveShadow = true;
  group.add(seaFloor);

  // Sunken Abyss Trench Ring in center
  const trenchGeo = new THREE.CircleGeometry(5.8, 32);
  trenchGeo.rotateX(-Math.PI / 2);
  geometries.push(trenchGeo);
  const trenchMesh = new THREE.Mesh(trenchGeo, abyssTrenchMat);
  trenchMesh.position.set(2.2, -0.41, -1.6);
  group.add(trenchMesh);

  // 3 Distinct Sculpted Coral Peninsula Lobes + South Lagoon Entrance Deck
  const lobeGeo = new THREE.CylinderGeometry(1, 1.15, 1, 24);
  geometries.push(lobeGeo);
  const reefLobes: {
    x: number;
    y: number;
    z: number;
    rx: number;
    ry: number;
    rz: number;
    mat: THREE.Material;
  }[] = [
    // South Entrance Lagoon Shelf (u00, u24..u27 + front lineup -> top = 0.59 < 0.65)
    { x: 0.8, y: 0.25, z: 8.2, rx: 6.8, ry: 0.68, rz: 5.2, mat: pearlSandMat },
    // South-East Coral Reef Spur (u01..u05 -> top = 0.59 < 0.65)
    { x: 9.2, y: 0.25, z: 5.2, rx: 6.6, ry: 0.68, rz: 6.2, mat: pearlSandMat },
    // North-East Barrier Reef Spur (u06..u11 -> top = 0.79 < 0.85)
    { x: 7.4, y: 0.36, z: -7.2, rx: 8.2, ry: 0.86, rz: 5.8, mat: coralTealMat },
    // North Sunken Pearl Palace Dome (u12..u16 -> top = 0.72 < 0.75)
    { x: -6.2, y: 0.32, z: -7.8, rx: 8.6, ry: 0.8, rz: 5.6, mat: coralTealMat },
    // Far-West Crescent Atoll Arm (u17..u23 -> top = 0.45 < 0.50)
    { x: -9.8, y: 0.16, z: 5.8, rx: 6.8, ry: 0.58, rz: 6.6, mat: pearlSandMat },
  ];

  for (const l of reefLobes) {
    const mesh = new THREE.Mesh(lobeGeo, l.mat);
    mesh.position.set(l.x, l.y, l.z);
    mesh.scale.set(l.rx, l.ry, l.rz);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // 3. Sunken Mother-of-Pearl Palace Landmark with Fluted Fins & Pearl Lanterns
  const palaceGroup = new THREE.Group();
  palaceGroup.position.set(-3.4, 1.45, -13.4);
  group.add(palaceGroup);

  const domeGeo = new THREE.SphereGeometry(1.55, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const spireGeo = new THREE.ConeGeometry(0.42, 1.85, 12);
  const crownPearlGeo = new THREE.SphereGeometry(0.45, 16, 14);
  const collarRingGeo = new THREE.TorusGeometry(1.64, 0.08, 10, 26);
  collarRingGeo.rotateX(Math.PI / 2);
  const shellFinGeo = new THREE.BoxGeometry(0.14, 1.35, 0.42);
  const lanternPearlGeo = new THREE.SphereGeometry(0.18, 12, 10);
  const palaceBaseGeo = new THREE.CylinderGeometry(1.6, 1.8, 1.4, 18);
  geometries.push(
    domeGeo,
    spireGeo,
    crownPearlGeo,
    collarRingGeo,
    shellFinGeo,
    lanternPearlGeo,
    palaceBaseGeo,
  );

  const mainDome = new THREE.Mesh(domeGeo, pearlMat);
  mainDome.position.y = 1.4;
  mainDome.castShadow = true;
  const baseRing = new THREE.Mesh(palaceBaseGeo, coralTealMat);
  baseRing.position.y = 0.7;
  const domeCollar = new THREE.Mesh(collarRingGeo, coralPinkMat);
  domeCollar.position.y = 1.42;
  const crownPearl = new THREE.Mesh(crownPearlGeo, pearlMat);
  crownPearl.position.y = 3.25;
  palaceGroup.add(baseRing, domeCollar, mainDome, crownPearl);

  for (let f = 0; f < 6; f++) {
    const a = (f / 6) * Math.PI * 2;
    const fin = new THREE.Mesh(shellFinGeo, coralPinkMat);
    fin.position.set(Math.cos(a) * 1.48, 2.0, Math.sin(a) * 1.48);
    fin.rotation.y = -a;
    fin.rotation.z = 0.35;
    palaceGroup.add(fin);
  }

  [
    [-1.65, 0.5],
    [1.65, 0.5],
  ].forEach(([tx, tz]) => {
    const tower = new THREE.Mesh(spireGeo, coralPinkMat);
    tower.position.set(tx, 1.35, tz);
    tower.castShadow = true;
    const lantern = new THREE.Mesh(lanternPearlGeo, pearlMat);
    lantern.position.set(tx, 2.38, tz);
    palaceGroup.add(tower, lantern);
  });

  // 4. Crystal Cavern Arch with Spikes + Coral Reefs + Swaying Kelp
  const crystalArchGeo = new THREE.TorusGeometry(2.1, 0.18, 8, 18, Math.PI);
  const archSpikeGeo = new THREE.ConeGeometry(0.16, 0.65, 6);
  const coralBranchGeo = new THREE.CylinderGeometry(0.08, 0.16, 1.0, 8);
  const kelpBladeGeo = new THREE.ConeGeometry(0.18, 1.65, 6);
  geometries.push(crystalArchGeo, archSpikeGeo, coralBranchGeo, kelpBladeGeo);

  const cavernArchGroup = new THREE.Group();
  const cavernArch = new THREE.Mesh(crystalArchGeo, crystalMat);
  cavernArchGroup.add(cavernArch);
  for (let s = 0; s < 5; s++) {
    const angle = 0.35 + (s / 4) * (Math.PI - 0.7);
    const spike = new THREE.Mesh(archSpikeGeo, coralTealMat);
    spike.position.set(Math.cos(angle) * 2.24, Math.sin(angle) * 2.24, 0);
    spike.rotation.z = angle - Math.PI / 2;
    cavernArchGroup.add(spike);
  }
  cavernArchGroup.position.set(3.8, -0.05, -3.2);
  cavernArchGroup.rotation.y = -0.6;
  group.add(cavernArchGroup);

  [
    [12.6, 0.8, -7.2, 1.2],
    [-12.6, 0.75, -5.8, 1.1],
    [13.4, 0.65, 4.4, 0.95],
    [-14.2, 0.5, 1.8, 0.9],
    [-11.0, 0.4, 9.2, 0.85],
    [7.8, 0.55, 10.2, 0.85],
  ].forEach(([cx, cy, cz, cs], idx) => {
    const cg = new THREE.Group();
    for (let b = 0; b < 3; b++) {
      const br = new THREE.Mesh(
        coralBranchGeo,
        (idx + b) % 2 === 0 ? coralPinkMat : coralTealMat,
      );
      br.position.set((b - 1) * 0.24, 0.45, 0);
      br.rotation.z = (b - 1) * 0.32;
      cg.add(br);
    }
    cg.position.set(cx, cy, cz);
    cg.scale.setScalar(cs);
    group.add(cg);
  });

  const kelpList: { mesh: THREE.Mesh; phase: number }[] = [];
  [
    [2.5, 0.28, 3.6],
    [-2.4, 0.28, 2.0],
    [1.8, -0.25, -0.8],
    [-6.8, 0.28, 1.2],
  ].forEach(([kx, ky, kz], idx) => {
    const k = new THREE.Mesh(kelpBladeGeo, kelpMat);
    k.position.set(kx, ky + 0.78, kz);
    group.add(k);
    kelpList.push({ mesh: k, phase: idx * 1.1 });
  });

  // 5. Instanced Rising Bubbles + Orbiting Low-Poly Fish School
  const bubbleCount = 36;
  const bubbleGeo = new THREE.SphereGeometry(0.1, 8, 8);
  const bubbleMat = new THREE.MeshBasicMaterial({
    color: '#E0F2FE',
    transparent: true,
    opacity: 0.7,
  });
  geometries.push(bubbleGeo);
  materials.push(bubbleMat);
  const bubblesMesh = new THREE.InstancedMesh(bubbleGeo, bubbleMat, bubbleCount);
  const bubbleBases: { x: number; y: number; z: number; phase: number; speed: number }[] = [];
  const bubbleDummy = new THREE.Object3D();
  for (let i = 0; i < bubbleCount; i++) {
    const a = (i / bubbleCount) * Math.PI * 2;
    const r = 3.2 + (i % 6) * 2.1;
    bubbleBases.push({
      x: Math.cos(a) * r,
      y: 0.5 + (i % 5) * 0.6,
      z: Math.sin(a) * r,
      phase: i * 0.4,
      speed: 0.45 + (i % 3) * 0.18,
    });
  }
  group.add(bubblesMesh);

  const fishCount = 12;
  const fishGeo = new THREE.ConeGeometry(0.14, 0.46, 6);
  fishGeo.rotateX(Math.PI / 2);
  const fishMat = new THREE.MeshStandardMaterial({
    color: '#FBBF24',
    emissive: '#F59E0B',
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });
  geometries.push(fishGeo);
  materials.push(fishMat);
  const fishMesh = new THREE.InstancedMesh(fishGeo, fishMat, fishCount);
  group.add(fishMesh);

  // 6. Shared Tiles + Giant Pearl Shells, Current Rings, Sea Portals
  const suite = createSharedTileVisualSuite({
    group,
    board,
    maxAnisotropy,
    geometries,
    materials,
    textures,
    theme: {
      rimColorHex: '#A5F3FC',
      starRimHex: '#FDE047',
      shopRoofHex: '#06B6D4',
      shopWallHex: '#ECFEFF',
      connectorMode: 'undersea',
    },
  });

  const clamShellGeo = new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const clamPearlGeo = new THREE.SphereGeometry(0.14, 12, 10);
  const portalRingGeo = new THREE.TorusGeometry(0.96, 0.055, 8, 22);
  portalRingGeo.rotateX(Math.PI / 2);
  geometries.push(clamShellGeo, clamPearlGeo, portalRingGeo);

  const pearlShellBeacons: { mesh: THREE.Group; baseY: number; phase: number }[] = [];
  const currentRings: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];

  for (const tile of board.tiles) {
    if (tile.mechanicTag === 'pearl-shell') {
      const cg = new THREE.Group();
      const shell = new THREE.Mesh(clamShellGeo, coralPinkMat);
      shell.rotation.x = Math.PI;
      const pearl = new THREE.Mesh(clamPearlGeo, pearlMat);
      pearl.position.y = 0.08;
      cg.add(shell, pearl);
      cg.position.set(tile.position[0] + 0.72, tile.position[1] + 0.48, tile.position[2] - 0.62);
      group.add(cg);
      pearlShellBeacons.push({ mesh: cg, baseY: tile.position[1] + 0.48, phase: tile.index });
    }
    if (tile.mechanicTag === 'current-boost' || tile.mechanicTag === 'sea-portal') {
      const ring = new THREE.Mesh(
        portalRingGeo,
        tile.mechanicTag === 'sea-portal' ? crystalMat : coralTealMat,
      );
      ring.position.set(tile.position[0], tile.position[1] + 0.26, tile.position[2]);
      group.add(ring);
      currentRings.push({ mesh: ring, baseY: tile.position[1] + 0.26, phase: tile.index });
    }
  }

  const setRoundTheme = (round: number, totalRounds: number) => {
    const progress = totalRounds > 1 ? (round - 1) / (totalRounds - 1) : 0;
    if (round >= totalRounds && totalRounds >= 3) {
      skyMat.uniforms.topColor.value.set('#312E81');
      skyMat.uniforms.midColor.value.set('#0E7490');
      skyMat.uniforms.bottomColor.value.set('#090D1F');
    } else if (progress >= 0.6) {
      skyMat.uniforms.topColor.value.set('#0891B2');
      skyMat.uniforms.midColor.value.set('#6D28D9');
      skyMat.uniforms.bottomColor.value.set('#0F172A');
    } else {
      skyMat.uniforms.topColor.value.set('#0284C7');
      skyMat.uniforms.midColor.value.set('#0E7490');
      skyMat.uniforms.bottomColor.value.set('#0F172A');
    }
  };

  const getSkyLightingState = (round: number, totalRounds: number): BoardSkyLightingState => {
    const progress = totalRounds > 1 ? (round - 1) / (totalRounds - 1) : 0;
    if (round >= totalRounds && totalRounds >= 3) {
      return {
        backgroundHex: '#0F172A',
        fogHex: '#1E1B4B',
        fogDensity: 0.0078,
        sunHex: '#A5F3FC',
        hemiHex: '#67E8F9',
        rimHex: '#C084FC',
      };
    }
    if (progress >= 0.5) {
      return {
        backgroundHex: '#0E7490',
        fogHex: '#155E75',
        fogDensity: 0.0078,
        sunHex: '#CFFAFE',
        hemiHex: '#67E8F9',
        rimHex: '#F472B6',
      };
    }
    return {
      backgroundHex: '#0284C7',
      fogHex: '#0891B2',
      fogDensity: 0.0074,
      sunHex: '#E0F2FE',
      hemiHex: '#67E8F9',
      rimHex: '#2DD4BF',
    };
  };

  const cfg = BOARD_CONFIGS['undersea-pearl-kingdom'];
  const overviewTarget = new THREE.Vector3(...cfg.overviewCamera.target);
  const overviewPos = new THREE.Vector3(...cfg.overviewCamera.position);

  return {
    group,
    tileVisuals: suite.tileVisuals,
    starShopGroup: suite.starShopGroup,
    setActiveStarTile: suite.setActiveStarTile,
    setBranchIndicators: suite.setBranchIndicators,
    setPreviewPath: suite.setPreviewPath,
    setRoundTheme,
    refreshTileVisuals: suite.refreshTileVisuals,
    triggerTilePulse: suite.triggerTilePulse,
    triggerStarCelebration: suite.triggerStarCelebration,
    getGroundY: getPearlKingdomGroundY,
    getCameraObstacles: () => UNDERSEA_OBSTACLES,
    getOverviewCamera: () => ({ target: overviewTarget, position: overviewPos }),
    getLineupAnchor: () => [0.6, 0.6, 12.2],
    getSkyLightingState,
    update: (elapsed: number, delta: number) => {
      suite.update(elapsed, delta);

      for (const k of kelpList) {
        k.mesh.rotation.z = Math.sin(elapsed * 1.4 + k.phase) * 0.16;
      }
      for (const ps of pearlShellBeacons) {
        ps.mesh.position.y = ps.baseY + Math.sin(elapsed * 2.2 + ps.phase) * 0.08;
        ps.mesh.rotation.y = elapsed * 1.1 + ps.phase;
      }
      for (const cr of currentRings) {
        cr.mesh.position.y = cr.baseY + Math.sin(elapsed * 2.8 + cr.phase) * 0.07;
        cr.mesh.rotation.z = elapsed * 1.5;
      }

      for (let i = 0; i < bubbleCount; i++) {
        const bb = bubbleBases[i];
        const rise = (elapsed * bb.speed + bb.phase) % 4.5;
        bubbleDummy.position.set(
          bb.x + Math.sin(elapsed * 1.6 + bb.phase) * 0.25,
          bb.y + rise,
          bb.z + Math.cos(elapsed * 1.4 + bb.phase) * 0.25,
        );
        bubbleDummy.scale.setScalar(0.75 + Math.sin(elapsed * 3 + bb.phase) * 0.25);
        bubbleDummy.updateMatrix();
        bubblesMesh.setMatrixAt(i, bubbleDummy.matrix);
      }
      bubblesMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < fishCount; i++) {
        const angle = elapsed * 0.42 + (i / fishCount) * Math.PI * 2;
        const r = 15.6 + (i % 3) * 1.2;
        const fx = Math.cos(angle) * r;
        const fz = Math.sin(angle) * r;
        const fy = 1.15 + Math.sin(elapsed * 1.8 + i) * 0.35;
        bubbleDummy.position.set(fx, fy, fz);
        bubbleDummy.rotation.set(0, -angle, 0);
        bubbleDummy.scale.setScalar(1);
        bubbleDummy.updateMatrix();
        fishMesh.setMatrixAt(i, bubbleDummy.matrix);
      }
      fishMesh.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      suite.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
