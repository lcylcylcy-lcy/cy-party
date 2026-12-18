import * as THREE from 'three';
import type { PlayerCosmetics } from '../../players/types';
import type { CharacterAttachmentSockets, CharacterJoints } from '../model/types';

export interface AppliedOutfitHandle {
  dispose: () => void;
}

function clearGroup(group: THREE.Group): void {
  while (group.children.length > 0) {
    group.remove(group.children[0]);
  }
}

export function applyCharacterOutfit(
  joints: CharacterJoints,
  sockets: CharacterAttachmentSockets,
  cosmetics: PlayerCosmetics,
  accentHex: string,
): AppliedOutfitHandle {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const ensureMount = (parent: THREE.Group, name: string): THREE.Group => {
    let mount = parent.getObjectByName(name) as THREE.Group | undefined;
    if (!mount) {
      mount = new THREE.Group();
      mount.name = name;
      parent.add(mount);
    }
    clearGroup(mount);
    return mount;
  };

  const hatMount = ensureMount(sockets.hat, 'CosmeticHatMount');
  const faceMount = ensureMount(sockets.face, 'CosmeticFaceMount');
  const neckMount = ensureMount(sockets.neck, 'CosmeticNeckMount');
  const backMount = ensureMount(sockets.back, 'CosmeticBackMount');
  const torsoMount = ensureMount(joints.torso, 'CosmeticTorsoMount');
  const waistMount = ensureMount(sockets.waist, 'CosmeticWaistMount');
  const leftHipMount = ensureMount(joints.leftHip, 'CosmeticLeftHipMount');
  const rightHipMount = ensureMount(joints.rightHip, 'CosmeticRightHipMount');
  const leftFootMount = ensureMount(sockets.leftFoot, 'CosmeticLeftFootMount');
  const rightFootMount = ensureMount(sockets.rightFoot, 'CosmeticRightFootMount');
  const leftHandMount = ensureMount(sockets.leftHand, 'CosmeticLeftHandMount');
  const rightHandMount = ensureMount(sockets.rightHand, 'CosmeticRightHandMount');
  const specialMount = ensureMount(joints.head, 'CosmeticSpecialMount');
  const leftShoulderMount = ensureMount(joints.leftShoulder, 'CosmeticLeftShoulderMount');
  const rightShoulderMount = ensureMount(joints.rightShoulder, 'CosmeticRightShoulderMount');
  const leftElbowMount = ensureMount(joints.leftElbow, 'CosmeticLeftElbowMount');
  const rightElbowMount = ensureMount(joints.rightElbow, 'CosmeticRightElbowMount');
  const leftKneeMount = ensureMount(joints.leftKnee, 'CosmeticLeftKneeMount');
  const rightKneeMount = ensureMount(joints.rightKnee, 'CosmeticRightKneeMount');

  // Graded material language: matte sheen fabric for cloth, cream trim,
  // polished metal for gold, clearcoat glass for lenses (below).
  const fabricFrom = (color: THREE.Color) => new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.82,
    metalness: 0,
    sheen: 0.65,
    sheenRoughness: 0.55,
    sheenColor: color.clone().offsetHSL(0, 0, 0.16),
  });
  const mainMat = fabricFrom(new THREE.Color(accentHex));
  const secondaryMat = fabricFrom(
    new THREE.Color(accentHex).offsetHSL(0.06, 0.05, -0.14),
  );
  const trimMat = fabricFrom(new THREE.Color('#FFFBF2'));
  const goldMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FFC812'),
    roughness: 0.17,
    metalness: 0.92,
    envMapIntensity: 1.3,
  });
  const darkLensMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0F172A'),
    roughness: 0.12,
    metalness: 0.25,
    clearcoat: 0.88,
  });
  const cyanGlassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0EA5E9'),
    roughness: 0.14,
    metalness: 0.2,
    clearcoat: 0.9,
  });
  materials.push(mainMat, secondaryMat, trimMat, goldMat, darkLensMat, cyanGlassMat);

  // Shared toy-palette materials + builders for the newer styles. Every
  // geometry/material created through these helpers is registered in the
  // arrays above, so the returned handle disposes all of them.
  const matCache = new Map<string, THREE.Material>();
  const makeMat = (color: string, roughness = 0.52, metalness = 0.04) => {
    const key = `std${color},${roughness},${metalness}`;
    const hit = matCache.get(key) as THREE.MeshStandardMaterial | undefined;
    if (hit) return hit;
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness,
      metalness,
    });
    materials.push(mat);
    matCache.set(key, mat);
    return mat;
  };
  const pinkMat = makeMat('#FF8FAB');
  const mintMat = makeMat('#2FD3A6');
  const greenMat = makeMat('#34B36B');
  const skyMat = makeMat('#38BDF8');
  const purpleMat = makeMat('#8B5CF6');
  const orangeMat = makeMat('#FF9F1C');
  const redMat = makeMat('#F43F5E');
  const cocoaMat = makeMat('#9A5B33', 0.5);
  const bubbleMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#BAE6FD'),
    roughness: 0.08,
    metalness: 0,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    clearcoat: 0.8,
  });
  materials.push(bubbleMat);

  type Vec3 = [number, number, number];
  const track = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometries.push(geo);
    return geo;
  };
  const addMesh = (
    parent: THREE.Group,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: Vec3 = [0, 0, 0],
    rot: Vec3 = [0, 0, 0],
    scale: Vec3 = [1, 1, 1],
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  // Flat 5-point star (extruded shape), centred on z=0.
  const starGeo = (outer = 0.08, depth = 0.03): THREE.BufferGeometry => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outer : outer * 0.48;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 1,
    });
    geo.translate(0, 0, -depth / 2);
    return track(geo);
  };
  // Torso shell matching the vest profile, slightly proud of the body.
  const torsoShellGeo = (): THREE.BufferGeometry => {
    const points = [
      new THREE.Vector2(0.278, -0.045),
      new THREE.Vector2(0.328, 0.02),
      new THREE.Vector2(0.334, 0.09),
      new THREE.Vector2(0.328, 0.2),
      new THREE.Vector2(0.298, 0.31),
      new THREE.Vector2(0.253, 0.395),
      new THREE.Vector2(0.21, 0.45),
      new THREE.Vector2(0.165, 0.478),
    ];
    const geo = new THREE.LatheGeometry(points, 24);
    geo.scale(1.02, 1, 0.95);
    return track(geo);
  };
  const flatTorusGeo = (radius: number, tube: number, segments = 24): THREE.BufferGeometry => {
    const geo = new THREE.TorusGeometry(radius, tube, 10, segments);
    geo.rotateX(Math.PI / 2);
    return track(geo);
  };
  // ---- Anti-clipping coverage helpers -------------------------------------
  // Sleeves that fully wrap shoulder ball + upper arm + forearm (the white
  // limb segments otherwise poke out of tops and mascot suits).
  const addSleeves = (mat: THREE.Material, cuffMat: THREE.Material = mat) => {
    const upperGeo = track(new THREE.CapsuleGeometry(0.09, 0.15, 8, 18));
    const foreGeo = track(new THREE.CapsuleGeometry(0.08, 0.13, 8, 18));
    const cuffGeo = track(new THREE.TorusGeometry(0.082, 0.022, 10, 20));
    cuffGeo.rotateX(Math.PI / 2);
    [leftShoulderMount, rightShoulderMount].forEach((mount) => {
      addMesh(mount, upperGeo, mat, [0, -0.08, 0]);
    });
    [leftElbowMount, rightElbowMount].forEach((mount) => {
      addMesh(mount, foreGeo, mat, [0, -0.07, 0]);
      addMesh(mount, cuffGeo, cuffMat, [0, -0.155, 0]);
    });
  };
  // Pelvis + thigh + shin wraps so suit legs are not bare white below the hem.
  const addSuitLegs = (mat: THREE.Material, shinMat: THREE.Material = mat) => {
    const pelvisGeo = track(new THREE.SphereGeometry(0.262, 24, 18));
    addMesh(waistMount, pelvisGeo, mat, [0, -0.02, 0], [0, 0, 0], [1.1, 0.86, 1.0]);
    const thighGeo = track(new THREE.CapsuleGeometry(0.112, 0.14, 8, 18));
    const shinGeo = track(new THREE.CapsuleGeometry(0.092, 0.14, 8, 18));
    [leftHipMount, rightHipMount].forEach((mount) => {
      addMesh(mount, thighGeo, mat, [0, -0.1, 0]);
    });
    [leftKneeMount, rightKneeMount].forEach((mount) => {
      addMesh(mount, shinGeo, shinMat, [0, -0.1, 0]);
    });
  };
  // Shorts/bloomers under skirts: pelvis + thigh only, shins stay bare.
  const addSkirtShorts = (mat: THREE.Material) => {
    const pelvisGeo = track(new THREE.SphereGeometry(0.262, 24, 18));
    addMesh(waistMount, pelvisGeo, mat, [0, -0.02, 0], [0, 0, 0], [1.1, 0.86, 1.0]);
    const thighGeo = track(new THREE.CapsuleGeometry(0.112, 0.1, 8, 18));
    [leftHipMount, rightHipMount].forEach((mount) => {
      addMesh(mount, thighGeo, mat, [0, -0.08, 0]);
    });
  };
  // Mittens sized to fully enclose hand + thumb (back of hand included).
  const addMittens = (mat: THREE.Material) => {
    const mittenGeo = track(new THREE.SphereGeometry(0.1, 18, 14));
    [leftHandMount, rightHandMount].forEach((mount) => {
      addMesh(mount, mittenGeo, mat, [0, -0.02, -0.015], [0, 0, 0], [1.06, 1.22, 1.06]);
    });
  };
  // Glossy vinyl material for mascot suits (clearcoat sheen like the reference).
  const makeGlossy = (color: string) => {
    const key = `gloss${color}`;
    const hit = matCache.get(key) as THREE.MeshPhysicalMaterial | undefined;
    if (hit) return hit;
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(color),
      roughness: 0.18,
      metalness: 0,
      clearcoat: 0.9,
      clearcoatRoughness: 0.25,
    });
    materials.push(mat);
    matCache.set(key, mat);
    return mat;
  };
  // Curved triangular fin (extruded), base along x, tip up +y, thin in z.
  const finGeo = (w = 0.22, h = 0.26, depth = 0.045): THREE.BufferGeometry => {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0);
    shape.quadraticCurveTo(-w * 0.1, h * 0.75, w * 0.32, h);
    shape.quadraticCurveTo(w * 0.28, h * 0.4, w / 2, 0);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 1,
    });
    geo.translate(0, 0, -depth / 2);
    return track(geo);
  };

  // ---- Detail-refinement toolkit -------------------------------------------
  // Shared, cached geometries + graded materials so every cosmetic can carry
  // stitching / piping / buttons / zippers / bows / gems without blowing up
  // geometry or material counts. Everything registers for disposal above.
  const makeFabric = (color: string) => {
    const key = `fabric${color}`;
    const hit = matCache.get(key) as THREE.MeshPhysicalMaterial | undefined;
    if (hit) return hit;
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(color),
      roughness: 0.88,
      metalness: 0,
      sheen: 0.7,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color(color).offsetHSL(0, 0, 0.18),
    });
    materials.push(mat);
    matCache.set(key, mat);
    return mat;
  };
  const makeMetal = (color: string, roughness = 0.22) => {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness,
      metalness: 0.9,
      envMapIntensity: 1.25,
    });
    materials.push(mat);
    return mat;
  };
  const makeJewel = (color: string) => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(color),
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      emissive: new THREE.Color(color),
      emissiveIntensity: 0.22,
    });
    materials.push(mat);
    return mat;
  };
  const makeGlow = (color: string, intensity = 0.65) => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(color),
      roughness: 0.25,
      metalness: 0,
      clearcoat: 0.6,
      emissive: new THREE.Color(color),
      emissiveIntensity: intensity,
    });
    materials.push(mat);
    return mat;
  };

  const creamFabric = makeFabric('#FFF6E8');
  const whiteFabric = makeFabric('#FFFFFF');
  const blackFabric = makeFabric('#26262E');
  const blackGloss = makeGlossy('#1B1B22');
  const denimMat = makeFabric('#3E5FA3');
  const leatherMat = (() => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#8A5632'),
      roughness: 0.48,
      metalness: 0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.5,
    });
    materials.push(mat);
    return mat;
  })();
  const silverMat = makeMetal('#D7DEE8', 0.18);
  const roseGoldMat = makeMetal('#F2B8A0', 0.24);
  const rubyMat = makeJewel('#E11D48');
  const sapphireMat = makeJewel('#2563EB');
  const emeraldMat = makeJewel('#10B981');
  const amethystMat = makeJewel('#9333EA');
  const topazMat = makeJewel('#F59E0B');
  const pearlDetailMat = (() => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#FFF6FB'),
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1,
      iridescence: 0.7,
    });
    materials.push(mat);
    return mat;
  })();
  const glowGoldMat = makeGlow('#FFC812', 0.55);
  const glowCyanMat = makeGlow('#22D3EE', 0.6);
  const glowPinkMat = makeGlow('#FF7EB6', 0.55);
  const stitchDarkMat = makeMat('#334155', 0.8);
  const pinkFabric = makeFabric('#FFB3C7');
  const pinkGloss = makeGlossy('#FF8FAB');
  const redGloss = makeGlossy('#F43F5E');
  const skyGloss = makeGlossy('#38BDF8');
  const mintGloss = makeGlossy('#2FD3A6');
  const purpleGloss = makeGlossy('#8B5CF6');
  const yellowGloss = makeGlossy('#FFD21F');
  const orangeGloss = makeGlossy('#FF9F1C');

  const detailGeoCache = new Map<string, THREE.BufferGeometry>();
  const cachedGeo = (key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry => {
    let geo = detailGeoCache.get(key);
    if (!geo) {
      geo = make();
      detailGeoCache.set(key, geo);
      track(geo);
    }
    return geo;
  };
  const dBox = (w: number, h: number, d: number) =>
    cachedGeo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
  const dSph = (r: number) =>
    cachedGeo(`s${r}`, () => new THREE.SphereGeometry(r, 16, 12));
  const dCap = (r: number, len: number) =>
    cachedGeo(`c${r},${len}`, () => new THREE.CapsuleGeometry(r, len, 5, 10));
  const dCyl = (rt: number, rb: number, h: number, seg = 14) =>
    cachedGeo(`y${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
  const dCone = (r: number, h: number, seg = 14) =>
    cachedGeo(`k${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg));
  const dTorus = (r: number, t: number, arc = Math.PI * 2) =>
    cachedGeo(`t${r},${t},${arc}`, () => new THREE.TorusGeometry(r, t, 9, 26, arc));
  const dOcta = (r: number) =>
    cachedGeo(`o${r}`, () => new THREE.OctahedronGeometry(r, 0));
  const extrudeShape = (shape: THREE.Shape, depth: number) => {
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: depth * 0.18,
      bevelSize: depth * 0.18,
      bevelSegments: 1,
    });
    geo.translate(0, 0, -depth / 2);
    return geo;
  };
  const heartGeo = (s = 1) =>
    cachedGeo(`heart${s}`, () => {
      const sh = new THREE.Shape();
      sh.moveTo(0, -0.42 * s);
      sh.bezierCurveTo(-0.62 * s, -0.02 * s, -0.5 * s, 0.48 * s, -0.24 * s, 0.48 * s);
      sh.bezierCurveTo(-0.08 * s, 0.48 * s, 0, 0.36 * s, 0, 0.26 * s);
      sh.bezierCurveTo(0, 0.36 * s, 0.08 * s, 0.48 * s, 0.24 * s, 0.48 * s);
      sh.bezierCurveTo(0.5 * s, 0.48 * s, 0.62 * s, -0.02 * s, 0, -0.42 * s);
      return extrudeShape(sh, 0.16 * s);
    });
  const moonGeo = (r = 0.07) =>
    cachedGeo(`moon${r}`, () => {
      const sh = new THREE.Shape();
      const a0 = Math.PI * 0.32;
      const a1 = Math.PI * 1.68;
      sh.absarc(0, 0, r, a0, a1, false);
      sh.quadraticCurveTo(r * 0.2, 0, Math.cos(a0) * r, Math.sin(a0) * r);
      return extrudeShape(sh, r * 0.36);
    });
  const sparkleGeo = (r = 0.05) =>
    cachedGeo(`spark${r}`, () => {
      const sh = new THREE.Shape();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? r : r * 0.2;
        const a = (i / 8) * Math.PI * 2 + Math.PI / 2;
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (i === 0) sh.moveTo(x, y);
        else sh.lineTo(x, y);
      }
      sh.closePath();
      return extrudeShape(sh, r * 0.34);
    });
  // Pointed leaf / feather blade along +y, thin in z.
  const leafGeo = (len = 0.2, wid = 0.08) =>
    cachedGeo(`leaf${len},${wid}`, () => {
      const sh = new THREE.Shape();
      sh.moveTo(0, -len / 2);
      sh.quadraticCurveTo(wid / 2, -len * 0.08, 0, len / 2);
      sh.quadraticCurveTo(-wid / 2, -len * 0.08, 0, -len / 2);
      return extrudeShape(sh, 0.018);
    });

  /** Dashed stitching around a horizontal ring (hat brims, hems, cuffs). */
  const addStitchRing = (
    parent: THREE.Group, radius: number, y: number, mat: THREE.Material,
    count = 16, scaleZ = 1, z = 0,
  ) => {
    count = Math.min(count, 8);
    const dash = dBox(0.052, 0.009, 0.009);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      addMesh(parent, dash, mat,
        [Math.cos(a) * radius, y, z + Math.sin(a) * radius * scaleZ], [0, -a, 0])
        .castShadow = false;
    }
  };
  /** Dashed stitching around a front-facing circle (hood face openings). */
  const addStitchCircle = (
    parent: THREE.Group, center: Vec3, radius: number, mat: THREE.Material,
    count = 16, scaleY = 1,
  ) => {
    count = Math.min(count, 10);
    const dash = dBox(0.052, 0.009, 0.009);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      addMesh(parent, dash, mat,
        [center[0] + Math.cos(a) * radius, center[1] + Math.sin(a) * radius * scaleY, center[2]],
        [0, 0, a + Math.PI / 2]).castShadow = false;
    }
  };
  /** Dashed seam between two points in a front-facing plane. */
  const addSeamLine = (
    parent: THREE.Group, from: Vec3, to: Vec3, mat: THREE.Material, count = 6,
  ) => {
    count = Math.min(count, 3);
    const dash = dBox(0.03, 0.009, 0.009);
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      addMesh(parent, dash, mat, [
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        from[2] + (to[2] - from[2]) * t,
      ], [0, 0, angle]).castShadow = false;
    }
  };
  /** Sewn button: disc, rim and two thread holes, facing +z. */
  const addButton = (
    parent: THREE.Group, pos: Vec3, mat: THREE.Material, r = 0.024,
  ) => {
    const disc = dCyl(r, r, 0.014, 16);
    addMesh(parent, disc, mat, pos, [Math.PI / 2, 0, 0]);
    addMesh(parent, dSph(r * 0.34), stitchDarkMat,
      [pos[0], pos[1], pos[2] + 0.008], [0, 0, 0], [1, 1, 0.5]);
  };
  /** Ribbon bow with folded wings, hanging tails and a jewel knot. */
  const addBow = (
    parent: THREE.Group, pos: Vec3, mat: THREE.Material,
    accent: THREE.Material = goldMat, s = 1, rotY = 0,
  ) => {
    const bow = new THREE.Group();
    bow.position.set(pos[0], pos[1], pos[2]);
    bow.rotation.y = rotY;
    bow.scale.setScalar(s);
    parent.add(bow);
    [-1, 1].forEach((side) => {
      addMesh(bow, dSph(0.055), mat, [side * 0.058, 0.012, 0],
        [0, side * 0.25, -side * 0.32], [1.55, 0.82, 0.42]);
      addMesh(bow, dBox(0.045, 0.085, 0.014), mat, [side * 0.04, -0.062, -0.008],
        [0, 0, side * 0.38]);
    });
    addMesh(bow, dSph(0.028), mat, [0, 0, 0.012], [0, 0, 0], [1, 1.15, 0.8]);
    addMesh(bow, dOcta(0.02), accent, [0, 0, 0.038], [0, 0, 0], [1, 1.25, 0.6]);
    return bow;
  };
  /** Gold bell with slit, clapper dot and hanging loop. */
  const addBell = (parent: THREE.Group, pos: Vec3, s = 1) => {
    addMesh(parent, dSph(0.034), goldMat, pos, [0, 0, 0], [s, s * 0.92, s]);
    addMesh(parent, dBox(0.04, 0.008, 0.012), stitchDarkMat,
      [pos[0], pos[1] - 0.02 * s, pos[2] + 0.026 * s], [0.3, 0, 0], [s, s, s]);
    addMesh(parent, dTorus(0.014, 0.0045), goldMat,
      [pos[0], pos[1] + 0.036 * s, pos[2]]);
  };
  const addGem = (
    parent: THREE.Group, pos: Vec3, mat: THREE.Material, s = 1, rot: Vec3 = [0, 0, 0],
  ) => addMesh(parent, dOcta(0.032), mat, pos, rot, [s, s * 1.3, s * 0.62]);
  /** Vertical zipper facing +z: tape, alternating teeth, pull tab. */
  const addZipper = (
    parent: THREE.Group, pos: Vec3, length: number,
    tapeMat: THREE.Material, rotZ = 0,
  ) => {
    const zip = new THREE.Group();
    zip.position.set(pos[0], pos[1], pos[2]);
    zip.rotation.z = rotZ;
    parent.add(zip);
    addMesh(zip, dBox(0.042, length, 0.012), tapeMat, [0, 0, 0]);
    const teeth = Math.min(5, Math.max(4, Math.round(length / 0.04)));
    for (let i = 0; i < teeth; i++) {
      const ty = -length / 2 + ((i + 0.5) / teeth) * length;
      addMesh(zip, dBox(0.016, 0.014, 0.014), silverMat,
        [(i % 2 === 0 ? -1 : 1) * 0.008, ty, 0.01]);
    }
    addMesh(zip, dBox(0.03, 0.04, 0.018), goldMat, [0, -length / 2 + 0.01, 0.016]);
    addMesh(zip, dTorus(0.02, 0.006), goldMat, [0, -length / 2 - 0.028, 0.02], [0.2, 0, 0]);
    return zip;
  };
  /** Rectangular buckle frame with centre pin, facing +z. */
  const addBuckle = (
    parent: THREE.Group, pos: Vec3, mat: THREE.Material = goldMat, s = 1,
  ) => {
    const frame = cachedGeo('buckleFrame', () => {
      const sh = new THREE.Shape();
      sh.moveTo(-0.045, -0.033);
      sh.lineTo(0.045, -0.033);
      sh.lineTo(0.045, 0.033);
      sh.lineTo(-0.045, 0.033);
      sh.closePath();
      const hole = new THREE.Path();
      hole.moveTo(-0.032, -0.02);
      hole.lineTo(0.032, -0.02);
      hole.lineTo(0.032, 0.02);
      hole.lineTo(-0.032, 0.02);
      hole.closePath();
      sh.holes.push(hole);
      return extrudeShape(sh, 0.014);
    });
    addMesh(parent, frame, mat, pos, [0, 0, 0], [s, s, s]);
    addMesh(parent, dBox(0.038, 0.009, 0.009), mat,
      [pos[0] + 0.016 * s, pos[1], pos[2] + 0.004], [0, 0, -0.15], [s, s, s]);
  };
  /** Scalloped lace hem around a horizontal ring. */
  const addScallopHem = (
    parent: THREE.Group, radius: number, y: number, mat: THREE.Material,
    count = 14, scaleZ = 1, size = 0.032,
  ) => {
    count = Math.min(count, 8);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      addMesh(parent, dSph(size), mat,
        [Math.cos(a) * radius, y, Math.sin(a) * radius * scaleZ],
        [0, -a, 0], [1.25, 0.62, 0.8]);
    }
  };
  /** Hanging fringe / tassels along a straight front edge. */
  const addFringe = (
    parent: THREE.Group, center: Vec3, width: number, mat: THREE.Material,
    count = 7, len = 0.07,
  ) => {
    count = Math.min(count, 5);
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1) - 0.5;
      addMesh(parent, dCap(0.009, len), mat,
        [center[0] + t * width, center[1] - len / 2, center[2]],
        [0, 0, t * 0.35]);
      addMesh(parent, dSph(0.013), goldMat,
        [center[0] + t * width * 1.04, center[1] - len - 0.012, center[2]]);
    }
  };
  /** Sagging chain of alternating torus links between two points. */
  const addChain = (
    parent: THREE.Group, from: Vec3, to: Vec3, sag: number,
    mat: THREE.Material = goldMat, count = 7,
  ) => {
    count = Math.min(count, 4);
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const x = from[0] + (to[0] - from[0]) * t;
      const y = from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * sag;
      const z = from[2] + (to[2] - from[2]) * t;
      addMesh(parent, dTorus(0.018, 0.0055), mat, [x, y, z],
        [i % 2 ? Math.PI / 2 : 0.2, 0.3, 0]);
    }
  };
  /** Flap pocket with stitching and a button, facing +z (rotY for sides). */
  const addPocket = (
    parent: THREE.Group, pos: Vec3, mat: THREE.Material,
    accent: THREE.Material, s = 1, rotY = 0,
  ) => {
    const pocket = new THREE.Group();
    pocket.position.set(pos[0], pos[1], pos[2]);
    pocket.rotation.y = rotY;
    pocket.scale.setScalar(s);
    parent.add(pocket);
    addMesh(pocket, dBox(0.11, 0.1, 0.028), mat, [0, 0, 0]);
    addMesh(pocket, dBox(0.12, 0.038, 0.034), accent, [0, 0.045, 0.004]);
    addSeamLine(pocket, [-0.045, -0.04, 0.018], [0.045, -0.04, 0.018], creamFabric, 4);
    addButton(pocket, [0, 0.045, 0.026], goldMat, 0.016);
    return pocket;
  };
  /** Two pointed shirt-collar leaves at the neckline, facing +z. */
  const addCollarPoints = (
    parent: THREE.Group, pos: Vec3, mat: THREE.Material, s = 1,
  ) => {
    [-1, 1].forEach((side) => {
      addMesh(parent, leafGeo(0.13 * s, 0.075 * s), mat,
        [pos[0] + side * 0.062 * s, pos[1], pos[2]],
        [-0.25, side * 0.3, Math.PI + side * 0.55]);
    });
  };
  /** Criss-cross shoe laces with metal eyelets, lying on the shoe top. */
  const addLaces = (
    parent: THREE.Group, pos: Vec3, mat: THREE.Material, rows = 3,
  ) => {
    for (let i = 0; i < rows; i++) {
      const z = pos[2] + i * 0.038;
      const y = pos[1] - i * 0.008;
      [-1, 1].forEach((dir) => {
        addMesh(parent, dCap(0.009, 0.075), mat, [pos[0], y, z],
          [0, dir * 0.62, Math.PI / 2]);
      });
    }
  };
  /** Layered feather: blade + centre vein. */
  const addFeather = (
    parent: THREE.Group, pos: Vec3, mat: THREE.Material,
    veinMat: THREE.Material, len = 0.24, rot: Vec3 = [0, 0, 0],
  ) => {
    const feather = new THREE.Group();
    feather.position.set(pos[0], pos[1], pos[2]);
    feather.rotation.set(rot[0], rot[1], rot[2]);
    parent.add(feather);
    addMesh(feather, leafGeo(len, len * 0.42), mat, [0, 0, 0]);
    addMesh(feather, dCap(0.006, len * 0.8), veinMat, [0, 0, -0.012]);
    return feather;
  };
  /** Fluffy pom-pom: faceted core with short fibre spikes. */
  const addPom = (
    parent: THREE.Group, pos: Vec3, mat: THREE.Material, r = 0.055,
  ) => {
    addMesh(parent, cachedGeo(`ico${r}`, () => new THREE.IcosahedronGeometry(r, 1)),
      mat, pos);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      addMesh(parent, dCone(0.016, 0.045, 8), mat,
        [pos[0] + Math.cos(a) * r * 0.85, pos[1] + Math.sin(a) * r * 0.6, pos[2]],
        [0, 0, a - Math.PI / 2]);
    }
  };
  /** Embroidered patch: motif disc, stitched border, tiny centre emblem. */
  const addPatch = (
    parent: THREE.Group, pos: Vec3, mat: THREE.Material,
    emblem: 'star' | 'heart' | 'moon' | 'sparkle', emblemMat: THREE.Material,
    s = 1, rotY = 0,
  ) => {
    const patch = new THREE.Group();
    patch.position.set(pos[0], pos[1], pos[2]);
    patch.rotation.y = rotY;
    patch.scale.setScalar(s);
    parent.add(patch);
    const disc = dCyl(0.052, 0.052, 0.014, 20);
    addMesh(patch, disc, mat, [0, 0, 0], [Math.PI / 2, 0, 0]);
    addStitchCircle(patch, [0, 0, 0.01], 0.043, creamFabric, 10);
    const geo = emblem === 'star' ? starGeo(0.032, 0.016)
      : emblem === 'heart' ? heartGeo(0.075)
        : emblem === 'moon' ? moonGeo(0.034)
          : sparkleGeo(0.036);
    addMesh(patch, geo, emblemMat, [0, 0, 0.014]);
    return patch;
  };

  // Full mascot suits live in the outfit slot and render their own hood,
  // so the separate hat slot is suppressed while one is worn.
  const outfitId = cosmetics.outfitId ?? 'none';
  const isFullSuit = [
    'shark-suit', 'caterpillar-suit', 'naidan-suit', 'rainbow-horn-suit',
    'moon-warrior-suit', 'black-cat-suit', 'guava-suit', 'wizard-robe-suit',
    'zombie-suit',
  ].includes(outfitId);

  // 1. HAT (suppressed while a full mascot suit provides its own hood)
  const hatId = isFullSuit ? 'none' : (cosmetics.hatId ?? 'none');
  if (hatId === 'party-cone') {
    const coneGeo = new THREE.ConeGeometry(0.18, 0.35, 22);
    const stripeGeo = new THREE.TorusGeometry(0.11, 0.02, 8, 22);
    stripeGeo.rotateX(Math.PI / 2);
    const brimGeo = new THREE.TorusGeometry(0.18, 0.034, 10, 24);
    brimGeo.rotateX(Math.PI / 2);
    const pomGeo = new THREE.SphereGeometry(0.058, 14, 12);
    geometries.push(coneGeo, stripeGeo, brimGeo, pomGeo);

    const cone = new THREE.Mesh(coneGeo, mainMat);
    cone.position.y = 0.15;
    cone.castShadow = true;
    const stripe = new THREE.Mesh(stripeGeo, goldMat);
    stripe.position.y = 0.16;
    const brim = new THREE.Mesh(brimGeo, trimMat);
    const pom = new THREE.Mesh(pomGeo, goldMat);
    pom.position.y = 0.35;
    hatMount.add(cone, stripe, brim, pom);
    hatMount.rotation.set(0.12, 0, -0.1);
  } else if (hatId === 'crown') {
    const bandGeo = new THREE.CylinderGeometry(0.175, 0.145, 0.115, 20);
    const cushionGeo = new THREE.SphereGeometry(0.135, 16, 12);
    cushionGeo.scale(1, 0.58, 1);
    const spikeGeo = new THREE.ConeGeometry(0.044, 0.115, 8);
    const gemGeo = new THREE.SphereGeometry(0.03, 10, 8);
    const crownOrbGeo = new THREE.SphereGeometry(0.035, 10, 8);
    geometries.push(bandGeo, cushionGeo, spikeGeo, gemGeo, crownOrbGeo);

    const band = new THREE.Mesh(bandGeo, goldMat);
    band.position.y = 0.045;
    band.castShadow = true;
    const cushion = new THREE.Mesh(cushionGeo, mainMat);
    cushion.position.y = 0.085;
    const crownOrb = new THREE.Mesh(crownOrbGeo, goldMat);
    crownOrb.position.y = 0.175;
    hatMount.add(band, cushion, crownOrb);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(spikeGeo, goldMat);
      spike.position.set(Math.cos(a) * 0.148, 0.135, Math.sin(a) * 0.148);
      hatMount.add(spike);
      const gem = new THREE.Mesh(gemGeo, mainMat);
      gem.position.set(Math.cos(a) * 0.165, 0.05, Math.sin(a) * 0.165);
      hatMount.add(gem);
    }
    hatMount.rotation.set(0.08, 0, 0);
  } else if (hatId === 'candy-beret') {
    const capGeo = new THREE.SphereGeometry(0.285, 24, 16);
    capGeo.scale(1.16, 0.45, 1.16);
    const stemGeo = new THREE.CapsuleGeometry(0.022, 0.06, 4, 8);
    const bandGeo = new THREE.TorusGeometry(0.23, 0.025, 10, 24);
    bandGeo.rotateX(Math.PI / 2);
    geometries.push(capGeo, stemGeo, bandGeo);

    const cap = new THREE.Mesh(capGeo, mainMat);
    cap.position.set(0.03, 0.05, -0.02);
    cap.castShadow = true;
    const stem = new THREE.Mesh(stemGeo, trimMat);
    stem.position.set(0.04, 0.18, -0.02);
    const band = new THREE.Mesh(bandGeo, trimMat);
    band.position.y = -0.02;
    hatMount.add(cap, stem, band);
    hatMount.rotation.set(-0.08, 0, -0.18);
  } else if (hatId === 'bunny-ears') {
    const bandGeo = new THREE.TorusGeometry(0.32, 0.028, 10, 28, Math.PI);
    const earGeo = new THREE.CapsuleGeometry(0.058, 0.24, 8, 14);
    const innerGeo = new THREE.CapsuleGeometry(0.032, 0.17, 6, 10);
    geometries.push(bandGeo, earGeo, innerGeo);

    const band = new THREE.Mesh(bandGeo, mainMat);
    band.position.y = -0.22;
    hatMount.add(band);

    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(earGeo, trimMat);
      ear.position.set(side * 0.15, 0.2, 0);
      ear.rotation.z = -side * 0.18;
      ear.castShadow = true;
      const inner = new THREE.Mesh(innerGeo, mainMat);
      inner.position.set(side * 0.15, 0.19, 0.035);
      inner.rotation.z = -side * 0.18;
      hatMount.add(ear, inner);
    });
    hatMount.rotation.set(0.05, 0, 0);
  } else if (hatId === 'frog-cap') {
    const capGeo = track(new THREE.SphereGeometry(0.33, 22, 16));
    const eyeGeo = track(new THREE.SphereGeometry(0.085, 16, 12));
    const pupilGeo = track(new THREE.SphereGeometry(0.036, 12, 10));
    const blushGeo = track(new THREE.SphereGeometry(0.05, 12, 10));
    addMesh(hatMount, capGeo, mintMat, [0, 0, -0.01], [0, 0, 0], [1.05, 0.62, 1.02]);
    [-1, 1].forEach((side) => {
      addMesh(hatMount, eyeGeo, trimMat, [side * 0.15, 0.19, 0.16]);
      addMesh(hatMount, pupilGeo, darkLensMat, [side * 0.15, 0.2, 0.235]);
      addMesh(
        hatMount, blushGeo, pinkMat,
        [side * 0.27, 0.02, 0.17], [0, side * 0.5, 0], [1, 0.55, 0.35],
      );
    });
    hatMount.rotation.set(0.04, 0, 0);
  } else if (hatId === 'cat-ear-headband') {
    const bandGeo = track(new THREE.TorusGeometry(0.32, 0.028, 10, 28, Math.PI));
    const earGeo = track(new THREE.ConeGeometry(0.11, 0.24, 14));
    const innerGeo = track(new THREE.ConeGeometry(0.06, 0.14, 12));
    addMesh(hatMount, bandGeo, mainMat, [0, -0.22, 0]);
    [-1, 1].forEach((side) => {
      addMesh(
        hatMount, earGeo, mainMat,
        [side * 0.19, 0.13, 0], [0, 0, -side * 0.22], [1, 1, 0.55],
      );
      addMesh(
        hatMount, innerGeo, pinkMat,
        [side * 0.19, 0.11, 0.045], [0, 0, -side * 0.22], [1, 1, 0.4],
      );
    });
    addMesh(hatMount, starGeo(0.045, 0.02), goldMat, [0, 0.1, 0.05]);
    hatMount.rotation.set(0.05, 0, 0);
  } else if (hatId === 'mushroom-cap') {
    const capGeo = track(new THREE.SphereGeometry(0.36, 24, 16));
    const spotGeo = track(new THREE.SphereGeometry(0.055, 12, 10));
    addMesh(hatMount, capGeo, redMat, [0, 0.03, 0], [0, 0, 0], [1.08, 0.58, 1.08]);
    addMesh(hatMount, flatTorusGeo(0.34, 0.035), trimMat, [0, -0.06, 0]);
    addMesh(hatMount, spotGeo, trimMat, [0, 0.215, 0.16], [0.5, 0, 0], [1, 0.35, 1]);
    addMesh(hatMount, spotGeo, trimMat, [-0.18, 0.19, 0.14], [0.4, 0, 0.5], [1, 0.35, 1]);
    addMesh(hatMount, spotGeo, trimMat, [0.19, 0.185, -0.05], [0, 0, -0.55], [1, 0.35, 1]);
    addMesh(hatMount, spotGeo, trimMat, [-0.08, 0.2, -0.2], [-0.5, 0, 0.25], [0.8, 0.3, 0.8]);
    hatMount.rotation.set(0.03, 0, 0.04);
  } else if (hatId === 'wizard-hat') {
    // Registered (locked) in the catalog before; model it so it shows if unlocked.
    const brimGeo = track(new THREE.CylinderGeometry(0.34, 0.36, 0.035, 24));
    const coneGeo = track(new THREE.ConeGeometry(0.21, 0.48, 20));
    addMesh(hatMount, brimGeo, purpleMat, [0, -0.02, 0]);
    addMesh(hatMount, coneGeo, purpleMat, [0.03, 0.22, 0], [0, 0, 0.12]);
    addMesh(hatMount, flatTorusGeo(0.205, 0.025), goldMat, [0, 0.02, 0]);
    addMesh(hatMount, starGeo(0.07, 0.025), goldMat, [0, 0.16, 0.19]);
    addMesh(hatMount, starGeo(0.04, 0.02), trimMat, [-0.13, 0.3, 0.12], [0, -0.5, 0.3]);
    hatMount.rotation.set(0.05, 0, 0);
  } else if (hatId === 'beyblade-hood') {
    // Blue serrated spinning-top ring worn around the head.
    const bladeBlue = makeGlossy('#2563EB');
    const bladeDark = makeGlossy('#1E3A8A');
    const bladeSilver = makeMat('#CBD5E1', 0.25, 0.7);
    const ringGeo = track(new THREE.TorusGeometry(0.475, 0.09, 14, 40));
    addMesh(hatMount, ringGeo, bladeBlue, [0, -0.42, 0.02], [0, 0, 0], [1, 1.05, 0.75]);
    addMesh(hatMount, track(new THREE.TorusGeometry(0.475, 0.035, 10, 40)), bladeSilver,
      [0, -0.42, 0.09], [0, 0, 0], [1, 1.05, 1]);
    const toothGeo = track(new THREE.ConeGeometry(0.075, 0.2, 4));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const mat = i % 3 === 0 ? goldMat : i % 3 === 1 ? bladeDark : bladeSilver;
      addMesh(hatMount, toothGeo, mat,
        [Math.cos(a) * 0.575, -0.42 + Math.sin(a) * 0.6, 0.0],
        [0, 0, a - Math.PI / 2 + 0.35], [1, 1, 0.55]);
    }
    const capGeo = track(new THREE.SphereGeometry(0.46, 26, 20));
    addMesh(hatMount, capGeo, bladeDark, [0, -0.38, -0.12], [0.06, 0, 0], [1.05, 1.02, 0.98]);
    addMesh(hatMount, starGeo(0.07, 0.025), goldMat, [0, -0.02, 0.3], [0.3, 0, 0]);
    hatMount.rotation.set(0, 0, 0);
  } else if (hatId === 'dumpling-hood') {
    // Golden dumpling / flaky-pastry hood with a wavy scalloped rim.
    const crustMat = makeGlossy('#E8A33D');
    const crustLight = makeGlossy('#F6C453');
    const crustDark = makeMat('#B97A1E', 0.45);
    const shellGeo = track(new THREE.SphereGeometry(0.48, 28, 20));
    addMesh(hatMount, shellGeo, crustMat, [0, -0.4, -0.1], [0.08, 0, 0], [1.1, 1.05, 1.0]);
    addMesh(hatMount, shellGeo, crustLight, [0, -0.36, -0.04], [0.08, 0, 0], [1.02, 0.97, 0.93]);
    const scallopGeo = track(new THREE.SphereGeometry(0.085, 14, 12));
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      addMesh(hatMount, scallopGeo, i % 2 ? crustLight : crustMat,
        [Math.cos(a) * 0.42, -0.42 + Math.sin(a) * 0.43, 0.22],
        [0, 0, a], [1.15, 0.8, 0.55]);
    }
    // Pinched pleats along the top seam.
    const pleatGeo = track(new THREE.SphereGeometry(0.07, 12, 10));
    for (let i = 0; i < 7; i++) {
      const t = i / 6 - 0.5;
      addMesh(hatMount, pleatGeo, crustDark,
        [t * 0.55, 0.06 - Math.abs(t) * 0.12, -0.02], [0, 0, t * 1.2], [0.8, 1.15, 0.8]);
    }
    hatMount.rotation.set(0, 0, 0);
  } else if (hatId === 'oyster-baby-hood') {
    // Oyster baby hood: open shell framing the face, pearl, blush cheeks.
    // Head centre is ~y=-0.42 in hat-mount space; face front is +z.
    const shellOuter = makeGlossy('#E8D8C8');
    const shellInner = makeGlossy('#FFD9E8');
    const shellRidge = makeMat('#C9AE94', 0.45);
    const pearlMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#FFF6FB'),
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1,
      iridescence: 0.7,
    });
    materials.push(pearlMat);
    const shellGeo = track(new THREE.SphereGeometry(0.47, 28, 20));
    // Lower/back shell cupping the head, face poking out the front.
    addMesh(hatMount, shellGeo, shellOuter, [0, -0.44, -0.11], [0.15, 0, 0], [1.11, 1.03, 0.97]);
    addMesh(hatMount, shellGeo, shellInner, [0, -0.44, -0.06], [0.15, 0, 0], [1.03, 0.95, 0.91]);
    // Upper shell lid propped open above the forehead.
    addMesh(hatMount, shellGeo, shellOuter, [0, 0.04, -0.16], [-0.62, 0, 0], [1.06, 0.42, 0.98]);
    addMesh(hatMount, shellGeo, shellInner, [0, 0.0, -0.12], [-0.62, 0, 0], [0.98, 0.36, 0.9]);
    // Concentric ridges on the lid.
    [0.3, 0.38, 0.45].forEach((r, i) => {
      addMesh(
        hatMount, track(new THREE.TorusGeometry(r, 0.016, 8, 28, Math.PI)),
        shellRidge, [0, 0.1 - i * 0.015, -0.16], [-0.62, 0, 0], [1.06, 0.9, 1],
      );
    });
    // Scalloped rim bumps around the face opening.
    const scallopGeo = track(new THREE.SphereGeometry(0.062, 12, 10));
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI * 1.5 - Math.PI * 0.25;
      addMesh(
        hatMount, scallopGeo, shellInner,
        [Math.cos(a) * 0.42, -0.42 + Math.sin(a) * 0.4, 0.16],
        [0, 0, 0], [1, 1, 0.6],
      );
    }
    // Pearl resting at the chin of the shell + tiny pearl hairpin.
    const pearlGeo = track(new THREE.SphereGeometry(0.095, 20, 16));
    addMesh(hatMount, pearlGeo, pearlMat, [0, -0.8, 0.26]);
    addMesh(hatMount, pearlGeo, pearlMat, [0.3, -0.12, 0.3], [0, 0, 0], [0.45, 0.45, 0.45]);
    // Baby blush cheeks on the face.
    const blushGeo = track(new THREE.SphereGeometry(0.07, 14, 12));
    [-1, 1].forEach((side) => {
      addMesh(
        hatMount, blushGeo, pinkMat,
        [side * 0.25, -0.58, 0.35], [0, side * 0.45, 0], [1, 0.7, 0.35],
      );
    });
    hatMount.rotation.set(0, 0, 0);
  } else {
    hatMount.rotation.set(0, 0, 0);
  }

  // 2. OUTFIT / TOP
  if (outfitId === 'neck-scarf') {
    const ringGeo = new THREE.TorusGeometry(0.155, 0.038, 12, 26);
    ringGeo.rotateX(Math.PI / 2);
    const tailGeo = new THREE.CapsuleGeometry(0.034, 0.145, 6, 12);
    geometries.push(ringGeo, tailGeo);

    const ring = new THREE.Mesh(ringGeo, mainMat);
    ring.position.set(0, 0.01, 0.01);
    ring.castShadow = true;
    const tail = new THREE.Mesh(tailGeo, mainMat);
    tail.position.set(0.11, -0.07, 0.12);
    tail.rotation.set(0.28, 0, -0.25);
    neckMount.add(ring, tail);
  } else if (outfitId === 'vest-jacket') {
    const vestPoints: THREE.Vector2[] = [
      new THREE.Vector2(0.272, -0.03),
      new THREE.Vector2(0.322, 0.02),
      new THREE.Vector2(0.328, 0.09),
      new THREE.Vector2(0.322, 0.2),
      new THREE.Vector2(0.292, 0.31),
      new THREE.Vector2(0.247, 0.395),
      new THREE.Vector2(0.205, 0.45),
      new THREE.Vector2(0.162, 0.475),
    ];
    const vestGeo = new THREE.LatheGeometry(vestPoints, 28);
    vestGeo.scale(1.02, 1.0, 0.95);
    const buttonGeo = new THREE.SphereGeometry(0.026, 10, 8);
    const collarGeo = new THREE.TorusGeometry(0.165, 0.024, 10, 24);
    collarGeo.rotateX(Math.PI / 2);
    geometries.push(vestGeo, buttonGeo, collarGeo);

    const vest = new THREE.Mesh(vestGeo, mainMat);
    vest.castShadow = true;
    torsoMount.add(vest);
    const collar = new THREE.Mesh(collarGeo, trimMat);
    collar.position.set(0, 0.455, 0);
    torsoMount.add(collar);

    [0.14, 0.24, 0.33].forEach((by) => {
      const btn = new THREE.Mesh(buttonGeo, goldMat);
      btn.position.set(0, by, 0.315);
      torsoMount.add(btn);
    });
  } else if (outfitId === 'bow-tie') {
    const wingGeo = new THREE.ConeGeometry(0.056, 0.092, 10);
    const knotGeo = new THREE.SphereGeometry(0.032, 12, 10);
    const beltGeo = new THREE.TorusGeometry(0.275, 0.024, 10, 26);
    beltGeo.rotateX(Math.PI / 2);
    geometries.push(wingGeo, knotGeo, beltGeo);

    const leftWing = new THREE.Mesh(wingGeo, mainMat);
    leftWing.rotation.z = -Math.PI / 2;
    leftWing.position.set(-0.05, -0.02, 0.16);
    const rightWing = new THREE.Mesh(wingGeo, mainMat);
    rightWing.rotation.z = Math.PI / 2;
    rightWing.position.set(0.05, -0.02, 0.16);
    const knot = new THREE.Mesh(knotGeo, goldMat);
    knot.position.set(0, -0.02, 0.17);
    neckMount.add(leftWing, rightWing, knot);

    const belt = new THREE.Mesh(beltGeo, mainMat);
    belt.position.set(0, 0.06, 0);
    torsoMount.add(belt);
  } else if (outfitId === 'star-cape') {
    const claspGeo = new THREE.TorusGeometry(0.16, 0.026, 10, 24);
    claspGeo.rotateX(Math.PI / 2);
    const capeGeo = new THREE.CylinderGeometry(
      0.16,
      0.34,
      0.48,
      16,
      1,
      true,
      Math.PI * 0.68,
      Math.PI * 0.64,
    );
    capeGeo.scale(1, 1, 0.72);
    const doubleMat = mainMat.clone();
    doubleMat.side = THREE.DoubleSide;
    materials.push(doubleMat);
    geometries.push(claspGeo, capeGeo);

    const clasp = new THREE.Mesh(claspGeo, goldMat);
    clasp.position.set(0, 0.01, 0);
    neckMount.add(clasp);

    const cape = new THREE.Mesh(capeGeo, doubleMat);
    cape.position.set(0, -0.04, 0.04);
    cape.rotation.x = 0.22;
    cape.castShadow = true;
    backMount.add(cape);
  } else if (outfitId === 'sailor-collar') {
    addMesh(torsoMount, torsoShellGeo(), trimMat);
    addSleeves(trimMat, skyMat);
    addMesh(neckMount, flatTorusGeo(0.19, 0.045), skyMat, [0, 0, 0], [0, 0, 0], [1, 1, 0.9]);
    const flapGeo = track(new THREE.BoxGeometry(0.2, 0.16, 0.03));
    addMesh(torsoMount, flapGeo, skyMat, [0, 0.33, 0.255], [-0.15, 0, 0]);
    const bowGeo = track(new THREE.ConeGeometry(0.05, 0.085, 10));
    const knotGeo = track(new THREE.SphereGeometry(0.03, 12, 10));
    [-1, 1].forEach((side) => {
      addMesh(neckMount, bowGeo, pinkMat, [side * 0.05, -0.04, 0.17], [0, 0, side * Math.PI / 2]);
    });
    addMesh(neckMount, knotGeo, redMat, [0, -0.04, 0.18]);
  } else if (outfitId === 'candy-hoodie') {
    addMesh(torsoMount, torsoShellGeo(), mainMat);
    addSleeves(mainMat, trimMat);
    const hoodGeo = track(new THREE.SphereGeometry(0.19, 18, 14));
    addMesh(neckMount, hoodGeo, secondaryMat, [0, 0.02, -0.17], [0, 0, 0], [1.15, 0.85, 0.7]);
    const pocketGeo = track(new THREE.BoxGeometry(0.24, 0.13, 0.045));
    addMesh(torsoMount, pocketGeo, trimMat, [0, 0.13, 0.27], [-0.08, 0, 0]);
    const stringGeo = track(new THREE.CapsuleGeometry(0.014, 0.11, 4, 8));
    const tipGeo = track(new THREE.SphereGeometry(0.022, 10, 8));
    [-1, 1].forEach((side) => {
      addMesh(neckMount, stringGeo, trimMat, [side * 0.055, -0.09, 0.165], [0.15, 0, side * 0.1]);
      addMesh(neckMount, tipGeo, goldMat, [side * 0.065, -0.17, 0.18]);
    });
  } else if (outfitId === 'rainbow-sweater') {
    addMesh(torsoMount, torsoShellGeo(), trimMat);
    addSleeves(pinkMat, trimMat);
    const bands: Array<[number, number, THREE.Material]> = [
      [0.1, 0.336, pinkMat],
      [0.19, 0.33, orangeMat],
      [0.28, 0.306, mintMat],
      [0.36, 0.268, skyMat],
    ];
    bands.forEach(([by, radius, mat]) => {
      addMesh(torsoMount, flatTorusGeo(radius, 0.026), mat, [0, by, 0], [0, 0, 0], [1.02, 1, 0.95]);
    });
    addMesh(torsoMount, flatTorusGeo(0.165, 0.024), mainMat, [0, 0.42, 0]);
  } else if (outfitId === 'shark-suit') {
    // Blue shark onesie after li's reference: plush blue hood with a ring of
    // small white teeth around the face opening, white belly, blue mittens.
    const plushBlue = makeMat('#6FA8D8', 0.85);
    const plushDark = makeMat('#4E84B8', 0.85);
    const shellGeo = track(new THREE.SphereGeometry(0.47, 28, 20));
    addMesh(hatMount, shellGeo, plushBlue, [0, -0.38, -0.1], [0.08, 0, 0], [1.08, 1.05, 1.04]);
    // Soft hood rim framing the face.
    addMesh(hatMount, track(new THREE.TorusGeometry(0.33, 0.07, 14, 32)),
      plushBlue, [0, -0.42, 0.24], [0, 0, 0], [1.04, 1.12, 1]);
    // Small white teeth all around the hood opening, pointing inward.
    const toothGeo = track(new THREE.ConeGeometry(0.03, 0.085, 8));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      addMesh(hatMount, toothGeo, trimMat,
        [Math.cos(a) * 0.33, -0.42 + Math.sin(a) * 0.36, 0.3],
        [0, 0, a + Math.PI / 2], [1, 1, 0.6]);
    }
    // Tiny sleepy eyes on the hood + small dorsal fin.
    const eyeGeo = track(new THREE.SphereGeometry(0.032, 12, 10));
    [-1, 1].forEach((side) => {
      addMesh(hatMount, eyeGeo, darkLensMat, [side * 0.3, -0.14, 0.3], [0, 0, 0], [1, 1, 0.6]);
    });
    addMesh(hatMount, finGeo(0.16, 0.2, 0.05), plushDark, [0, 0.04, -0.14], [-0.2, Math.PI / 2, 0]);
    hatMount.rotation.set(0, 0, 0);
    // Onesie body: blue shell, big white belly panel, front buttons.
    addMesh(torsoMount, torsoShellGeo(), plushBlue);
    const bellyGeo = track(new THREE.SphereGeometry(1, 24, 18));
    addMesh(torsoMount, bellyGeo, trimMat, [0, 0.17, 0.19], [0, 0, 0], [0.2, 0.28, 0.16]);
    const buttonGeo = track(new THREE.SphereGeometry(0.022, 10, 8));
    [0.1, 0.2, 0.3].forEach((by) => {
      addMesh(torsoMount, buttonGeo, plushDark, [0, by, 0.35]);
    });
    // Onesie sleeves/legs + blue flipper mittens + small tail.
    addSleeves(plushBlue, plushDark);
    addSuitLegs(plushBlue);
    addMittens(plushBlue);
    const tailGeo = track(new THREE.CapsuleGeometry(0.07, 0.26, 6, 14));
    addMesh(backMount, tailGeo, plushBlue, [0, -0.16, -0.22], [1.1, 0, 0], [0.8, 1, 1]);
    addMesh(backMount, finGeo(0.18, 0.24, 0.045), plushDark, [0, -0.3, -0.4], [0.6, Math.PI / 2, 0]);
  } else if (outfitId === 'caterpillar-suit') {
    // Full caterpillar suit after li's reference: glossy pink hood, antennae
    // with yellow balls, red cheek discs, yellow hands, white belly.
    const caterMat = makeGlossy('#F725A7');
    const caterDark = makeGlossy('#D8118F');
    const yellowMat = makeGlossy('#FFD21F');
    const cheekMat = makeGlossy('#F43F3F');
    const shellGeo = track(new THREE.SphereGeometry(0.48, 30, 22));
    addMesh(hatMount, shellGeo, caterMat, [0, -0.4, -0.08], [0.06, 0, 0], [1.1, 1.07, 1.04]);
    // Face rim framing the opening.
    addMesh(
      hatMount, track(new THREE.TorusGeometry(0.335, 0.075, 14, 32)),
      caterMat, [0, -0.43, 0.26], [0, 0, 0], [1.04, 1.1, 1],
    );
    // Antennae: pale stems curving out to big yellow balls.
    const stemGeo = track(new THREE.CapsuleGeometry(0.028, 0.2, 6, 12));
    const ballGeo = track(new THREE.SphereGeometry(0.115, 20, 16));
    [-1, 1].forEach((side) => {
      addMesh(
        hatMount, stemGeo, trimMat,
        [side * 0.36, 0.08, 0.02], [0, 0, -side * 0.85],
      );
      addMesh(hatMount, ballGeo, yellowMat, [side * 0.52, 0.18, 0.02]);
    });
    // Red cheek discs.
    const cheekGeo = track(new THREE.SphereGeometry(0.105, 18, 14));
    [-1, 1].forEach((side) => {
      addMesh(
        hatMount, cheekGeo, cheekMat,
        [side * 0.37, -0.6, 0.24], [0, side * 0.5, 0], [1, 1, 0.45],
      );
    });
    hatMount.rotation.set(0, 0, 0);
    // Body: glossy pink shell, white belly, segment rings, tail segments.
    addMesh(torsoMount, torsoShellGeo(), caterMat);
    const bellyGeo = track(new THREE.SphereGeometry(1, 24, 18));
    addMesh(torsoMount, bellyGeo, trimMat, [0, 0.17, 0.195], [0, 0, 0], [0.185, 0.26, 0.15]);
    [0.08, 0.3].forEach((ry, i) => {
      addMesh(
        torsoMount, flatTorusGeo(i === 0 ? 0.315 : 0.272, 0.02), caterDark,
        [0, ry, 0], [0, 0, 0], [1.02, 1, 0.95],
      );
    });
    const segmentGeo = track(new THREE.SphereGeometry(0.17, 20, 16));
    addMesh(backMount, segmentGeo, caterMat, [0, -0.16, -0.14], [0, 0, 0], [1, 0.9, 1]);
    addMesh(backMount, segmentGeo, caterDark, [0, -0.24, -0.34], [0, 0, 0], [0.8, 0.72, 0.8]);
    addSleeves(caterMat, caterDark);
    addSuitLegs(caterMat);
    addMittens(yellowMat);
  } else if (outfitId === 'naidan-suit') {
    // Naidan egg suit: yellow egg hood/body, green eyes + tiny mouth on hood.
    const eggMat = makeGlossy('#FFC93C');
    const eggLight = makeGlossy('#FFD968');
    const eyeGreen = makeGlossy('#5FA83C');
    const shellGeo = track(new THREE.SphereGeometry(0.47, 28, 22));
    addMesh(hatMount, shellGeo, eggMat, [0, -0.36, -0.09], [0.05, 0, 0], [1.03, 1.16, 1.02]);
    addMesh(hatMount, track(new THREE.TorusGeometry(0.32, 0.06, 14, 32)),
      eggLight, [0, -0.44, 0.24], [0, 0, 0], [1.04, 1.12, 1]);
    const eyeGeo = track(new THREE.SphereGeometry(0.075, 18, 14));
    const pupilGeo = track(new THREE.SphereGeometry(0.038, 14, 12));
    [-1, 1].forEach((side) => {
      addMesh(hatMount, eyeGeo, eyeGreen, [side * 0.17, 0.02, 0.3], [0, side * 0.2, 0], [1, 1.15, 0.55]);
      addMesh(hatMount, pupilGeo, darkLensMat, [side * 0.17, 0.02, 0.365], [0, 0, 0], [1, 1.15, 0.5]);
      addMesh(hatMount, pupilGeo, trimMat, [side * 0.15, 0.06, 0.39], [0, 0, 0], [0.45, 0.45, 0.3]);
    });
    addMesh(hatMount, track(new THREE.TorusGeometry(0.055, 0.014, 8, 18, Math.PI)),
      makeMat('#B97A1E', 0.5), [0, -0.12, 0.37], [0, 0, Math.PI]);
    hatMount.rotation.set(0, 0, 0);
    addMesh(torsoMount, torsoShellGeo(), eggMat);
    const bellyGeo = track(new THREE.SphereGeometry(1, 24, 18));
    addMesh(torsoMount, bellyGeo, eggLight, [0, 0.16, 0.19], [0, 0, 0], [0.2, 0.28, 0.16]);
    addSleeves(eggMat, eggLight);
    addSuitLegs(eggMat);
    addMittens(eggMat);
  } else if (outfitId === 'rainbow-horn-suit') {
    // Rainbow-horn girl: big sunset horns, pink bow, white top, gradient skirt.
    const hairMat = makeMat('#F9A8C9', 0.55);
    const hairLight = makeMat('#FDE68A', 0.55);
    const hornMat = makeGlossy('#FB923C');
    const hornPink = makeGlossy('#EC4899');
    const shellGeo = track(new THREE.SphereGeometry(0.44, 26, 20));
    addMesh(hatMount, shellGeo, hairMat, [0, -0.36, -0.09], [0.1, 0, 0], [1.14, 1.05, 1.06]);
    [-1, 1].forEach((side) => {
      addMesh(hatMount, finGeo(0.2, 0.52, 0.07), hornMat,
        [side * 0.3, -0.05, 0.02], [0, side * 0.15, -side * 0.38]);
      addMesh(hatMount, finGeo(0.14, 0.4, 0.06), hornPink,
        [side * 0.33, -0.03, 0.06], [0, side * 0.15, -side * 0.38]);
      // Eye ornaments at horn bases.
      const orbGeo = track(new THREE.SphereGeometry(0.07, 16, 12));
      addMesh(hatMount, orbGeo, trimMat, [side * 0.24, -0.22, 0.3], [0, 0, 0], [1, 1, 0.5]);
      addMesh(hatMount, orbGeo, makeGlossy('#DB2777'), [side * 0.24, -0.22, 0.345], [0, 0, 0], [0.55, 0.55, 0.35]);
      // Long two-tone hair down the sides.
      const hairGeo = track(new THREE.CapsuleGeometry(0.09, 0.5, 6, 14));
      addMesh(hatMount, hairGeo, side < 0 ? hairMat : hairLight,
        [side * 0.38, -0.75, -0.08], [0.08, 0, side * 0.1]);
    });
    hatMount.rotation.set(0, 0, 0);
    addMesh(torsoMount, torsoShellGeo(), trimMat);
    addSleeves(trimMat, pinkMat);
    addSkirtShorts(makeMat('#F9A8D4', 0.5));
    addMittens(trimMat);
    // Big pink chest bow.
    const bowGeo = track(new THREE.ConeGeometry(0.09, 0.17, 12));
    [-1, 1].forEach((side) => {
      addMesh(neckMount, bowGeo, makeGlossy('#F43F5E'),
        [side * 0.09, -0.06, 0.18], [0, 0, side * Math.PI / 2], [1, 1, 0.55]);
    });
    addMesh(neckMount, track(new THREE.SphereGeometry(0.045, 14, 12)),
      makeGlossy('#F43F5E'), [0, -0.06, 0.2]);
    // Gradient skirt: stacked flared cones pink -> purple -> blue.
    const skirtCols = ['#F9A8D4', '#C084FC', '#60A5FA'];
    skirtCols.forEach((col, i) => {
      addMesh(torsoMount, track(new THREE.CylinderGeometry(0.24 + i * 0.05, 0.34 + i * 0.06, 0.13, 24, 1, true)),
        makeMat(col, 0.5), [0, 0.1 - i * 0.09, 0]);
    });
    // Flowing sunset cape.
    const capeGeo = track(new THREE.SphereGeometry(0.42, 24, 18));
    addMesh(backMount, capeGeo, makeMat('#A855F7', 0.55), [0, -0.15, -0.2], [0.35, 0, 0], [1.05, 1.25, 0.4]);
    addMesh(backMount, capeGeo, makeMat('#FB923C', 0.55), [0, -0.32, -0.24], [0.35, 0, 0], [0.95, 0.9, 0.36]);
  } else if (outfitId === 'moon-warrior-suit') {
    // Moon warrior: blonde twin buns + long pigtails, tiara, sailor uniform.
    const hairMat = makeMat('#F7D154', 0.5);
    const navyMat = makeMat('#2B3A8F', 0.5);
    const shellGeo = track(new THREE.SphereGeometry(0.44, 26, 20));
    addMesh(hatMount, shellGeo, hairMat, [0, -0.34, -0.08], [0.12, 0, 0], [1.14, 1.05, 1.06]);
    const bunGeo = track(new THREE.SphereGeometry(0.13, 18, 14));
    const gemGeo = track(new THREE.SphereGeometry(0.05, 14, 12));
    [-1, 1].forEach((side) => {
      addMesh(hatMount, bunGeo, hairMat, [side * 0.3, 0.06, -0.02]);
      addMesh(hatMount, gemGeo, makeGlossy('#E11D48'), [side * 0.3, 0.06, 0.1], [0, 0, 0], [1, 1, 0.6]);
      const tailGeo = track(new THREE.CapsuleGeometry(0.075, 0.85, 6, 14));
      addMesh(hatMount, tailGeo, hairMat, [side * 0.42, -0.85, -0.06], [0.05, 0, side * 0.06]);
    });
    // Gold tiara with red gem on the forehead.
    addMesh(hatMount, track(new THREE.TorusGeometry(0.3, 0.028, 10, 28, Math.PI)),
      goldMat, [0, -0.28, 0.24], [0.25, 0, 0]);
    addMesh(hatMount, gemGeo, makeGlossy('#E11D48'), [0, -0.3, 0.38], [0, 0, 0], [0.9, 1.2, 0.6]);
    hatMount.rotation.set(0, 0, 0);
    addMesh(torsoMount, torsoShellGeo(), trimMat);
    addSleeves(trimMat, makeGlossy('#F43F5E'));
    addSkirtShorts(navyMat);
    addMittens(trimMat);
    addMesh(neckMount, flatTorusGeo(0.19, 0.045), navyMat, [0, 0, 0], [0, 0, 0], [1, 1, 0.9]);
    addMesh(torsoMount, track(new THREE.BoxGeometry(0.22, 0.18, 0.03)), navyMat,
      [0, 0.32, -0.24], [0.2, 0, 0]);
    const bowGeo = track(new THREE.ConeGeometry(0.075, 0.14, 12));
    [-1, 1].forEach((side) => {
      addMesh(neckMount, bowGeo, makeGlossy('#F43F5E'),
        [side * 0.075, -0.07, 0.18], [0, 0, side * Math.PI / 2], [1, 1, 0.55]);
    });
    addMesh(neckMount, track(new THREE.SphereGeometry(0.04, 14, 12)), goldMat, [0, -0.07, 0.2]);
    // Blue pleated skirt + back bow.
    addMesh(torsoMount, track(new THREE.CylinderGeometry(0.23, 0.38, 0.2, 24, 1, true)),
      navyMat, [0, 0.02, 0]);
    [-1, 1].forEach((side) => {
      addMesh(backMount, bowGeo, makeGlossy('#F43F5E'),
        [side * 0.09, -0.18, -0.24], [0, 0, side * Math.PI / 2], [1.2, 1.2, 0.5]);
    });
  } else if (outfitId === 'black-cat-suit') {
    // Black cat girl: cat ears, long black hair, big bow dress, cat tail.
    const blackMat = makeMat('#23232B', 0.55);
    const shellGeo = track(new THREE.SphereGeometry(0.44, 26, 20));
    addMesh(hatMount, shellGeo, blackMat, [0, -0.34, -0.08], [0.12, 0, 0], [1.14, 1.07, 1.06]);
    const earGeo = track(new THREE.ConeGeometry(0.12, 0.26, 14));
    const innerGeo = track(new THREE.ConeGeometry(0.065, 0.15, 12));
    [-1, 1].forEach((side) => {
      addMesh(hatMount, earGeo, blackMat, [side * 0.22, 0.08, -0.02], [0, 0, -side * 0.18], [1, 1, 0.55]);
      addMesh(hatMount, innerGeo, pinkMat, [side * 0.22, 0.06, 0.035], [0, 0, -side * 0.18], [1, 1, 0.4]);
      const hairGeo = track(new THREE.CapsuleGeometry(0.1, 0.65, 6, 14));
      addMesh(hatMount, hairGeo, blackMat, [side * 0.39, -0.85, -0.05], [0.05, 0, side * 0.05]);
    });
    hatMount.rotation.set(0, 0, 0);
    addMesh(torsoMount, torsoShellGeo(), blackMat);
    addMesh(torsoMount, track(new THREE.CylinderGeometry(0.23, 0.4, 0.24, 24, 1, true)),
      blackMat, [0, 0.0, 0]);
    // Oversized black chest bow with red gems.
    const bowGeo = track(new THREE.ConeGeometry(0.11, 0.2, 12));
    [-1, 1].forEach((side) => {
      addMesh(neckMount, bowGeo, blackMat,
        [side * 0.1, -0.08, 0.17], [0, 0, side * Math.PI / 2], [1, 1, 0.5]);
      addMesh(neckMount, track(new THREE.SphereGeometry(0.025, 10, 8)),
        makeGlossy('#E11D48'), [side * 0.06, -0.05, 0.22]);
    });
    addMesh(neckMount, track(new THREE.SphereGeometry(0.05, 14, 12)), blackMat, [0, -0.08, 0.19]);
    // Curved cat tail from segments.
    const segGeo = track(new THREE.SphereGeometry(0.055, 12, 10));
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      addMesh(backMount, segGeo, blackMat,
        [Math.sin(t * 1.6) * 0.14, -0.28 + t * 0.42, -0.26 - Math.cos(t * 1.2) * 0.05]);
    }
    addSleeves(blackMat, pinkMat);
    addSkirtShorts(blackMat);
    addMittens(blackMat);
  } else if (outfitId === 'guava-suit') {
    // Guava suit: green pear-shaped body, stem + leaf, bumpy skin.
    const guavaMat = makeGlossy('#A8D93A');
    const guavaLight = makeGlossy('#C4E86B');
    const shellGeo = track(new THREE.SphereGeometry(0.46, 28, 22));
    addMesh(hatMount, shellGeo, guavaMat, [0, -0.34, -0.09], [0.05, 0, 0], [1.0, 1.12, 1.0]);
    addMesh(hatMount, track(new THREE.TorusGeometry(0.31, 0.055, 14, 32)),
      guavaLight, [0, -0.44, 0.24], [0, 0, 0], [1.04, 1.12, 1]);
    const stemGeo = track(new THREE.CylinderGeometry(0.035, 0.05, 0.16, 10));
    addMesh(hatMount, stemGeo, makeMat('#4E7A1E', 0.6), [0.03, 0.16, -0.05], [0, 0, -0.25]);
    addMesh(hatMount, finGeo(0.14, 0.2, 0.03), greenMat, [0.14, 0.18, -0.05], [0, 0, -0.9]);
    const bumpGeo = track(new THREE.SphereGeometry(0.045, 12, 10));
    [[-0.38, -0.2, 0.12], [0.4, -0.5, 0.05], [-0.3, -0.68, 0.18], [0.28, -0.05, 0.22], [0, -0.78, 0.2]]
      .forEach(([bx, by, bz]) => addMesh(hatMount, bumpGeo, guavaLight, [bx, by, bz]));
    hatMount.rotation.set(0, 0, 0);
    addMesh(torsoMount, torsoShellGeo(), guavaMat);
    const bellyGeo = track(new THREE.SphereGeometry(1, 24, 18));
    addMesh(torsoMount, bellyGeo, guavaLight, [0, 0.15, 0.19], [0, 0, 0], [0.2, 0.27, 0.16]);
    [[-0.26, 0.3, 0.14], [0.27, 0.12, 0.12], [-0.2, 0.05, 0.2]]
      .forEach(([bx, by, bz]) => addMesh(torsoMount, bumpGeo, guavaLight, [bx, by, bz]));
    addSleeves(guavaMat, guavaLight);
    addSuitLegs(guavaMat);
    addMittens(guavaMat);
  } else if (outfitId === 'wizard-robe-suit') {
    // Blue-robed wizard: bent pointed hat, long white beard, robe, staff.
    const robeMat = makeMat('#2563A8', 0.6);
    const robeDark = makeMat('#1B4A7A', 0.6);
    const beardMat = makeMat('#F1F5F9', 0.8);
    // Grey hair shell covering back/sides of the head under the hat.
    addMesh(hatMount, track(new THREE.SphereGeometry(0.46, 26, 20)), beardMat,
      [0, -0.36, -0.1], [0.08, 0, 0], [1.08, 1.02, 1.0]);
    addMesh(hatMount, track(new THREE.CylinderGeometry(0.36, 0.38, 0.04, 26)),
      robeDark, [0, -0.16, -0.02], [0.06, 0, 0]);
    addMesh(hatMount, track(new THREE.ConeGeometry(0.24, 0.55, 22)),
      robeMat, [0, 0.12, -0.04], [0, 0, 0.1]);
    addMesh(hatMount, track(new THREE.ConeGeometry(0.13, 0.34, 18)),
      robeMat, [0.16, 0.42, -0.04], [0, 0, -0.85]);
    addMesh(hatMount, flatTorusGeo(0.235, 0.03), goldMat, [0, -0.13, -0.03]);
    addMesh(hatMount, starGeo(0.06, 0.022), goldMat, [0, 0.05, 0.18], [0.2, 0, 0]);
    // Long white beard framing the chin down to the chest.
    const beardGeo = track(new THREE.ConeGeometry(0.2, 0.62, 18));
    addMesh(hatMount, beardGeo, beardMat, [0, -0.85, 0.16], [0.12, 0, Math.PI], [1, 1, 0.62]);
    const sideBeardGeo = track(new THREE.CapsuleGeometry(0.07, 0.34, 6, 12));
    [-1, 1].forEach((side) => {
      addMesh(hatMount, sideBeardGeo, beardMat, [side * 0.24, -0.72, 0.12], [0.1, 0, side * 0.12]);
    });
    hatMount.rotation.set(0, 0, 0);
    addMesh(torsoMount, torsoShellGeo(), robeMat);
    addSleeves(robeMat, goldMat);
    addSuitLegs(robeDark);
    addMesh(torsoMount, track(new THREE.CylinderGeometry(0.24, 0.4, 0.26, 24, 1, true)),
      robeDark, [0, -0.02, 0]);
    addMesh(torsoMount, flatTorusGeo(0.29, 0.028), cocoaMat, [0, 0.12, 0], [0, 0, 0], [1.02, 1, 0.95]);
    addMesh(torsoMount, starGeo(0.05, 0.02), goldMat, [-0.14, 0.3, 0.26], [0, -0.3, 0.2]);
    addMesh(torsoMount, starGeo(0.04, 0.018), trimMat, [0.16, 0.22, 0.25], [0, 0.3, -0.2]);
    // Staff with glowing orb in the right hand.
    const staffGeo = track(new THREE.CylinderGeometry(0.028, 0.034, 1.05, 12));
    addMesh(rightHandMount, staffGeo, cocoaMat, [0.02, 0.18, 0.05], [0.12, 0, -0.08]);
    const orbMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#FDE68A'), roughness: 0.1, metalness: 0,
      clearcoat: 1, emissive: new THREE.Color('#F59E0B'), emissiveIntensity: 0.55,
    });
    materials.push(orbMat);
    addMesh(rightHandMount, track(new THREE.SphereGeometry(0.11, 20, 16)), orbMat, [0.06, 0.76, 0.12]);
    addMesh(rightHandMount, track(new THREE.TorusGeometry(0.12, 0.02, 10, 24)), goldMat,
      [0.06, 0.76, 0.12], [0.7, 0.3, 0]);
  } else if (outfitId === 'zombie-suit') {
    // Zombie suit: green skin hood, red shirt, blue pants, stitches.
    const skinMat = makeMat('#7FA85C', 0.65);
    const skinDark = makeMat('#5E8443', 0.65);
    const shellGeo = track(new THREE.SphereGeometry(0.45, 26, 20));
    addMesh(hatMount, shellGeo, skinMat, [0, -0.36, -0.1], [0.08, 0, 0], [1.05, 1.05, 1.0]);
    addMesh(hatMount, track(new THREE.TorusGeometry(0.32, 0.055, 14, 32)),
      skinDark, [0, -0.44, 0.24], [0, 0, 0], [1.04, 1.12, 1]);
    // Sparse dark hair tufts + forehead stitches.
    const tuftGeo = track(new THREE.ConeGeometry(0.05, 0.16, 8));
    [[-0.15, 0.1, 0.1, 0.4], [0.02, 0.14, 0.05, 0.1], [0.18, 0.08, 0.12, -0.4]]
      .forEach(([tx, ty, tz, rz]) => addMesh(hatMount, tuftGeo, makeMat('#2F3A2A', 0.7),
        [tx, ty, tz], [0, 0, rz]));
    const stitchGeo = track(new THREE.BoxGeometry(0.07, 0.016, 0.02));
    for (let i = 0; i < 3; i++) {
      addMesh(hatMount, stitchGeo, makeMat('#334155', 0.6),
        [0.18, -0.18 - i * 0.001, 0.36], [0, 0.35, i * 0.5 - 0.5]);
    }
    hatMount.rotation.set(0, 0, 0);
    addMesh(torsoMount, torsoShellGeo(), makeMat('#C93A3A', 0.6));
    addMesh(torsoMount, flatTorusGeo(0.17, 0.03), makeMat('#A82E2E', 0.6), [0, 0.42, 0]);
    // Torn patch on the shirt.
    addMesh(torsoMount, track(new THREE.BoxGeometry(0.13, 0.11, 0.025)),
      makeMat('#E8D8C8', 0.7), [-0.14, 0.18, 0.27], [-0.1, -0.25, 0.2]);
    // Blue pants over hips/waist.
    const pantsMat = makeMat('#3B4A8F', 0.6);
    const pelvisGeo = track(new THREE.SphereGeometry(0.262, 24, 18));
    addMesh(waistMount, pelvisGeo, pantsMat, [0, -0.02, 0], [0, 0, 0], [1.1, 0.86, 1.0]);
    const legGeo = track(new THREE.CapsuleGeometry(0.112, 0.14, 8, 18));
    [leftHipMount, rightHipMount].forEach((mount) => {
      addMesh(mount, legGeo, pantsMat, [0, -0.1, 0]);
    });
    addSleeves(makeMat('#C93A3A', 0.6), makeMat('#A82E2E', 0.6));
    const shinWrapGeo = track(new THREE.CapsuleGeometry(0.092, 0.14, 8, 18));
    [leftKneeMount, rightKneeMount].forEach((mount) => {
      addMesh(mount, shinWrapGeo, pantsMat, [0, -0.1, 0]);
    });
    addMittens(skinMat);
  } else if (outfitId === 'royal-tunic') {
    // Registered (locked) in the catalog before; model it so it shows if unlocked.
    addMesh(torsoMount, torsoShellGeo(), purpleMat);
    addSleeves(purpleMat, goldMat);
    addMesh(torsoMount, flatTorusGeo(0.165, 0.026), goldMat, [0, 0.42, 0]);
    addMesh(torsoMount, flatTorusGeo(0.285, 0.024), goldMat, [0, 0.08, 0], [0, 0, 0], [1.02, 1, 0.95]);
    const gemGeo = track(new THREE.OctahedronGeometry(0.045, 0));
    addMesh(torsoMount, gemGeo, redMat, [0, 0.3, 0.275], [0, 0, 0], [1, 1.25, 0.6]);
    const padGeo = track(new THREE.SphereGeometry(0.085, 14, 12));
    [-1, 1].forEach((side) => {
      addMesh(torsoMount, padGeo, goldMat, [side * 0.24, 0.38, 0], [0, 0, 0], [1, 0.75, 1]);
    });
  }

  // 3. PANTS
  const pantsId = cosmetics.pantsId ?? 'none';
  if (pantsId && pantsId !== 'none') {
    const pantsMat =
      pantsId === 'royal-trousers'
        ? secondaryMat
        : pantsId === 'bubble-shorts'
          ? pinkMat
          : pantsId === 'mint-cargo'
            ? mintMat
            : pantsId === 'star-pajama'
              ? purpleMat
              : mainMat;
    const pelvisCoverGeo = new THREE.SphereGeometry(0.262, 24, 18);
    pelvisCoverGeo.scale(1.1, 0.86, 1.0);
    const thighShortGeo = new THREE.CapsuleGeometry(0.112, 0.12, 8, 18);
    const cuffGeo = new THREE.TorusGeometry(0.104, 0.018, 8, 18);
    cuffGeo.rotateX(Math.PI / 2);
    geometries.push(pelvisCoverGeo, thighShortGeo, cuffGeo);

    const pelvisCover = new THREE.Mesh(pelvisCoverGeo, pantsMat);
    pelvisCover.position.set(0, -0.02, 0);
    waistMount.add(pelvisCover);

    if (pantsId === 'royal-trousers') {
      const beltGeo = new THREE.TorusGeometry(0.252, 0.022, 8, 24);
      beltGeo.rotateX(Math.PI / 2);
      geometries.push(beltGeo);
      const belt = new THREE.Mesh(beltGeo, goldMat);
      belt.position.set(0, 0.07, 0);
      waistMount.add(belt);
    }

    // Waist extras for the newer styles.
    if (pantsId === 'bubble-shorts') {
      const bowGeo = track(new THREE.ConeGeometry(0.045, 0.08, 10));
      const knotGeo = track(new THREE.SphereGeometry(0.028, 12, 10));
      [-1, 1].forEach((side) => {
        addMesh(
          waistMount, bowGeo, redMat,
          [side * 0.055, 0.05, 0.24], [0, 0, side * Math.PI / 2], [1, 1, 0.6],
        );
      });
      addMesh(waistMount, knotGeo, goldMat, [0, 0.05, 0.25]);
    } else if (pantsId === 'mint-cargo') {
      addMesh(waistMount, flatTorusGeo(0.252, 0.022), trimMat, [0, 0.07, 0]);
      const buckleGeo = track(new THREE.BoxGeometry(0.07, 0.05, 0.03));
      addMesh(waistMount, buckleGeo, goldMat, [0, 0.07, 0.25]);
    } else if (pantsId === 'star-pajama') {
      const waistStarGeo = track(new THREE.OctahedronGeometry(0.032, 0));
      [-0.12, 0, 0.12].forEach((sx) => {
        addMesh(waistMount, waistStarGeo, goldMat, [sx, -0.02, 0.235], [0, 0, 0], [1, 1, 0.45]);
      });
    }

    [leftHipMount, rightHipMount].forEach((mount, sideIdx) => {
      const side = sideIdx === 0 ? -1 : 1;
      const legWrap = new THREE.Mesh(thighShortGeo, pantsMat);
      legWrap.position.y = -0.09;
      mount.add(legWrap);
      const cuff = new THREE.Mesh(
        cuffGeo,
        pantsId === 'royal-trousers' || pantsId === 'star-pajama' ? goldMat : trimMat,
      );
      cuff.position.y = -0.185;
      mount.add(cuff);

      if (pantsId === 'striped-pants') {
        const stripe = new THREE.Mesh(cuffGeo, trimMat);
        stripe.position.y = -0.08;
        mount.add(stripe);
      } else if (pantsId === 'bubble-shorts') {
        const puffGeo = track(new THREE.SphereGeometry(0.125, 16, 12));
        addMesh(mount, puffGeo, pinkMat, [0, -0.07, 0], [0, 0, 0], [1.05, 0.85, 1.05]);
      } else if (pantsId === 'mint-cargo') {
        const pocketGeo = track(new THREE.BoxGeometry(0.055, 0.085, 0.1));
        const flapGeo = track(new THREE.BoxGeometry(0.06, 0.03, 0.105));
        addMesh(mount, pocketGeo, greenMat, [side * 0.105, -0.09, 0.01]);
        addMesh(mount, flapGeo, trimMat, [side * 0.105, -0.04, 0.01]);
      } else if (pantsId === 'star-pajama') {
        const legStarGeo = track(new THREE.OctahedronGeometry(0.03, 0));
        addMesh(mount, legStarGeo, goldMat, [0, -0.07, 0.1], [0, 0, 0], [1, 1, 0.45]);
      }
    });

    // Long trousers continue over the shins (shorts styles stay bare below).
    if (['striped-pants', 'royal-trousers', 'mint-cargo', 'star-pajama'].includes(pantsId)) {
      const shinWrapGeo = track(new THREE.CapsuleGeometry(0.092, 0.14, 8, 18));
      const shinCuffGeo = track(new THREE.TorusGeometry(0.09, 0.018, 8, 18));
      shinCuffGeo.rotateX(Math.PI / 2);
      [leftKneeMount, rightKneeMount].forEach((mount) => {
        addMesh(mount, shinWrapGeo, pantsMat, [0, -0.1, 0]);
        addMesh(mount, shinCuffGeo,
          pantsId === 'royal-trousers' || pantsId === 'star-pajama' ? goldMat : trimMat,
          [0, -0.19, 0]);
      });
    }
  }

  // 4. SHOES
  const shoesId = cosmetics.shoesId ?? 'none';
  if (shoesId && shoesId !== 'none') {
    const shoeMat =
      shoesId === 'star-boots'
        ? goldMat
        : shoesId === 'strawberry-shoes'
          ? pinkMat
          : shoesId === 'rocket-boots'
            ? skyMat
            : shoesId === 'cloud-slippers'
              ? trimMat
              : mainMat;
    const overlayGeo = new THREE.CapsuleGeometry(0.098, 0.12, 8, 18);
    overlayGeo.rotateX(Math.PI / 2);
    overlayGeo.scale(1.08, 0.78, 1.1);
    const soleCoverGeo = new THREE.CapsuleGeometry(0.095, 0.12, 8, 18);
    soleCoverGeo.rotateX(Math.PI / 2);
    soleCoverGeo.scale(1.08, 0.42, 1.12);
    geometries.push(soleCoverGeo);
    const strapGeo = new THREE.TorusGeometry(0.088, 0.018, 8, 18);
    strapGeo.rotateX(Math.PI / 2);
    geometries.push(overlayGeo, strapGeo);

    [leftFootMount, rightFootMount].forEach((mount, sideIdx) => {
      const cover = new THREE.Mesh(overlayGeo, shoeMat);
      cover.position.set(0, 0.012, 0.01);
      mount.add(cover);
      const soleCover = new THREE.Mesh(soleCoverGeo, shoeMat);
      soleCover.position.set(0, -0.028, 0.01);
      mount.add(soleCover);

      const strap = new THREE.Mesh(
        strapGeo,
        shoesId === 'cloud-slippers'
          ? pinkMat
          : shoesId === 'strawberry-shoes'
            ? greenMat
            : shoesId === 'rocket-boots'
              ? orangeMat
              : trimMat,
      );
      strap.position.set(0, 0.07, -0.032);
      mount.add(strap);

      if (shoesId === 'wing-shoes') {
        const wingGeo = new THREE.ConeGeometry(0.04, 0.12, 8);
        geometries.push(wingGeo);
        const wing = new THREE.Mesh(wingGeo, trimMat);
        wing.position.set(sideIdx === 0 ? -0.1 : 0.1, 0.04, -0.04);
        wing.rotation.set(-0.5, 0, sideIdx === 0 ? 0.5 : -0.5);
        mount.add(wing);
      } else if (shoesId === 'strawberry-shoes') {
        const leafGeo = track(new THREE.ConeGeometry(0.045, 0.07, 10));
        addMesh(mount, leafGeo, greenMat, [0, 0.085, 0.07], [1.1, 0, 0]);
        const dotGeo = track(new THREE.SphereGeometry(0.014, 8, 8));
        addMesh(mount, dotGeo, trimMat, [-0.05, 0.045, 0.09]);
        addMesh(mount, dotGeo, trimMat, [0.05, 0.045, 0.09]);
        addMesh(mount, dotGeo, trimMat, [0, 0.06, 0.13]);
      } else if (shoesId === 'rocket-boots') {
        const side = sideIdx === 0 ? -1 : 1;
        const flameGeo = track(new THREE.ConeGeometry(0.045, 0.13, 12));
        addMesh(mount, flameGeo, orangeMat, [0, 0, -0.16], [-Math.PI / 2, 0, 0]);
        const finGeo = track(new THREE.BoxGeometry(0.02, 0.07, 0.09));
        addMesh(mount, finGeo, redMat, [side * 0.095, 0.02, -0.06], [0, 0, side * 0.3]);
      } else if (shoesId === 'cloud-slippers') {
        const puffGeo = track(new THREE.SphereGeometry(0.055, 14, 12));
        addMesh(mount, puffGeo, trimMat, [-0.05, 0.055, 0.03], [0, 0, 0], [1, 0.75, 1]);
        addMesh(mount, puffGeo, trimMat, [0.05, 0.055, 0.03], [0, 0, 0], [1, 0.75, 1]);
        addMesh(mount, puffGeo, trimMat, [0, 0.07, 0.09], [0, 0, 0], [1, 0.75, 1]);
      }
    });
  }

  // 5. FACE ACCESSORY
  const accessoryId = cosmetics.accessoryId ?? 'none';
  if (accessoryId === 'star-shades') {
    const lensGeo = new THREE.BoxGeometry(0.145, 0.088, 0.035);
    const bridgeGeo = new THREE.BoxGeometry(0.06, 0.022, 0.028);
    geometries.push(lensGeo, bridgeGeo);

    const leftLens = new THREE.Mesh(lensGeo, darkLensMat);
    leftLens.position.set(-0.105, 0.01, 0.015);
    leftLens.rotation.y = -0.18;
    const rightLens = new THREE.Mesh(lensGeo, darkLensMat);
    rightLens.position.set(0.105, 0.01, 0.015);
    rightLens.rotation.y = 0.18;
    const bridge = new THREE.Mesh(bridgeGeo, goldMat);
    bridge.position.set(0, 0.025, 0.025);
    faceMount.add(leftLens, rightLens, bridge);
  } else if (accessoryId === 'round-glasses') {
    const rimGeo = new THREE.TorusGeometry(0.072, 0.013, 10, 22);
    const bridgeGeo = new THREE.BoxGeometry(0.05, 0.014, 0.018);
    geometries.push(rimGeo, bridgeGeo);

    const leftRim = new THREE.Mesh(rimGeo, mainMat);
    leftRim.position.set(-0.1, 0.01, 0.015);
    leftRim.rotation.y = -0.16;
    const rightRim = new THREE.Mesh(rimGeo, mainMat);
    rightRim.position.set(0.1, 0.01, 0.015);
    rightRim.rotation.y = 0.16;
    const bridge = new THREE.Mesh(bridgeGeo, mainMat);
    bridge.position.set(0, 0.015, 0.02);
    faceMount.add(leftRim, rightRim, bridge);
  } else if (accessoryId === 'visor-goggles') {
    const visorGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.11, 20, 1, true, -0.55, 1.1);
    const frameGeo = new THREE.TorusGeometry(0.325, 0.014, 8, 20, 1.15);
    frameGeo.rotateX(Math.PI / 2);
    const earPodGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.04, 12);
    earPodGeo.rotateZ(Math.PI / 2);
    geometries.push(visorGeo, frameGeo, earPodGeo);

    const visor = new THREE.Mesh(visorGeo, cyanGlassMat);
    visor.position.set(0, 0.01, -0.26);
    faceMount.add(visor);
    const rim = new THREE.Mesh(frameGeo, mainMat);
    rim.position.set(0, 0.065, -0.26);
    rim.rotation.z = Math.PI / 2 - 0.57;
    const rimBottom = new THREE.Mesh(frameGeo, goldMat);
    rimBottom.position.set(0, -0.045, -0.26);
    rimBottom.rotation.z = Math.PI / 2 - 0.57;
    [-0.175, 0.175].forEach((ex) => {
      const pod = new THREE.Mesh(earPodGeo, goldMat);
      pod.position.set(ex, 0.01, -0.09);
      faceMount.add(pod);
    });
    faceMount.add(rim, rimBottom);
  } else if (accessoryId === 'heart-shades') {
    const lobeGeo = track(new THREE.SphereGeometry(0.047, 14, 12));
    const pointGeo = track(new THREE.ConeGeometry(0.058, 0.1, 14));
    const bridgeGeo = track(new THREE.BoxGeometry(0.05, 0.018, 0.02));
    [-1, 1].forEach((side) => {
      const cx = side * 0.108;
      // Pink frame slightly larger, behind the dark lens.
      [-1, 1].forEach((lobe) => {
        addMesh(faceMount, lobeGeo, pinkMat, [cx + lobe * 0.036, 0.025, 0.012], [0, 0, 0], [1.18, 1.18, 0.45]);
        addMesh(faceMount, lobeGeo, darkLensMat, [cx + lobe * 0.036, 0.025, 0.03], [0, 0, 0], [1, 1, 0.45]);
      });
      addMesh(faceMount, pointGeo, pinkMat, [cx, -0.04, 0.012], [0, 0, Math.PI], [1.18, 1.1, 0.4]);
      addMesh(faceMount, pointGeo, darkLensMat, [cx, -0.04, 0.03], [0, 0, Math.PI], [1, 1, 0.4]);
    });
    addMesh(faceMount, bridgeGeo, pinkMat, [0, 0.03, 0.025]);
  } else if (accessoryId === 'star-glasses') {
    const frameGeo = starGeo(0.085, 0.028);
    const lensGeo = track(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 16));
    lensGeo.rotateX(Math.PI / 2);
    const bridgeGeo = track(new THREE.BoxGeometry(0.05, 0.016, 0.02));
    [-1, 1].forEach((side) => {
      addMesh(faceMount, frameGeo, goldMat, [side * 0.105, 0.01, 0.02], [0, side * 0.12, 0.15]);
      addMesh(faceMount, lensGeo, darkLensMat, [side * 0.105, 0.01, 0.045]);
    });
    addMesh(faceMount, bridgeGeo, goldMat, [0, 0.025, 0.03]);
  } else if (accessoryId === 'cat-eye-glasses') {
    const rimGeo = track(new THREE.TorusGeometry(0.068, 0.014, 10, 22));
    const lensGeo = track(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 18));
    lensGeo.rotateX(Math.PI / 2);
    const wingGeo = track(new THREE.ConeGeometry(0.028, 0.07, 10));
    const bridgeGeo = track(new THREE.BoxGeometry(0.05, 0.014, 0.018));
    [-1, 1].forEach((side) => {
      addMesh(
        faceMount, lensGeo, cyanGlassMat,
        [side * 0.105, 0.01, 0.008], [0, 0, side * 0.28], [1.25, 0.8, 1],
      );
      addMesh(
        faceMount, rimGeo, pinkMat,
        [side * 0.105, 0.01, 0.02], [0, 0, side * 0.28], [1.3, 0.85, 1],
      );
      addMesh(
        faceMount, wingGeo, pinkMat,
        [side * 0.195, 0.055, 0.015], [0, 0, -side * 1.1], [1, 1, 0.5],
      );
    });
    addMesh(faceMount, bridgeGeo, pinkMat, [0, 0.02, 0.02]);
  }

  // 6. BACK ACCESSORY (suppressed for full suits, which grow their own tail)
  const backId = isFullSuit ? 'none' : (cosmetics.backId ?? 'none');
  if (backId === 'mini-backpack') {
    const packGeo = new THREE.BoxGeometry(0.28, 0.3, 0.16);
    const pocketGeo = new THREE.BoxGeometry(0.2, 0.13, 0.06);
    const buckleGeo = new THREE.BoxGeometry(0.06, 0.05, 0.03);
    const strapGeo = new THREE.TorusGeometry(0.11, 0.018, 8, 16, Math.PI);
    strapGeo.rotateY(Math.PI / 2);
    geometries.push(packGeo, pocketGeo, buckleGeo, strapGeo);

    const pack = new THREE.Mesh(packGeo, mainMat);
    pack.position.set(0, -0.02, -0.06);
    pack.castShadow = true;
    const pocket = new THREE.Mesh(pocketGeo, trimMat);
    pocket.position.set(0, -0.07, -0.15);
    const buckle = new THREE.Mesh(buckleGeo, goldMat);
    buckle.position.set(0, 0.03, -0.15);
    [-0.09, 0.09].forEach((sx) => {
      const strap = new THREE.Mesh(strapGeo, trimMat);
      strap.position.set(sx, 0.04, 0.02);
      backMount.add(strap);
    });
    backMount.add(pack, pocket, buckle);
  } else if (backId === 'angel-wings') {
    const wingGeo = new THREE.BoxGeometry(0.28, 0.13, 0.04);
    const featherGeo = new THREE.BoxGeometry(0.22, 0.07, 0.035);
    const tipGeo = new THREE.SphereGeometry(0.078, 12, 10);
    geometries.push(wingGeo, featherGeo, tipGeo);

    [-1, 1].forEach((side) => {
      const wing = new THREE.Mesh(wingGeo, trimMat);
      wing.position.set(side * 0.18, 0.05, -0.05);
      wing.rotation.set(0.1, side * -0.35, side * 0.38);
      wing.castShadow = true;
      const lowerVane = new THREE.Mesh(featherGeo, trimMat);
      lowerVane.position.set(side * 0.15, -0.04, -0.055);
      lowerVane.rotation.set(0.08, side * -0.35, side * 0.22);
      const crestVane = new THREE.Mesh(featherGeo, goldMat);
      crestVane.position.set(side * 0.2, 0.11, -0.06);
      crestVane.rotation.set(0.1, side * -0.35, side * 0.48);
      const tip = new THREE.Mesh(tipGeo, trimMat);
      tip.position.set(side * 0.31, 0.1, -0.09);
      backMount.add(wing, lowerVane, crestVane, tip);
    });
  } else if (backId === 'windup-key') {
    const stemGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.18, 12);
    stemGeo.rotateX(Math.PI / 2);
    const loopGeo = new THREE.TorusGeometry(0.075, 0.02, 10, 20);
    geometries.push(stemGeo, loopGeo);

    const stem = new THREE.Mesh(stemGeo, goldMat);
    stem.position.set(0, 0, -0.09);
    const loopL = new THREE.Mesh(loopGeo, goldMat);
    loopL.position.set(-0.07, 0.07, -0.17);
    const loopR = new THREE.Mesh(loopGeo, goldMat);
    loopR.position.set(0.07, -0.07, -0.17);
    backMount.add(stem, loopL, loopR);
  } else if (backId === 'butterfly-wings') {
    const upperGeo = track(new THREE.SphereGeometry(0.16, 18, 14));
    const lowerGeo = track(new THREE.SphereGeometry(0.13, 16, 12));
    const spotGeo = track(new THREE.SphereGeometry(0.04, 12, 10));
    const bodyGeo = track(new THREE.CapsuleGeometry(0.035, 0.22, 6, 12));
    const headGeo = track(new THREE.SphereGeometry(0.045, 12, 10));
    [-1, 1].forEach((side) => {
      addMesh(
        backMount, upperGeo, pinkMat,
        [side * 0.2, 0.12, -0.06], [0, -side * 0.25, side * 0.45], [1.25, 0.75, 0.16],
      );
      addMesh(
        backMount, lowerGeo, skyMat,
        [side * 0.17, -0.1, -0.06], [0, -side * 0.25, -side * 0.35], [1.15, 0.7, 0.16],
      );
      addMesh(
        backMount, spotGeo, trimMat,
        [side * 0.3, 0.18, -0.09], [0, 0, 0], [1, 1, 0.35],
      );
    });
    addMesh(backMount, bodyGeo, purpleMat, [0, 0, -0.07]);
    addMesh(backMount, headGeo, purpleMat, [0, 0.18, -0.07]);
  } else if (backId === 'rocket-jetpack') {
    const bodyGeo = track(new THREE.CapsuleGeometry(0.11, 0.18, 8, 16));
    const tipGeo = track(new THREE.ConeGeometry(0.1, 0.14, 16));
    const tankGeo = track(new THREE.CapsuleGeometry(0.045, 0.16, 6, 12));
    const windowGeo = track(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 16));
    windowGeo.rotateX(Math.PI / 2);
    const flameGeo = track(new THREE.ConeGeometry(0.07, 0.16, 14));
    const innerFlameGeo = track(new THREE.ConeGeometry(0.04, 0.1, 12));
    addMesh(backMount, bodyGeo, skyMat, [0, 0, -0.1]);
    addMesh(backMount, tipGeo, orangeMat, [0, 0.24, -0.1]);
    [-1, 1].forEach((side) => {
      addMesh(backMount, tankGeo, trimMat, [side * 0.15, -0.02, -0.09]);
    });
    addMesh(backMount, windowGeo, cyanGlassMat, [0, 0.06, -0.2]);
    addMesh(backMount, track(new THREE.TorusGeometry(0.06, 0.014, 8, 18)), goldMat, [0, 0.06, -0.205]);
    addMesh(backMount, flameGeo, orangeMat, [0, -0.27, -0.1], [0, 0, Math.PI]);
    addMesh(backMount, innerFlameGeo, goldMat, [0, -0.25, -0.1], [0, 0, Math.PI]);
  } else if (backId === 'turtle-shell') {
    const shellGeo = track(new THREE.SphereGeometry(0.24, 22, 16));
    const rimGeo = track(new THREE.TorusGeometry(0.235, 0.028, 10, 26));
    const plateGeo = track(new THREE.CylinderGeometry(0.09, 0.09, 0.035, 6));
    plateGeo.rotateX(Math.PI / 2);
    const spotGeo = track(new THREE.SphereGeometry(0.04, 12, 10));
    addMesh(backMount, shellGeo, greenMat, [0, 0, -0.08], [0, 0, 0], [1.05, 1.15, 0.55]);
    addMesh(backMount, rimGeo, mintMat, [0, 0, -0.16], [0, 0, 0], [1, 1.12, 1]);
    addMesh(backMount, plateGeo, mintMat, [0, 0, -0.2]);
    [-1, 1].forEach((side) => {
      addMesh(backMount, spotGeo, mintMat, [side * 0.13, 0.13, -0.19], [0, 0, 0], [1, 1, 0.35]);
      addMesh(backMount, spotGeo, mintMat, [side * 0.14, -0.14, -0.185], [0, 0, 0], [1, 1, 0.35]);
    });
  }

  // 7. HAND PROP (mounted cleanly in left hand)
  const handId = cosmetics.handId ?? 'none';
  if (handId === 'party-flag') {
    const stickGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.42, 10);
    const flagGeo = new THREE.BoxGeometry(0.18, 0.12, 0.015);
    geometries.push(stickGeo, flagGeo);

    const stick = new THREE.Mesh(stickGeo, goldMat);
    stick.position.set(0, 0.14, 0.04);
    stick.rotation.x = 0.25;
    const flag = new THREE.Mesh(flagGeo, mainMat);
    flag.position.set(0.09, 0.28, 0.08);
    flag.rotation.x = 0.25;
    leftHandMount.add(stick, flag);
  } else if (handId === 'star-wand') {
    const rodGeo = new THREE.CylinderGeometry(0.016, 0.014, 0.4, 10);
    const starGeo = new THREE.OctahedronGeometry(0.08, 0);
    const starHaloGeo = new THREE.TorusGeometry(0.11, 0.013, 8, 20);
    geometries.push(rodGeo, starGeo, starHaloGeo);

    const rod = new THREE.Mesh(rodGeo, trimMat);
    rod.position.set(0, 0.14, 0.04);
    rod.rotation.x = 0.25;
    const star = new THREE.Mesh(starGeo, goldMat);
    star.position.set(0, 0.34, 0.09);
    const starHalo = new THREE.Mesh(starHaloGeo, mainMat);
    starHalo.position.set(0, 0.34, 0.09);
    starHalo.rotation.x = 0.4;
    leftHandMount.add(rod, star, starHalo);
  } else if (handId === 'candy-lollipop') {
    const stickGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.34, 10);
    const candyGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.04, 20);
    candyGeo.rotateX(Math.PI / 2);
    const swirlGeo = new THREE.TorusGeometry(0.06, 0.016, 8, 18);
    geometries.push(stickGeo, candyGeo, swirlGeo);

    const stick = new THREE.Mesh(stickGeo, trimMat);
    stick.position.set(0, 0.12, 0.04);
    stick.rotation.x = 0.22;
    const candy = new THREE.Mesh(candyGeo, mainMat);
    candy.position.set(0, 0.3, 0.08);
    const swirl = new THREE.Mesh(swirlGeo, trimMat);
    swirl.position.set(0, 0.3, 0.102);
    leftHandMount.add(stick, candy, swirl);
  } else if (handId === 'bubble-wand') {
    const stickGeo = track(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 10));
    const ringGeo = track(new THREE.TorusGeometry(0.075, 0.016, 10, 22));
    const bubbleGeo = track(new THREE.SphereGeometry(0.055, 16, 12));
    addMesh(leftHandMount, stickGeo, trimMat, [0, 0.13, 0.04], [0.25, 0, 0]);
    addMesh(leftHandMount, ringGeo, pinkMat, [0, 0.32, 0.085], [0.25, 0, 0]);
    addMesh(leftHandMount, bubbleGeo, bubbleMat, [0.08, 0.43, 0.1]).castShadow = false;
    addMesh(leftHandMount, bubbleGeo, bubbleMat, [-0.07, 0.4, 0.09], [0, 0, 0], [0.65, 0.65, 0.65])
      .castShadow = false;
  } else if (handId === 'ice-cream') {
    const coneGeo = track(new THREE.ConeGeometry(0.075, 0.2, 16));
    const scoopGeo = track(new THREE.SphereGeometry(0.085, 18, 14));
    const topScoopGeo = track(new THREE.SphereGeometry(0.07, 16, 12));
    const cherryGeo = track(new THREE.SphereGeometry(0.03, 12, 10));
    const sprinkleGeo = track(new THREE.SphereGeometry(0.012, 8, 8));
    addMesh(leftHandMount, coneGeo, cocoaMat, [0, 0.18, 0.05], [0.2, 0, Math.PI]);
    addMesh(leftHandMount, scoopGeo, pinkMat, [0, 0.32, 0.07]);
    addMesh(leftHandMount, topScoopGeo, trimMat, [0.02, 0.41, 0.08]);
    addMesh(leftHandMount, cherryGeo, redMat, [0.02, 0.49, 0.08]);
    addMesh(leftHandMount, sprinkleGeo, skyMat, [-0.04, 0.35, 0.14]);
    addMesh(leftHandMount, sprinkleGeo, goldMat, [0.045, 0.3, 0.14]);
    addMesh(leftHandMount, sprinkleGeo, mintMat, [0.01, 0.43, 0.145]);
  } else if (handId === 'toy-microphone') {
    const handleGeo = track(new THREE.CapsuleGeometry(0.032, 0.18, 6, 12));
    const headGeo = track(new THREE.SphereGeometry(0.085, 18, 14));
    addMesh(leftHandMount, handleGeo, purpleMat, [0, 0.1, 0.04], [0.25, 0, 0]);
    addMesh(leftHandMount, headGeo, skyMat, [0, 0.3, 0.085]);
    addMesh(leftHandMount, flatTorusGeo(0.085, 0.014, 20), goldMat, [0, 0.3, 0.085], [0.25, 0, 0]);
    addMesh(leftHandMount, starGeo(0.04, 0.018), goldMat, [0, 0.3, 0.17]);
  }

  // 8. SPECIAL ACCESSORY
  const specialId = cosmetics.specialId ?? 'none';
  if (specialId === 'floating-halo') {
    const haloGeo = new THREE.TorusGeometry(0.28, 0.032, 12, 32);
    haloGeo.rotateX(Math.PI / 2);
    geometries.push(haloGeo);
    const halo = new THREE.Mesh(haloGeo, goldMat);
    halo.position.set(0, 0.96, 0.01);
    specialMount.add(halo);
  } else if (specialId === 'orbit-stars') {
    const starGeo = new THREE.OctahedronGeometry(0.07, 0);
    geometries.push(starGeo);
    [-1, 1].forEach((side) => {
      const s = new THREE.Mesh(starGeo, side < 0 ? goldMat : mainMat);
      s.position.set(side * 0.56, 0.52, 0.06);
      specialMount.add(s);
    });
  } else if (specialId === 'rainbow-orbit') {
    const rings: Array<[number, THREE.Material, number]> = [
      [0.36, pinkMat, 0.42],
      [0.43, orangeMat, 0.34],
      [0.5, mintMat, 0.5],
    ];
    rings.forEach(([radius, mat, tilt]) => {
      addMesh(
        specialMount, flatTorusGeo(radius, 0.017, 36), mat,
        [0, 0.58, 0], [tilt, 0, 0.1],
      ).castShadow = false;
    });
  } else if (specialId === 'bubble-orbit') {
    const bubbleGeo = track(new THREE.SphereGeometry(0.05, 14, 12));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const scale = 0.7 + (i % 3) * 0.3;
      addMesh(
        specialMount, bubbleGeo, bubbleMat,
        [Math.cos(a) * 0.52, 0.55 + Math.sin(a * 2) * 0.16, Math.sin(a) * 0.3],
        [0, 0, 0], [scale, scale, scale],
      ).castShadow = false;
    }
  } else if (specialId === 'mini-planets') {
    const planetGeo = track(new THREE.SphereGeometry(0.11, 18, 14));
    const planet2Geo = track(new THREE.SphereGeometry(0.085, 16, 12));
    const moonGeo = track(new THREE.SphereGeometry(0.035, 12, 10));
    const ringGeo = track(new THREE.TorusGeometry(0.17, 0.018, 10, 26));
    addMesh(specialMount, planetGeo, purpleMat, [-0.56, 0.68, 0.02]);
    addMesh(specialMount, ringGeo, goldMat, [-0.56, 0.68, 0.02], [1.15, 0.3, 0]);
    addMesh(specialMount, planet2Geo, orangeMat, [0.56, 0.46, 0.05]);
    addMesh(specialMount, moonGeo, trimMat, [0.69, 0.58, 0.08]);
    addMesh(specialMount, starGeo(0.045, 0.02), goldMat, [0.1, 0.95, -0.05]);
  } else if (specialId === 'champion-aura') {
    // Registered (locked) in the catalog before; model it so it shows if unlocked.
    addMesh(specialMount, flatTorusGeo(0.3, 0.03, 32), redMat, [0, 0.96, 0.01]);
    addMesh(specialMount, flatTorusGeo(0.235, 0.018, 28), goldMat, [0, 0.96, 0.01]);
    const sparkGeo = track(new THREE.OctahedronGeometry(0.045, 0));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      addMesh(
        specialMount, sparkGeo, goldMat,
        [Math.cos(a) * 0.38, 0.96, 0.01 + Math.sin(a) * 0.38],
      );
    }
  }

  // =======================================================================
  // DETAIL REFINEMENT PASS — every cosmetic gets its own finishing layer:
  // graded materials (matte fabric / glossy plastic / metal / jewel),
  // stitching, piping, buttons, zippers, bows, bells, gems and motifs,
  // placed on the existing silhouette so fit and suppression rules hold.
  // =======================================================================

  // ---- Hats ---------------------------------------------------------------
  if (!isFullSuit) {
    if (hatId === 'party-cone') {
      // Spiral ribbon stripes, stitched brim, fluffy pom, hanging star charm.
      addMesh(hatMount, dTorus(0.145, 0.016), trimMat, [0, 0.06, 0], [Math.PI / 2, 0, 0]);
      addMesh(hatMount, dTorus(0.082, 0.014), pinkGloss, [0, 0.25, 0], [Math.PI / 2, 0, 0]);
      addStitchRing(hatMount, 0.185, 0.012, goldMat, 16);
      addPom(hatMount, [0, 0.37, 0], pinkFabric, 0.052);
      addMesh(hatMount, starGeo(0.045, 0.02), glowGoldMat, [0.1, 0.13, 0.13], [0, 0.5, 0.2]);
      addMesh(hatMount, sparkleGeo(0.035), trimMat, [-0.09, 0.2, 0.1], [0, -0.5, 0]);
      addChain(hatMount, [0.16, 0.0, 0.08], [0.2, -0.14, 0.12], 0.01, goldMat, 4);
      addBell(hatMount, [0.21, -0.19, 0.13], 0.85);
    } else if (hatId === 'crown') {
      // Velvet cushion piping, jewel band, orb cross, spike-tip pearls.
      addStitchRing(hatMount, 0.168, 0.005, rubyMat, 16);
      addMesh(hatMount, dTorus(0.16, 0.012), roseGoldMat, [0, 0.1, 0], [Math.PI / 2, 0, 0]);
      const jewelCycle = [rubyMat, sapphireMat, emeraldMat, amethystMat, topazMat];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + Math.PI / 5;
        addGem(hatMount, [Math.cos(a) * 0.168, 0.05, Math.sin(a) * 0.168],
          jewelCycle[i], 0.8, [0, -a + Math.PI / 2, 0]);
        addMesh(hatMount, dSph(0.018), pearlDetailMat,
          [Math.cos(a - Math.PI / 5) * 0.148, 0.2, Math.sin(a - Math.PI / 5) * 0.148]);
      }
      addMesh(hatMount, dBox(0.018, 0.07, 0.018), goldMat, [0, 0.235, 0]);
      addMesh(hatMount, dBox(0.05, 0.018, 0.018), goldMat, [0, 0.24, 0]);
      addGem(hatMount, [0, 0.175, 0.032], rubyMat, 0.7);
    } else if (hatId === 'candy-beret') {
      // Stitched band, candy swirl patch, side bow with bell.
      addStitchRing(hatMount, 0.235, -0.005, creamFabric, 16);
      addMesh(hatMount, dTorus(0.055, 0.016), pinkGloss, [-0.13, 0.1, 0.2], [0.7, -0.4, 0]);
      addMesh(hatMount, dTorus(0.03, 0.013), trimMat, [-0.13, 0.105, 0.215], [0.7, -0.4, 0]);
      addBow(hatMount, [0.24, 0.02, 0.13], pinkFabric, rubyMat, 0.85, 0.6);
      addBell(hatMount, [0.27, -0.09, 0.16], 0.8);
      addMesh(hatMount, dSph(0.02), pearlDetailMat, [0.04, 0.225, -0.02]);
    } else if (hatId === 'bunny-ears') {
      // Satin inner-ear sheen, ear-tip pearls, centre bow, stitched band.
      [-1, 1].forEach((side) => {
        addMesh(hatMount, dSph(0.02), pearlDetailMat, [side * 0.21, 0.42, 0.01]);
        addSeamLine(hatMount, [side * 0.13, 0.08, 0.055], [side * 0.18, 0.34, 0.045],
          creamFabric, 5);
      });
      addBow(hatMount, [0.17, 0.02, 0.1], pinkFabric, rubyMat, 0.95, 0.35);
      addMesh(hatMount, heartGeo(0.09), redGloss, [-0.18, 0.0, 0.09], [0, -0.4, 0]);
      addBell(hatMount, [0, -0.06, 0.14], 0.9);
    } else if (hatId === 'frog-cap') {
      // Glossy eyes with highlights, stitched smile, leaf sprout, cheek swirls.
      [-1, 1].forEach((side) => {
        addMesh(hatMount, dSph(0.016), trimMat, [side * 0.138, 0.225, 0.268]);
        addMesh(hatMount, dTorus(0.032, 0.008), pinkGloss,
          [side * 0.27, 0.02, 0.205], [0, side * 0.5, 0]);
        addMesh(hatMount, dSph(0.02), pinkFabric, [side * 0.31, -0.06, 0.12],
          [0, side * 0.7, 0], [1, 0.7, 0.4]);
      });
      addMesh(hatMount, dTorus(0.09, 0.011, Math.PI), stitchDarkMat,
        [0, 0.02, 0.31], [0.35, 0, Math.PI]);
      addFeather(hatMount, [0.05, 0.26, -0.05], mintGloss, greenMat, 0.16, [0.3, 0, -0.5]);
      addStitchRing(hatMount, 0.335, -0.1, creamFabric, 16, 0.98);
    } else if (hatId === 'cat-ear-headband') {
      // Fur-trim ear edges, gem studs along band, bell collar charm.
      [-1, 1].forEach((side) => {
        addMesh(hatMount, dSph(0.028), pinkFabric, [side * 0.245, 0.22, 0.01],
          [0, 0, -side * 0.22], [0.7, 1.6, 0.5]);
        addGem(hatMount, [side * 0.28, -0.02, 0.06], amethystMat, 0.65, [0, side * 0.6, 0]);
      });
      addBow(hatMount, [-0.2, 0.16, 0.07], redGloss, goldMat, 0.8, -0.4);
      addBell(hatMount, [0, 0.02, 0.1], 1);
      addMesh(hatMount, heartGeo(0.08), pinkGloss, [0.13, 0.06, 0.08], [0, 0.4, 0]);
    } else if (hatId === 'mushroom-cap') {
      // Gills under the rim, extra spots, stitched rim, tiny sprout + ladybug.
      addMesh(hatMount, dCyl(0.3, 0.33, 0.035, 24), creamFabric, [0, -0.085, 0]);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        addMesh(hatMount, dBox(0.012, 0.01, 0.09), makeFabric('#E8D8C8'),
          [Math.cos(a) * 0.27, -0.105, Math.sin(a) * 0.27], [0, -a + Math.PI / 2, 0]);
      }
      addStitchRing(hatMount, 0.345, -0.045, creamFabric, 16);
      addMesh(hatMount, dSph(0.04), trimMat, [0.3, 0.12, 0.16], [0.4, 0.6, -0.5], [1, 0.35, 1]);
      addMesh(hatMount, dSph(0.035), trimMat, [-0.28, 0.1, -0.14], [-0.4, 0, 0.6], [1, 0.35, 1]);
      addFeather(hatMount, [-0.06, 0.28, -0.08], mintGloss, greenMat, 0.13, [0.2, 0, 0.45]);
      addMesh(hatMount, dSph(0.032), redGloss, [0.16, 0.24, 0.12], [0.5, 0.3, 0], [1, 0.75, 1]);
      addMesh(hatMount, dSph(0.018), blackGloss, [0.185, 0.25, 0.145]);
    } else if (hatId === 'wizard-hat') {
      // Bent tip, moon + star embroidery, gem band, dangling star chain.
      addMesh(hatMount, dCone(0.11, 0.3, 16), purpleMat, [0.14, 0.52, 0], [0, 0, -0.8]);
      addMesh(hatMount, moonGeo(0.065), glowGoldMat, [-0.08, 0.26, 0.155], [0.15, -0.35, -0.4]);
      addMesh(hatMount, sparkleGeo(0.04), trimMat, [0.12, 0.34, 0.1], [0, 0.5, 0]);
      addStitchRing(hatMount, 0.345, -0.045, goldMat, 16);
      addGem(hatMount, [0, 0.02, 0.225], amethystMat, 0.9);
      addBuckle(hatMount, [0.14, 0.02, 0.16], goldMat, 0.8);
      addChain(hatMount, [0.24, 0.58, 0], [0.3, 0.42, 0.04], 0.005, goldMat, 4);
      addMesh(hatMount, starGeo(0.04, 0.018), glowGoldMat, [0.31, 0.37, 0.05]);
    } else if (hatId === 'beyblade-hood') {
      // Metal rivets, energy-core gem, lightning decals, silver inner ring.
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        addMesh(hatMount, dSph(0.022), silverMat,
          [Math.cos(a) * 0.43, -0.42 + Math.sin(a) * 0.455, 0.1]);
      }
      addGem(hatMount, [0, 0.14, 0.16], sapphireMat, 1.15, [0.4, 0, 0]);
      addMesh(hatMount, sparkleGeo(0.055), glowCyanMat, [-0.38, -0.1, 0.1], [0, -0.4, 0.3]);
      addMesh(hatMount, sparkleGeo(0.055), glowCyanMat, [0.38, -0.74, 0.1], [0, 0.4, -0.3]);
      addMesh(hatMount, dTorus(0.36, 0.018), silverMat, [0, -0.42, 0.12], [0, 0, 0], [1, 1.05, 1]);
    } else if (hatId === 'dumpling-hood') {
      // Toasted pleat shading, sesame seeds, stitched face rim, steam swirls.
      addStitchCircle(hatMount, [0, -0.42, 0.24], 0.36, makeFabric('#B97A1E'), 16, 1.02);
      const sesameMat = makeFabric('#FFF3D6');
      [[-0.3, -0.12, 0.3], [0.32, -0.2, 0.28], [-0.36, -0.55, 0.24], [0.3, -0.68, 0.26],
        [0.05, -0.02, 0.34]].forEach(([sx, sy, sz]) => {
        addMesh(hatMount, dSph(0.02), sesameMat, [sx, sy, sz],
          [0.4, 0, sx], [1.5, 0.6, 0.6]);
      });
      [-1, 1].forEach((side) => {
        addMesh(hatMount, dTorus(0.05, 0.011, Math.PI * 1.3), trimMat,
          [side * 0.14, 0.2, 0.05], [0, 0, side * 0.6]);
      });
      addBow(hatMount, [0.34, -0.78, 0.22], redGloss, goldMat, 0.8, 0.5);
    } else if (hatId === 'oyster-baby-hood') {
      // Pearl strand along the rim, shell hinge gem, lace edge, bow.
      for (let i = 0; i < 7; i++) {
        const a = (i / 6) * Math.PI * 1.1 - Math.PI * 0.05;
        addMesh(hatMount, dSph(0.026), pearlDetailMat,
          [Math.cos(a) * 0.45, -0.42 + Math.sin(a) * 0.43, 0.2]);
      }
      addScallopHem(hatMount, 0.44, -0.86, pinkFabric, 12, 0.55, 0.04);
      addGem(hatMount, [0, -0.02, 0.3], amethystMat, 0.85, [0.5, 0, 0]);
      addBow(hatMount, [-0.36, -0.08, 0.22], pinkFabric, pearlDetailMat, 0.9, -0.5);
      addMesh(hatMount, sparkleGeo(0.035), glowPinkMat, [0.38, -0.3, 0.26], [0, 0.5, 0]);
    }
  }

  // ---- Tops (non-suit) ------------------------------------------------------
  if (outfitId === 'vest-jacket') {
    // Lapels, stitched placket, flap pockets, hem piping, back vent seam.
    addCollarPoints(torsoMount, [0, 0.4, 0.19], secondaryMat, 1.15);
    addSeamLine(torsoMount, [0.045, 0.08, 0.3], [0.04, 0.36, 0.245], creamFabric, 6);
    addSeamLine(torsoMount, [-0.045, 0.08, 0.3], [-0.04, 0.36, 0.245], creamFabric, 6);
    addPocket(torsoMount, [-0.17, 0.15, 0.245], secondaryMat, trimMat, 0.95, -0.35);
    addPocket(torsoMount, [0.17, 0.15, 0.245], secondaryMat, trimMat, 0.95, 0.35);
    addStitchRing(torsoMount, 0.34, 0.045, creamFabric, 16, 0.95);
    addPatch(torsoMount, [-0.15, 0.32, 0.245], redGloss, 'star', glowGoldMat, 0.85, -0.3);
    addChain(torsoMount, [-0.05, 0.3, 0.29], [0.14, 0.19, 0.27], 0.045, goldMat, 6);
  } else if (outfitId === 'neck-scarf') {
    // Striped tail, fringe tassels, stitched knot, star pin.
    addMesh(neckMount, dTorus(0.16, 0.014), trimMat, [0, 0.035, 0.01], [Math.PI / 2, 0, 0]);
    addMesh(neckMount, dTorus(0.16, 0.014), goldMat, [0, -0.02, 0.01], [Math.PI / 2, 0, 0]);
    addMesh(neckMount, dSph(0.045), secondaryMat, [0.1, -0.01, 0.13], [0, 0, 0], [1, 0.85, 0.8]);
    addFringe(neckMount, [0.15, -0.16, 0.15], 0.07, trimMat, 4, 0.055);
    addMesh(neckMount, starGeo(0.04, 0.018), glowGoldMat, [-0.12, 0.0, 0.13], [0, -0.4, 0.15]);
    addStitchRing(neckMount, 0.165, 0.01, creamFabric, 14);
  } else if (outfitId === 'star-cape') {
    // Scalloped gold hem, scattered stars, gem clasp, inner lining edge.
    addScallopHem(backMount, 0.33, -0.3, goldMat, 12, 0.72, 0.038);
    addMesh(backMount, starGeo(0.06, 0.02), glowGoldMat, [0, -0.12, -0.3], [0.2, Math.PI, 0]);
    addMesh(backMount, starGeo(0.042, 0.018), trimMat, [-0.17, -0.22, -0.26], [0.2, Math.PI - 0.4, 0.3]);
    addMesh(backMount, starGeo(0.042, 0.018), trimMat, [0.17, -0.22, -0.26], [0.2, Math.PI + 0.4, -0.3]);
    addMesh(backMount, moonGeo(0.05), glowGoldMat, [0.12, 0.02, -0.24], [0.1, Math.PI, 0.4]);
    addGem(neckMount, [0, 0.0, 0.175], rubyMat, 1);
    addChain(neckMount, [-0.13, 0.01, 0.1], [0.13, 0.01, 0.1], 0.05, goldMat, 7);
  } else if (outfitId === 'bow-tie') {
    // Polka-dot wings, satin knot wrap, waistcoat buttons, pocket square.
    [-1, 1].forEach((side) => {
      addMesh(neckMount, dSph(0.014), trimMat, [side * 0.055, 0.005, 0.185], [0, 0, 0], [1, 1, 0.5]);
      addMesh(neckMount, dSph(0.011), trimMat, [side * 0.085, -0.045, 0.175], [0, 0, 0], [1, 1, 0.5]);
      addSeamLine(neckMount, [side * 0.02, -0.02, 0.19], [side * 0.09, -0.02, 0.175],
        creamFabric, 3);
    });
    addMesh(neckMount, dTorus(0.034, 0.01), secondaryMat, [0, -0.02, 0.17], [0, 0, 0], [1, 1.2, 1]);
    addBuckle(torsoMount, [0, 0.06, 0.285], goldMat, 0.95);
    addButton(torsoMount, [0, 0.2, 0.3], goldMat, 0.022);
    addButton(torsoMount, [0, 0.3, 0.275], goldMat, 0.022);
    addMesh(torsoMount, dBox(0.07, 0.06, 0.016), trimMat, [0.16, 0.32, 0.24],
      [-0.1, 0.35, 0.2]);
    addPatch(torsoMount, [-0.16, 0.3, 0.245], blackFabric, 'sparkle', glowGoldMat, 0.8, -0.35);
  } else if (outfitId === 'sailor-collar') {
    // Double collar stripes, sleeve-cuff bands, anchor patch, pleated hem.
    addMesh(neckMount, dTorus(0.205, 0.012), trimMat, [0, 0.028, 0], [Math.PI / 2, 0, 0], [1, 0.92, 1]);
    addMesh(neckMount, dTorus(0.205, 0.012), trimMat, [0, -0.03, 0], [Math.PI / 2, 0, 0], [1, 0.92, 1]);
    addSeamLine(torsoMount, [-0.08, 0.4, 0.275], [-0.08, 0.27, 0.285], creamFabric, 4);
    addSeamLine(torsoMount, [0.08, 0.4, 0.275], [0.08, 0.27, 0.285], creamFabric, 4);
    addPatch(torsoMount, [0.16, 0.2, 0.27], skyGloss, 'star', trimMat, 0.9, 0.35);
    addScallopHem(torsoMount, 0.335, 0.035, skyMat, 14, 0.95, 0.034);
    addBell(neckMount, [0, -0.1, 0.19], 0.85);
    addButton(torsoMount, [-0.1, 0.13, 0.295], goldMat, 0.02);
    addButton(torsoMount, [0.1, 0.13, 0.295], goldMat, 0.02);
  } else if (outfitId === 'candy-hoodie') {
    // Front zipper, kangaroo-pocket stitching, ribbed hem, candy patch.
    addZipper(torsoMount, [0, 0.27, 0.285], 0.24, secondaryMat);
    addSeamLine(torsoMount, [-0.11, 0.07, 0.3], [-0.06, 0.19, 0.295], creamFabric, 4);
    addSeamLine(torsoMount, [0.11, 0.07, 0.3], [0.06, 0.19, 0.295], creamFabric, 4);
    addStitchRing(torsoMount, 0.34, 0.04, creamFabric, 16, 0.95);
    addMesh(torsoMount, dTorus(0.045, 0.014), pinkGloss, [-0.16, 0.3, 0.24], [0.2, -0.4, 0]);
    addMesh(torsoMount, dTorus(0.024, 0.011), trimMat, [-0.16, 0.3, 0.255], [0.2, -0.4, 0]);
    addMesh(neckMount, dTorus(0.145, 0.02), trimMat, [0, 0.03, 0.02], [Math.PI / 2.3, 0, 0]);
    addPatch(torsoMount, [0.17, 0.32, 0.235], pinkFabric, 'heart', redGloss, 0.85, 0.35);
  } else if (outfitId === 'rainbow-sweater') {
    // Knit ribbing between bands, cloud patch, stitched cuffs, heart motif.
    [0.145, 0.235, 0.32].forEach((ry, i) => {
      addStitchRing(torsoMount, [0.345, 0.328, 0.298][i], ry, creamFabric, 16, 0.95);
    });
    addMesh(torsoMount, heartGeo(0.16), redGloss, [0, 0.24, 0.3], [-0.08, 0, 0]);
    addMesh(torsoMount, dSph(0.045), whiteFabric, [-0.17, 0.13, 0.27], [0, -0.3, 0], [1.4, 0.75, 0.5]);
    addMesh(torsoMount, dSph(0.04), whiteFabric, [0.18, 0.35, 0.23], [0, 0.35, 0], [1.4, 0.75, 0.5]);
    addScallopHem(torsoMount, 0.335, 0.035, pinkFabric, 14, 0.95, 0.034);
    addBow(neckMount, [0.13, 0.02, 0.12], pinkFabric, goldMat, 0.8, 0.5);
  } else if (outfitId === 'royal-tunic') {
    // Brocade trim, epaulette fringe, sash, jewel chain, stitched hem.
    addStitchRing(torsoMount, 0.34, 0.045, goldMat, 16, 0.95);
    addMesh(torsoMount, dBox(0.09, 0.34, 0.02), redGloss, [0.1, 0.22, 0.27],
      [-0.06, 0.18, 0.5]);
    addGem(torsoMount, [0, 0.38, 0.24], sapphireMat, 0.9);
    addChain(torsoMount, [-0.2, 0.36, 0.2], [0.2, 0.36, 0.2], 0.07, goldMat, 8);
    [-1, 1].forEach((side) => {
      addFringe(torsoMount, [side * 0.25, 0.34, 0.05], 0.1, goldMat, 4, 0.06);
      addButton(torsoMount, [side * 0.07, 0.18, 0.3], goldMat, 0.02);
    });
    addPatch(torsoMount, [-0.16, 0.26, 0.25], purpleGloss, 'moon', glowGoldMat, 0.9, -0.35);
  }

  // ---- Full suits -----------------------------------------------------------
  if (outfitId === 'shark-suit') {
    // Stitched face rim + belly, gill slits, fin piping, paw pads, tail band.
    addStitchCircle(hatMount, [0, -0.42, 0.285], 0.345, creamFabric, 18, 1.08);
    addStitchCircle(torsoMount, [0, 0.17, 0.295], 0.17, makeFabric('#4E84B8'), 14, 1.35);
    [-1, 1].forEach((side) => {
      for (let i = 0; i < 3; i++) {
        addMesh(torsoMount, dCap(0.008, 0.07), makeFabric('#4E84B8'),
          [side * (0.24 + i * 0.035), 0.3, 0.19 - i * 0.03], [0.2, side * 0.7, 0.25]);
      }
      addMesh(hatMount, dSph(0.045), pinkFabric, [side * 0.36, -0.58, 0.22],
        [0, side * 0.55, 0], [1, 0.7, 0.4]);
    });
    addMesh(hatMount, sparkleGeo(0.035), trimMat, [0.14, 0.16, 0.18], [0.4, 0.4, 0]);
    [leftHandMount, rightHandMount].forEach((mount) => {
      addMesh(mount, dSph(0.04), pinkFabric, [0, -0.03, 0.09], [0, 0, 0], [1, 1.25, 0.45]);
      addStitchRing(mount, 0.085, 0.07, creamFabric, 10, 0.85);
    });
    addMesh(backMount, dTorus(0.075, 0.016), trimMat, [0, -0.2, -0.3], [1.1, 0, 0]);
    addZipper(torsoMount, [0.13, 0.18, 0.275], 0.2, makeFabric('#4E84B8'), 0.12);
  } else if (outfitId === 'caterpillar-suit') {
    // Segment stitching, belly buttons, antenna-ball sparkle, cheek hearts.
    addStitchCircle(hatMount, [0, -0.43, 0.3], 0.35, creamFabric, 18, 1.06);
    addStitchCircle(torsoMount, [0, 0.17, 0.295], 0.16, makeFabric('#D8118F'), 14, 1.35);
    [0.12, 0.22, 0.32].forEach((by) => addButton(torsoMount, [0, by, 0.305], yellowGloss, 0.02));
    [-1, 1].forEach((side) => {
      addMesh(hatMount, sparkleGeo(0.04), trimMat, [side * 0.5, 0.24, 0.12], [0, side * 0.3, 0]);
      addMesh(hatMount, heartGeo(0.09), trimMat, [side * 0.38, -0.6, 0.33],
        [0, side * 0.5, 0]);
      addMesh(hatMount, dTorus(0.045, 0.014), yellowGloss, [side * 0.44, 0.13, 0.02],
        [0, 0, -side * 0.85]);
    });
    addBow(neckMount, [0, -0.02, 0.2], yellowGloss, rubyMat, 0.9);
    addStitchRing(torsoMount, 0.345, 0.19, creamFabric, 16, 0.95);
    [leftHandMount, rightHandMount].forEach((mount) => {
      addStitchRing(mount, 0.082, 0.065, creamFabric, 10, 0.9);
    });
  } else if (outfitId === 'naidan-suit') {
    // Egg-shell speckle, stitched rim, blush, leaf sprout, belly patch.
    addStitchCircle(hatMount, [0, -0.44, 0.275], 0.335, creamFabric, 18, 1.08);
    [[-0.36, -0.25, 0.2], [0.38, -0.55, 0.16], [-0.3, -0.7, 0.24], [0.28, -0.08, 0.26]]
      .forEach(([sx, sy, sz]) => {
        addMesh(hatMount, dSph(0.028), makeGlossy('#F2A93B'), [sx, sy, sz],
          [0.3, sx, 0], [1, 1, 0.45]);
      });
    [-1, 1].forEach((side) => {
      addMesh(hatMount, dSph(0.05), pinkFabric, [side * 0.34, -0.56, 0.24],
        [0, side * 0.55, 0], [1, 0.65, 0.4]);
      addFeather(hatMount, [side * 0.07, 0.22, -0.02], mintGloss, greenMat, 0.15,
        [0.2, 0, -side * 0.65]);
    });
    addPatch(torsoMount, [0, 0.18, 0.3], creamFabric, 'heart', pinkGloss, 1.05);
    addStitchRing(torsoMount, 0.34, 0.045, creamFabric, 16, 0.95);
    addBell(neckMount, [0.14, -0.04, 0.16], 0.9);
    [leftHandMount, rightHandMount].forEach((mount) => {
      addMesh(mount, dSph(0.035), pinkFabric, [0, -0.02, 0.085], [0, 0, 0], [1, 1.2, 0.45]);
    });
  } else if (outfitId === 'rainbow-horn-suit') {
    // Horn banding, hair clips, lace skirt hems, gem brooch, cape stars.
    [-1, 1].forEach((side) => {
      [0.08, 0.24, 0.4].forEach((hy, i) => {
        addMesh(hatMount, dTorus(0.075 - i * 0.016, 0.013),
          i % 2 ? goldMat : trimMat,
          [side * (0.34 + hy * 0.32), -0.02 + hy, 0.05], [0, 0, -side * 0.38], [1, 1, 0.7]);
      });
      addMesh(hatMount, starGeo(0.045, 0.02), glowGoldMat, [side * 0.36, -0.42, 0.16],
        [0, side * 0.5, 0.2]);
      addBow(hatMount, [side * 0.4, -0.95, 0.02], pinkFabric, goldMat, 0.75, side * 0.3);
    });
    addScallopHem(torsoMount, 0.4, 0.1, pinkFabric, 14, 0.95, 0.036);
    addScallopHem(torsoMount, 0.46, 0.01, makeFabric('#C084FC'), 14, 0.95, 0.036);
    addScallopHem(torsoMount, 0.52, -0.08, makeFabric('#93C5FD'), 14, 0.95, 0.036);
    addGem(neckMount, [0, -0.06, 0.245], rubyMat, 1);
    addMesh(backMount, starGeo(0.055, 0.02), glowGoldMat, [0, -0.1, -0.42], [0.3, Math.PI, 0]);
    addMesh(backMount, sparkleGeo(0.04), trimMat, [-0.2, -0.35, -0.38], [0.3, Math.PI, 0]);
    addMesh(backMount, sparkleGeo(0.04), trimMat, [0.2, -0.35, -0.38], [0.3, Math.PI, 0]);
  } else if (outfitId === 'moon-warrior-suit') {
    // Tiara chain, collar stripes, pleat seams, skirt lace, boot-cuff bows.
    addChain(hatMount, [-0.28, -0.2, 0.3], [0.28, -0.2, 0.3], 0.06, goldMat, 8);
    addMesh(hatMount, moonGeo(0.045), glowGoldMat, [0, -0.38, 0.4], [0.2, 0, -0.5]);
    [-1, 1].forEach((side) => {
      addBow(hatMount, [side * 0.44, -1.28, 0.0], redGloss, goldMat, 0.8, side * 0.25);
      addMesh(hatMount, dTorus(0.085, 0.016), redGloss, [side * 0.32, -0.06, 0.02],
        [Math.PI / 2, 0, 0]);
    });
    addMesh(neckMount, dTorus(0.205, 0.011), trimMat, [0, 0.03, 0], [Math.PI / 2, 0, 0], [1, 0.92, 1]);
    addMesh(neckMount, dTorus(0.205, 0.011), trimMat, [0, -0.032, 0], [Math.PI / 2, 0, 0], [1, 0.92, 1]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addSeamLine(torsoMount,
        [Math.cos(a) * 0.24, 0.1, Math.sin(a) * 0.23],
        [Math.cos(a) * 0.37, -0.07, Math.sin(a) * 0.35], creamFabric, 3);
    }
    addScallopHem(torsoMount, 0.39, -0.085, trimMat, 14, 0.95, 0.034);
    addGem(neckMount, [0, -0.07, 0.24], rubyMat, 0.95);
  } else if (outfitId === 'black-cat-suit') {
    // Lace dress hem, bell collar, paw pads, tail bow, ear gems, whisker pins.
    addScallopHem(torsoMount, 0.41, -0.13, pinkFabric, 14, 0.95, 0.036);
    addMesh(neckMount, dTorus(0.16, 0.02), redGloss, [0, 0.02, 0.02], [Math.PI / 2.2, 0, 0]);
    addBell(neckMount, [0, -0.06, 0.2], 1.05);
    [-1, 1].forEach((side) => {
      addGem(hatMount, [side * 0.24, -0.02, 0.14], rubyMat, 0.7, [0, side * 0.4, 0]);
      addBow(hatMount, [side * 0.41, -1.12, 0.02], pinkFabric, goldMat, 0.75, side * 0.3);
      addMesh(hatMount, dSph(0.04), pinkFabric, [side * 0.35, -0.52, 0.26],
        [0, side * 0.55, 0], [1, 0.65, 0.4]);
    });
    [leftHandMount, rightHandMount].forEach((mount) => {
      addMesh(mount, dSph(0.038), pinkFabric, [0, -0.03, 0.085], [0, 0, 0], [1, 1.2, 0.45]);
      [-0.04, 0, 0.04].forEach((tx) => {
        addMesh(mount, dSph(0.016), pinkFabric, [tx, 0.045, 0.08], [0, 0, 0], [1, 1, 0.5]);
      });
    });
    addBow(backMount, [0.13, 0.16, -0.3], redGloss, goldMat, 0.85, Math.PI);
    addPatch(torsoMount, [0.17, 0.24, 0.25], blackFabric, 'moon', glowGoldMat, 0.85, 0.35);
  } else if (outfitId === 'guava-suit') {
    // Stitched rim, leaf veins, blossom, seed-speckle belly, blush.
    addStitchCircle(hatMount, [0, -0.44, 0.275], 0.33, creamFabric, 18, 1.08);
    addFeather(hatMount, [0.2, 0.24, -0.02], greenMat, makeFabric('#2E7D32'), 0.2,
      [0.2, 0, -1.15]);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      addMesh(hatMount, dSph(0.03), pinkFabric,
        [-0.3 + Math.cos(a) * 0.045, 0.08 + Math.sin(a) * 0.045, 0.24],
        [0.4, -0.4, a], [1.3, 0.7, 0.45]);
    }
    addMesh(hatMount, dSph(0.024), yellowGloss, [-0.3, 0.08, 0.27]);
    [-1, 1].forEach((side) => {
      addMesh(hatMount, dSph(0.048), pinkFabric, [side * 0.34, -0.58, 0.22],
        [0, side * 0.55, 0], [1, 0.65, 0.4]);
    });
    [[-0.1, 0.26], [0.09, 0.2], [-0.06, 0.1], [0.11, 0.32]].forEach(([sx, sy]) => {
      addMesh(torsoMount, dSph(0.016), makeFabric('#7CB342'), [sx, sy, 0.3],
        [0, 0, 0], [1, 1.4, 0.45]);
    });
    addBow(neckMount, [0.15, -0.03, 0.15], pinkFabric, goldMat, 0.8, 0.5);
    addStitchRing(torsoMount, 0.34, 0.045, creamFabric, 16, 0.95);
  } else if (outfitId === 'wizard-robe-suit') {
    // Robe embroidery, belt buckle + pouch, beard waves, staff gem cage.
    addMesh(torsoMount, moonGeo(0.055), glowGoldMat, [0.15, 0.34, 0.24], [0, 0.35, -0.4]);
    addMesh(torsoMount, sparkleGeo(0.04), trimMat, [-0.18, 0.14, 0.26], [0, -0.4, 0]);
    addStitchRing(torsoMount, 0.4, -0.14, goldMat, 16, 0.95);
    addBuckle(torsoMount, [0, 0.12, 0.3], goldMat, 1.05);
    addPocket(torsoMount, [0.2, 0.02, 0.24], leatherMat, cocoaMat, 0.9, 0.4);
    addChain(torsoMount, [-0.16, 0.38, 0.22], [0.16, 0.38, 0.22], 0.06, goldMat, 7);
    addGem(torsoMount, [0, 0.3, 0.28], sapphireMat, 1);
    [-0.1, 0, 0.1].forEach((bx) => {
      addMesh(hatMount, dCap(0.028, 0.3), makeFabric('#E2E8F0'),
        [bx, -0.82, 0.27 - Math.abs(bx) * 0.4], [0.15, 0, bx * 1.2]);
    });
    addMesh(hatMount, dTorus(0.05, 0.012), goldMat, [0, -1.12, 0.24], [0.3, 0, 0]);
    addMesh(rightHandMount, dTorus(0.12, 0.016), goldMat, [0.06, 0.76, 0.12], [0.2, 0.8, 0.4]);
    addMesh(rightHandMount, sparkleGeo(0.045), glowGoldMat, [0.06, 0.76, 0.24]);
    addChain(rightHandMount, [0.06, 0.66, 0.12], [0.12, 0.5, 0.1], 0.01, goldMat, 4);
    addMesh(rightHandMount, moonGeo(0.04), glowGoldMat, [0.13, 0.45, 0.1], [0, 0.3, -0.4]);
  } else if (outfitId === 'zombie-suit') {
    // More stitches, torn hem, exposed rib patch, bolt neck studs, shoe-ready cuffs.
    addSeamLine(hatMount, [-0.28, -0.3, 0.3], [-0.12, -0.22, 0.37], stitchDarkMat, 4);
    addSeamLine(hatMount, [-0.2, -0.36, 0.34], [-0.2, -0.18, 0.36], stitchDarkMat, 3);
    [-1, 1].forEach((side) => {
      addMesh(neckMount, dCyl(0.02, 0.02, 0.07, 10), silverMat,
        [side * 0.17, -0.04, 0.02], [0, 0, Math.PI / 2]);
      addMesh(neckMount, dCyl(0.032, 0.032, 0.025, 6), silverMat,
        [side * 0.21, -0.04, 0.02], [0, 0, Math.PI / 2]);
    });
    addSeamLine(torsoMount, [0.12, 0.34, 0.27], [0.2, 0.2, 0.26], creamFabric, 4);
    addSeamLine(torsoMount, [-0.2, 0.12, 0.28], [-0.08, 0.12, 0.3], creamFabric, 4);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      addMesh(torsoMount, dCone(0.035, 0.09, 8), makeFabric('#A82E2E'),
        [Math.cos(a) * 0.28, 0.0, Math.sin(a) * 0.265], [0, 0, Math.PI]);
    }
    addPatch(torsoMount, [0.16, 0.28, 0.26], makeFabric('#E8D8C8'), 'sparkle',
      stitchDarkMat, 0.85, 0.35);
    addStitchRing(waistMount, 0.295, 0.06, creamFabric, 14, 0.95);
    [leftHipMount, rightHipMount].forEach((mount) => {
      addMesh(mount, dTorus(0.098, 0.018), makeFabric('#2E3A6E'), [0, -0.16, 0],
        [Math.PI / 2, 0, 0]);
      addPatch(mount, [0, -0.08, 0.105], makeFabric('#E8D8C8'), 'star',
        stitchDarkMat, 0.65);
    });
  }

  // ---- Pants ----------------------------------------------------------------
  if (pantsId === 'party-shorts') {
    addMesh(waistMount, dTorus(0.255, 0.02), trimMat, [0, 0.075, 0], [Math.PI / 2, 0, 0], [1, 0.95, 1]);
    addBuckle(waistMount, [0, 0.075, 0.255], goldMat, 0.9);
    addZipper(waistMount, [0, -0.03, 0.245], 0.11, secondaryMat);
    [-0.14, -0.07, 0.07, 0.14].forEach((lx) => {
      addMesh(waistMount, dBox(0.03, 0.07, 0.02), secondaryMat,
        [lx, 0.075, Math.sqrt(Math.max(0, 0.255 ** 2 - lx ** 2)) * 0.95]);
    });
    [leftHipMount, rightHipMount].forEach((mount, idx) => {
      const side = idx === 0 ? -1 : 1;
      addPocket(mount, [side * 0.045, -0.05, 0.085], secondaryMat, trimMat, 0.8, side * 0.4);
      addStitchRing(mount, 0.118, -0.135, creamFabric, 12, 0.95);
      addMesh(mount, starGeo(0.032, 0.016), glowGoldMat, [side * 0.08, -0.12, 0.07],
        [0, side * 0.7, 0.2]);
    });
  } else if (pantsId === 'striped-pants') {
    // Extra candy stripes, drawstring bow, side seams.
    addMesh(waistMount, dTorus(0.255, 0.018), pinkGloss, [0, 0.06, 0], [Math.PI / 2, 0, 0], [1, 0.95, 1]);
    addBow(waistMount, [0, 0.03, 0.26], trimMat, goldMat, 0.85);
    [leftHipMount, rightHipMount].forEach((mount, idx) => {
      const side = idx === 0 ? -1 : 1;
      [-0.045, -0.115].forEach((ly) => {
        addMesh(mount, dTorus(0.102, 0.013), pinkGloss, [0, ly, 0], [Math.PI / 2, 0, 0]);
      });
      addSeamLine(mount, [side * 0.105, -0.01, 0.02], [side * 0.1, -0.15, 0.02],
        creamFabric, 4);
      addButton(mount, [0, -0.155, 0.095], goldMat, 0.018);
    });
  } else if (pantsId === 'royal-trousers') {
    // Gold side braid, jewel buckle, crease seams, cuff gems.
    addBuckle(waistMount, [0, 0.07, 0.26], goldMat, 1.05);
    addGem(waistMount, [0, 0.07, 0.285], rubyMat, 0.75);
    addStitchRing(waistMount, 0.295, 0.035, goldMat, 16, 0.95);
    [leftHipMount, rightHipMount].forEach((mount, idx) => {
      const side = idx === 0 ? -1 : 1;
      addMesh(mount, dCap(0.011, 0.13), goldMat, [side * 0.104, -0.08, 0.01]);
      addSeamLine(mount, [0, -0.01, 0.105], [0, -0.14, 0.1], creamFabric, 4);
      addGem(mount, [0, -0.155, 0.1], sapphireMat, 0.6);
      addMesh(mount, dTorus(0.1, 0.012), roseGoldMat, [0, -0.125, 0], [Math.PI / 2, 0, 0]);
    });
  } else if (pantsId === 'bubble-shorts') {
    // Lace hems, polka dots, heart charm chain.
    addScallopHem(waistMount, 0.29, 0.085, whiteFabric, 14, 0.95, 0.032);
    [leftHipMount, rightHipMount].forEach((mount, idx) => {
      const side = idx === 0 ? -1 : 1;
      addScallopHem(mount, 0.115, -0.145, whiteFabric, 10, 1, 0.03);
      [[-0.05, -0.04, 0.11], [0.06, -0.09, 0.1], [0, -0.13, 0.115]].forEach(([dx, dy, dz]) => {
        addMesh(mount, dSph(0.018), trimMat, [dx, dy, dz], [0, 0, 0], [1, 1, 0.45]);
      });
      addMesh(mount, heartGeo(0.07), redGloss, [side * 0.1, -0.06, 0.07], [0, side * 0.7, 0]);
    });
    addChain(waistMount, [-0.12, 0.05, 0.23], [0.12, 0.05, 0.23], 0.04, goldMat, 7);
    addMesh(waistMount, heartGeo(0.08), pinkGloss, [0, -0.015, 0.265]);
  } else if (pantsId === 'mint-cargo') {
    // Belt loops, pocket buttons, knee stitching, carabiner charm.
    [-0.15, -0.05, 0.05, 0.15].forEach((lx) => {
      addMesh(waistMount, dBox(0.032, 0.075, 0.02), greenMat,
        [lx, 0.07, Math.sqrt(Math.max(0, 0.255 ** 2 - lx ** 2)) * 0.95]);
    });
    addZipper(waistMount, [0, -0.03, 0.245], 0.11, greenMat);
    [leftHipMount, rightHipMount].forEach((mount, idx) => {
      const side = idx === 0 ? -1 : 1;
      addButton(mount, [side * 0.138, -0.04, 0.01], goldMat, 0.018);
      addSeamLine(mount, [-0.07, -0.13, 0.085], [0.07, -0.13, 0.085], creamFabric, 4);
      addPatch(mount, [side * 0.04, -0.1, 0.095], greenMat, 'star', trimMat, 0.7, side * 0.35);
    });
    addMesh(waistMount, dTorus(0.035, 0.009), silverMat, [0.24, -0.02, 0.12], [0, 0.8, 0]);
    addBell(waistMount, [0.25, -0.09, 0.13], 0.8);
  } else if (pantsId === 'star-pajama') {
    // Moon + star print, drawstring, ribbed cuffs, cloud patch.
    addMesh(waistMount, dTorus(0.255, 0.02), trimMat, [0, 0.075, 0], [Math.PI / 2, 0, 0], [1, 0.95, 1]);
    addBow(waistMount, [0, 0.04, 0.26], trimMat, goldMat, 0.8);
    addMesh(waistMount, moonGeo(0.04), glowGoldMat, [-0.17, -0.04, 0.19], [0, -0.6, -0.4]);
    addMesh(waistMount, moonGeo(0.04), glowGoldMat, [0.17, -0.04, 0.19], [0, 0.6, -0.4]);
    [leftHipMount, rightHipMount].forEach((mount, idx) => {
      const side = idx === 0 ? -1 : 1;
      addMesh(mount, starGeo(0.034, 0.016), glowGoldMat, [side * 0.07, -0.04, 0.085],
        [0, side * 0.6, 0.2]);
      addMesh(mount, sparkleGeo(0.028), trimMat, [-side * 0.05, -0.12, 0.09], [0, -side * 0.4, 0]);
      addStitchRing(mount, 0.118, -0.13, creamFabric, 12, 0.95);
      addMesh(mount, dSph(0.032), whiteFabric, [0, -0.09, 0.1], [0, 0, 0], [1.5, 0.7, 0.45]);
    });
  }

  // ---- Shoes ----------------------------------------------------------------
  if (shoesId && shoesId !== 'none') {
    [leftFootMount, rightFootMount].forEach((mount, idx) => {
      const side = idx === 0 ? -1 : 1;
      // Shared construction: layered sole, toe cap seam, heel tab, side stripe.
      const soleMat = shoesId === 'cloud-slippers' ? pinkFabric : whiteFabric;
      addMesh(mount, dSph(0.1), soleMat, [0, -0.052, 0.02], [0, 0, 0], [1.02, 0.34, 1.5]);
      addMesh(mount, dSph(0.1), shoesId === 'star-boots' ? orangeGloss : pinkGloss,
        [0, -0.068, 0.02], [0, 0, 0], [1.04, 0.2, 1.52]);
      addMesh(mount, dTorus(0.082, 0.011), trimMat, [0, 0.01, 0.085],
        [0.5, 0, 0], [1, 0.72, 1]);
      addMesh(mount, dBox(0.035, 0.07, 0.016), trimMat, [0, 0.055, -0.095], [-0.25, 0, 0]);
      addMesh(mount, dCap(0.012, 0.11), trimMat, [side * 0.092, -0.005, 0.0],
        [Math.PI / 2, 0, 0.25]);

      if (shoesId === 'sport-sneakers') {
        addLaces(mount, [0, 0.062, -0.045], trimMat, 3);
        addMesh(mount, sparkleGeo(0.032), glowGoldMat, [side * 0.098, 0.025, 0.045],
          [0, side * Math.PI / 2, 0]);
        addMesh(mount, dTorus(0.078, 0.014), secondaryMat, [0, 0.058, -0.05],
          [Math.PI / 2.4, 0, 0]);
      } else if (shoesId === 'star-boots') {
        addMesh(mount, dCyl(0.088, 0.095, 0.09, 18), goldMat, [0, 0.085, -0.035]);
        addMesh(mount, dTorus(0.09, 0.016), roseGoldMat, [0, 0.13, -0.035],
          [Math.PI / 2, 0, 0]);
        addMesh(mount, starGeo(0.05, 0.02), glowGoldMat, [0, 0.09, 0.06], [-0.15, 0, 0]);
        addGem(mount, [side * 0.09, 0.07, 0.02], rubyMat, 0.65, [0, side * Math.PI / 2, 0]);
        addChain(mount, [-0.07, 0.125, 0.03], [0.07, 0.125, 0.03], 0.025, goldMat, 5);
      } else if (shoesId === 'wing-shoes') {
        // Layered feather wings instead of a single cone.
        for (let i = 0; i < 3; i++) {
          addFeather(mount, [side * (0.1 + i * 0.035), 0.035 + i * 0.028, -0.045 - i * 0.012],
            i === 1 ? skyGloss : whiteFabric, goldMat, 0.17 - i * 0.025,
            [0.15, side * -0.25, side * (1.15 - i * 0.28)]);
        }
        addLaces(mount, [0, 0.062, -0.045], skyGloss, 3);
        addMesh(mount, starGeo(0.036, 0.016), glowGoldMat, [0, 0.045, 0.125], [0.5, 0, 0]);
        addGem(mount, [side * 0.095, 0.02, -0.02], sapphireMat, 0.6, [0, side * Math.PI / 2, 0]);
      } else if (shoesId === 'strawberry-shoes') {
        // Seed dots, leafy collar, bow, glossy highlight.
        [[-0.06, 0.02, 0.1], [0.065, 0.015, 0.09], [-0.03, 0.055, 0.115], [0.04, 0.06, 0.105],
          [side * 0.09, 0.03, 0.03]].forEach(([dx, dy, dz]) => {
          addMesh(mount, dSph(0.013), creamFabric, [dx, dy, dz], [0, 0, 0], [1, 1.35, 0.5]);
        });
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          addFeather(mount, [Math.cos(a) * 0.055, 0.075, -0.035 + Math.sin(a) * 0.05],
            mintGloss, greenMat, 0.09, [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9]);
        }
        addBow(mount, [0, 0.075, 0.055], redGloss, goldMat, 0.7);
      } else if (shoesId === 'rocket-boots') {
        // Nozzle ring, layered flame, rivets, warning stripe, side window.
        addMesh(mount, dCyl(0.055, 0.07, 0.05, 16), silverMat, [0, 0.0, -0.125],
          [Math.PI / 2, 0, 0]);
        addMesh(mount, dCone(0.032, 0.1, 12), yellowGloss, [0, 0, -0.19], [-Math.PI / 2, 0, 0]);
        addMesh(mount, dTorus(0.082, 0.013), redGloss, [0, 0.035, 0.02], [0.4, 0, 0], [1, 0.8, 1]);
        addMesh(mount, dCyl(0.032, 0.032, 0.02, 14), cyanGlassMat,
          [side * 0.09, 0.035, 0.03], [0, 0, Math.PI / 2]);
        addMesh(mount, dTorus(0.034, 0.008), goldMat, [side * 0.1, 0.035, 0.03],
          [0, Math.PI / 2, 0]);
        addLaces(mount, [0, 0.062, -0.04], orangeGloss, 2);
      } else if (shoesId === 'cloud-slippers') {
        // Extra cloud puffs, rainbow strap, star charm, stitched sole edge.
        addMesh(mount, dSph(0.05), whiteFabric, [-0.07, 0.03, 0.09], [0, 0, 0], [1, 0.75, 1]);
        addMesh(mount, dSph(0.05), whiteFabric, [0.07, 0.03, 0.09], [0, 0, 0], [1, 0.75, 1]);
        addMesh(mount, dTorus(0.07, 0.013), skyGloss, [0, 0.065, 0.0], [0.9, 0, 0], [1, 0.75, 1]);
        addMesh(mount, dTorus(0.07, 0.011), yellowGloss, [0, 0.075, -0.015], [0.9, 0, 0], [1, 0.75, 1]);
        addMesh(mount, starGeo(0.04, 0.018), glowGoldMat, [0, 0.1, 0.055], [0.5, 0, 0.15]);
        addMesh(mount, dSph(0.02), pinkFabric, [side * 0.06, 0.085, 0.07], [0, 0, 0], [1, 0.7, 0.6]);
      }
    });
  }

  // ---- Glasses ----------------------------------------------------------------
  if (accessoryId && accessoryId !== 'none') {
    const templeMat = accessoryId === 'star-shades' || accessoryId === 'star-glasses'
      ? goldMat
      : accessoryId === 'visor-goggles'
        ? secondaryMat
        : accessoryId === 'round-glasses'
          ? mainMat
          : pinkGloss;
    // Temple arms back to the ears, hinges and nose pads for every frame.
    [-1, 1].forEach((side) => {
      addMesh(faceMount, dCap(0.011, 0.3), templeMat, [side * 0.195, 0.035, -0.16],
        [Math.PI / 2, 0, side * 0.06]);
      addMesh(faceMount, dCap(0.011, 0.07), templeMat, [side * 0.2, 0.005, -0.325],
        [0.5, 0, 0]);
      addMesh(faceMount, dSph(0.018), goldMat, [side * 0.19, 0.04, -0.005]);
      addMesh(faceMount, dSph(0.016), trimMat, [side * 0.035, -0.025, 0.005],
        [0, side * 0.4, 0], [0.7, 1.2, 0.5]);
    });
    if (accessoryId === 'star-shades') {
      [-1, 1].forEach((side) => {
        addMesh(faceMount, starGeo(0.045, 0.02), glowGoldMat,
          [side * 0.185, 0.055, 0.03], [0, side * 0.35, 0.2]);
        addMesh(faceMount, dBox(0.1, 0.016, 0.012), trimMat,
          [side * 0.09, 0.038, 0.04], [0, side * 0.18, -0.35]);
      });
      addGem(faceMount, [0, 0.045, 0.045], rubyMat, 0.7);
    } else if (accessoryId === 'round-glasses') {
      [-1, 1].forEach((side) => {
        const lens = dCyl(0.062, 0.062, 0.008, 20);
        addMesh(faceMount, lens, cyanGlassMat, [side * 0.1, 0.01, 0.008],
          [Math.PI / 2, 0, 0]).castShadow = false;
        addMesh(faceMount, sparkleGeo(0.026), trimMat, [side * 0.075, 0.045, 0.02]);
      });
      addChain(faceMount, [-0.19, 0.02, -0.05], [-0.16, -0.22, -0.02], 0.01, goldMat, 5);
      addMesh(faceMount, starGeo(0.032, 0.015), glowGoldMat, [-0.155, -0.27, -0.01]);
    } else if (accessoryId === 'visor-goggles') {
      addMesh(faceMount, dBox(0.2, 0.014, 0.01), trimMat, [-0.03, 0.035, 0.075],
        [0, 0.1, -0.3]);
      addMesh(faceMount, sparkleGeo(0.032), glowCyanMat, [0.13, -0.02, 0.055], [0, 0.4, 0]);
      [-1, 1].forEach((side) => {
        addMesh(faceMount, dTorus(0.045, 0.011), goldMat, [side * 0.2, 0.01, -0.09],
          [0, Math.PI / 2, 0]);
        addGem(faceMount, [side * 0.205, 0.01, -0.09], sapphireMat, 0.6,
          [0, side * Math.PI / 2, 0]);
      });
      addMesh(faceMount, starGeo(0.04, 0.018), glowGoldMat, [0, 0.085, 0.05], [0.3, 0, 0]);
    } else if (accessoryId === 'heart-shades') {
      [-1, 1].forEach((side) => {
        addMesh(faceMount, heartGeo(0.075), pinkGloss, [side * 0.19, 0.06, 0.025],
          [0, side * 0.35, side * 0.2]);
        addMesh(faceMount, dSph(0.013), trimMat, [side * 0.085, 0.045, 0.055],
          [0, 0, 0], [1, 1, 0.5]);
      });
      addBow(faceMount, [0, 0.065, 0.04], pinkFabric, rubyMat, 0.62);
    } else if (accessoryId === 'star-glasses') {
      [-1, 1].forEach((side) => {
        addMesh(faceMount, sparkleGeo(0.03), glowGoldMat, [side * 0.17, 0.085, 0.035],
          [0, side * 0.3, 0]);
        addGem(faceMount, [side * 0.105, -0.055, 0.04], amethystMat, 0.55);
      });
      addChain(faceMount, [-0.08, -0.05, 0.04], [0.08, -0.05, 0.04], 0.035, goldMat, 6);
      addMesh(faceMount, moonGeo(0.032), glowGoldMat, [0, -0.115, 0.045], [0, 0, -0.4]);
    } else if (accessoryId === 'cat-eye-glasses') {
      [-1, 1].forEach((side) => {
        addGem(faceMount, [side * 0.215, 0.075, 0.03], rubyMat, 0.6, [0, side * 0.4, 0]);
        addMesh(faceMount, dSph(0.012), trimMat, [side * 0.08, 0.04, 0.035],
          [0, 0, 0], [1, 1, 0.5]);
        addMesh(faceMount, heartGeo(0.055), pinkGloss, [side * 0.16, -0.045, 0.03],
          [0, side * 0.3, 0]);
      });
      addBow(faceMount, [0, 0.05, 0.035], pinkFabric, goldMat, 0.55);
    }
  }

  // ---- Back -------------------------------------------------------------------
  if (!isFullSuit) {
    if (backId === 'mini-backpack') {
      // Rounded flap, front zipper, side pockets, top handle, charm, stitching.
      addMesh(backMount, dSph(0.16), secondaryMat, [0, 0.1, -0.1], [0.35, 0, 0],
        [0.95, 0.62, 0.62]);
      addZipper(backMount, [0, -0.02, -0.185], 0.16, trimMat);
      addStitchCircle(backMount, [0, -0.07, -0.185], 0.085, creamFabric, 12, 0.72);
      [-1, 1].forEach((side) => {
        addPocket(backMount, [side * 0.155, -0.06, -0.08], trimMat, secondaryMat, 0.85,
          side * Math.PI / 2);
        addMesh(backMount, dTorus(0.045, 0.013), trimMat, [side * 0.09, 0.17, -0.04],
          [0, side * 0.3, 0]);
      });
      addMesh(backMount, dTorus(0.055, 0.014, Math.PI), leatherMat, [0, 0.16, -0.08]);
      addPatch(backMount, [0, 0.1, -0.2], pinkFabric, 'heart', redGloss, 0.95, Math.PI);
      addChain(backMount, [0.13, 0.08, -0.15], [0.18, -0.08, -0.14], 0.01, goldMat, 5);
      addBell(backMount, [0.185, -0.14, -0.14], 0.85);
    } else if (backId === 'angel-wings') {
      // Three layered feather rows over the base vanes + gold shoulder gems.
      [-1, 1].forEach((side) => {
        for (let i = 0; i < 3; i++) {
          addFeather(backMount,
            [side * (0.14 + i * 0.075), 0.1 - i * 0.015, -0.105 - i * 0.008],
            whiteFabric, makeFabric('#BAE6FD'), 0.3 - i * 0.03,
            [0.12, side * -0.3, side * (1.25 - i * 0.22)]);
        }
        for (let i = 0; i < 2; i++) {
          addFeather(backMount,
            [side * (0.12 + i * 0.07), -0.03 - i * 0.02, -0.11],
            makeFabric('#E0F2FE'), goldMat, 0.22 - i * 0.025,
            [0.1, side * -0.3, side * (1.05 - i * 0.2)]);
        }
        addGem(backMount, [side * 0.07, 0.08, -0.1], sapphireMat, 0.8, [0, Math.PI, 0]);
        addMesh(backMount, sparkleGeo(0.035), glowGoldMat, [side * 0.36, 0.2, -0.12],
          [0, Math.PI, 0]);
      });
      addMesh(backMount, heartGeo(0.1), pinkGloss, [0, 0.02, -0.12], [0, Math.PI, 0]);
    } else if (backId === 'windup-key') {
      // Bow-shaped key loops, hub gem, engraved ring, dangling star.
      [-1, 1].forEach((side) => {
        addMesh(backMount, dSph(0.075), goldMat, [side * 0.085, side * 0.085, -0.185],
          [0, 0, side * 0.7], [1.45, 0.72, 0.38]);
        addMesh(backMount, dSph(0.04), roseGoldMat, [side * 0.09, side * 0.09, -0.205],
          [0, 0, side * 0.7], [1.4, 0.65, 0.3]);
      });
      addMesh(backMount, dCyl(0.045, 0.045, 0.05, 16), roseGoldMat, [0, 0, -0.17],
        [Math.PI / 2, 0, 0]);
      addGem(backMount, [0, 0, -0.205], rubyMat, 0.9, [0, Math.PI, 0]);
      addMesh(backMount, dTorus(0.16, 0.01), goldMat, [0, 0, -0.13]);
      addChain(backMount, [0.1, -0.12, -0.17], [0.16, -0.24, -0.16], 0.01, goldMat, 4);
      addMesh(backMount, starGeo(0.04, 0.018), glowGoldMat, [0.17, -0.29, -0.16],
        [0, Math.PI, 0.2]);
    } else if (backId === 'butterfly-wings') {
      // Vein lines, gradient spots, antennae with pearls, sparkle trail.
      [-1, 1].forEach((side) => {
        addSeamLine(backMount, [side * 0.05, 0.05, -0.115], [side * 0.34, 0.22, -0.115],
          trimMat, 5);
        addSeamLine(backMount, [side * 0.05, -0.02, -0.115], [side * 0.3, -0.16, -0.115],
          trimMat, 5);
        addMesh(backMount, dSph(0.032), purpleGloss, [side * 0.22, 0.06, -0.115],
          [0, 0, 0], [1, 1, 0.35]);
        addMesh(backMount, dSph(0.026), yellowGloss, [side * 0.26, -0.13, -0.11],
          [0, 0, 0], [1, 1, 0.35]);
        addMesh(backMount, dCap(0.008, 0.12), purpleMat, [side * 0.05, 0.28, -0.07],
          [0, 0, -side * 0.55]);
        addMesh(backMount, dSph(0.022), pearlDetailMat, [side * 0.1, 0.35, -0.07]);
        addMesh(backMount, sparkleGeo(0.03), glowPinkMat, [side * 0.38, -0.02, -0.1],
          [0, Math.PI, 0]);
      });
      addMesh(backMount, dTorus(0.045, 0.012), goldMat, [0, 0.02, -0.115]);
      addGem(backMount, [0, 0.02, -0.13], amethystMat, 0.75, [0, Math.PI, 0]);
    } else if (backId === 'rocket-jetpack') {
      // Panel seams, rivets, fins, gauge, layered exhaust, warning stripes.
      addMesh(backMount, dTorus(0.115, 0.013), redGloss, [0, 0.12, -0.1], [Math.PI / 2, 0, 0]);
      addMesh(backMount, dTorus(0.115, 0.013), trimMat, [0, -0.12, -0.1], [Math.PI / 2, 0, 0]);
      [-1, 1].forEach((side) => {
        addMesh(backMount, leafGeo(0.2, 0.09), redGloss, [side * 0.17, -0.16, -0.1],
          [0, side * 0.2, side * 0.5]);
        addMesh(backMount, dCone(0.035, 0.1, 12), orangeGloss, [side * 0.15, -0.24, -0.09],
          [0, 0, Math.PI]);
        addMesh(backMount, dSph(0.016), silverMat, [side * 0.08, 0.16, -0.19]);
        addMesh(backMount, dSph(0.016), silverMat, [side * 0.08, -0.16, -0.19]);
      });
      addMesh(backMount, dCyl(0.032, 0.032, 0.02, 14), trimMat, [0.07, -0.06, -0.2],
        [Math.PI / 2, 0, 0]);
      addMesh(backMount, dBox(0.008, 0.04, 0.01), redGloss, [0.07, -0.055, -0.215],
        [0, 0, -0.7]);
      addMesh(backMount, starGeo(0.045, 0.018), glowGoldMat, [-0.07, -0.07, -0.2],
        [0, Math.PI, 0.2]);
      addMesh(backMount, dCone(0.045, 0.14, 12), yellowGloss, [0, -0.32, -0.1], [0, 0, Math.PI]);
    } else if (backId === 'turtle-shell') {
      // Hex plate ring, stitched rim, leaf sprout, side straps with buckles.
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const plate = dCyl(0.055, 0.055, 0.03, 6);
        addMesh(backMount, plate, i % 2 ? greenMat : mintGloss,
          [Math.cos(a) * 0.145, Math.sin(a) * 0.16, -0.195], [Math.PI / 2, 0, a]);
      }
      addStitchCircle(backMount, [0, 0, -0.2], 0.225, creamFabric, 16, 1.12);
      addFeather(backMount, [0.06, 0.3, -0.12], mintGloss, greenMat, 0.15, [0.3, 0, -0.55]);
      [-1, 1].forEach((side) => {
        addMesh(backMount, dBox(0.05, 0.16, 0.02), leatherMat, [side * 0.24, -0.05, -0.05],
          [0, side * 0.5, side * 0.15]);
        addBuckle(backMount, [side * 0.26, -0.05, -0.02], goldMat, 0.75);
      });
      addMesh(backMount, dSph(0.035), pinkFabric, [0, 0, -0.235], [0, 0, 0], [1.3, 0.8, 0.5]);
    }
  }

  // ---- Hand props ---------------------------------------------------------------
  if (handId === 'party-flag') {
    // Waving pennant overlay, star emblem, fringe, finial ball, grip wrap.
    addMesh(leftHandMount, leafGeo(0.24, 0.13), secondaryMat, [0.1, 0.28, 0.095],
      [0.25, 0, -Math.PI / 2]);
    addMesh(leftHandMount, starGeo(0.045, 0.018), glowGoldMat, [0.07, 0.28, 0.11],
      [0.25, 0, 0.15]);
    addFringe(leftHandMount, [0.19, 0.24, 0.1], 0.02, goldMat, 3, 0.05);
    addMesh(leftHandMount, dSph(0.028), goldMat, [0, 0.37, 0.095]);
    addMesh(leftHandMount, dTorus(0.024, 0.009), leatherMat, [0, 0.02, 0.025], [0.25, 0, 0]);
    addMesh(leftHandMount, dTorus(0.024, 0.009), leatherMat, [0, -0.03, 0.015], [0.25, 0, 0]);
    addBow(leftHandMount, [0, 0.12, 0.07], pinkFabric, goldMat, 0.7);
  } else if (handId === 'star-wand') {
    // Proper five-point star, gem core, ribbon streamers, sparkle trail.
    addMesh(leftHandMount, starGeo(0.095, 0.035), glowGoldMat, [0, 0.35, 0.1], [0.15, 0, 0.1]);
    addGem(leftHandMount, [0, 0.35, 0.13], rubyMat, 0.85);
    addMesh(leftHandMount, dTorus(0.028, 0.01), pinkGloss, [0, 0.08, 0.055], [0.25, 0, 0]);
    addMesh(leftHandMount, dTorus(0.028, 0.01), skyGloss, [0, 0.015, 0.04], [0.25, 0, 0]);
    [-1, 1].forEach((side) => {
      addMesh(leftHandMount, dBox(0.04, 0.16, 0.012), side < 0 ? pinkFabric : skyMat,
        [side * 0.045, 0.2, 0.06], [0.2, 0, side * 0.3]);
      addMesh(leftHandMount, sparkleGeo(0.032), glowGoldMat,
        [side * 0.11, 0.42, 0.1], [0, side * 0.3, 0]);
    });
    addBow(leftHandMount, [0, 0.26, 0.085], pinkFabric, goldMat, 0.75);
  } else if (handId === 'candy-lollipop') {
    // Concentric swirl rings, wrapper bow, sparkle sugar dots, striped stick.
    addMesh(leftHandMount, dTorus(0.088, 0.017), pinkGloss, [0, 0.3, 0.105]);
    addMesh(leftHandMount, dTorus(0.038, 0.014), redGloss, [0, 0.3, 0.108]);
    addMesh(leftHandMount, dSph(0.024), trimMat, [0, 0.3, 0.11], [0, 0, 0], [1, 1, 0.6]);
    [[-0.07, 0.36], [0.075, 0.35], [-0.06, 0.23], [0.065, 0.24]].forEach(([dx, dy]) => {
      addMesh(leftHandMount, sparkleGeo(0.024), trimMat, [dx, dy, 0.11]);
    });
    addBow(leftHandMount, [0, 0.17, 0.075], pinkFabric, goldMat, 0.85);
    [0.05, 0.1].forEach((gy) => {
      addMesh(leftHandMount, dTorus(0.022, 0.008), pinkGloss, [0, gy, 0.045], [0.22, 0, 0]);
    });
  } else if (handId === 'bubble-wand') {
    // Heart-shaped inner ring, grip beads, extra iridescent bubbles.
    addMesh(leftHandMount, heartGeo(0.11), pinkGloss, [0, 0.32, 0.09], [0.25, 0, 0]);
    addMesh(leftHandMount, dSph(0.04), bubbleMat, [0.14, 0.36, 0.1]).castShadow = false;
    addMesh(leftHandMount, dSph(0.028), bubbleMat, [-0.13, 0.48, 0.08]).castShadow = false;
    addMesh(leftHandMount, sparkleGeo(0.028), trimMat, [0.1, 0.47, 0.13]);
    [0.02, 0.07, 0.12].forEach((gy, i) => {
      addMesh(leftHandMount, dSph(0.022), [pinkGloss, skyGloss, yellowGloss][i],
        [0, gy, 0.035 + gy * 0.2]);
    });
    addBow(leftHandMount, [0, 0.2, 0.07], skyMat, goldMat, 0.7);
  } else if (handId === 'ice-cream') {
    // Waffle cross-hatch, drip edge, wafer stick, more sprinkles, cherry stem.
    for (let i = 0; i < 3; i++) {
      addMesh(leftHandMount, dTorus(0.055 - i * 0.014, 0.007), makeFabric('#7A4A21'),
        [0, 0.13 + i * 0.045, 0.055], [Math.PI / 2.15, 0, 0]);
    }
    addScallopHem(leftHandMount, 0.075, 0.27, pinkFabric, 9, 1, 0.028);
    addMesh(leftHandMount, dCyl(0.016, 0.016, 0.16, 10), makeFabric('#E8C39A'),
      [0.075, 0.42, 0.06], [0.15, 0, -0.5]);
    addMesh(leftHandMount, dCap(0.006, 0.05), greenMat, [0.035, 0.53, 0.08], [0, 0, -0.5]);
    [[-0.06, 0.38, 0.12, redGloss], [0.07, 0.34, 0.11, purpleGloss],
      [-0.02, 0.46, 0.13, orangeGloss], [0.05, 0.44, 0.12, mintGloss]].forEach(
      ([dx, dy, dz, mat]) => {
        addMesh(leftHandMount, dCap(0.007, 0.025), mat as THREE.Material,
          [dx as number, dy as number, dz as number], [0.4, 0, 0.8]);
      });
    addBow(leftHandMount, [0, 0.16, 0.1], pinkFabric, goldMat, 0.65);
  } else if (handId === 'toy-microphone') {
    // Mesh grille rings, power button, music notes, grip bands, tassel.
    [0.24, 0.3, 0.36].forEach((gy, i) => {
      addMesh(leftHandMount, dTorus(0.082 - Math.abs(i - 1) * 0.014, 0.008), silverMat,
        [0, gy, 0.085 - Math.abs(i - 1) * 0.006], [Math.PI / 2.2, 0, 0]);
    });
    addMesh(leftHandMount, dSph(0.018), redGloss, [0, 0.12, 0.085], [0, 0, 0], [1, 1, 0.6]);
    addMesh(leftHandMount, dTorus(0.04, 0.01), goldMat, [0, 0.03, 0.045], [0.25, 0, 0]);
    addMesh(leftHandMount, dTorus(0.04, 0.01), pinkGloss, [0, -0.03, 0.03], [0.25, 0, 0]);
    [-1, 1].forEach((side) => {
      addMesh(leftHandMount, dSph(0.026), side < 0 ? pinkGloss : skyGloss,
        [side * 0.13, 0.4, 0.1], [0, 0, side * 0.3], [1.25, 0.85, 0.6]);
      addMesh(leftHandMount, dCap(0.008, 0.07), side < 0 ? pinkGloss : skyGloss,
        [side * 0.16, 0.46, 0.1]);
      addMesh(leftHandMount, sparkleGeo(0.028), glowGoldMat, [side * 0.1, 0.52, 0.1]);
    });
    addFringe(leftHandMount, [0, -0.08, 0.02], 0.03, purpleGloss, 3, 0.05);
  }

  // ---- Special ------------------------------------------------------------------
  if (specialId === 'floating-halo') {
    addMesh(specialMount, dTorus(0.235, 0.016), glowGoldMat, [0, 0.96, 0.01],
      [Math.PI / 2, 0, 0]).castShadow = false;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addMesh(specialMount, sparkleGeo(0.032), glowGoldMat,
        [Math.cos(a) * 0.28, 0.96, 0.01 + Math.sin(a) * 0.28], [0, -a, 0]).castShadow = false;
    }
    addChain(specialMount, [0.2, 0.94, 0.2], [0.26, 0.78, 0.24], 0.005, goldMat, 4);
    addMesh(specialMount, starGeo(0.04, 0.018), glowGoldMat, [0.27, 0.72, 0.25]);
    addGem(specialMount, [0, 0.96, 0.3], rubyMat, 0.8);
  } else if (specialId === 'orbit-stars') {
    // Orbit ring, proper star shapes, trailing sparkles, moon companion.
    addMesh(specialMount, dTorus(0.56, 0.008), goldMat, [0, 0.52, 0.06],
      [Math.PI / 2.25, 0, 0.12], [1, 0.55, 1]).castShadow = false;
    [-1, 1].forEach((side) => {
      addMesh(specialMount, starGeo(0.085, 0.035), side < 0 ? glowGoldMat : pinkGloss,
        [side * 0.56, 0.52, 0.1], [0, side * 0.3, side * 0.15]);
      addGem(specialMount, [side * 0.56, 0.52, 0.145], side < 0 ? rubyMat : sapphireMat, 0.7);
      addMesh(specialMount, sparkleGeo(0.035), trimMat, [side * 0.44, 0.68, 0.05]);
      addMesh(specialMount, sparkleGeo(0.028), glowGoldMat, [side * 0.66, 0.36, 0.02]);
    });
    addMesh(specialMount, moonGeo(0.055), glowGoldMat, [0, 0.98, -0.05], [0, 0, -0.4]);
  } else if (specialId === 'rainbow-orbit') {
    // Full rainbow set, cloud puffs at ring ends, star charms.
    addMesh(specialMount, dTorus(0.29, 0.015, Math.PI * 2), purpleGloss, [0, 0.58, 0],
      [0.42 + Math.PI / 2, 0, 0.1]).castShadow = false;
    addMesh(specialMount, dTorus(0.57, 0.015, Math.PI * 2), skyGloss, [0, 0.58, 0],
      [0.5 + Math.PI / 2, 0, 0.1]).castShadow = false;
    [-1, 1].forEach((side) => {
      addMesh(specialMount, dSph(0.055), whiteFabric, [side * 0.5, 0.42, 0.16],
        [0, 0, 0], [1.4, 0.75, 0.9]);
      addMesh(specialMount, dSph(0.04), whiteFabric, [side * 0.56, 0.47, 0.16],
        [0, 0, 0], [1.2, 0.75, 0.9]);
      addMesh(specialMount, starGeo(0.04, 0.018), glowGoldMat, [side * 0.34, 0.86, 0.05],
        [0, side * 0.3, 0.2]);
    });
    addMesh(specialMount, heartGeo(0.1), pinkGloss, [0, 0.95, 0.02]);
  } else if (specialId === 'bubble-orbit') {
    // Highlight dots, heart bubble, pearl bubbles, sparkle accents.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const scale = 0.7 + (i % 3) * 0.3;
      addMesh(specialMount, dSph(0.014), trimMat,
        [Math.cos(a) * 0.52 - 0.02 * scale, 0.58 + Math.sin(a * 2) * 0.16,
          Math.sin(a) * 0.3 + 0.04 * scale]).castShadow = false;
    }
    addMesh(specialMount, heartGeo(0.14), bubbleMat, [0, 0.98, 0.02]).castShadow = false;
    addMesh(specialMount, dSph(0.032), pearlDetailMat, [-0.62, 0.8, 0.05]);
    addMesh(specialMount, dSph(0.026), pearlDetailMat, [0.62, 0.78, 0.05]);
    addMesh(specialMount, sparkleGeo(0.035), glowCyanMat, [0.3, 0.95, 0.08]);
    addMesh(specialMount, sparkleGeo(0.03), glowPinkMat, [-0.32, 0.92, 0.08]);
  } else if (specialId === 'mini-planets') {
    // Planet bands, craters, second ring, comet tail, star field.
    addMesh(specialMount, dTorus(0.112, 0.014), pinkGloss, [-0.56, 0.7, 0.02],
      [Math.PI / 2.3, 0, 0.25]);
    addMesh(specialMount, dTorus(0.11, 0.012), skyGloss, [-0.56, 0.64, 0.02],
      [Math.PI / 2.3, 0, 0.25]);
    [[0.52, 0.5, 0.12], [0.6, 0.42, 0.11], [0.56, 0.53, 0.1]].forEach(([cx, cy, cz]) => {
      addMesh(specialMount, dSph(0.02), makeFabric('#C2610F'), [cx, cy, cz],
        [0, 0, 0], [1, 1, 0.45]);
    });
    addMesh(specialMount, dTorus(0.125, 0.013), silverMat, [0.56, 0.46, 0.05],
      [1.3, 0.2, 0]);
    addMesh(specialMount, dCone(0.035, 0.18, 12), glowCyanMat, [0.78, 0.66, 0.02],
      [0, 0, -2.2]).castShadow = false;
    addMesh(specialMount, dSph(0.032), glowCyanMat, [0.7, 0.6, 0.05]).castShadow = false;
    [[-0.2, 1.0], [0.25, 0.9], [-0.68, 0.35], [0.68, 0.2]].forEach(([sx, sy]) => {
      addMesh(specialMount, sparkleGeo(0.03), glowGoldMat, [sx, sy, 0.0]);
    });
  } else if (specialId === 'champion-aura') {
    // Laurel leaves, crown sparkle, gem ring, ribbon tails.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addFeather(specialMount,
        [Math.cos(a) * 0.32, 0.94, 0.01 + Math.sin(a) * 0.32],
        goldMat, roseGoldMat, 0.11, [Math.PI / 2.4, -a, 0.5]);
    }
    addGem(specialMount, [0, 0.96, 0.32], rubyMat, 0.95);
    addGem(specialMount, [-0.3, 0.96, 0.01], sapphireMat, 0.8, [0, -Math.PI / 2, 0]);
    addGem(specialMount, [0.3, 0.96, 0.01], sapphireMat, 0.8, [0, Math.PI / 2, 0]);
    addBow(specialMount, [0, 0.9, -0.3], redGloss, goldMat, 0.95, Math.PI);
    addMesh(specialMount, starGeo(0.055, 0.022), glowGoldMat, [0, 1.12, 0.01]);
  }

  return {
    dispose: () => {
      clearGroup(hatMount);
      clearGroup(faceMount);
      clearGroup(neckMount);
      clearGroup(backMount);
      clearGroup(torsoMount);
      clearGroup(waistMount);
      clearGroup(leftHipMount);
      clearGroup(rightHipMount);
      clearGroup(leftFootMount);
      clearGroup(rightFootMount);
      clearGroup(leftHandMount);
      clearGroup(rightHandMount);
      clearGroup(specialMount);
      clearGroup(leftShoulderMount);
      clearGroup(rightShoulderMount);
      clearGroup(leftElbowMount);
      clearGroup(rightElbowMount);
      clearGroup(leftKneeMount);
      clearGroup(rightKneeMount);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
