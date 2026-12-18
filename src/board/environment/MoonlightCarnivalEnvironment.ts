import * as THREE from 'three';
import { BOARD_CONFIGS } from '../BoardConfig';
import type { BoardDefinition } from '../types';
import { createSharedTileVisualSuite } from './TileVisualFactory';
import type {
  BoardEnvironmentHandles,
  BoardSkyLightingState,
  ObstacleCylinder,
} from './types';

const CARNIVAL_OBSTACLES: ObstacleCylinder[] = [
  { x: 2.5, z: -4.5, radius: 2.3, topY: 11.2 },
  { x: -3.5, z: 3.0, radius: 2.9, topY: 4.6 },
  { x: 7.5, z: 5.5, radius: 2.3, topY: 4.2 },
  { x: -6.5, z: -7.0, radius: 2.1, topY: 3.9 },
];

function getCarnivalGroundY(x: number, z: number): number {
  const ex = x / 20.5;
  const ez = z / 17.5;
  if (ex * ex + ez * ez < 1) return 0.5;
  return -0.45;
}

/**
 * Moonlight Carnival （月光嘉年華） — the big long-match board.
 * Night fairground: a wide rectangular promenade loop around a central
 * plaza with a turning ferris wheel, a spinning carousel, circus tents,
 * string lights and cyclic fireworks.
 */
