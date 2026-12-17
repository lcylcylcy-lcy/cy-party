import * as THREE from 'three';
import { BOARD_CONFIGS } from '../BoardConfig';
import type { BoardDefinition } from '../types';
import { createSharedTileVisualSuite } from './TileVisualFactory';
import type {
  BoardEnvironmentHandles,
  BoardSkyLightingState,
  ObstacleCylinder,
} from './types';

const CLOUD_OBSTACLES: ObstacleCylinder[] = [
  { x: -2.6, z: -14.8, radius: 2.35, topY: 7.4 },
  { x: 13.8, z: 0.4, radius: 1.5, topY: 3.4 },
  { x: -12.0, z: -5.4, radius: 1.4, topY: 4.1 },
  { x: 3.2, z: -2.2, radius: 1.2, topY: 4.0 },
  { x: -6.0, z: 2.6, radius: 1.2, topY: 3.7 },
];

function getCloudKingdomGroundY(x: number, z: number): number {
  const dxNorth = x + 3.2;
  const dzNorth = z + 8.6;
  if ((dxNorth * dxNorth) / (10.6 * 10.6) + (dzNorth * dzNorth) / (5.2 * 5.2) < 1) return 2.36;
  const dxEast = x - 10.6;
  const dzEast = z + 1.4;
  if ((dxEast * dxEast) / (5.4 * 5.4) + (dzEast * dzEast) / (8.6 * 8.6) < 1) return 1.22;
  const dxSouth = x + 0.6;
  const dzSouth = z - 9.2;
  if ((dxSouth * dxSouth) / (10.2 * 10.2) + (dzSouth * dzSouth) / (4.8 * 4.8) < 1) return 0.8;
  const dxWest = x + 11.4;
  const dzWest = z - 5.4;
  if ((dxWest * dxWest) / (5.6 * 5.6) + (dzWest * dzWest) / (7.4 * 7.4) < 1) return 0.84;
  return -2.4;
}

