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
    const upperGeo = track(new THREE.CapsuleGeometry(0.108, 0.15, 8, 18));
    const foreGeo = track(new THREE.CapsuleGeometry(0.096, 0.13, 8, 18));
    const cuffGeo = track(new THREE.TorusGeometry(0.096, 0.026, 10, 20));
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
    const thighGeo = track(new THREE.CapsuleGeometry(0.13, 0.14, 8, 18));
    const shinGeo = track(new THREE.CapsuleGeometry(0.11, 0.14, 8, 18));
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

  // ---- One-piece mascot system -------------------------------------------
  // li: outfits must read as ONE garment, not assembled parts. Full suits
  // and hoods therefore cover the whole head with a single smooth shell
  // (the character's face is painted on that shell) and the body is one
  // continuous lathe onesie flowing into sleeves, legs, mittens and feet
  // in the same material, with a collar bridging head and body.
  const faceDarkMat = makeMat('#2B2430', 0.35);
  const blushMat = makeMat('#FF9EBB', 0.6);
  // Cute face painted on a head shell. Coordinates are hat-mount space:
  // head centre is y=-0.42, shell front is around z=0.46.
  const addShellFace = (
    opts: {
      eyeMat?: THREE.Material; eyeScale?: number; mouthMat?: THREE.Material;
      blush?: boolean; y?: number; z?: number; mouth?: 'smile' | 'o' | 'none';
    } = {},
  ) => {
    const cy = opts.y ?? -0.42;
    const fz = opts.z ?? 0.455;
    const eyeGeo = track(new THREE.SphereGeometry(0.042 * (opts.eyeScale ?? 1), 16, 12));
    const shineGeo = track(new THREE.SphereGeometry(0.013, 10, 8));
    [-1, 1].forEach((side) => {
      addMesh(hatMount, eyeGeo, opts.eyeMat ?? faceDarkMat,
        [side * 0.145, cy + 0.045, fz], [0, side * 0.18, 0], [0.85, 1.25, 0.4]);
      addMesh(hatMount, shineGeo, trimMat,
        [side * 0.132, cy + 0.075, fz + 0.018], [0, 0, 0], [1, 1, 0.5]);
      if (opts.blush !== false) {
        addMesh(hatMount, track(new THREE.SphereGeometry(0.055, 14, 12)), blushMat,
          [side * 0.245, cy - 0.085, fz - 0.055], [0, side * 0.55, 0], [1, 0.62, 0.32]);
      }
    });
    if ((opts.mouth ?? 'smile') === 'smile') {
      addMesh(hatMount, track(new THREE.TorusGeometry(0.052, 0.013, 8, 20, Math.PI)),
        opts.mouthMat ?? faceDarkMat, [0, cy - 0.085, fz + 0.005], [0, 0, Math.PI]);
    } else if (opts.mouth === 'o') {
      addMesh(hatMount, track(new THREE.SphereGeometry(0.032, 14, 12)),
        opts.mouthMat ?? faceDarkMat, [0, cy - 0.11, fz], [0, 0, 0], [0.85, 1.1, 0.4]);
    }
  };
  // Single smooth shell covering the WHOLE head (no face window, no rim).
  const addFullHead = (
    mat: THREE.Material,
    scale: Vec3 = [1.04, 1.07, 1.02],
    pos: Vec3 = [0, -0.42, 0.01],
  ) => {
    addMesh(hatMount, track(new THREE.SphereGeometry(0.455, 36, 28)), mat, pos, [0, 0, 0], scale);
  };
  // Skin-tone face panel fused into a hair shell (girl suits): one head,
  // hair behind/above, face in front, features painted on.
  const addHairHead = (hairMat: THREE.Material) => {
    addMesh(hatMount, track(new THREE.SphereGeometry(0.465, 36, 28)), hairMat,
      [0, -0.4, -0.05], [0.06, 0, 0], [1.08, 1.06, 1.02]);
    addMesh(hatMount, track(new THREE.SphereGeometry(0.42, 32, 24)),
      makeMat('#FFE3D3', 0.55), [0, -0.44, 0.07], [0, 0, 0], [0.9, 0.94, 0.88]);
    addShellFace({ y: -0.44, z: 0.435 });
  };
  // Hood with a REAL face opening (caterpillar / shark onesies): a single
  // shell with a front wedge cut out so the character's own face shows,
  // finished with a smooth rim tube fused along each cut edge. One garment,
  // no face window frame, no painted-on face.
  const doubleSide = (mat: THREE.Material): THREE.Material => {
    const clone = mat.clone();
    clone.side = THREE.DoubleSide;
    materials.push(clone);
    return clone;
  };
  let showCharacterFace = false;
  const addFaceOpeningHood = (
    mat: THREE.Material,
    opts: { radius?: number; gapHalfAngle?: number; rimMat?: THREE.Material } = {},
  ) => {
    const r = opts.radius ?? 0.5;
    const gap = opts.gapHalfAngle ?? 0.95;
    // Sphere phi: front (+z) is phi = PI/2, so start past the gap.
    const shellGeo = track(new THREE.SphereGeometry(
      r, 40, 30, Math.PI / 2 + gap, Math.PI * 2 - gap * 2));
    addMesh(hatMount, shellGeo, doubleSide(mat), [0, -0.42, -0.02], [0, 0, 0], [1.04, 1.06, 1.0]);
    // Rim tubes along both meridian cut edges, fused into the shell.
    [-1, 1].forEach((side) => {
      const phi = Math.PI / 2 + side * gap;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 14; i++) {
        const theta = 0.1 + (i / 14) * (Math.PI - 0.2);
        pts.push(new THREE.Vector3(
          -r * 1.04 * Math.cos(phi) * Math.sin(theta),
          -0.42 + r * 1.06 * Math.cos(theta),
          -0.02 + r * Math.sin(phi) * Math.sin(theta),
        ));
      }
      const rimGeo = track(new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(pts), 28, 0.042, 10));
      addMesh(hatMount, rimGeo, opts.rimMat ?? mat);
    });
    showCharacterFace = true;
  };
  // Continuous onesie body: one lathe from collar to below the hips,
  // same-material sleeves/legs/mittens/feet, optional flush belly panel.
  const addOnesie = (
    mat: THREE.Material,
    opts: {
      bellyMat?: THREE.Material; cuffMat?: THREE.Material;
      legMat?: THREE.Material; mittenMat?: THREE.Material; footMat?: THREE.Material;
    } = {},
  ) => {
    const profile: Array<[number, number]> = [
      [0.16, -0.34], [0.27, -0.28], [0.335, -0.14], [0.352, 0.02],
      [0.345, 0.16], [0.318, 0.3], [0.268, 0.41], [0.2, 0.48], [0.145, 0.515],
    ];
    const bodyGeo = track(new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)), 36));
    bodyGeo.scale(1.02, 1, 0.95);
    addMesh(torsoMount, bodyGeo, mat);
    // Collar ring bridging body and head shell so there is no neck gap.
    addMesh(neckMount, flatTorusGeo(0.185, 0.075), mat, [0, 0.03, 0.01]);
    if (opts.bellyMat) {
      addMesh(torsoMount, track(new THREE.SphereGeometry(1, 28, 20)), opts.bellyMat,
        [0, 0.05, 0.2], [0, 0, 0], [0.205, 0.34, 0.155]);
    }
    addSleeves(mat, opts.cuffMat ?? mat);
    addSuitLegs(opts.legMat ?? mat);
    addMittens(opts.mittenMat ?? mat);
    // Suit feet in the same material, fused over the shoes.
    const footGeo = track(new THREE.CapsuleGeometry(0.102, 0.13, 8, 18));
    footGeo.rotateX(Math.PI / 2);
    footGeo.scale(1.1, 0.82, 1.12);
    [leftFootMount, rightFootMount].forEach((mount) => {
      addMesh(mount, footGeo, opts.footMat ?? mat, [0, 0.005, 0.012]);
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

  // ---- 壢中制服 / 運動服 helpers -------------------------------------------
  // Faithful to li's photos, built as one garment each: a continuous torso
  // shell with the collar, placket, pocket and badge fused onto it, short
  // sleeves flowing from the shoulders (forearms bare, as in the photos).
  const lichungBlue = makeFabric('#1D4ED8');
  const lichungNavy = makeFabric('#1E2A4A');
  const lichungWhite = makeFabric('#F8FAFC');
  // Short sleeves: upper-arm wrap + cuff ring at the elbow, optional stripe.
  const addShortSleeves = (
    mat: THREE.Material, cuffMat: THREE.Material = mat,
    stripeMat?: THREE.Material,
  ) => {
    const upperGeo = track(new THREE.CapsuleGeometry(0.112, 0.14, 8, 18));
    const cuffGeo = track(new THREE.TorusGeometry(0.1, 0.028, 10, 20));
    cuffGeo.rotateX(Math.PI / 2);
    [leftShoulderMount, rightShoulderMount].forEach((mount) => {
      addMesh(mount, upperGeo, mat, [0, -0.07, 0]);
    });
    [leftElbowMount, rightElbowMount].forEach((mount) => {
      addMesh(mount, cuffGeo, cuffMat, [0, 0.015, 0]);
      if (stripeMat) {
        const stripeGeo = track(new THREE.TorusGeometry(0.104, 0.013, 8, 20));
        stripeGeo.rotateX(Math.PI / 2);
        addMesh(mount, stripeGeo, stripeMat, [0, 0.065, 0]);
        addMesh(mount, stripeGeo, stripeMat, [0, 0.1, 0]);
      }
    });
  };
  // Simplified red shield school badge, fused flat onto the chest pocket.
  const addSchoolBadge = (parent: THREE.Group, pos: Vec3, rotY = 0) => {
    const badge = new THREE.Group();
    badge.position.set(pos[0], pos[1], pos[2]);
    badge.rotation.y = rotY;
    parent.add(badge);
    const shield = (w: number, h: number) => {
      const sh = new THREE.Shape();
      sh.moveTo(-w / 2, h / 2);
      sh.lineTo(w / 2, h / 2);
      sh.lineTo(w / 2, -h * 0.12);
      sh.quadraticCurveTo(w / 2, -h / 2, 0, -h / 2);
      sh.quadraticCurveTo(-w / 2, -h / 2, -w / 2, -h * 0.12);
      sh.closePath();
      return extrudeShape(sh, 0.012);
    };
    addMesh(badge, shield(0.072, 0.088), makeFabric('#B91C1C'));
    addMesh(badge, shield(0.056, 0.072), makeFabric('#FFF7E6'), [0, 0.002, 0.008]);
    addMesh(badge, dBox(0.04, 0.012, 0.008), makeFabric('#B91C1C'), [0, 0.024, 0.016]);
    addMesh(badge, dSph(0.011), makeFabric('#B91C1C'), [0, -0.008, 0.016], [0, 0, 0], [1, 1.25, 0.6]);
    return badge;
  };
  // Left-chest pocket with the badge on it, tangent to the torso shell.
  const addChestPocket = (mat: THREE.Material) => {
    const pocket = new THREE.Group();
    pocket.position.set(0.155, 0.255, 0.252);
    pocket.rotation.set(-0.1, 0.52, 0);
    torsoMount.add(pocket);
    addMesh(pocket, dBox(0.115, 0.125, 0.03), mat, [0, 0, 0]);
    addMesh(pocket, dBox(0.12, 0.03, 0.034), mat, [0, 0.055, 0.002]);
    addSchoolBadge(pocket, [0, -0.005, 0.016]);
  };
  // Button placket following the torso front slope, buttons fused on it.
  const addShirtPlacket = (mat: THREE.Material, buttonMat: THREE.Material) => {
    const placket = new THREE.Group();
    placket.position.set(0, 0.19, 0.295);
    placket.rotation.x = -0.19;
    torsoMount.add(placket);
    addMesh(placket, dBox(0.05, 0.46, 0.014), mat, [0, 0, 0]);
    [-0.17, -0.06, 0.05, 0.16].forEach((by) => {
      addButton(placket, [0, by, 0.012], buttonMat, 0.017);
    });
  };
  // Tiny dark chest lettering （壢中） suggested with three fused strokes.
  const addChestMark = (mat: THREE.Material, pos: Vec3 = [0.155, 0.3, 0.262]) => {
    const mark = new THREE.Group();
    mark.position.set(pos[0], pos[1], pos[2]);
    mark.rotation.set(-0.14, 0.52, 0);
    torsoMount.add(mark);
    [-0.026, 0, 0.026].forEach((mx) => {
      addMesh(mark, dBox(0.016, 0.026, 0.008), mat, [mx, 0, 0]);
    });
  };

  // Full mascot suits live in the outfit slot and render their own hood,
  // so the separate hat slot is suppressed while one is worn.
  // Legacy save compat: 奶蛋 used to be a full-body suit in the outfit
  // slot; it is now a head hood, so old saves render the hood and keep
  // their normal top/pants/shoes instead of the egg body.
  const legacyNaidanSuit = cosmetics.outfitId === 'naidan-suit';
  const outfitId = legacyNaidanSuit ? 'none' : (cosmetics.outfitId ?? 'none');
  const isFullSuit = [
    'shark-suit', 'caterpillar-suit', 'rainbow-horn-suit',
    'moon-warrior-suit', 'black-cat-suit', 'guava-suit', 'wizard-robe-suit',
    'zombie-suit',
  ].includes(outfitId);

  // 1. HAT (suppressed while a full mascot suit provides its own hood)
  const hatId = isFullSuit
    ? 'none'
    : legacyNaidanSuit
      ? 'naidan-hood'
      : (cosmetics.hatId ?? 'none');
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
    // One-piece spinning-top head: the whole head becomes a smooth blue
    // blade disc with an integrated serrated ring; face painted on front.
    const bladeBlue = makeGlossy('#2563EB');
    const bladeDark = makeGlossy('#1E40AF');
    const bladeSilver = makeMat('#CBD5E1', 0.25, 0.7);
    addFullHead(bladeBlue, [1.06, 1.04, 0.98]);
    // Integrated blade ring fused around the head silhouette.
    addMesh(hatMount, track(new THREE.TorusGeometry(0.47, 0.085, 14, 44)), bladeDark,
      [0, -0.42, -0.02], [0, 0, 0], [1, 1.04, 0.8]);
    addMesh(hatMount, track(new THREE.TorusGeometry(0.47, 0.03, 10, 44)), bladeSilver,
      [0, -0.42, 0.045], [0, 0, 0], [1, 1.04, 1]);
    // Smooth swept teeth merged into the ring (no floating parts).
    const toothGeo = track(new THREE.ConeGeometry(0.085, 0.22, 4));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      addMesh(hatMount, toothGeo, i % 2 ? bladeBlue : bladeSilver,
        [Math.cos(a) * 0.53, -0.42 + Math.sin(a) * 0.55, -0.02],
        [0, 0, a - Math.PI / 2 + 0.45], [1, 1, 0.5]);
    }
    // Energy core on the forehead, flush with the shell.
    addMesh(hatMount, track(new THREE.SphereGeometry(0.075, 18, 14)), goldMat,
      [0, -0.13, 0.4], [0.35, 0, 0], [1, 1, 0.45]);
    addShellFace({ z: 0.445 });
    hatMount.rotation.set(0, 0, 0);
  } else if (hatId === 'dumpling-hood') {
    // One-piece golden dumpling head: single smooth pastry shell covering
    // the whole head, one fused pleated seam over the top, face on front.
    const crustMat = makeGlossy('#E8A33D');
    const crustLight = makeGlossy('#F6C453');
    addFullHead(crustMat, [1.1, 1.02, 1.0]);
    // Lighter baked top fused into the shell.
    addMesh(hatMount, track(new THREE.SphereGeometry(0.455, 36, 28)), crustLight,
      [0, -0.34, -0.02], [0, 0, 0], [1.06, 0.92, 0.97]);
    // Single continuous pleated seam: one smooth ridge arc over the crown.
    addMesh(hatMount, track(new THREE.TorusGeometry(0.4, 0.055, 12, 36, Math.PI)),
      crustMat, [0, -0.36, 0.02], [0, Math.PI / 2, 0], [1, 1, 1]);
    addMesh(hatMount, track(new THREE.TorusGeometry(0.4, 0.032, 10, 36, Math.PI)),
      crustLight, [0, -0.35, 0.02], [0, Math.PI / 2, 0]);
    // Crimped pleats fused along the seam, like a real dumpling edge.
    const pleatGeo = track(new THREE.SphereGeometry(0.052, 14, 12));
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI;
      addMesh(hatMount, pleatGeo, i % 2 ? crustLight : crustMat,
        [0, -0.36 + Math.sin(a) * 0.42, 0.02 + Math.cos(a) * 0.4],
        [a, 0, 0], [0.55, 1, 1]);
    }
    addShellFace({ z: 0.45 });
    hatMount.rotation.set(0, 0, 0);
  } else if (hatId === 'oyster-baby-hood') {
    // Oyster baby after li's reference: the WHOLE head becomes the oyster
    // baby — one cream shell form, dark shell edge around the silhouette,
    // two dot eyes, and a pacifier mouth. No original face shows.
    const shellCream = makeGlossy('#FFF3E0');
    const shellEdge = makeMat('#8A6D5C', 0.5);
    const shellShade = makeGlossy('#F3DFC8');
    // Main shell body covering the entire head.
    addFullHead(shellCream, [1.08, 1.05, 1.0]);
    // Soft shaded lower shell fused into the form.
    addMesh(hatMount, track(new THREE.SphereGeometry(0.455, 36, 28)), shellShade,
      [0, -0.52, -0.03], [0, 0, 0], [1.05, 0.9, 0.97]);
    // Dark shell edge: one smooth rim following the head silhouette.
    addMesh(hatMount, track(new THREE.TorusGeometry(0.475, 0.038, 12, 48)), shellEdge,
      [0, -0.42, -0.04], [0, 0, 0], [1.02, 1.05, 1]);
    // Two small dot eyes.
    const dotGeo = track(new THREE.SphereGeometry(0.03, 14, 12));
    [-1, 1].forEach((side) => {
      addMesh(hatMount, dotGeo, faceDarkMat,
        [side * 0.15, -0.36, 0.455], [0, side * 0.18, 0], [0.9, 1.15, 0.45]);
      // Faint baby blush, flush with the shell.
      addMesh(hatMount, track(new THREE.SphereGeometry(0.055, 14, 12)), blushMat,
        [side * 0.26, -0.52, 0.4], [0, side * 0.55, 0], [1, 0.62, 0.3]);
    });
    // Pacifier mouth: yellow ring + white nipple head, centred.
    addMesh(hatMount, track(new THREE.TorusGeometry(0.085, 0.028, 12, 28)),
      makeGlossy('#FFC93C'), [0, -0.58, 0.44], [0.15, 0, 0]);
    addMesh(hatMount, track(new THREE.SphereGeometry(0.062, 18, 14)), trimMat,
      [0, -0.58, 0.47], [0, 0, 0], [1, 1, 0.75]);
    addMesh(hatMount, track(new THREE.SphereGeometry(0.03, 14, 12)),
      makeGlossy('#FFD968'), [0, -0.58, 0.52], [0, 0, 0], [1, 1, 0.7]);
    hatMount.rotation.set(0, 0, 0);
  } else if (hatId === 'naidan-hood') {
    // 奶蛋頭套: ONLY the head becomes the yellow egg (big green eyes,
    // tiny mouth, covers the whole head); the body keeps the player's
    // normal top / pants / shoes — no egg body, no slot suppression.
    const eggMat = makeMat('#FFB81C', 0.34);
    const profile: Array<[number, number]> = [
      [0.02, -0.94], [0.28, -0.92], [0.44, -0.8], [0.5, -0.58],
      [0.495, -0.34], [0.45, -0.12], [0.37, 0.06], [0.24, 0.18],
      [0.1, 0.25], [0.02, 0.27],
    ];
    const eggGeo = track(new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)), 40));
    eggGeo.scale(1.0, 1, 0.96);
    addMesh(hatMount, eggGeo, eggMat);
    // Two big green eyes (green iris, black pupil) protruding from the egg.
    [-1, 1].forEach((side) => {
      addMesh(hatMount, track(new THREE.SphereGeometry(0.088, 22, 18)),
        makeGlossy('#5FA83C'), [side * 0.175, -0.34, 0.42], [0, side * 0.22, 0], [0.92, 1.05, 0.62]);
      addMesh(hatMount, track(new THREE.SphereGeometry(0.046, 18, 14)),
        faceDarkMat, [side * 0.175, -0.34, 0.472], [0, side * 0.22, 0], [0.92, 1.05, 0.55]);
      addMesh(hatMount, track(new THREE.SphereGeometry(0.015, 10, 8)), trimMat,
        [side * 0.158, -0.305, 0.498], [0, 0, 0], [1, 1, 0.5]);
    });
    // Tiny flat mouth below and between the eyes.
    addMesh(hatMount, track(new THREE.TorusGeometry(0.05, 0.012, 8, 20, Math.PI)),
      makeMat('#B97A1E', 0.5), [0, -0.505, 0.478], [0.12, 0, Math.PI], [1.15, 0.62, 1]);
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
    // Restore li's photo: dusty-blue plush shark onesie, hood with a face
    // opening ringed by white teeth, fin + shark eyes on the hood, white
    // belly with a button row, blue mitten flippers.
    const plushBlue = makeFabric('#5B93C4');
    const plushDark = makeFabric('#41719E');
    addFaceOpeningHood(plushBlue, { radius: 0.505, gapHalfAngle: 0.92 });
    // White teeth fused around the opening rim, pointing inward.
    const toothGeo = track(new THREE.ConeGeometry(0.034, 0.1, 8));
    for (let i = 0; i < 13; i++) {
      const a = Math.PI * (0.08 + (i / 12) * 0.84); // top arc, side to side
      addMesh(hatMount, toothGeo, trimMat,
        [Math.cos(a) * 0.395, -0.42 + Math.sin(a) * 0.47, 0.27 + Math.sin(a) * 0.05],
        [0.15, 0, a + Math.PI / 2], [1, 1, 0.55]);
    }
    // Shark eyes + nostrils on the hood, above the opening.
    [-1, 1].forEach((side) => {
      addMesh(hatMount, track(new THREE.SphereGeometry(0.038, 14, 12)), faceDarkMat,
        [side * 0.33, -0.14, 0.33], [0, side * 0.5, 0], [0.9, 1.1, 0.5]);
      addMesh(hatMount, track(new THREE.SphereGeometry(0.016, 10, 8)), plushDark,
        [side * 0.12, -0.03, 0.42], [0, 0, 0], [1, 0.7, 0.5]);
      // Gill slit fused into each side of the hood.
      addMesh(hatMount, track(new THREE.TorusGeometry(0.13, 0.014, 8, 20, Math.PI * 0.8)),
        plushDark, [side * 0.47, -0.42, 0.1], [0, side * Math.PI / 2, Math.PI * 0.6]);
    });
    // Dorsal fin growing out of the top of the hood.
    addMesh(hatMount, finGeo(0.17, 0.24, 0.05), plushDark, [0, 0.04, -0.14], [-0.3, Math.PI / 2, 0]);
    hatMount.rotation.set(0, 0, 0);
    addOnesie(plushBlue, { bellyMat: trimMat, cuffMat: plushDark });
    // Button row down the white belly, as in the photo.
    addButton(torsoMount, [0, 0.34, 0.285], makeMat('#DCE9F5', 0.5), 0.028);
    addButton(torsoMount, [0, 0.18, 0.34], makeMat('#DCE9F5', 0.5), 0.028);
    addButton(torsoMount, [0, 0.02, 0.35], makeMat('#DCE9F5', 0.5), 0.028);
    addButton(torsoMount, [0, -0.14, 0.325], makeMat('#DCE9F5', 0.5), 0.028);
    // Tail fused to the back of the onesie.
    addMesh(backMount, track(new THREE.CapsuleGeometry(0.085, 0.24, 8, 16)), plushBlue,
      [0, -0.22, -0.24], [1.15, 0, 0], [0.85, 1, 1]);
    addMesh(backMount, finGeo(0.2, 0.26, 0.05), plushDark, [0, -0.36, -0.42], [0.6, Math.PI / 2, 0]);
  } else if (outfitId === 'caterpillar-suit') {
    // Restore li's reference: glossy hot-pink hood with a big face opening,
    // two large red cheek discs on the opening sides, white antennae with
    // big yellow balls, pink body with white belly, yellow hands.
    const caterMat = makeGlossy('#F725A7');
    const caterDark = makeGlossy('#D8118F');
    const yellowMat = makeGlossy('#FFD21F');
    addFaceOpeningHood(caterMat, { radius: 0.515, gapHalfAngle: 1.0 });
    const stemGeo = track(new THREE.CapsuleGeometry(0.032, 0.22, 6, 12));
    const ballGeo = track(new THREE.SphereGeometry(0.14, 22, 18));
    [-1, 1].forEach((side) => {
      addMesh(hatMount, stemGeo, trimMat, [side * 0.36, 0.08, 0.0], [0, 0, -side * 0.8]);
      addMesh(hatMount, ballGeo, yellowMat, [side * 0.54, 0.2, 0.0]);
      // Big red cheek disc fused onto the opening edge.
      addMesh(hatMount, track(new THREE.SphereGeometry(0.135, 22, 18)),
        makeGlossy('#F43F3F'), [side * 0.42, -0.6, 0.26], [0, side * 0.62, 0], [1, 1, 0.45]);
    });
    hatMount.rotation.set(0, 0, 0);
    addOnesie(caterMat, { bellyMat: trimMat, cuffMat: caterDark, mittenMat: yellowMat });
    // Segmented tail continuing the body form.
    const segmentGeo = track(new THREE.SphereGeometry(0.19, 22, 16));
    addMesh(backMount, segmentGeo, caterMat, [0, -0.24, -0.2], [0, 0, 0], [1, 0.9, 1]);
    addMesh(backMount, segmentGeo, caterDark, [0, -0.34, -0.42], [0, 0, 0], [0.78, 0.68, 0.78]);
  } else if (outfitId === 'rainbow-horn-suit') {
    // One-piece girl suit: hair shell + fused face panel, horns growing
    // out of the hair, dress flowing from the torso onesie.
    const hairMat = makeMat('#F9A8C9', 0.55);
    const hornMat = makeGlossy('#FB923C');
    const hornPink = makeGlossy('#EC4899');
    addHairHead(hairMat);
    [-1, 1].forEach((side) => {
      addMesh(hatMount, finGeo(0.22, 0.54, 0.08), hornMat,
        [side * 0.3, -0.02, 0.0], [0, side * 0.12, -side * 0.36]);
      addMesh(hatMount, finGeo(0.15, 0.42, 0.07), hornPink,
        [side * 0.34, 0.0, 0.05], [0, side * 0.12, -side * 0.36]);
      // Long hair mass fused to the shell, flowing to the waist.
      addMesh(hatMount, track(new THREE.CapsuleGeometry(0.11, 0.55, 8, 16)),
        side < 0 ? hairMat : makeMat('#FDE68A', 0.55),
        [side * 0.4, -0.82, -0.1], [0.06, 0, side * 0.08]);
    });
    hatMount.rotation.set(0, 0, 0);
    addOnesie(trimMat, { cuffMat: pinkMat, legMat: makeMat('#F9A8D4', 0.5) });
    // Gradient skirt as one flared form over the onesie hips.
    addMesh(torsoMount, track(new THREE.CylinderGeometry(0.25, 0.46, 0.34, 32, 1, true)),
      makeMat('#C084FC', 0.5), [0, -0.02, 0]);
    addMesh(torsoMount, flatTorusGeo(0.455, 0.03), makeMat('#60A5FA', 0.5), [0, -0.19, 0]);
    // Gradient skirt layers: pink over purple over blue, one flared form.
    addMesh(torsoMount, track(new THREE.CylinderGeometry(0.27, 0.42, 0.16, 32, 1, true)),
      makeMat('#F472B6', 0.5), [0, 0.08, 0]);
    addMesh(torsoMount, flatTorusGeo(0.42, 0.026), makeMat('#F9A8D4', 0.5), [0, 0.0, 0]);
    // Chest bow fused to the collar.
    const bowGeo = track(new THREE.ConeGeometry(0.09, 0.17, 12));
    [-1, 1].forEach((side) => {
      addMesh(neckMount, bowGeo, makeGlossy('#F43F5E'),
        [side * 0.09, -0.05, 0.19], [0, 0, side * Math.PI / 2], [1, 1, 0.55]);
    });
    addMesh(neckMount, track(new THREE.SphereGeometry(0.045, 14, 12)),
      makeGlossy('#F43F5E'), [0, -0.05, 0.21]);
    // Sunset cape as one smooth shell behind the body.
    addMesh(backMount, track(new THREE.SphereGeometry(0.44, 28, 20)),
      makeMat('#A855F7', 0.55), [0, -0.18, -0.22], [0.32, 0, 0], [1.05, 1.3, 0.42]);
  } else if (outfitId === 'moon-warrior-suit') {
    // One-piece moon warrior: blonde hair shell + fused face, buns and
    // pigtails growing out of it, sailor dress as one form.
    const hairMat = makeMat('#F7D154', 0.5);
    const navyMat = makeMat('#2B3A8F', 0.5);
    addHairHead(hairMat);
    const bunGeo = track(new THREE.SphereGeometry(0.14, 20, 16));
    [-1, 1].forEach((side) => {
      addMesh(hatMount, bunGeo, hairMat, [side * 0.31, 0.05, -0.02]);
      addMesh(hatMount, track(new THREE.SphereGeometry(0.055, 14, 12)),
        makeGlossy('#E11D48'), [side * 0.31, 0.05, 0.1], [0, 0, 0], [1, 1, 0.6]);
      addMesh(hatMount, track(new THREE.CapsuleGeometry(0.085, 0.85, 8, 16)), hairMat,
        [side * 0.44, -0.88, -0.08], [0.05, 0, side * 0.05]);
    });
    // Tiara fused across the hairline.
    addMesh(hatMount, track(new THREE.TorusGeometry(0.34, 0.03, 10, 32, Math.PI)),
      goldMat, [0, -0.3, 0.2], [0.3, 0, 0]);
    addMesh(hatMount, track(new THREE.SphereGeometry(0.05, 14, 12)),
      makeGlossy('#E11D48'), [0, -0.32, 0.42], [0, 0, 0], [0.9, 1.2, 0.6]);
    hatMount.rotation.set(0, 0, 0);
    addOnesie(trimMat, { cuffMat: makeGlossy('#F43F5E'), legMat: makeMat('#FFE3D3', 0.55), footMat: makeGlossy('#E11D48') });
    addMesh(neckMount, flatTorusGeo(0.2, 0.055), navyMat, [0, 0.01, 0], [0, 0, 0], [1, 1, 0.92]);
    // Square sailor flap hanging down the back, white stripe on its edge.
    addMesh(backMount, track(new THREE.BoxGeometry(0.34, 0.3, 0.035)), navyMat,
      [0, 0.02, -0.06], [0.18, 0, 0]);
    addMesh(backMount, track(new THREE.BoxGeometry(0.34, 0.035, 0.04)), trimMat,
      [0, -0.11, -0.085], [0.18, 0, 0]);
    // Pleated skirt as one flared form + back bow.
    addMesh(torsoMount, track(new THREE.CylinderGeometry(0.25, 0.44, 0.3, 32, 1, true)),
      navyMat, [0, -0.04, 0]);
    const bowGeo = track(new THREE.ConeGeometry(0.08, 0.15, 12));
    [-1, 1].forEach((side) => {
      addMesh(neckMount, bowGeo, makeGlossy('#F43F5E'),
        [side * 0.08, -0.06, 0.19], [0, 0, side * Math.PI / 2], [1, 1, 0.55]);
      addMesh(backMount, bowGeo, makeGlossy('#F43F5E'),
        [side * 0.1, -0.2, -0.26], [0, 0, side * Math.PI / 2], [1.25, 1.25, 0.5]);
    });
    addMesh(neckMount, track(new THREE.SphereGeometry(0.042, 14, 12)), goldMat, [0, -0.06, 0.21]);
  } else if (outfitId === 'black-cat-suit') {
    // One-piece black cat: hair shell + fused face, ears and tail growing
    // out of the form, dress as one flared shape.
    const blackMat = makeMat('#23232B', 0.55);
    addHairHead(blackMat);
    const earGeo = track(new THREE.ConeGeometry(0.13, 0.28, 16));
    [-1, 1].forEach((side) => {
      addMesh(hatMount, earGeo, blackMat, [side * 0.23, 0.07, -0.02], [0, 0, -side * 0.16], [1, 1, 0.6]);
      addMesh(hatMount, track(new THREE.ConeGeometry(0.07, 0.16, 12)), pinkMat,
        [side * 0.23, 0.05, 0.04], [0, 0, -side * 0.16], [1, 1, 0.45]);
      addMesh(hatMount, track(new THREE.CapsuleGeometry(0.11, 0.65, 8, 16)), blackMat,
        [side * 0.41, -0.88, -0.07], [0.05, 0, side * 0.04]);
    });
    hatMount.rotation.set(0, 0, 0);
    addOnesie(blackMat, { cuffMat: pinkMat });
    addMesh(torsoMount, track(new THREE.CylinderGeometry(0.25, 0.46, 0.34, 32, 1, true)),
      blackMat, [0, -0.04, 0]);
    addMesh(torsoMount, flatTorusGeo(0.455, 0.032), trimMat, [0, -0.21, 0]);
    addMesh(neckMount, flatTorusGeo(0.19, 0.04), trimMat, [0, 0.0, 0], [0, 0, 0], [1, 1, 0.92]);
    const bowGeo = track(new THREE.ConeGeometry(0.11, 0.2, 12));
    [-1, 1].forEach((side) => {
      addMesh(neckMount, bowGeo, blackMat,
        [side * 0.1, -0.06, 0.18], [0, 0, side * Math.PI / 2], [1, 1, 0.5]);
    });
    addMesh(neckMount, track(new THREE.SphereGeometry(0.05, 14, 12)),
      makeGlossy('#E11D48'), [0, -0.06, 0.21]);
    // Tail as one smooth curved tube (tube geometry, not segments).
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.3, -0.28),
      new THREE.Vector3(0.14, -0.18, -0.38),
      new THREE.Vector3(0.2, 0.05, -0.36),
      new THREE.Vector3(0.14, 0.24, -0.3),
    ]);
    addMesh(backMount, track(new THREE.TubeGeometry(tailCurve, 20, 0.05, 10)), blackMat);
  } else if (outfitId === 'guava-suit') {
    // One-piece guava: smooth pear form head-to-body, stem fused on top,
    // face painted on the head. No bumps.
    const guavaMat = makeGlossy('#93C93D');
    const guavaLight = makeGlossy('#C4E86B');
    addFullHead(guavaMat, [1.0, 1.12, 1.0]);
    addMesh(hatMount, track(new THREE.CylinderGeometry(0.035, 0.055, 0.18, 12)),
      makeMat('#4E7A1E', 0.6), [0.03, 0.15, -0.04], [0, 0, -0.22]);
    addMesh(hatMount, finGeo(0.15, 0.22, 0.035), greenMat, [0.15, 0.17, -0.04], [0, 0, -0.95]);
    addShellFace({ z: 0.44 });
    hatMount.rotation.set(0, 0, 0);
    addOnesie(guavaMat, { bellyMat: guavaLight, cuffMat: guavaLight });
  } else if (outfitId === 'wizard-robe-suit') {
    // One-piece wizard: grey hair/beard shell fused around the face,
    // pointed hat growing out of it, robe as one flowing form.
    const robeMat = makeMat('#2563A8', 0.6);
    const robeDark = makeMat('#1B4A7A', 0.6);
    const beardMat = makeMat('#F1F5F9', 0.8);
    addFullHead(beardMat, [1.06, 1.04, 1.0]);
    // Face panel fused into the beard shell.
    addMesh(hatMount, track(new THREE.SphereGeometry(0.4, 32, 24)),
      makeMat('#FFE3D3', 0.55), [0, -0.4, 0.09], [0, 0, 0], [0.82, 0.82, 0.85]);
    addShellFace({ y: -0.38, z: 0.43, mouth: 'none' });
    // Beard flowing from the chin into the robe collar (one cone form).
    addMesh(hatMount, track(new THREE.ConeGeometry(0.24, 0.7, 24)), beardMat,
      [0, -0.88, 0.14], [0.1, 0, Math.PI], [1, 1, 0.66]);
    // Pointed hat fused onto the head shell.
    addMesh(hatMount, track(new THREE.CylinderGeometry(0.4, 0.42, 0.045, 32)),
      robeDark, [0, -0.14, -0.02], [0.05, 0, 0]);
    addMesh(hatMount, track(new THREE.ConeGeometry(0.26, 0.6, 28)), robeMat,
      [0.02, 0.14, -0.04], [0, 0, 0.12]);
    addMesh(hatMount, track(new THREE.ConeGeometry(0.14, 0.36, 20)), robeMat,
      [0.2, 0.44, -0.04], [0, 0, -0.9]);
    addMesh(hatMount, flatTorusGeo(0.255, 0.032), goldMat, [0, -0.11, -0.03]);
    hatMount.rotation.set(0, 0, 0);
    addOnesie(robeMat, { cuffMat: goldMat, legMat: robeDark });
    addMesh(torsoMount, flatTorusGeo(0.31, 0.032), cocoaMat, [0, 0.1, 0], [0, 0, 0], [1.02, 1, 0.95]);
    // Gold star + moon emblems fused onto the robe front.
    addMesh(torsoMount, starGeo(0.055, 0.02), goldMat, [-0.14, 0.3, 0.29], [0, -0.35, 0.2]);
    addMesh(torsoMount, starGeo(0.042, 0.02), goldMat, [0.15, 0.22, 0.3], [0, 0.35, -0.15]);
    addMesh(torsoMount, moonGeo(0.05), goldMat, [0.02, -0.02, 0.345], [0, 0, 0.4]);
    // Staff in the right hand.
    addMesh(rightHandMount, track(new THREE.CylinderGeometry(0.028, 0.034, 1.05, 12)),
      cocoaMat, [0.02, 0.18, 0.05], [0.12, 0, -0.08]);
    const orbMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#FDE68A'), roughness: 0.1, metalness: 0,
      clearcoat: 1, emissive: new THREE.Color('#F59E0B'), emissiveIntensity: 0.55,
    });
    materials.push(orbMat);
    addMesh(rightHandMount, track(new THREE.SphereGeometry(0.11, 20, 16)), orbMat, [0.06, 0.76, 0.12]);
    addMesh(rightHandMount, track(new THREE.TorusGeometry(0.12, 0.02, 10, 24)), goldMat,
      [0.06, 0.76, 0.12], [0.7, 0.3, 0]);
  } else if (outfitId === 'zombie-suit') {
    // One-piece zombie: green head shell with painted face, red shirt
    // flowing into blue pants as one garment.
    const skinMat = makeMat('#7FA85C', 0.65);
    addFullHead(skinMat, [1.04, 1.05, 1.0]);
    addShellFace({ z: 0.45, mouth: 'o' });
    // Sparse hair tufts fused to the shell.
    const tuftGeo = track(new THREE.ConeGeometry(0.055, 0.18, 10));
    [[-0.16, 0.08, 0.08, 0.45], [0.0, 0.12, 0.02, 0.05], [0.17, 0.06, 0.1, -0.45]]
      .forEach(([tx, ty, tz, rz]) => addMesh(hatMount, tuftGeo, makeMat('#2F3A2A', 0.7),
        [tx, ty, tz], [0, 0, rz]));
    // Forehead stitch scar fused into the shell.
    const stitchGeo = track(new THREE.BoxGeometry(0.07, 0.014, 0.014));
    addMesh(hatMount, stitchGeo, makeMat('#334155', 0.7), [0.18, -0.2, 0.42], [0, 0.35, 0.5]);
    addMesh(hatMount, stitchGeo, makeMat('#334155', 0.7), [0.18, -0.2, 0.425], [0, 0.35, -0.6]);
    hatMount.rotation.set(0, 0, 0);
    addOnesie(makeMat('#C93A3A', 0.6), {
      cuffMat: makeMat('#A82E2E', 0.6),
      legMat: makeMat('#3B4A8F', 0.6),
      mittenMat: skinMat,
      footMat: makeMat('#3B4A8F', 0.6),
    });
  } else if (outfitId === 'lichung-boy-shirt') {
    // 男生制服：米色短袖襯衫，尖領、鈕扣門襟、左胸口袋紅校徽。
    const shirtMat = makeFabric('#EDE4D3');
    const shirtDark = makeFabric('#DCCDB2');
    addMesh(torsoMount, torsoShellGeo(), shirtMat);
    addShortSleeves(shirtMat, shirtDark);
    addMesh(torsoMount, flatTorusGeo(0.168, 0.032), shirtDark, [0, 0.458, 0], [0, 0, 0], [1, 1, 0.92]);
    addCollarPoints(torsoMount, [0, 0.452, 0.155], shirtMat, 1.2);
    addShirtPlacket(shirtDark, trimMat);
    addChestPocket(shirtMat);
  } else if (outfitId === 'lichung-girl-shirt') {
    // 女生制服：淺綠短袖襯衫，圓領（彼得潘領）、鈕扣、左胸口袋校徽。
    const shirtMat = makeFabric('#B7D3A8');
    const shirtDark = makeFabric('#9CC48C');
    addMesh(torsoMount, torsoShellGeo(), shirtMat);
    addShortSleeves(shirtMat, shirtDark);
    addMesh(torsoMount, flatTorusGeo(0.168, 0.03), shirtDark, [0, 0.458, 0], [0, 0, 0], [1, 1, 0.92]);
    // Two rounded collar leaves fused at the front neckline.
    [-1, 1].forEach((side) => {
      addMesh(torsoMount, track(new THREE.SphereGeometry(0.075, 18, 14)), shirtMat,
        [side * 0.085, 0.445, 0.145], [-0.35, side * 0.45, side * 0.25], [1.15, 0.5, 0.75]);
    });
    addShirtPlacket(shirtDark, trimMat);
    addChestPocket(shirtMat);
  } else if (outfitId === 'lichung-polo') {
    // 運動服夏：白色 Polo，藍領、袖口藍條紋、左胸小字。
    addMesh(torsoMount, torsoShellGeo(), lichungWhite);
    addShortSleeves(lichungWhite, lichungBlue, lichungBlue);
    addMesh(torsoMount, flatTorusGeo(0.168, 0.034), lichungBlue, [0, 0.458, 0], [0, 0, 0], [1, 1, 0.92]);
    addCollarPoints(torsoMount, [0, 0.452, 0.155], lichungBlue, 1.15);
    // Short polo placket with two buttons at the neckline.
    const placket = new THREE.Group();
    placket.position.set(0, 0.37, 0.262);
    placket.rotation.x = -0.24;
    torsoMount.add(placket);
    addMesh(placket, dBox(0.055, 0.16, 0.014), lichungWhite, [0, 0, 0]);
    addButton(placket, [0, 0.04, 0.012], lichungBlue, 0.016);
    addButton(placket, [0, -0.03, 0.012], lichungBlue, 0.016);
    addChestMark(lichungNavy);
  } else if (outfitId === 'lichung-track-jacket') {
    // 運動服冬：藍白拼接拉鍊外套，白肩胸、藍身、立領、左胸小字。
    addMesh(torsoMount, torsoShellGeo(), lichungBlue);
    // White shoulder/chest panel: one continuous lathe band fused over the
    // top of the torso shell, flowing into white shoulder caps.
    const panelProfile: Array<[number, number]> = [
      [0.312, 0.26], [0.306, 0.32], [0.262, 0.4], [0.218, 0.452], [0.172, 0.48],
    ];
    const panelGeo = track(new THREE.LatheGeometry(
      panelProfile.map(([r, y]) => new THREE.Vector2(r, y)), 36));
    panelGeo.scale(1.02, 1, 0.95);
    addMesh(torsoMount, panelGeo, lichungWhite);
    // Diagonal colour-block wedges sweeping down the front, as in the photo.
    [-1, 1].forEach((side) => {
      addMesh(torsoMount, dBox(0.17, 0.3, 0.016), lichungWhite,
        [side * 0.17, 0.24, 0.245], [-0.12, side * 0.55, side * 0.5]);
    });
    addSleeves(lichungBlue, lichungBlue);
    const capGeo = track(new THREE.SphereGeometry(0.12, 18, 14));
    [leftShoulderMount, rightShoulderMount].forEach((mount) => {
      addMesh(mount, capGeo, lichungWhite, [0, 0.015, 0], [0, 0, 0], [1, 0.78, 1]);
    });
    // Stand collar + full front zipper.
    addMesh(torsoMount, flatTorusGeo(0.165, 0.045), lichungBlue, [0, 0.465, 0], [0, 0, 0], [1, 1.25, 0.92]);
    const zip = addZipper(torsoMount, [0, 0.19, 0.3], 0.46, lichungNavy);
    zip.rotation.x = -0.19;
    addChestMark(lichungNavy, [0.155, 0.34, 0.24]);
  } else if (outfitId === 'lichung-long-sleeve') {
    // 白長袖運動上衣：圓領、肩部深藍條紋、左胸小字。
    addMesh(torsoMount, torsoShellGeo(), lichungWhite);
    addSleeves(lichungWhite, lichungWhite);
    // Shoulder stripes fused around each upper arm.
    const stripeGeo = track(new THREE.TorusGeometry(0.112, 0.015, 8, 20));
    stripeGeo.rotateX(Math.PI / 2);
    [leftShoulderMount, rightShoulderMount].forEach((mount) => {
      addMesh(mount, stripeGeo, lichungNavy, [0, 0.02, 0]);
      addMesh(mount, stripeGeo, lichungNavy, [0, -0.025, 0]);
    });
    addMesh(torsoMount, flatTorusGeo(0.165, 0.028), lichungWhite, [0, 0.458, 0], [0, 0, 0], [1, 1, 0.92]);
    addChestMark(lichungNavy);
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
  const pantsId = isFullSuit ? 'none' : (cosmetics.pantsId ?? 'none');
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
              : pantsId === 'lichung-trousers'
                ? lichungNavy
                : pantsId === 'lichung-skirt'
                  ? makeFabric('#232323')
                  : pantsId === 'lichung-shorts' || pantsId === 'lichung-track-pants'
                    ? lichungBlue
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
    } else if (pantsId === 'lichung-trousers') {
      // 制服長褲腰頭 + 小銀扣，褲管中央摺線在小腿段補上（見下方長褲段）。
      addMesh(waistMount, flatTorusGeo(0.255, 0.026), makeFabric('#16203A'), [0, 0.075, 0]);
      addMesh(waistMount, dBox(0.045, 0.04, 0.02), makeMetal('#CBD5E1', 0.3), [0, 0.075, 0.255]);
    } else if (pantsId === 'lichung-shorts' || pantsId === 'lichung-track-pants') {
      // 運動褲鬆緊腰頭 + 前方小白標。
      addMesh(waistMount, flatTorusGeo(0.255, 0.028), makeFabric('#1E40AF'), [0, 0.075, 0]);
      addMesh(waistMount, dBox(0.04, 0.03, 0.014), lichungWhite, [0.09, 0.02, 0.245], [0, 0.35, 0]);
    } else if (pantsId === 'lichung-skirt') {
      // 百褶裙：一體喇叭裙身，褶子直接做進裙身幾何的波浪輪廓，
      // 不是貼上去的零件；裙下黑短褲包覆骨盆大腿不露白。
      addMesh(waistMount, flatTorusGeo(0.258, 0.03), pantsMat, [0, 0.08, 0]);
      const skirtGeo = track(new THREE.CylinderGeometry(0.275, 0.44, 0.36, 96, 1, true));
      const posAttr = skirtGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const z = posAttr.getZ(i);
        const a = Math.atan2(z, x);
        const pleat = 1 + Math.sin(a * 14) * 0.045;
        posAttr.setX(i, x * pleat);
        posAttr.setZ(i, z * pleat);
      }
      skirtGeo.computeVertexNormals();
      const skirtMat = doubleSide(pantsMat);
      addMesh(waistMount, skirtGeo, skirtMat, [0, -0.13, 0], [0, 0, 0], [1.02, 1, 0.96]);
      addSkirtShorts(pantsMat);
    }

    [leftHipMount, rightHipMount].forEach((mount, sideIdx) => {
      if (pantsId === 'lichung-skirt') return; // skirt + bloomers built above
      const side = sideIdx === 0 ? -1 : 1;
      const legWrap = new THREE.Mesh(thighShortGeo, pantsMat);
      legWrap.position.y = -0.09;
      mount.add(legWrap);
      const cuff = new THREE.Mesh(
        cuffGeo,
        pantsId === 'royal-trousers' || pantsId === 'star-pajama'
          ? goldMat
          : pantsId.startsWith('lichung-')
            ? pantsMat
            : trimMat,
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
      } else if (pantsId === 'lichung-shorts' && sideIdx === 1) {
        // 運動短褲左腿白色雙 V 箭頭，融合在褲管正面（照照片）。
        [-0.045, -0.115].forEach((vy) => {
          [-1, 1].forEach((dir) => {
            addMesh(mount, dBox(0.095, 0.03, 0.016), lichungWhite,
              [dir * 0.04, vy, 0.104], [0.08, dir * 0.32, dir * 0.62]);
          });
        });
      }
    });

    // Long trousers continue over the shins (shorts styles stay bare below).
    if (['striped-pants', 'royal-trousers', 'mint-cargo', 'star-pajama',
      'lichung-trousers', 'lichung-track-pants'].includes(pantsId)) {
      const shinWrapGeo = track(new THREE.CapsuleGeometry(0.092, 0.14, 8, 18));
      const shinCuffGeo = track(new THREE.TorusGeometry(0.09, 0.018, 8, 18));
      shinCuffGeo.rotateX(Math.PI / 2);
      [leftKneeMount, rightKneeMount].forEach((mount) => {
        addMesh(mount, shinWrapGeo, pantsMat, [0, -0.1, 0]);
        addMesh(mount, shinCuffGeo,
          pantsId === 'royal-trousers' || pantsId === 'star-pajama'
            ? goldMat
            : pantsId.startsWith('lichung-')
              ? pantsMat
              : trimMat,
          [0, -0.19, 0]);
        if (pantsId === 'lichung-trousers') {
          // Centre crease line down the front of each trouser leg.
          addMesh(mount, dBox(0.012, 0.2, 0.01), makeFabric('#2E3D63'),
            [0, -0.09, 0.09], [0.05, 0, 0]);
        }
      });
    }
  }

  // 4. SHOES
  const shoesId = isFullSuit ? 'none' : (cosmetics.shoesId ?? 'none');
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
  const fullHeadHood = ['oyster-baby-hood', 'dumpling-hood', 'beyblade-hood', 'naidan-hood'].includes(hatId);
  const accessoryId = (isFullSuit || fullHeadHood) ? 'none' : (cosmetics.accessoryId ?? 'none');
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

  // Default cute face for the plain character and single-item outfits
  // (full suits / full-head hoods paint their own face on the shell).
  if ((!isFullSuit && !fullHeadHood) || showCharacterFace) {
    const eyeGeo = track(new THREE.SphereGeometry(0.04, 16, 12));
    const shineGeo = track(new THREE.SphereGeometry(0.012, 10, 8));
    [-1, 1].forEach((side) => {
      addMesh(faceMount, eyeGeo, faceDarkMat,
        [side * 0.14, 0.03, 0.005], [0, side * 0.2, 0], [0.85, 1.25, 0.4]);
      addMesh(faceMount, shineGeo, trimMat,
        [side * 0.128, 0.06, 0.022], [0, 0, 0], [1, 1, 0.5]);
      addMesh(faceMount, track(new THREE.SphereGeometry(0.052, 14, 12)), blushMat,
        [side * 0.235, -0.1, -0.045], [0, side * 0.55, 0], [1, 0.62, 0.32]);
    });
    addMesh(faceMount, track(new THREE.TorusGeometry(0.05, 0.012, 8, 20, Math.PI)),
      faceDarkMat, [0, -0.1, 0.01], [0, 0, Math.PI]);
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
