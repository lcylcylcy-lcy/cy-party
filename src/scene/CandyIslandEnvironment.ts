import * as THREE from 'three';
import { createSharedTileVisualSuite } from '../board/environment/TileVisualFactory';
import type { BoardDefinition, BoardTileDefinition } from '../board/types';

export interface CandyIslandHandles {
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
  triggerTilePulse: (tileId: string, colorHex?: string) => void;
  triggerStarCelebration: (worldPos: THREE.Vector3) => void;
  update: (elapsed: number, delta: number) => void;
  dispose: () => void;
}

export function createCandyIslandEnvironment(
  board: BoardDefinition,
  maxAnisotropy: number,
): CandyIslandHandles {
  const group = new THREE.Group();
  group.name = 'SunnyCandyIslandRoot';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  // 1. Saturated Sky Dome
  const skyGeo = new THREE.SphereGeometry(78, 32, 24);
  geometries.push(skyGeo);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#2484FF') },
      midColor: { value: new THREE.Color('#86CEFF') },
      bottomColor: { value: new THREE.Color('#FFF1CC') },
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
        vec3 col = mix(bottomColor, midColor, smoothstep(-0.1, 0.24, h));
        col = mix(col, topColor, smoothstep(0.24, 0.72, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  materials.push(skyMat);
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // 2. Vibrant Tropical Blue Ocean + Animated Shimmer & Double Foam Rings
  const oceanGeo = new THREE.CircleGeometry(64, 56);
  oceanGeo.rotateX(-Math.PI / 2);
  geometries.push(oceanGeo);
  const oceanMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0E94FF'),
    roughness: 0.16,
    metalness: 0.1,
    clearcoat: 0.6,
    clearcoatRoughness: 0.15,
  });
  materials.push(oceanMat);
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.y = -0.36;
  oceanMesh.receiveShadow = true;
  group.add(oceanMesh);

  const lagoonShallowGeo = new THREE.RingGeometry(14.1, 17.5, 56);
  lagoonShallowGeo.rotateX(-Math.PI / 2);
  const foamGeo = new THREE.RingGeometry(14.6, 15.35, 56);
  foamGeo.rotateX(-Math.PI / 2);
  const outerFoamGeo = new THREE.RingGeometry(16.1, 16.6, 56);
  outerFoamGeo.rotateX(-Math.PI / 2);
  geometries.push(lagoonShallowGeo, foamGeo, outerFoamGeo);

  const shallowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#27D7FF'),
    transparent: true,
    opacity: 0.48,
  });
  const foamMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#FFFFFF'),
    transparent: true,
    opacity: 0.85,
  });
  const outerFoamMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#E0F7FF'),
    transparent: true,
    opacity: 0.55,
  });
  materials.push(shallowMat, foamMat, outerFoamMat);

  const shallowMesh = new THREE.Mesh(lagoonShallowGeo, shallowMat);
  shallowMesh.position.y = -0.34;
  group.add(shallowMesh);

  const foamRing = new THREE.Mesh(foamGeo, foamMat);
  foamRing.position.y = -0.31;
  group.add(foamRing);

  const outerFoamRing = new THREE.Mesh(outerFoamGeo, outerFoamMat);
  outerFoamRing.position.y = -0.32;
  group.add(outerFoamRing);

  // 3. Rich Sandy Beach + Saturated Candy Grass + Berry Castle Plateau + Coral & Cupcake Hills
  const sandMat = new THREE.MeshStandardMaterial({ color: '#FFD170', roughness: 0.82 });
  const grassMat = new THREE.MeshStandardMaterial({ color: '#22C962', roughness: 0.68 });
  const plateauMat = new THREE.MeshStandardMaterial({ color: '#FF6AA4', roughness: 0.52 });
  const cliffMat = new THREE.MeshStandardMaterial({ color: '#DF8642', roughness: 0.85 });
  const coralMat = new THREE.MeshStandardMaterial({ color: '#FF5D7A', roughness: 0.48 });
  const cupcakeFrostingMat = new THREE.MeshStandardMaterial({ color: '#FFF0F6', roughness: 0.32 });
  materials.push(sandMat, grassMat, plateauMat, cliffMat, coralMat, cupcakeFrostingMat);

  const sandGeo = new THREE.CylinderGeometry(14.5, 15.6, 0.52, 52);
  const grassGeo = new THREE.CylinderGeometry(12.2, 13.0, 0.68, 52);
  const frontPlazaGeo = new THREE.CylinderGeometry(4.2, 4.6, 0.68, 32);
  const plateauGeo = new THREE.CylinderGeometry(6.0, 6.8, 0.88, 36);
  const plateauGrassGeo = new THREE.CylinderGeometry(5.7, 5.9, 0.22, 36);
  geometries.push(sandGeo, grassGeo, frontPlazaGeo, plateauGeo, plateauGrassGeo);

  const sandBase = new THREE.Mesh(sandGeo, sandMat);
  sandBase.position.y = -0.15;
  sandBase.receiveShadow = true;
  group.add(sandBase);

  const grassBase = new THREE.Mesh(grassGeo, grassMat);
  grassBase.position.y = 0.24;
  grassBase.receiveShadow = true;
  group.add(grassBase);

  const frontPlaza = new THREE.Mesh(frontPlazaGeo, grassMat);
  frontPlaza.position.set(0, 0.24, 11.4);
  frontPlaza.receiveShadow = true;
  group.add(frontPlaza);

  const castleHill = new THREE.Mesh(plateauGeo, cliffMat);
  castleHill.position.set(0.4, 0.82, -7.8);
  castleHill.receiveShadow = true;
  castleHill.castShadow = true;
  group.add(castleHill);

  const castleHillTop = new THREE.Mesh(plateauGrassGeo, plateauMat);
  castleHillTop.position.set(0.4, 1.24, -7.8);
  castleHillTop.receiveShadow = true;
  group.add(castleHillTop);

  // Frosted cupcake hills on island rim for elevated silhouette hierarchy
  const cupBaseGeo = new THREE.CylinderGeometry(1.05, 0.82, 0.8, 14);
  const cupTopGeo = new THREE.SphereGeometry(1.05, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const cherryGeo = new THREE.SphereGeometry(0.24, 12, 10);
  const coralGeo = new THREE.DodecahedronGeometry(0.45, 0);
  geometries.push(cupBaseGeo, cupTopGeo, cherryGeo, coralGeo);

  const cupcakeSpots: [number, number, number, number][] = [
    [9.4, 0.62, -7.8, 1.05],
    [-9.8, 0.58, -7.5, 0.92],
  ];
  cupcakeSpots.forEach(([cx, cy, cz, cs]) => {
    const cg = new THREE.Group();
    const base = new THREE.Mesh(cupBaseGeo, cliffMat);
    base.position.y = 0.4;
    base.castShadow = true;
    const frosting = new THREE.Mesh(cupTopGeo, cupcakeFrostingMat);
    frosting.position.y = 0.72;
    frosting.castShadow = true;
    const cherry = new THREE.Mesh(cherryGeo, coralMat);
    cherry.position.y = 1.72;
    cg.add(base, frosting, cherry);
    cg.position.set(cx, cy, cz);
    cg.scale.setScalar(cs);
    group.add(cg);
  });

  // Coastal reef rocks
  const coralSpots: [number, number, number, number][] = [
    [-14.2, -0.15, 5.4, 1.15],
    [13.9, -0.18, 6.2, 0.9],
    [14.2, -0.14, -4.8, 1.2],
    [-14.4, -0.16, -3.2, 0.85],
  ];
  coralSpots.forEach(([rx, ry, rz, rs], idx) => {
    const rock = new THREE.Mesh(coralGeo, idx % 2 === 0 ? cliffMat : coralMat);
    rock.position.set(rx, ry, rz);
    rock.scale.set(rs * 1.2, rs * 0.75, rs);
    rock.rotation.y = idx * 1.1;
    rock.castShadow = true;
    group.add(rock);
  });

  // 4. Multi-Part Candy Castle with Cornice, Battlements, Windows & Waving Pennant Banner
  const castleGroup = new THREE.Group();
  castleGroup.position.set(-2.6, 1.5, -11.3);
  group.add(castleGroup);

  const creamWallMat = new THREE.MeshStandardMaterial({ color: '#FFF7EA', roughness: 0.42 });
  const berryRoofMat = new THREE.MeshStandardMaterial({ color: '#FF2E54', roughness: 0.28 });
  const mintAccentMat = new THREE.MeshStandardMaterial({ color: '#0AC470', roughness: 0.35 });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: '#FFC414',
    roughness: 0.16,
    metalness: 0.84,
  });
  materials.push(creamWallMat, berryRoofMat, mintAccentMat, goldTrimMat);

  const keepPlinthGeo = new THREE.CylinderGeometry(1.38, 1.48, 0.24, 18);
  const keepGeo = new THREE.CylinderGeometry(1.15, 1.25, 1.9, 16);
  const keepCorniceGeo = new THREE.TorusGeometry(1.18, 0.08, 10, 24);
  keepCorniceGeo.rotateX(Math.PI / 2);
  const keepRoofGeo = new THREE.ConeGeometry(1.42, 1.5, 16);
  const turretGeo = new THREE.CylinderGeometry(0.48, 0.52, 2.25, 12);
  const turretCollarGeo = new THREE.TorusGeometry(0.5, 0.055, 8, 18);
  turretCollarGeo.rotateX(Math.PI / 2);
  const turretRoofGeo = new THREE.ConeGeometry(0.65, 1.0, 12);
  const finialOrbGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const gateGeo = new THREE.CapsuleGeometry(0.32, 0.35, 6, 12);
  const gateArchGeo = new THREE.TorusGeometry(0.38, 0.05, 8, 16, Math.PI);
  const windowGeo = new THREE.BoxGeometry(0.18, 0.3, 0.08);
  const poleGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.8, 8);
  const pennantGeo = new THREE.ConeGeometry(0.22, 0.62, 4);
  pennantGeo.rotateZ(-Math.PI / 2);
  geometries.push(
    keepPlinthGeo,
    keepGeo,
    keepCorniceGeo,
    keepRoofGeo,
    turretGeo,
    turretCollarGeo,
    turretRoofGeo,
    finialOrbGeo,
    gateGeo,
    gateArchGeo,
    windowGeo,
    poleGeo,
    pennantGeo,
  );

  const keepPlinth = new THREE.Mesh(keepPlinthGeo, goldTrimMat);
  keepPlinth.position.y = 0.12;
  keepPlinth.receiveShadow = true;
  const keep = new THREE.Mesh(keepGeo, creamWallMat);
  keep.position.y = 0.95;
  keep.castShadow = true;
  keep.receiveShadow = true;
  const keepCornice = new THREE.Mesh(keepCorniceGeo, goldTrimMat);
  keepCornice.position.y = 1.9;
  const keepRoof = new THREE.Mesh(keepRoofGeo, berryRoofMat);
  keepRoof.position.y = 2.6;
  keepRoof.castShadow = true;
  const gate = new THREE.Mesh(gateGeo, mintAccentMat);
  gate.position.set(0, 0.45, 1.12);
  const gateArch = new THREE.Mesh(gateArchGeo, goldTrimMat);
  gateArch.position.set(0, 0.66, 1.16);
  const flagpole = new THREE.Mesh(poleGeo, goldTrimMat);
  flagpole.position.set(0, 3.55, 0);
  const castlePennant = new THREE.Mesh(pennantGeo, goldTrimMat);
  castlePennant.position.set(0.3, 3.85, 0);
  castleGroup.add(keepPlinth, keep, keepCornice, keepRoof, gate, gateArch, flagpole, castlePennant);

  [-0.55, 0.55].forEach((wx) => {
    const win = new THREE.Mesh(windowGeo, goldTrimMat);
    win.position.set(wx, 1.38, 1.08);
    castleGroup.add(win);
  });

  [
    [-1.25, 0.6],
    [1.25, 0.6],
  ].forEach(([tx, tz]) => {
    const turret = new THREE.Mesh(turretGeo, creamWallMat);
    turret.position.set(tx, 1.12, tz);
    turret.castShadow = true;
    const collar = new THREE.Mesh(turretCollarGeo, goldTrimMat);
    collar.position.set(tx, 2.22, tz);
    const roof = new THREE.Mesh(turretRoofGeo, mintAccentMat);
    roof.position.set(tx, 2.7, tz);
    roof.castShadow = true;
    const finial = new THREE.Mesh(finialOrbGeo, goldTrimMat);
    finial.position.set(tx, 3.24, tz);
    castleGroup.add(turret, collar, roof, finial);
  });

  // 5. Waterfall, Lagoon, Lily Pads & Mist
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#18C8FF',
    roughness: 0.12,
    metalness: 0.05,
    clearcoat: 0.7,
    transparent: true,
    opacity: 0.88,
  });
  const foamWaterMat = new THREE.MeshBasicMaterial({
    color: '#FFFFFF',
    transparent: true,
    opacity: 0.84,
  });
  materials.push(waterMat, foamWaterMat);

  const lagoonGeo = new THREE.CircleGeometry(2.65, 28);
  lagoonGeo.rotateX(-Math.PI / 2);
  const waterfallGeo = new THREE.BoxGeometry(1.15, 1.45, 0.32);
  const foamRibbonGeo = new THREE.BoxGeometry(0.24, 0.2, 0.36);
  const mistGeo = new THREE.SphereGeometry(0.24, 10, 8);
  const lilyGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.05, 14);
  geometries.push(lagoonGeo, waterfallGeo, foamRibbonGeo, mistGeo, lilyGeo);

  const lagoon = new THREE.Mesh(lagoonGeo, waterMat);
  lagoon.position.set(-7.6, 0.36, 1.4);
  group.add(lagoon);

  [
    [-8.3, 0.38, 1.8],
    [-6.9, 0.38, 0.9],
  ].forEach(([lx, ly, lz]) => {
    const lily = new THREE.Mesh(lilyGeo, grassMat);
    lily.position.set(lx, ly, lz);
    group.add(lily);
  });

  const waterfall = new THREE.Mesh(waterfallGeo, waterMat);
  waterfall.position.set(-6.0, 0.92, -4.6);
  waterfall.rotation.y = 0.55;
  group.add(waterfall);

  const waterfallFoamBars: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(foamRibbonGeo, foamWaterMat);
    bar.position.set(-6.0 + (i - 1.5) * 0.22, 1.45, -4.55);
    bar.rotation.y = 0.55;
    bar.userData.phase = i * 0.55;
    group.add(bar);
    waterfallFoamBars.push(bar);
  }

  const mistPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(mistGeo, foamWaterMat);
    m.position.set(-6.2 + (i - 2) * 0.35, 0.45, -3.95);
    m.userData.phase = i * 1.1;
    m.userData.baseX = m.position.x;
    group.add(m);
    mistPuffs.push(m);
  }

  // Layered rock ledges flanking waterfall basin
  [
    [-6.9, 0.56, -4.3, 0.65],
    [-5.1, 0.62, -4.7, 0.72],
  ].forEach(([rx, ry, rz, rs], idx) => {
    const ledge = new THREE.Mesh(coralGeo, cliffMat);
    ledge.position.set(rx, ry, rz);
    ledge.scale.set(rs * 1.35, rs * 0.85, rs);
    ledge.rotation.y = idx * 1.3;
    ledge.castShadow = true;
    group.add(ledge);
  });

  // 6. Decorative Striped Peppermint Arches flanking key corners
  // (Path connectors, directional chevrons, bridge posts & tiles built cleanly by TileVisualFactory)

  // Decorative striped peppermint arches flanking key corners
  const archGeo = new THREE.TorusGeometry(1.05, 0.14, 10, 20, Math.PI);
  geometries.push(archGeo);
  [
    { pos: [6.8, 0.55, 6.4] as [number, number, number], rotY: -0.6 },
    { pos: [-8.2, 0.55, -6.2] as [number, number, number], rotY: 0.7 },
  ].forEach(({ pos, rotY }) => {
    const arch = new THREE.Mesh(archGeo, berryRoofMat);
    arch.position.set(...pos);
    arch.rotation.y = rotY;
    arch.castShadow = true;
    group.add(arch);
  });

  // 7. Saturated Candy Trees & Mushrooms
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#D99B66', roughness: 0.66 });
  const candyPinkMat = new THREE.MeshStandardMaterial({ color: '#FF4785', roughness: 0.3 });
  const candyMintMat = new THREE.MeshStandardMaterial({ color: '#0CD47E', roughness: 0.3 });
  const candyBlueMat = new THREE.MeshStandardMaterial({ color: '#1F95FF', roughness: 0.3 });
  const mushCapMat = new THREE.MeshStandardMaterial({ color: '#FF2E54', roughness: 0.3 });
  materials.push(trunkMat, candyPinkMat, candyMintMat, candyBlueMat, mushCapMat);

  const treeTrunkGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.85, 10);
  const lollipopGeo = new THREE.SphereGeometry(0.55, 16, 14);
  const lollipopRingGeo = new THREE.TorusGeometry(0.45, 0.09, 10, 20);
  const mushStemGeo = new THREE.CylinderGeometry(0.12, 0.16, 0.34, 10);
  const mushDomeGeo = new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  geometries.push(treeTrunkGeo, lollipopGeo, lollipopRingGeo, mushStemGeo, mushDomeGeo);

  const treeSpots: [number, number, number, number][] = [
    [2.6, 0.6, 3.8, 1.0],
    [-2.5, 0.6, 2.2, 0.95],
    [1.8, 0.6, 0.4, 1.05],
    [11.4, 0.6, 2.4, 0.9],
    [-11.8, 0.5, -5.2, 0.95],
    [7.2, 1.1, -10.8, 0.92],
    [-8.0, 0.5, 9.8, 0.85],
    [5.8, 0.6, 9.6, 0.88],
  ];
  const trunkStripeGeo = new THREE.TorusGeometry(0.145, 0.032, 8, 16);
  trunkStripeGeo.rotateX(Math.PI / 2);
  geometries.push(trunkStripeGeo);

  const candyCanopies = [candyPinkMat, candyMintMat, candyBlueMat];
  treeSpots.forEach(([x, y, z, s], idx) => {
    const tg = new THREE.Group();
    const trunk = new THREE.Mesh(treeTrunkGeo, trunkMat);
    trunk.position.y = 0.42;
    trunk.castShadow = true;
    const stripeLow = new THREE.Mesh(trunkStripeGeo, berryRoofMat);
    stripeLow.position.y = 0.25;
    const stripeHigh = new THREE.Mesh(trunkStripeGeo, creamWallMat);
    stripeHigh.position.y = 0.52;
    const canopy = new THREE.Mesh(lollipopGeo, candyCanopies[idx % candyCanopies.length]);
    canopy.position.y = 1.08;
    canopy.scale.set(1.05, 0.9, 1.05);
    canopy.castShadow = true;
    const swirl = new THREE.Mesh(lollipopRingGeo, creamWallMat);
    swirl.position.y = 1.06;
    swirl.rotation.x = Math.PI / 2;
    tg.add(trunk, stripeLow, stripeHigh, canopy, swirl);
    tg.position.set(x, y, z);
    tg.scale.setScalar(s);
    group.add(tg);
  });

  const mushSpots: [number, number, number][] = [
    [4.4, 0.6, 4.4],
    [-4.8, 0.6, -4.0],
    [8.2, 0.6, -4.6],
    [-1.2, 0.6, 4.2],
  ];
  mushSpots.forEach(([x, y, z]) => {
    const mg = new THREE.Group();
    const stem = new THREE.Mesh(mushStemGeo, creamWallMat);
    stem.position.y = 0.17;
    const cap = new THREE.Mesh(mushDomeGeo, mushCapMat);
    cap.position.y = 0.28;
    cap.castShadow = true;
    mg.add(stem, cap);
    mg.position.set(x, y, z);
    group.add(mg);
  });

  // 8. Distant Floating Islands, Clouds & Instanced Golden Motes
  const floatIslandGeo = new THREE.CylinderGeometry(2.4, 0.95, 1.3, 18);
  const floatGrassGeo = new THREE.CylinderGeometry(2.55, 2.4, 0.35, 18);
  geometries.push(floatIslandGeo, floatGrassGeo);

  const floatIslands: [number, number, number, number][] = [
    [-18, 2.6, -15, 1.2],
    [19, 3.2, -13, 1.3],
    [16, 1.8, 12, 0.95],
  ];
  floatIslands.forEach(([fx, fy, fz, fs]) => {
    const fg = new THREE.Group();
    const body = new THREE.Mesh(floatIslandGeo, cliffMat);
    body.position.y = -0.65;
    const top = new THREE.Mesh(floatGrassGeo, grassMat);
    top.position.y = 0.17;
    fg.add(body, top);
    fg.position.set(fx, fy, fz);
    fg.scale.setScalar(fs);
    group.add(fg);
  });

  const cloudMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.85 });
  const puffGeo = new THREE.SphereGeometry(0.85, 12, 10);
  materials.push(cloudMat);
  geometries.push(puffGeo);

  const clouds: { group: THREE.Group; basePos: THREE.Vector3; speed: number; phase: number }[] = [];
  const cloudSpots: [number, number, number, number][] = [
    [-12, 8.2, -16, 1.3],
    [11, 9.0, -18, 1.45],
    [0, 10.5, -22, 1.6],
    [14, 7.6, 8, 1.15],
  ];
  cloudSpots.forEach(([cx, cy, cz, cs], idx) => {
    const cg = new THREE.Group();
    [
      [0, 0, 0, 1],
      [-0.85, -0.18, 0.1, 0.78],
      [0.88, -0.14, -0.05, 0.82],
    ].forEach(([ox, oy, oz, os]) => {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      m.position.set(ox, oy, oz);
      m.scale.setScalar(os);
      cg.add(m);
    });
    const basePos = new THREE.Vector3(cx, cy, cz);
    cg.position.copy(basePos);
    cg.scale.setScalar(cs);
    group.add(cg);
    clouds.push({ group: cg, basePos, speed: 0.15 + idx * 0.03, phase: idx * 1.5 });
  });

  // Ambient floating golden sparkles via InstancedMesh
  const moteCount = 32;
  const moteGeo = new THREE.OctahedronGeometry(0.085, 0);
  const moteMat = new THREE.MeshBasicMaterial({
    color: '#FFE066',
    transparent: true,
    opacity: 0.85,
  });
  geometries.push(moteGeo);
  materials.push(moteMat);
  const motesMesh = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  const moteBases: { x: number; y: number; z: number; phase: number; speed: number }[] = [];
  const moteDummy = new THREE.Object3D();
  for (let i = 0; i < moteCount; i++) {
    const a = (i / moteCount) * Math.PI * 2;
    const r = 4 + (i % 5) * 2.1;
    const bx = Math.cos(a) * r;
    const by = 1.6 + (i % 4) * 0.85;
    const bz = Math.sin(a) * r;
    moteBases.push({ x: bx, y: by, z: bz, phase: i * 0.6, speed: 0.9 + (i % 3) * 0.35 });
    moteDummy.position.set(bx, by, bz);
    moteDummy.updateMatrix();
    motesMesh.setMatrixAt(i, moteDummy.matrix);
  }
  motesMesh.instanceMatrix.needsUpdate = true;
  motesMesh.computeBoundingSphere();
  group.add(motesMesh);

  // 9. Build Crisp Multi-Tiered Board Tiles, Directional Chevrons, Bridges & Star Pavilion
  const suite = createSharedTileVisualSuite({
    group,
    board,
    maxAnisotropy,
    geometries,
    materials,
    textures,
    theme: {
      rimColorHex: '#FFFFFF',
      starRimHex: '#FFC414',
      shopRoofHex: '#FF2E54',
      shopWallHex: '#FFF7EA',
      connectorMode: 'island',
    },
  });

  const setRoundTheme = (round: number, totalRounds: number) => {
    const progress = totalRounds > 1 ? (round - 1) / (totalRounds - 1) : 0;
    if (round >= totalRounds && totalRounds >= 3) {
      // Final Round: Starlight Frenzy Night
      skyMat.uniforms.topColor.value.set('#1E1B4B');
      skyMat.uniforms.midColor.value.set('#7C3AED');
      skyMat.uniforms.bottomColor.value.set('#FBBF24');
      oceanMat.color.set('#1D4ED8');
      shallowMat.color.set('#60A5FA');
    } else if (progress >= 0.6) {
      // Carnival Twilight
      skyMat.uniforms.topColor.value.set('#5B21B6');
      skyMat.uniforms.midColor.value.set('#F472B6');
      skyMat.uniforms.bottomColor.value.set('#FDE68A');
      oceanMat.color.set('#2563EB');
      shallowMat.color.set('#38BDF8');
    } else if (progress >= 0.3) {
      // Golden Tide Afternoon
      skyMat.uniforms.topColor.value.set('#1D6FE8');
      skyMat.uniforms.midColor.value.set('#FFA76D');
      skyMat.uniforms.bottomColor.value.set('#FFE4A3');
      oceanMat.color.set('#0BA3D9');
      shallowMat.color.set('#34D399');
    } else {
      // Morning Breeze
      skyMat.uniforms.topColor.value.set('#2484FF');
      skyMat.uniforms.midColor.value.set('#86CEFF');
      skyMat.uniforms.bottomColor.value.set('#FFF1CC');
      oceanMat.color.set('#0E94FF');
      shallowMat.color.set('#27D7FF');
    }
  };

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
    update: (elapsed: number, delta: number) => {
      suite.update(elapsed, delta);
      castlePennant.rotation.y = Math.sin(elapsed * 3.2) * 0.25;

      // Gentle ocean wave foam breathing
      foamRing.scale.setScalar(1 + Math.sin(elapsed * 1.4) * 0.012);
      outerFoamRing.scale.setScalar(1 + Math.cos(elapsed * 1.2) * 0.016);

      for (const bar of waterfallFoamBars) {
        const phase = bar.userData.phase as number;
        const fallT = (elapsed * 1.15 + phase) % 1;
        bar.position.y = 1.55 - fallT * 1.15;
      }

      for (const puff of mistPuffs) {
        const phase = puff.userData.phase as number;
        const mt = (elapsed * 0.8 + phase) % 1;
        puff.position.y = 0.35 + mt * 0.5;
        puff.position.x = (puff.userData.baseX as number) + Math.sin(elapsed * 2 + phase) * 0.12;
        puff.scale.setScalar(0.75 + Math.sin(mt * Math.PI) * 0.5);
      }

      for (const cloud of clouds) {
        cloud.group.position.x =
          cloud.basePos.x + Math.sin(elapsed * cloud.speed + cloud.phase) * 1.1;
      }

      // Floating golden motes
      for (let i = 0; i < moteCount; i++) {
        const mb = moteBases[i];
        moteDummy.position.set(
          mb.x + Math.sin(elapsed * 0.7 + mb.phase) * 0.35,
          mb.y + Math.sin(elapsed * mb.speed + mb.phase) * 0.28,
          mb.z + Math.cos(elapsed * 0.65 + mb.phase) * 0.35,
        );
        moteDummy.rotation.y = elapsed * 1.8 + mb.phase;
        const s = 0.75 + Math.sin(elapsed * 2.5 + mb.phase) * 0.25;
        moteDummy.scale.setScalar(s);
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