export function createCloudKingdomEnvironment(
  board: BoardDefinition,
  maxAnisotropy: number,
): BoardEnvironmentHandles {
  const group = new THREE.Group();
  group.name = 'DreamyCloudKingdomRoot';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  // 1. Deep Twilight-Cerulean Starlight Sky Dome (rich contrast, zero glare blowout)
  const skyGeo = new THREE.SphereGeometry(84, 32, 24);
  geometries.push(skyGeo);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#0F172A') },
      midColor: { value: new THREE.Color('#1E3A8A') },
      bottomColor: { value: new THREE.Color('#4338CA') },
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

  // 2. Deep Twilight Cloud Abyss Sea below the separated sky islands
  const cloudSeaGeo = new THREE.CircleGeometry(72, 48);
  cloudSeaGeo.rotateX(-Math.PI / 2);
  geometries.push(cloudSeaGeo);
  const cloudSeaMat = new THREE.MeshStandardMaterial({
    color: '#312E81',
    roughness: 0.94,
    metalness: 0.04,
  });
  materials.push(cloudSeaMat);
  const cloudSea = new THREE.Mesh(cloudSeaGeo, cloudSeaMat);
  cloudSea.position.y = -3.4;
  cloudSea.receiveShadow = true;
  group.add(cloudSea);

  // 3. Separated Floating Sky Islands (Deep Lavender Stone + Vibrant Teal/Sky Decks)
  const skyTurfMat = new THREE.MeshStandardMaterial({ color: '#0EA5E9', roughness: 0.56 });
  const summitTurfMat = new THREE.MeshStandardMaterial({ color: '#2DD4BF', roughness: 0.52 });
  const softCloudMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.82 });
  const undersideRockMat = new THREE.MeshStandardMaterial({ color: '#5B21B6', roughness: 0.78 });
  const templeWallMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.45 });
  const templeGoldMat = new THREE.MeshStandardMaterial({
    color: '#F59E0B',
    roughness: 0.22,
    metalness: 0.8,
  });
  const rainbowBandMats = [
    new THREE.MeshStandardMaterial({ color: '#F43F5E', roughness: 0.34 }),
    new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.34 }),
    new THREE.MeshStandardMaterial({ color: '#10B981', roughness: 0.34 }),
    new THREE.MeshStandardMaterial({ color: '#38BDF8', roughness: 0.34 }),
  ];
  materials.push(
    skyTurfMat,
    summitTurfMat,
    softCloudMat,
    undersideRockMat,
    templeWallMat,
    templeGoldMat,
    ...rainbowBandMats,
  );

  // Build 4 Distinct Floating Archipelago Islands with Open Sky Chasms Between Them
  const islandsSpec: {
    x: number;
    y: number;
    z: number;
    rx: number;
    ry: number;
    rz: number;
    topMat: THREE.Material;
  }[] = [
    // South Launch Island (c00..c03, c23..c25 + front lineup plaza)
    { x: -0.6, y: 0.68, z: 9.2, rx: 10.2, ry: 1.5, rz: 4.8, topMat: skyTurfMat },
    // East Wind Island (c04..c09)
    { x: 10.6, y: 1.1, z: -1.4, rx: 5.4, ry: 1.7, rz: 8.6, topMat: skyTurfMat },
    // North High Sky Temple Summit (c10..c15)
    { x: -3.2, y: 2.24, z: -8.6, rx: 10.6, ry: 2.2, rz: 5.2, topMat: summitTurfMat },
    // West Starlight Wing Island (c16..c22)
    { x: -11.4, y: 0.72, z: 5.4, rx: 5.6, ry: 1.5, rz: 7.4, topMat: skyTurfMat },
  ];

  const unitRockGeo = new THREE.CylinderGeometry(1, 0.56, 1, 24);
  const unitTopGeo = new THREE.CylinderGeometry(1.03, 1, 0.24, 24);
  const rimCloudGeo = new THREE.SphereGeometry(0.95, 12, 10);
  geometries.push(unitRockGeo, unitTopGeo, rimCloudGeo);

  islandsSpec.forEach((isl, idx) => {
    const rock = new THREE.Mesh(unitRockGeo, undersideRockMat);
    rock.position.set(isl.x, isl.y - isl.ry * 0.52, isl.z);
    rock.scale.set(isl.rx, isl.ry, isl.rz);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);

    const top = new THREE.Mesh(unitTopGeo, isl.topMat);
    top.position.set(isl.x, isl.y, isl.z);
    top.scale.set(isl.rx, 1, isl.rz);
    top.receiveShadow = true;
    group.add(top);

    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + idx * 0.4;
      const puff = new THREE.Mesh(rimCloudGeo, softCloudMat);
      puff.position.set(
        isl.x + Math.cos(a) * isl.rx * 0.92,
        isl.y - 0.32,
        isl.z + Math.sin(a) * isl.rz * 0.92,
      );
      puff.scale.set(1.25, 0.55, 1.05);
      group.add(puff);
    }
  });

  // 4. Multi-Part Floating Sky Temple Landmark on North Summit
  const templeGroup = new THREE.Group();
  templeGroup.position.set(-2.6, 2.38, -14.8);
  group.add(templeGroup);

  const subPlinthGeo = new THREE.CylinderGeometry(2.05, 2.25, 0.24, 18);
  const plinthGeo = new THREE.CylinderGeometry(1.75, 1.95, 0.45, 16);
  const pillarBaseGeo = new THREE.CylinderGeometry(0.2, 0.24, 0.16, 10);
  const pillarGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.9, 10);
  const pillarCapGeo = new THREE.CylinderGeometry(0.22, 0.14, 0.16, 10);
  const entablatureGeo = new THREE.TorusGeometry(1.32, 0.11, 10, 28);
  entablatureGeo.rotateX(Math.PI / 2);
  const domeGeo = new THREE.SphereGeometry(1.45, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const spireGeo = new THREE.ConeGeometry(0.28, 1.15, 12);
  const templePrismGeo = new THREE.OctahedronGeometry(0.42, 0);
  geometries.push(
    subPlinthGeo,
    plinthGeo,
    pillarBaseGeo,
    pillarGeo,
    pillarCapGeo,
    entablatureGeo,
    domeGeo,
    spireGeo,
    templePrismGeo,
  );

  const subPlinth = new THREE.Mesh(subPlinthGeo, undersideRockMat);
  subPlinth.position.y = -0.02;
  const plinth = new THREE.Mesh(plinthGeo, templeWallMat);
  plinth.position.y = 0.22;
  templeGroup.add(subPlinth, plinth);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const px = Math.cos(a) * 1.28;
    const pz = Math.sin(a) * 1.28;
    const pBase = new THREE.Mesh(pillarBaseGeo, templeGoldMat);
    pBase.position.set(px, 0.48, pz);
    const p = new THREE.Mesh(pillarGeo, templeWallMat);
    p.position.set(px, 1.32, pz);
    p.castShadow = true;
    const pCap = new THREE.Mesh(pillarCapGeo, templeGoldMat);
    pCap.position.set(px, 2.22, pz);
    templeGroup.add(pBase, p, pCap);
  }
  const entablature = new THREE.Mesh(entablatureGeo, templeGoldMat);
  entablature.position.y = 2.3;
  const templeDome = new THREE.Mesh(domeGeo, rainbowBandMats[3]);
  templeDome.position.y = 2.25;
  templeDome.castShadow = true;
  const spire = new THREE.Mesh(spireGeo, templeGoldMat);
  spire.position.y = 3.85;
  const skyPrismMat = new THREE.MeshStandardMaterial({
    color: '#38BDF8',
    emissive: '#0284C7',
    emissiveIntensity: 0.72,
    roughness: 0.14,
    metalness: 0.25,
  });
  materials.push(skyPrismMat);
  const templePrism = new THREE.Mesh(templePrismGeo, skyPrismMat);
  templePrism.position.y = 1.38;
  templeGroup.add(entablature, templeDome, spire, templePrism);

  // 5. Sky Waterfall cascading into the chasm
  const skyWaterMat = new THREE.MeshPhysicalMaterial({
    color: '#0EA5E9',
    roughness: 0.16,
    metalness: 0.06,
    transparent: true,
    opacity: 0.85,
  });
  const foamMat = new THREE.MeshBasicMaterial({ color: '#E0F2FE', transparent: true, opacity: 0.85 });
  materials.push(skyWaterMat, foamMat);

  const cascadeGeo = new THREE.BoxGeometry(1.4, 3.8, 0.35);
  const dropGeo = new THREE.BoxGeometry(0.25, 0.28, 0.4);
  geometries.push(cascadeGeo, dropGeo);
  const cascade = new THREE.Mesh(cascadeGeo, skyWaterMat);
  cascade.position.set(-8.6, 1.15, -10.8);
  cascade.rotation.y = 0.55;
  group.add(cascade);

  const waterfallDrops: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const drop = new THREE.Mesh(dropGeo, foamMat);
    drop.position.set(-8.6 + (i - 2) * 0.22, 2.2, -10.75);
    drop.rotation.y = 0.55;
    drop.userData.phase = i * 0.45;
    group.add(drop);
    waterfallDrops.push(drop);
  }

  // 6. Sweeping Rainbow Sky-Bridge Decks spanning the Open Sky Chasms
  const rainbowArchGeo = new THREE.TorusGeometry(2.6, 0.12, 8, 28, Math.PI);
  geometries.push(rainbowArchGeo);
  const rainbowPlacements: { pos: [number, number, number]; rotY: number; scale: number }[] = [
    { pos: [3.2, 2.55, -2.2], rotY: -0.4, scale: 1.1 },
    { pos: [-6.0, 2.2, 2.6], rotY: 0.45, scale: 1.0 },
  ];
  rainbowPlacements.forEach(({ pos, rotY, scale }) => {
    const rg = new THREE.Group();
    rainbowBandMats.forEach((mat, idx) => {
      const band = new THREE.Mesh(rainbowArchGeo, mat);
      band.scale.setScalar(scale * (1 - idx * 0.08));
      rg.add(band);
    });
    rg.position.set(...pos);
    rg.rotation.y = rotY;
    group.add(rg);
  });

  // 7. Distant Floating Cloud Islands + Drifting Volumetric Clouds
  const distIslandGeo = new THREE.CylinderGeometry(2.5, 0.9, 1.5, 16);
  const distTopGeo = new THREE.CylinderGeometry(2.65, 2.5, 0.32, 16);
  const puffGeo = new THREE.SphereGeometry(0.95, 12, 10);
  geometries.push(distIslandGeo, distTopGeo, puffGeo);

  const distantIslands: { grp: THREE.Group; baseY: number; phase: number }[] = [];
  [
    [-21, 3.8, -16, 1.2],
    [21, 4.4, -14, 1.25],
    [19, 2.4, 12, 0.95],
    [-19, 2.2, 13, 0.9],
  ].forEach(([ix, iy, iz, is], idx) => {
    const g = new THREE.Group();
    const rock = new THREE.Mesh(distIslandGeo, undersideRockMat);
    rock.position.y = -0.75;
    const top = new THREE.Mesh(distTopGeo, skyTurfMat);
    top.position.y = 0.16;
    g.add(rock, top);
    g.position.set(ix, iy, iz);
    g.scale.setScalar(is);
    group.add(g);
    distantIslands.push({ grp: g, baseY: iy, phase: idx * 1.4 });
  });

  const clouds: { grp: THREE.Group; basePos: THREE.Vector3; speed: number; phase: number }[] = [];
  [
    [-13, 8.8, -19, 1.35],
    [14, 9.6, -20, 1.4],
    [0, 11.4, -24, 1.65],
    [17, 7.8, 8, 1.15],
  ].forEach(([cx, cy, cz, cs], idx) => {
    const cg = new THREE.Group();
    [
      [0, 0, 0, 1],
      [-0.9, -0.15, 0.1, 0.8],
      [0.9, -0.15, -0.05, 0.82],
    ].forEach(([ox, oy, oz, os]) => {
      const m = new THREE.Mesh(puffGeo, softCloudMat);
      m.position.set(ox, oy, oz);
      m.scale.setScalar(os);
      cg.add(m);
    });
    const basePos = new THREE.Vector3(cx, cy, cz);
    cg.position.copy(basePos);
    cg.scale.setScalar(cs);
    group.add(cg);
    clouds.push({ grp: cg, basePos, speed: 0.16 + idx * 0.04, phase: idx * 1.3 });
  });

  // 8. Instanced Twinkling Star Motes
  const moteCount = 40;
  const moteGeo = new THREE.OctahedronGeometry(0.1, 0);
  const moteMat = new THREE.MeshBasicMaterial({
    color: '#FDE68A',
    transparent: true,
    opacity: 0.9,
  });
  geometries.push(moteGeo);
  materials.push(moteMat);
  const motesMesh = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  const moteBases: { x: number; y: number; z: number; phase: number; speed: number }[] = [];
  const moteDummy = new THREE.Object3D();
  for (let i = 0; i < moteCount; i++) {
    const a = (i / moteCount) * Math.PI * 2;
    const r = 4 + (i % 6) * 2.2;
    const bx = Math.cos(a) * r;
    const by = 2.4 + (i % 4) * 1.15;
    const bz = Math.sin(a) * r;
    moteBases.push({ x: bx, y: by, z: bz, phase: i * 0.55, speed: 0.85 + (i % 3) * 0.35 });
    moteDummy.position.set(bx, by, bz);
    moteDummy.updateMatrix();
    motesMesh.setMatrixAt(i, moteDummy.matrix);
  }
  motesMesh.instanceMatrix.needsUpdate = true;
  motesMesh.computeBoundingSphere();
  group.add(motesMesh);

  // 9. Shared Tiles + Cloud-Gate Dynamic Archways & Cloud-Boost Wing Halos
  const suite = createSharedTileVisualSuite({
    group,
    board,
    maxAnisotropy,
    geometries,
    materials,
    textures,
    theme: {
      rimColorHex: '#38BDF8',
      starRimHex: '#FBBF24',
      shopRoofHex: '#EC4899',
      shopWallHex: '#E2E8F0',
      connectorMode: 'cloud',
    },
  });

  const gateVisuals = new Map<string, { arch: THREE.Mesh; mat: THREE.MeshStandardMaterial }>();
  const gateArchGeo = new THREE.TorusGeometry(0.95, 0.08, 8, 20, Math.PI);
  const wingRingGeo = new THREE.TorusGeometry(0.95, 0.055, 8, 22);
  wingRingGeo.rotateX(Math.PI / 2);
  geometries.push(gateArchGeo, wingRingGeo);

  const boostWingMat = new THREE.MeshBasicMaterial({
    color: '#38BDF8',
    transparent: true,
    opacity: 0.85,
  });
  materials.push(boostWingMat);
  const boostRings: { mesh: THREE.Mesh; baseY: number }[] = [];

  for (const tile of board.tiles) {
    if (tile.mechanicTag === 'cloud-gate') {
      const gateMat = new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        emissive: '#0284C7',
        emissiveIntensity: 0.55,
        roughness: 0.2,
      });
      materials.push(gateMat);
      const arch = new THREE.Mesh(gateArchGeo, gateMat);
      arch.position.set(tile.position[0], tile.position[1] + 0.22, tile.position[2]);
      group.add(arch);
      gateVisuals.set(tile.id, { arch, mat: gateMat });
    }
    if (tile.mechanicTag === 'cloud-boost') {
      const ring = new THREE.Mesh(wingRingGeo, boostWingMat);
      ring.position.set(tile.position[0], tile.position[1] + 0.3, tile.position[2]);
      group.add(ring);
      boostRings.push({ mesh: ring, baseY: tile.position[1] + 0.3 });
    }
  }

  const setDynamicMechanicState = (blockedTileIds: string[]) => {
    const blocked = new Set(blockedTileIds);
    for (const [id, gate] of gateVisuals.entries()) {
      const isBlocked = blocked.has(id);
      gate.mat.color.set(isBlocked ? '#F43F5E' : '#38BDF8');
      gate.mat.emissive.set(isBlocked ? '#9F1239' : '#0284C7');
      gate.arch.scale.setScalar(isBlocked ? 0.88 : 1.06);
    }
  };

  const setRoundTheme = (round: number, totalRounds: number) => {
    const progress = totalRounds > 1 ? (round - 1) / (totalRounds - 1) : 0;
    if (round >= totalRounds && totalRounds >= 3) {
      skyMat.uniforms.topColor.value.set('#090D1F');
      skyMat.uniforms.midColor.value.set('#312E81');
      skyMat.uniforms.bottomColor.value.set('#BE185D');
      cloudSeaMat.color.set('#1E1B4B');
    } else if (progress >= 0.6) {
      skyMat.uniforms.topColor.value.set('#1E1B4B');
      skyMat.uniforms.midColor.value.set('#4338CA');
      skyMat.uniforms.bottomColor.value.set('#9333EA');
      cloudSeaMat.color.set('#312E81');
    } else {
      skyMat.uniforms.topColor.value.set('#0F172A');
      skyMat.uniforms.midColor.value.set('#1E3A8A');
      skyMat.uniforms.bottomColor.value.set('#4338CA');
      cloudSeaMat.color.set('#312E81');
    }
  };

  const getSkyLightingState = (round: number, totalRounds: number): BoardSkyLightingState => {
    const progress = totalRounds > 1 ? (round - 1) / (totalRounds - 1) : 0;
    if (round >= totalRounds && totalRounds >= 3) {
      return {
        backgroundHex: '#0F172A',
        fogHex: '#312E81',
        fogDensity: 0.006,
        sunHex: '#FDE68A',
        hemiHex: '#A78BFA',
        rimHex: '#F472B6',
        sunIntensity: 1.24,
        hemiIntensity: 0.68,
        rimIntensity: 0.48,
      };
    }
    if (progress >= 0.6) {
      return {
        backgroundHex: '#1E1B4B',
        fogHex: '#3730A3',
        fogDensity: 0.006,
        sunHex: '#FDE68A',
        hemiHex: '#93C5FD',
        rimHex: '#C084FC',
        sunIntensity: 1.26,
        hemiIntensity: 0.7,
        rimIntensity: 0.48,
      };
    }
    return {
      backgroundHex: '#1E3A8A',
      fogHex: '#312E81',
      fogDensity: 0.0058,
      sunHex: '#FFF3D1',
      hemiHex: '#7DD3FC',
      rimHex: '#A78BFA',
      sunIntensity: 1.26,
      hemiIntensity: 0.7,
      rimIntensity: 0.46,
    };
  };

  const cfg = BOARD_CONFIGS['dreamy-cloud-kingdom'];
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
    setDynamicMechanicState,
    triggerTilePulse: suite.triggerTilePulse,
    triggerStarCelebration: suite.triggerStarCelebration,
    getGroundY: getCloudKingdomGroundY,
    getCameraObstacles: () => CLOUD_OBSTACLES,
    getOverviewCamera: () => ({ target: overviewTarget, position: overviewPos }),
    getLineupAnchor: () => [-0.4, 0.8, 12.8],
    getSkyLightingState,
    update: (elapsed: number, delta: number) => {
      suite.update(elapsed, delta);
      templePrism.rotation.y = elapsed * 1.4;
      templePrism.position.y = 1.38 + Math.sin(elapsed * 2.1) * 0.12;

      for (const d of waterfallDrops) {
        const phase = d.userData.phase as number;
        const t = (elapsed * 1.1 + phase) % 1;
        d.position.y = 2.6 - t * 3.0;
      }
      for (const d of distantIslands) {
        d.grp.position.y = d.baseY + Math.sin(elapsed * 0.7 + d.phase) * 0.25;
      }
      for (const c of clouds) {
        c.grp.position.x = c.basePos.x + Math.sin(elapsed * c.speed + c.phase) * 1.3;
      }
      for (const br of boostRings) {
        br.mesh.position.y = br.baseY + Math.sin(elapsed * 3.4) * 0.14;
        br.mesh.scale.setScalar(0.95 + Math.sin(elapsed * 3.4) * 0.08);
      }

      for (let i = 0; i < moteCount; i++) {
        const mb = moteBases[i];
        moteDummy.position.set(
          mb.x + Math.sin(elapsed * 0.65 + mb.phase) * 0.4,
          mb.y + Math.sin(elapsed * mb.speed + mb.phase) * 0.35,
          mb.z + Math.cos(elapsed * 0.6 + mb.phase) * 0.4,
        );
        moteDummy.rotation.y = elapsed * 1.7 + mb.phase;
        moteDummy.scale.setScalar(0.7 + Math.sin(elapsed * 2.4 + mb.phase) * 0.3);
        moteDummy.updateMatrix();
        motesMesh.setMatrixAt(i, moteDummy.matrix);
      }
      motesMesh.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      suite.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