export function createMoonlightCarnivalEnvironment(
  board: BoardDefinition,
  maxAnisotropy: number,
): BoardEnvironmentHandles {
  const group = new THREE.Group();
  group.name = 'MoonlightCarnivalRoot';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const track = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometries.push(geo);
    return geo;
  };
  const stdMat = (params: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(params);
    materials.push(m);
    return m;
  };

  // 1. Night-sky gradient dome + stars + moon
  const skyGeo = track(new THREE.SphereGeometry(95, 32, 24));
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#1E1B4B') },
      midColor: { value: new THREE.Color('#4C1D95') },
      bottomColor: { value: new THREE.Color('#831843') },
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
        vec3 col = mix(bottomColor, midColor, smoothstep(-0.15, 0.22, h));
        col = mix(col, topColor, smoothstep(0.22, 0.75, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  materials.push(skyMat);
  group.add(new THREE.Mesh(skyGeo, skyMat));

  const starCount = 420;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const a = (i / starCount) * Math.PI * 2 + (i % 7) * 0.37;
    const elev = 0.18 + ((i * 37) % 100) / 100 * 0.75;
    const r = 88;
    starPositions[i * 3] = Math.cos(a) * Math.cos(elev) * r;
    starPositions[i * 3 + 1] = Math.sin(elev) * r;
    starPositions[i * 3 + 2] = Math.sin(a) * Math.cos(elev) * r;
  }
  const starGeo = track(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: '#FEF9C3',
    size: 0.55,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  materials.push(starMat);
  group.add(new THREE.Points(starGeo, starMat));

  const moonMat = stdMat({
    color: '#FEF3C7',
    emissive: '#F59E0B',
    emissiveIntensity: 0.55,
    roughness: 0.6,
  });
  const moon = new THREE.Mesh(track(new THREE.SphereGeometry(4.2, 24, 18)), moonMat);
  moon.position.set(-34, 30, -58);
  group.add(moon);
  const moonShadow = new THREE.Mesh(
    track(new THREE.SphereGeometry(3.7, 24, 18)),
    stdMat({ color: '#312E81', roughness: 1 }),
  );
  moonShadow.position.set(-32.2, 31.1, -55.5);
  group.add(moonShadow);

  // 2. Fairground pavement: outer ellipse, inner plaza, promenade ring
  const pavementMat = stdMat({ color: '#3B2A5D', roughness: 0.85 });
  const plazaMat = stdMat({ color: '#5B3A8E', roughness: 0.75 });
  const trimMat = stdMat({
    color: '#F472B6',
    emissive: '#BE185D',
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });
  const goldMat = stdMat({
    color: '#FFD21F',
    emissive: '#B8860B',
    emissiveIntensity: 0.4,
    roughness: 0.3,
    metalness: 0.5,
  });

  const outerFloor = new THREE.Mesh(track(new THREE.CircleGeometry(80, 48)), stdMat({ color: '#17112E', roughness: 1 }));
  outerFloor.geometry.rotateX(-Math.PI / 2);
  outerFloor.position.y = -0.48;
  group.add(outerFloor);

  const groundsGeo = track(new THREE.CylinderGeometry(1, 1.06, 1, 56));
  const grounds = new THREE.Mesh(groundsGeo, pavementMat);
  grounds.scale.set(20.5, 1.0, 17.5);
  grounds.position.y = 0.0;
  grounds.receiveShadow = true;
  group.add(grounds);

  const plaza = new THREE.Mesh(groundsGeo, plazaMat);
  plaza.scale.set(13.5, 0.62, 10.5);
  plaza.position.y = 0.22;
  plaza.receiveShadow = true;
  group.add(plaza);

  const ringGeo = track(new THREE.TorusGeometry(1, 0.035, 8, 72));
  ringGeo.rotateX(Math.PI / 2);
  const promenadeRing = new THREE.Mesh(ringGeo, trimMat);
  promenadeRing.scale.set(16.9, 1, 14.1);
  promenadeRing.position.y = 0.56;
  group.add(promenadeRing);
  const plazaRing = new THREE.Mesh(ringGeo, goldMat);
  plazaRing.scale.set(13.5, 1, 10.5);
  plazaRing.position.y = 0.56;
  group.add(plazaRing);

  // 3. Ferris wheel landmark (turns; gondolas stay upright)
  const ferrisGroup = new THREE.Group();
  ferrisGroup.position.set(2.5, 0.53, -4.5);
  group.add(ferrisGroup);
  const steelMat = stdMat({ color: '#C4B5FD', roughness: 0.35, metalness: 0.55 });
  const legGeo = track(new THREE.CylinderGeometry(0.14, 0.2, 6.6, 10));
  for (const side of [-1, 1]) {
    for (const depth of [-0.55, 0.55]) {
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(side * 1.55, 3.1, depth);
      leg.rotation.z = side * 0.48;
      leg.castShadow = true;
      ferrisGroup.add(leg);
    }
  }
  const wheelCenterY = 6.3;
  const wheelRadius = 4.6;
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0, wheelCenterY, 0);
  ferrisGroup.add(wheelGroup);
  const rimGeo = track(new THREE.TorusGeometry(wheelRadius, 0.09, 10, 56));
  const rim = new THREE.Mesh(rimGeo, trimMat);
  rim.castShadow = true;
  wheelGroup.add(rim);
  const innerRim = new THREE.Mesh(track(new THREE.TorusGeometry(wheelRadius * 0.62, 0.05, 8, 44)), steelMat);
  wheelGroup.add(innerRim);
  const spokeGeo = track(new THREE.CylinderGeometry(0.045, 0.045, wheelRadius, 8));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, steelMat);
    spoke.position.set(Math.cos(a) * wheelRadius * 0.5, Math.sin(a) * wheelRadius * 0.5, 0);
    spoke.rotation.z = a - Math.PI / 2;
    wheelGroup.add(spoke);
  }
  const hub = new THREE.Mesh(track(new THREE.SphereGeometry(0.42, 18, 14)), goldMat);
  wheelGroup.add(hub);
  const bulbGeo = track(new THREE.SphereGeometry(0.11, 10, 8));
  const bulbMats = ['#FFD21F', '#F472B6', '#38BDF8', '#10B981'].map((c) =>
    stdMat({ color: c, emissive: c, emissiveIntensity: 0.9, roughness: 0.3 }),
  );
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const bulb = new THREE.Mesh(bulbGeo, bulbMats[i % bulbMats.length]);
    bulb.position.set(Math.cos(a) * wheelRadius, Math.sin(a) * wheelRadius, 0.14);
    wheelGroup.add(bulb);
  }
  const gondolaColors = ['#FF2E54', '#FFB800', '#10B981', '#38BDF8', '#A855F7', '#F472B6', '#F97316', '#14B8A6'];
  const gondolaBodyGeo = track(new THREE.SphereGeometry(0.52, 16, 12));
  const gondolaRoofGeo = track(new THREE.ConeGeometry(0.62, 0.42, 12));
  const gondolas: { group: THREE.Group; angle: number }[] = [];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(gondolaBodyGeo, stdMat({ color: gondolaColors[i], roughness: 0.35 }));
    body.scale.set(1, 0.82, 0.9);
    body.position.y = -0.55;
    body.castShadow = true;
    const roof = new THREE.Mesh(gondolaRoofGeo, stdMat({ color: '#FFF7ED', roughness: 0.5 }));
    roof.position.y = -0.02;
    const hanger = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 0.35, 8)), steelMat);
    hanger.position.y = 0.18;
    g.add(body, roof, hanger);
    ferrisGroup.add(g);
    gondolas.push({ group: g, angle: (i / 8) * Math.PI * 2 });
  }

  // 4. Carousel (spins opposite the wheel; horses bob)
  const carouselGroup = new THREE.Group();
  carouselGroup.position.set(-3.5, 0.53, 3.0);
  group.add(carouselGroup);
  const carouselBase = new THREE.Mesh(track(new THREE.CylinderGeometry(2.75, 2.95, 0.35, 28)), plazaMat);
  carouselBase.position.y = 0.18;
  carouselBase.receiveShadow = true;
  carouselGroup.add(carouselBase);
  const centerPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.42, 3.1, 14)), trimMat);
  centerPole.position.y = 1.85;
  carouselGroup.add(centerPole);
  const roof = new THREE.Mesh(track(new THREE.ConeGeometry(3.15, 1.5, 24)), stdMat({ color: '#DB2777', roughness: 0.45 }));
  roof.position.y = 4.05;
  roof.castShadow = true;
  carouselGroup.add(roof);
  const roofTrim = new THREE.Mesh(track(new THREE.TorusGeometry(3.05, 0.1, 8, 36)), goldMat);
  roofTrim.geometry.rotateX(Math.PI / 2);
  roofTrim.position.y = 3.32;
  carouselGroup.add(roofTrim);
  const finial = new THREE.Mesh(track(new THREE.SphereGeometry(0.3, 14, 12)), goldMat);
  finial.position.y = 4.95;
  carouselGroup.add(finial);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const bulb = new THREE.Mesh(bulbGeo, bulbMats[i % bulbMats.length]);
    bulb.position.set(Math.cos(a) * 3.05, 3.32, Math.sin(a) * 3.05);
    carouselGroup.add(bulb);
  }
  const spinner = new THREE.Group();
  carouselGroup.add(spinner);
  const horseBodyGeo = track(new THREE.CapsuleGeometry(0.24, 0.55, 6, 12));
  const horseHeadGeo = track(new THREE.ConeGeometry(0.17, 0.55, 10));
  const horseLegGeo = track(new THREE.CylinderGeometry(0.05, 0.045, 0.5, 8));
  const horsePoleGeo = track(new THREE.CylinderGeometry(0.035, 0.035, 2.7, 8));
  const horses: { group: THREE.Group; phase: number }[] = [];
  const horseColors = ['#FFF7ED', '#F9A8D4', '#93C5FD', '#FDE68A', '#A7F3D0', '#DDD6FE'];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const horse = new THREE.Group();
    const horseMat = stdMat({ color: horseColors[i], roughness: 0.4 });
    const body = new THREE.Mesh(horseBodyGeo, horseMat);
    body.rotation.z = Math.PI / 2;
    body.castShadow = true;
    const head = new THREE.Mesh(horseHeadGeo, horseMat);
    head.position.set(0.52, 0.28, 0);
    head.rotation.z = -0.7;
    const saddle = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.14, 0.4)), stdMat({ color: gondolaColors[i], roughness: 0.5 }));
    saddle.position.y = 0.24;
    horse.add(body, head, saddle);
    for (const lx of [-0.3, 0.3]) {
      for (const lz of [-0.13, 0.13]) {
        const leg = new THREE.Mesh(horseLegGeo, horseMat);
        leg.position.set(lx, -0.38, lz);
        leg.rotation.z = lx > 0 ? -0.35 : 0.35;
        horse.add(leg);
      }
    }
    const pole = new THREE.Mesh(horsePoleGeo, goldMat);
    pole.position.y = 0.45;
    horse.add(pole);
    horse.position.set(Math.cos(a) * 1.95, 1.35, Math.sin(a) * 1.95);
    horse.rotation.y = -a;
    spinner.add(horse);
    horses.push({ group: horse, phase: i * 1.05 });
  }

  // 5. Circus tents + game stalls
  const tentWallMat = stdMat({ color: '#FFF7ED', roughness: 0.65 });
  const makeTent = (x: number, z: number, scale: number, roofColor: string) => {
    const tent = new THREE.Group();
    const wall = new THREE.Mesh(track(new THREE.CylinderGeometry(1.9, 2.0, 1.7, 18)), tentWallMat);
    wall.position.y = 0.85;
    wall.castShadow = true;
    const cone = new THREE.Mesh(
      track(new THREE.ConeGeometry(2.35, 1.9, 18)),
      stdMat({ color: roofColor, roughness: 0.5 }),
    );
    cone.position.y = 2.65;
    cone.castShadow = true;
    const flagPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 8)), steelMat);
    flagPole.position.y = 3.9;
    const flag = new THREE.Mesh(track(new THREE.ConeGeometry(0.22, 0.65, 4)), goldMat);
    flag.position.set(0.3, 4.15, 0);
    flag.rotation.z = -Math.PI / 2;
    flag.scale.z = 0.25;
    const door = new THREE.Mesh(track(new THREE.BoxGeometry(0.8, 1.25, 0.12)), stdMat({ color: '#4C1D95', roughness: 0.7 }));
    door.position.set(0, 0.65, 1.98);
    tent.add(wall, cone, flagPole, flag, door);
    tent.position.set(x, 0.53, z);
    tent.scale.setScalar(scale);
    tent.rotation.y = Math.atan2(-x, -z);
    group.add(tent);
  };
  makeTent(7.5, 5.5, 1.0, '#DB2777');
  makeTent(-6.5, -7.0, 0.9, '#7C3AED');
  makeTent(10.6, 1.8, 0.72, '#0EA5E9');

  const makeStall = (x: number, z: number, awningColor: string) => {
    const stall = new THREE.Group();
    const counter = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 0.95, 0.9)), stdMat({ color: '#8B5E34', roughness: 0.7 }));
    counter.position.y = 0.48;
    counter.castShadow = true;
    const awning = new THREE.Mesh(
      track(new THREE.CylinderGeometry(1.15, 1.15, 2.1, 14, 1, false, 0, Math.PI)),
      stdMat({ color: awningColor, roughness: 0.55, side: THREE.DoubleSide }),
    );
    awning.rotation.z = Math.PI / 2;
    awning.rotation.y = Math.PI / 2;
    awning.position.y = 1.55;
    stall.add(counter, awning);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8)), steelMat);
      post.position.set(side * 0.9, 0.8, 0.4);
      stall.add(post);
      const prize = new THREE.Mesh(bulbGeo, bulbMats[(side + 1) % bulbMats.length]);
      prize.scale.setScalar(1.7);
      prize.position.set(side * 0.5, 1.15, 0.1);
      stall.add(prize);
    }
    stall.position.set(x, 0.53, z);
    stall.rotation.y = Math.atan2(-x, -z);
    group.add(stall);
  };
  makeStall(5.5, -9.2, '#F59E0B');
  makeStall(-12.5, -3.5, '#10B981');
  makeStall(0.5, 8.6, '#EC4899');
  makeStall(-9.5, 6.8, '#38BDF8');

  // 6. String lights across the plaza (instanced bulbs on sagging spans)
  const lightSpans: [THREE.Vector3, THREE.Vector3][] = [
    [new THREE.Vector3(-12, 4.6, -9), new THREE.Vector3(2.5, 7.5, -4.5)],
    [new THREE.Vector3(2.5, 7.5, -4.5), new THREE.Vector3(13, 4.6, -8)],
    [new THREE.Vector3(-12.5, 4.6, 7.5), new THREE.Vector3(-3.5, 5.2, 3.0)],
    [new THREE.Vector3(-3.5, 5.2, 3.0), new THREE.Vector3(8.5, 4.8, 8.5)],
    [new THREE.Vector3(-12, 4.6, -9), new THREE.Vector3(-12.5, 4.6, 7.5)],
    [new THREE.Vector3(13, 4.6, -8), new THREE.Vector3(8.5, 4.8, 8.5)],
  ];
  const bulbsPerSpan = 16;
  const stringBulbGeo = track(new THREE.SphereGeometry(0.1, 8, 8));
  const stringBulbMat = stdMat({
    color: '#FDE68A',
    emissive: '#F59E0B',
    emissiveIntensity: 1.1,
    roughness: 0.3,
  });
  const stringBulbs = new THREE.InstancedMesh(
    stringBulbGeo,
    stringBulbMat,
    lightSpans.length * bulbsPerSpan,
  );
  const dummy = new THREE.Object3D();
  let bulbIndex = 0;
  for (const [from, to] of lightSpans) {
    for (let i = 0; i < bulbsPerSpan; i++) {
      const t = (i + 0.5) / bulbsPerSpan;
      const pos = new THREE.Vector3().lerpVectors(from, to, t);
      pos.y -= Math.sin(t * Math.PI) * 1.15;
      dummy.position.copy(pos);
      dummy.scale.setScalar(1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      stringBulbs.setMatrixAt(bulbIndex++, dummy.matrix);
    }
  }
  stringBulbs.instanceMatrix.needsUpdate = true;
  group.add(stringBulbs);
  const poleGeo = track(new THREE.CylinderGeometry(0.07, 0.1, 4.6, 8));
  for (const [px, pz] of [[-12, -9], [13, -8], [-12.5, 7.5], [8.5, 8.5]] as const) {
    const pole = new THREE.Mesh(poleGeo, steelMat);
    pole.position.set(px, 2.8, pz);
    group.add(pole);
  }

  // 7. Cyclic fireworks bursts
  const burstCenters = [
    new THREE.Vector3(-14, 15, -20),
    new THREE.Vector3(16, 17, -16),
    new THREE.Vector3(2, 19, -26),
  ];
  const sparksPerBurst = 42;
  const sparkGeo = track(new THREE.SphereGeometry(0.14, 8, 8));
  const sparkMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95 });
  materials.push(sparkMat);
  const sparks = new THREE.InstancedMesh(sparkGeo, sparkMat, burstCenters.length * sparksPerBurst);
  const sparkDirs: THREE.Vector3[] = [];
  const sparkColors = ['#FFD21F', '#F472B6', '#38BDF8'];
  for (let b = 0; b < burstCenters.length; b++) {
    for (let i = 0; i < sparksPerBurst; i++) {
      const theta = (i / sparksPerBurst) * Math.PI * 2;
      const phi = Math.acos(1 - ((i * 29) % sparksPerBurst) / sparksPerBurst * 1.6);
      sparkDirs.push(
        new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta),
          Math.cos(phi),
          Math.sin(phi) * Math.sin(theta),
        ),
      );
      sparks.setColorAt(b * sparksPerBurst + i, new THREE.Color(sparkColors[b]));
    }
  }
  if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
  group.add(sparks);

  // 8. Shared tiles + mechanic beacons
  const suite = createSharedTileVisualSuite({
    group,
    board,
    maxAnisotropy,
    geometries,
    materials,
    textures,
    theme: {
      rimColorHex: '#C4B5FD',
      starRimHex: '#FDE047',
      shopRoofHex: '#DB2777',
      shopWallHex: '#F5F3FF',
      connectorMode: 'carnival',
    },
  });

  const carouselRingGeo = track(new THREE.TorusGeometry(0.62, 0.055, 8, 24));
  carouselRingGeo.rotateX(Math.PI / 2);
  const fireworkStarGeo = track(new THREE.OctahedronGeometry(0.22));
  const carouselBeacons: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  const fireworkBeacons: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  for (const tile of board.tiles) {
    if (tile.mechanicTag === 'carousel-spin') {
      const ring = new THREE.Mesh(carouselRingGeo, trimMat);
      ring.position.set(tile.position[0], tile.position[1] + 0.3, tile.position[2]);
      group.add(ring);
      carouselBeacons.push({ mesh: ring, baseY: tile.position[1] + 0.3, phase: tile.index });
    }
    if (tile.mechanicTag === 'fireworks-jackpot') {
      const star = new THREE.Mesh(fireworkStarGeo, goldMat);
      star.position.set(tile.position[0] + 0.68, tile.position[1] + 0.75, tile.position[2] - 0.55);
      group.add(star);
      fireworkBeacons.push({ mesh: star, baseY: tile.position[1] + 0.75, phase: tile.index });
    }
  }

  const setRoundTheme = (round: number, totalRounds: number) => {
    const progress = totalRounds > 1 ? (round - 1) / (totalRounds - 1) : 0;
    if (round >= totalRounds && totalRounds >= 3) {
      skyMat.uniforms.topColor.value.set('#0F0A2E');
      skyMat.uniforms.midColor.value.set('#581C87');
      skyMat.uniforms.bottomColor.value.set('#9D174D');
    } else if (progress >= 0.55) {
      skyMat.uniforms.topColor.value.set('#1E1B4B');
      skyMat.uniforms.midColor.value.set('#6D28D9');
      skyMat.uniforms.bottomColor.value.set('#9D174D');
    } else {
      skyMat.uniforms.topColor.value.set('#1E1B4B');
      skyMat.uniforms.midColor.value.set('#4C1D95');
      skyMat.uniforms.bottomColor.value.set('#831843');
    }
  };

  const getSkyLightingState = (round: number, totalRounds: number): BoardSkyLightingState => {
    const progress = totalRounds > 1 ? (round - 1) / (totalRounds - 1) : 0;
    if (round >= totalRounds && totalRounds >= 3) {
      return {
        backgroundHex: '#1E1B4B',
        fogHex: '#4C1D95',
        fogDensity: 0.0068,
        sunHex: '#FDE68A',
        hemiHex: '#C4B5FD',
        rimHex: '#F472B6',
      };
    }
    if (progress >= 0.55) {
      return {
        backgroundHex: '#312E81',
        fogHex: '#5B21B6',
        fogDensity: 0.0068,
        sunHex: '#FEF3C7',
        hemiHex: '#DDD6FE',
        rimHex: '#F9A8D4',
      };
    }
    return {
      backgroundHex: '#3730A3',
      fogHex: '#6D28D9',
      fogDensity: 0.0065,
      sunHex: '#FFF7ED',
      hemiHex: '#E9D5FF',
      rimHex: '#F472B6',
    };
  };

  const cfg = BOARD_CONFIGS['moonlight-carnival'];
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
    getGroundY: getCarnivalGroundY,
    getCameraObstacles: () => CARNIVAL_OBSTACLES,
    getOverviewCamera: () => ({ target: overviewTarget, position: overviewPos }),
    getLineupAnchor: () => [0, 0.55, 16.6],
    getSkyLightingState,
    update: (elapsed: number, delta: number) => {
      suite.update(elapsed, delta);

      // Ferris wheel turns slowly; gondolas ride the rim upright.
      const wheelAngle = elapsed * 0.16;
      wheelGroup.rotation.z = wheelAngle;
      for (const gondola of gondolas) {
        const a = gondola.angle + wheelAngle;
        gondola.group.position.set(
          Math.cos(a) * wheelRadius,
          wheelCenterY + Math.sin(a) * wheelRadius,
          0,
        );
        gondola.group.rotation.z = Math.sin(elapsed * 1.3 + gondola.angle * 3) * 0.06;
      }

      // Carousel spins the other way; horses gallop up and down.
      spinner.rotation.y = -elapsed * 0.55;
      for (const horse of horses) {
        horse.group.position.y = 1.35 + Math.sin(elapsed * 3.2 + horse.phase) * 0.22;
      }

      // String-light twinkle + beacon animation.
      stringBulbMat.emissiveIntensity = 1.0 + Math.sin(elapsed * 2.6) * 0.3;
      for (const beacon of carouselBeacons) {
        beacon.mesh.rotation.z = elapsed * 1.8 + beacon.phase;
        beacon.mesh.position.y = beacon.baseY + Math.sin(elapsed * 2.4 + beacon.phase) * 0.06;
      }
      for (const beacon of fireworkBeacons) {
        beacon.mesh.rotation.y = elapsed * 2.2 + beacon.phase;
        const s = 1 + Math.sin(elapsed * 3.6 + beacon.phase) * 0.22;
        beacon.mesh.scale.setScalar(s);
        beacon.mesh.position.y = beacon.baseY + Math.sin(elapsed * 2.0 + beacon.phase) * 0.1;
      }

      // Fireworks: each burst expands, droops and fades on its own cycle.
      let sparkIndex = 0;
      for (let b = 0; b < burstCenters.length; b++) {
        const cycle = (elapsed * 0.22 + b * 0.37) % 1;
        const radius = 0.6 + cycle * 4.6;
        const droop = cycle * cycle * 2.2;
        const scale = Math.max(0.01, 1 - cycle * 0.85);
        for (let i = 0; i < sparksPerBurst; i++) {
          const dir = sparkDirs[sparkIndex];
          dummy.position.set(
            burstCenters[b].x + dir.x * radius,
            burstCenters[b].y + dir.y * radius - droop,
            burstCenters[b].z + dir.z * radius,
          );
          dummy.scale.setScalar(scale);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          sparks.setMatrixAt(sparkIndex, dummy.matrix);
          sparkIndex++;
        }
      }
      sparks.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      suite.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
