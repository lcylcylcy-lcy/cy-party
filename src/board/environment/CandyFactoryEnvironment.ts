import * as THREE from 'three';
import { BOARD_CONFIGS } from '../BoardConfig';
import type { BoardDefinition } from '../types';
import { createSharedTileVisualSuite } from './TileVisualFactory';
import type {
  BoardEnvironmentHandles,
  BoardSkyLightingState,
  ObstacleCylinder,
} from './types';

const FACTORY_OBSTACLES: ObstacleCylinder[] = [
  { x: -0.8, z: -12.8, radius: 2.45, topY: 5.9 },
  { x: 12.2, z: -9.6, radius: 1.55, topY: 3.3 },
  { x: -11.8, z: -9.0, radius: 1.5, topY: 3.1 },
  { x: 3.2, z: 0.8, radius: 1.2, topY: 2.9 },
];

function getFactoryGroundY(x: number, z: number): number {
  if (Math.abs(x - 1.2) < 5.3 && z >= 11.7 && z <= 14.8) {
    return 0.71;
  }
  if (Math.abs(x) < 2.6 && Math.abs(z) < 7.8) {
    // Central sunken chocolate river channel
    return -0.25;
  }
  if (Math.abs(x) < 15.6 && Math.abs(z) < 12.6) {
    if (z < -7.0) return 0.97;
    return 0.71;
  }
  return -0.35;
}

export function createCandyFactoryEnvironment(
  board: BoardDefinition,
  maxAnisotropy: number,
): BoardEnvironmentHandles {
  const group = new THREE.Group();
  group.name = 'MysteryCandyFactoryRoot';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  // 1. Warm Caramel Dusk / Factory Interior Sky Dome
  const skyGeo = new THREE.SphereGeometry(82, 32, 24);
  geometries.push(skyGeo);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#311042') },
      midColor: { value: new THREE.Color('#9D174D') },
      bottomColor: { value: new THREE.Color('#F59E0B') },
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
        vec3 col = mix(bottomColor, midColor, smoothstep(-0.1, 0.25, h));
        col = mix(col, topColor, smoothstep(0.25, 0.75, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  materials.push(skyMat);
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // 2. Flowing Rich Chocolate River Basin + Central Canal
  const chocRiverGeo = new THREE.PlaneGeometry(120, 120);
  chocRiverGeo.rotateX(-Math.PI / 2);
  const canalRibbonGeo = new THREE.BoxGeometry(5.2, 0.08, 17.5);
  geometries.push(chocRiverGeo, canalRibbonGeo);

  const chocRiverMat = new THREE.MeshPhysicalMaterial({
    color: '#4A1F0D',
    roughness: 0.16,
    metalness: 0.12,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const swirlMat = new THREE.MeshBasicMaterial({
    color: '#F59E0B',
    transparent: true,
    opacity: 0.5,
  });
  materials.push(chocRiverMat, swirlMat);

  const riverMesh = new THREE.Mesh(chocRiverGeo, chocRiverMat);
  riverMesh.position.y = -0.35;
  riverMesh.receiveShadow = true;
  group.add(riverMesh);

  const canalHighlight = new THREE.Mesh(canalRibbonGeo, swirlMat);
  canalHighlight.position.set(0, -0.3, 0);
  group.add(canalHighlight);

  // 3. Orthogonal Rectangular Factory Wings & Steel Gantries (H-Shape Industrial Layout)
  const waffleBaseMat = new THREE.MeshStandardMaterial({ color: '#B45309', roughness: 0.62 });
  const factoryFloorMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.42,
    metalness: 0.42,
  });
  const gantrySteelMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    roughness: 0.35,
    metalness: 0.55,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#FBBF24',
    roughness: 0.2,
    metalness: 0.82,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#EA580C',
    roughness: 0.28,
    metalness: 0.72,
  });
  const neonSyrupMat = new THREE.MeshStandardMaterial({
    color: '#EC4899',
    emissive: '#DB2777',
    emissiveIntensity: 0.6,
    roughness: 0.18,
  });
  const neonMintMat = new THREE.MeshStandardMaterial({
    color: '#34D399',
    emissive: '#059669',
    emissiveIntensity: 0.55,
    roughness: 0.2,
  });
  const steamMat = new THREE.MeshBasicMaterial({
    color: '#F8FAFC',
    transparent: true,
    opacity: 0.78,
  });
  materials.push(
    waffleBaseMat,
    factoryFloorMat,
    gantrySteelMat,
    brassMat,
    copperMat,
    neonSyrupMat,
    neonMintMat,
    steamMat,
  );

  const addBlockDeck = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    topMat: THREE.Material,
  ) => {
    const baseGeo = new THREE.BoxGeometry(w + 0.5, h, d + 0.5);
    const deckGeo = new THREE.BoxGeometry(w, 0.22, d);
    geometries.push(baseGeo, deckGeo);
    const baseMesh = new THREE.Mesh(baseGeo, waffleBaseMat);
    baseMesh.position.set(x, y - h * 0.5, z);
    baseMesh.receiveShadow = true;
    const deckMesh = new THREE.Mesh(deckGeo, topMat);
    deckMesh.position.set(x, y + 0.08, z);
    deckMesh.receiveShadow = true;
    group.add(baseMesh, deckMesh);
  };

  // West Wing rectangular deck (f16..f20, min tile Y = 0.75 -> deck top = 0.71)
  addBlockDeck(-11.4, 0.52, 0.4, 8.0, 0.9, 22.6, factoryFloorMat);
  // East Wing rectangular deck (f03..f09, min tile Y = 0.75 -> deck top = 0.71)
  addBlockDeck(11.2, 0.52, 0.4, 7.6, 0.9, 22.6, factoryFloorMat);
  // South Loading Conveyor Bridge (f21..f27 + f00..f02, min tile Y = 0.75 -> deck top = 0.71)
  addBlockDeck(0, 0.52, 9.8, 30.0, 0.9, 5.4, factoryFloorMat);
  // Front South Welcome Terrace apron for Turn-Order Lineup & Award Podium (top = 0.71)
  addBlockDeck(1.2, 0.52, 13.4, 10.6, 0.9, 3.0, factoryFloorMat);
  // North Elevated Star Press Deck (f09..f15, min tile Y = 1.00 -> deck top = 0.97)
  addBlockDeck(0, 0.78, -9.6, 29.2, 1.1, 5.2, copperMat);

  // Central Gantry Overpass Catwalk spanning across the Chocolate Canal (f28..f30 min Y = 1.40 -> top = 1.33)
  const gantryDeckGeo = new THREE.BoxGeometry(5.6, 0.26, 11.4);
  const railPostGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.65, 8);
  const railBarGeo = new THREE.BoxGeometry(0.08, 0.08, 11.2);
  geometries.push(gantryDeckGeo, railPostGeo, railBarGeo);
  const gantryDeck = new THREE.Mesh(gantryDeckGeo, gantrySteelMat);
  gantryDeck.position.set(2.4, 1.2, -0.4);
  gantryDeck.receiveShadow = true;
  group.add(gantryDeck);

  [-2.68, 2.68].forEach((sideX) => {
    const bar = new THREE.Mesh(railBarGeo, brassMat);
    bar.position.set(2.4 + sideX, 1.83, -0.4);
    group.add(bar);
    for (let z = -5.4; z <= 4.6; z += 2.5) {
      const post = new THREE.Mesh(railPostGeo, copperMat);
      post.position.set(2.4 + sideX, 1.53, z);
      group.add(post);
    }
  });

  // 4. Giant Interlocking Rotating 3D Gears
  const gearDiscGeo = new THREE.CylinderGeometry(1.4, 1.4, 0.28, 18);
  const gearRimGeo = new THREE.TorusGeometry(1.36, 0.09, 10, 24);
  gearRimGeo.rotateX(Math.PI / 2);
  const gearToothGeo = new THREE.BoxGeometry(0.36, 0.26, 0.45);
  const gearHubGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.38, 12);
  geometries.push(gearDiscGeo, gearRimGeo, gearToothGeo, gearHubGeo);

  const rotatingGears: { mesh: THREE.Group; speed: number }[] = [];
  const createGear = (radiusScale: number, mat: THREE.Material): THREE.Group => {
    const gg = new THREE.Group();
    const disc = new THREE.Mesh(gearDiscGeo, mat);
    disc.castShadow = true;
    const rim = new THREE.Mesh(gearRimGeo, gantrySteelMat);
    const hub = new THREE.Mesh(gearHubGeo, factoryFloorMat);
    gg.add(disc, rim, hub);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const tooth = new THREE.Mesh(gearToothGeo, mat);
      tooth.position.set(Math.cos(a) * 1.48, 0, Math.sin(a) * 1.48);
      tooth.rotation.y = -a + Math.PI / 2;
      gg.add(tooth);
    }
    gg.scale.setScalar(radiusScale);
    return gg;
  };

  [
    { pos: [-0.8, 2.9, -12.8] as [number, number, number], rotX: Math.PI / 2, scale: 1.45, speed: 0.75, mat: brassMat },
    { pos: [1.9, 2.4, -12.8] as [number, number, number], rotX: Math.PI / 2, scale: 0.95, speed: -1.15, mat: copperMat },
    { pos: [12.2, 1.5, -9.6] as [number, number, number], rotX: 0, scale: 1.0, speed: 0.9, mat: brassMat },
    { pos: [-11.8, 1.4, -9.0] as [number, number, number], rotX: 0, scale: 0.95, speed: -0.95, mat: copperMat },
    { pos: [0.0, 0.1, 0.2] as [number, number, number], rotX: 0, scale: 1.55, speed: 0.55, mat: brassMat },
  ].forEach(({ pos, rotX, scale, speed, mat }) => {
    const g = createGear(scale, mat);
    g.position.set(...pos);
    g.rotation.x = rotX;
    group.add(g);
    rotatingGears.push({ mesh: g, speed });
  });

  // 5. Factory Smokestacks with Brass Flanges, Steam Puffs & Glowing Syrup Pipes
  const stackGeo = new THREE.CylinderGeometry(0.45, 0.6, 3.0, 14);
  const stackFlangeGeo = new THREE.TorusGeometry(0.54, 0.08, 8, 18);
  stackFlangeGeo.rotateX(Math.PI / 2);
  const pipeArchGeo = new THREE.TorusGeometry(2.1, 0.16, 10, 20, Math.PI);
  const puffGeo = new THREE.SphereGeometry(0.32, 10, 8);
  geometries.push(stackGeo, stackFlangeGeo, pipeArchGeo, puffGeo);

  const steamPuffs: { mesh: THREE.Mesh; basePos: THREE.Vector3; phase: number }[] = [];
  [
    [-3.2, 2.3, -12.2],
    [1.6, 2.3, -12.2],
  ].forEach(([sx, sy, sz], idx) => {
    const stack = new THREE.Mesh(stackGeo, copperMat);
    stack.position.set(sx, sy, sz);
    stack.castShadow = true;
    const flangeMid = new THREE.Mesh(stackFlangeGeo, brassMat);
    flangeMid.position.set(sx, sy + 0.35, sz);
    const flangeTop = new THREE.Mesh(stackFlangeGeo, brassMat);
    flangeTop.position.set(sx, sy + 1.42, sz);
    flangeTop.scale.setScalar(0.88);
    group.add(stack, flangeMid, flangeTop);

    for (let k = 0; k < 3; k++) {
      const puff = new THREE.Mesh(puffGeo, steamMat);
      const bp = new THREE.Vector3(sx, sy + 1.6, sz);
      puff.position.copy(bp);
      group.add(puff);
      steamPuffs.push({ mesh: puff, basePos: bp, phase: idx * 0.5 + k * 0.33 });
    }
  });

  [
    { pos: [5.4, 0.72, 4.8] as [number, number, number], rotY: 0, mat: neonSyrupMat },
    { pos: [-6.8, 0.72, 1.6] as [number, number, number], rotY: 0.85, mat: neonMintMat },
  ].forEach(({ pos, rotY, mat }) => {
    const pipe = new THREE.Mesh(pipeArchGeo, mat);
    pipe.position.set(...pos);
    pipe.rotation.y = rotY;
    group.add(pipe);
  });

  // 6. Instanced Sugar Sparks
  const sparkCount = 32;
  const sparkGeo = new THREE.OctahedronGeometry(0.08, 0);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: '#FBBF24',
    transparent: true,
    opacity: 0.86,
  });
  geometries.push(sparkGeo);
  materials.push(sparkMat);
  const sparksMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
  const sparkBases: { x: number; y: number; z: number; phase: number; speed: number }[] = [];
  const sparkDummy = new THREE.Object3D();
  for (let i = 0; i < sparkCount; i++) {
    const a = (i / sparkCount) * Math.PI * 2;
    const r = 3.5 + (i % 5) * 2.4;
    const bx = Math.cos(a) * r;
    const by = 1.4 + (i % 4) * 0.9;
    const bz = Math.sin(a) * r;
    sparkBases.push({ x: bx, y: by, z: bz, phase: i * 0.65, speed: 1.1 + (i % 3) * 0.35 });
    sparkDummy.position.set(bx, by, bz);
    sparkDummy.updateMatrix();
    sparksMesh.setMatrixAt(i, sparkDummy.matrix);
  }
  sparksMesh.instanceMatrix.needsUpdate = true;
  sparksMesh.computeBoundingSphere();
  group.add(sparksMesh);

  // 7. Shared Tiles + Factory Conveyor Chevrons / Gear Beacons / Risk Valve Gauges
  const suite = createSharedTileVisualSuite({
    group,
    board,
    maxAnisotropy,
    geometries,
    materials,
    textures,
    theme: {
      rimColorHex: '#F59E0B',
      starRimHex: '#FDE047',
      shopRoofHex: '#F59E0B',
      shopWallHex: '#FEF3C7',
      connectorMode: 'factory',
    },
  });

  const beltChevronGeo = new THREE.BoxGeometry(0.62, 0.05, 0.14);
  const gearBeaconGeo = new THREE.TorusGeometry(0.95, 0.06, 6, 16);
  gearBeaconGeo.rotateX(Math.PI / 2);
  geometries.push(beltChevronGeo, gearBeaconGeo);

  const conveyorChevrons: { mesh: THREE.Mesh; basePos: THREE.Vector3; phase: number }[] = [];
  const tileGearHalos: THREE.Mesh[] = [];

  for (const tile of board.tiles) {
    if (tile.mechanicTag === 'conveyor-forward') {
      const ch = new THREE.Mesh(beltChevronGeo, neonMintMat);
      const bp = new THREE.Vector3(tile.position[0], tile.position[1] + 0.22, tile.position[2]);
      ch.position.copy(bp);
      group.add(ch);
      conveyorChevrons.push({ mesh: ch, basePos: bp, phase: tile.index * 0.7 });
    }
    if (tile.mechanicTag === 'gear-shift') {
      const gh = new THREE.Mesh(gearBeaconGeo, brassMat);
      gh.position.set(tile.position[0], tile.position[1] + 0.21, tile.position[2]);
      group.add(gh);
      tileGearHalos.push(gh);
    }
    if (tile.mechanicTag === 'factory-risk') {
      const riskHalo = new THREE.Mesh(gearBeaconGeo, neonSyrupMat);
      riskHalo.position.set(tile.position[0], tile.position[1] + 0.22, tile.position[2]);
      group.add(riskHalo);
      tileGearHalos.push(riskHalo);
    }
  }

  const setRoundTheme = (round: number, totalRounds: number) => {
    const progress = totalRounds > 1 ? (round - 1) / (totalRounds - 1) : 0;
    if (round >= totalRounds && totalRounds >= 3) {
      skyMat.uniforms.topColor.value.set('#1E1B4B');
      skyMat.uniforms.midColor.value.set('#BE185D');
      skyMat.uniforms.bottomColor.value.set('#F59E0B');
    } else if (progress >= 0.6) {
      skyMat.uniforms.topColor.value.set('#4C1D95');
      skyMat.uniforms.midColor.value.set('#DB2777');
      skyMat.uniforms.bottomColor.value.set('#FBBF24');
    } else {
      skyMat.uniforms.topColor.value.set('#311042');
      skyMat.uniforms.midColor.value.set('#9D174D');
      skyMat.uniforms.bottomColor.value.set('#F59E0B');
    }
  };

  const getSkyLightingState = (round: number, totalRounds: number): BoardSkyLightingState => {
    const progress = totalRounds > 1 ? (round - 1) / (totalRounds - 1) : 0;
    if (round >= totalRounds && totalRounds >= 3) {
      return {
        backgroundHex: '#311042',
        fogHex: '#701A75',
        fogDensity: 0.0078,
        sunHex: '#FDE68A',
        hemiHex: '#F9A8D4',
        rimHex: '#F59E0B',
      };
    }
    if (progress >= 0.5) {
      return {
        backgroundHex: '#4C1D95',
        fogHex: '#9D174D',
        fogDensity: 0.0078,
        sunHex: '#FED7AA',
        hemiHex: '#FBCFE8',
        rimHex: '#FBBF24',
      };
    }
    return {
      backgroundHex: '#581C87',
      fogHex: '#B45309',
      fogDensity: 0.0074,
      sunHex: '#FFF1D0',
      hemiHex: '#FDE68A',
      rimHex: '#F472B6',
    };
  };

  const cfg = BOARD_CONFIGS['mystery-candy-factory'];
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
    getGroundY: getFactoryGroundY,
    getCameraObstacles: () => FACTORY_OBSTACLES,
    getOverviewCamera: () => ({ target: overviewTarget, position: overviewPos }),
    getLineupAnchor: () => [1.2, 0.72, 13.4],
    getSkyLightingState,
    update: (elapsed: number, delta: number) => {
      suite.update(elapsed, delta);

      canalHighlight.position.z = Math.sin(elapsed * 0.9) * 0.8;
      for (const rg of rotatingGears) {
        rg.mesh.rotation.y = elapsed * rg.speed;
      }
      for (const sp of steamPuffs) {
        const t = (elapsed * 0.65 + sp.phase) % 1;
        sp.mesh.position.y = sp.basePos.y + t * 1.9;
        sp.mesh.position.x = sp.basePos.x + Math.sin(elapsed * 2 + sp.phase) * 0.2;
        sp.mesh.scale.setScalar(0.65 + Math.sin(t * Math.PI) * 0.75);
      }
      for (const cv of conveyorChevrons) {
        cv.mesh.position.y = cv.basePos.y + Math.sin(elapsed * 5 + cv.phase) * 0.04;
        cv.mesh.rotation.y = elapsed * 2.2;
      }
      for (const gh of tileGearHalos) {
        gh.rotation.z = elapsed * 1.8;
      }

      for (let i = 0; i < sparkCount; i++) {
        const sb = sparkBases[i];
        sparkDummy.position.set(
          sb.x + Math.sin(elapsed * 0.8 + sb.phase) * 0.35,
          sb.y + Math.sin(elapsed * sb.speed + sb.phase) * 0.3,
          sb.z + Math.cos(elapsed * 0.8 + sb.phase) * 0.35,
        );
        sparkDummy.rotation.y = elapsed * 2.4 + sb.phase;
        sparkDummy.scale.setScalar(0.75 + Math.sin(elapsed * 3.0 + sb.phase) * 0.25);
        sparkDummy.updateMatrix();
        sparksMesh.setMatrixAt(i, sparkDummy.matrix);
      }
      sparksMesh.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      suite.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
