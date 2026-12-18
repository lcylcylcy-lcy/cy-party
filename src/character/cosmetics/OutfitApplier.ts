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

  const mainMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    roughness: 0.34,
    metalness: 0.08,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex).offsetHSL(0.06, 0.05, -0.14),
    roughness: 0.38,
    metalness: 0.06,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FFFBF2'),
    roughness: 0.3,
    metalness: 0.04,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FFC812'),
    roughness: 0.2,
    metalness: 0.82,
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
  const makeMat = (color: string, roughness = 0.36, metalness = 0.05) => {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness,
      metalness,
    });
    materials.push(mat);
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
      new THREE.Vector2(0.268, 0.01),
      new THREE.Vector2(0.32, 0.09),
      new THREE.Vector2(0.314, 0.2),
      new THREE.Vector2(0.283, 0.31),
      new THREE.Vector2(0.233, 0.395),
      new THREE.Vector2(0.173, 0.43),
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
  // Glossy vinyl material for mascot suits (clearcoat sheen like the reference).
  const makeGlossy = (color: string) => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(color),
      roughness: 0.18,
      metalness: 0,
      clearcoat: 0.9,
      clearcoatRoughness: 0.25,
    });
    materials.push(mat);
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
    const ringGeo = track(new THREE.TorusGeometry(0.43, 0.085, 14, 40));
    addMesh(hatMount, ringGeo, bladeBlue, [0, -0.42, 0.02], [0, 0, 0], [1, 1.05, 0.75]);
    addMesh(hatMount, track(new THREE.TorusGeometry(0.43, 0.035, 10, 40)), bladeSilver,
      [0, -0.42, 0.09], [0, 0, 0], [1, 1.05, 1]);
    const toothGeo = track(new THREE.ConeGeometry(0.075, 0.2, 4));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const mat = i % 3 === 0 ? goldMat : i % 3 === 1 ? bladeDark : bladeSilver;
      addMesh(hatMount, toothGeo, mat,
        [Math.cos(a) * 0.53, -0.42 + Math.sin(a) * 0.55, 0.0],
        [0, 0, a - Math.PI / 2 + 0.35], [1, 1, 0.55]);
    }
    const capGeo = track(new THREE.SphereGeometry(0.34, 22, 16));
    addMesh(hatMount, capGeo, bladeDark, [0, -0.3, -0.16], [0, 0, 0], [1.02, 0.85, 0.9]);
    addMesh(hatMount, starGeo(0.07, 0.025), goldMat, [0, -0.02, 0.3], [0.3, 0, 0]);
    hatMount.rotation.set(0, 0, 0);
  } else if (hatId === 'dumpling-hood') {
    // Golden dumpling / flaky-pastry hood with a wavy scalloped rim.
    const crustMat = makeGlossy('#E8A33D');
    const crustLight = makeGlossy('#F6C453');
    const crustDark = makeMat('#B97A1E', 0.45);
    const shellGeo = track(new THREE.SphereGeometry(0.48, 28, 20));
    addMesh(hatMount, shellGeo, crustMat, [0, -0.4, -0.14], [0.08, 0, 0], [1.05, 1.0, 0.95]);
    addMesh(hatMount, shellGeo, crustLight, [0, -0.36, -0.08], [0.08, 0, 0], [0.97, 0.92, 0.88]);
    const scallopGeo = track(new THREE.SphereGeometry(0.085, 14, 12));
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      addMesh(hatMount, scallopGeo, i % 2 ? crustLight : crustMat,
        [Math.cos(a) * 0.4, -0.42 + Math.sin(a) * 0.41, 0.18],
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
    addMesh(hatMount, shellGeo, shellOuter, [0, -0.44, -0.15], [0.15, 0, 0], [1.06, 0.98, 0.92]);
    addMesh(hatMount, shellGeo, shellInner, [0, -0.44, -0.1], [0.15, 0, 0], [0.98, 0.9, 0.86]);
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
      new THREE.Vector2(0.26, 0.01),
      new THREE.Vector2(0.312, 0.09),
      new THREE.Vector2(0.306, 0.2),
      new THREE.Vector2(0.275, 0.31),
      new THREE.Vector2(0.225, 0.395),
      new THREE.Vector2(0.165, 0.43),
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
    collar.position.set(0, 0.42, 0);
    torsoMount.add(collar);

    [0.14, 0.24, 0.33].forEach((by) => {
      const btn = new THREE.Mesh(buttonGeo, goldMat);
      btn.position.set(0, by, 0.288);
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
    const bands: Array<[number, number, THREE.Material]> = [
      [0.1, 0.322, pinkMat],
      [0.19, 0.315, orangeMat],
      [0.28, 0.29, mintMat],
      [0.36, 0.25, skyMat],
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
    addMesh(hatMount, shellGeo, plushBlue, [0, -0.38, -0.13], [0.08, 0, 0], [1.03, 1.0, 1.0]);
    // Soft hood rim framing the face.
    addMesh(hatMount, track(new THREE.TorusGeometry(0.33, 0.07, 14, 32)),
      plushBlue, [0, -0.42, 0.2], [0, 0, 0], [1, 1.08, 1]);
    // Small white teeth all around the hood opening, pointing inward.
    const toothGeo = track(new THREE.ConeGeometry(0.03, 0.085, 8));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      addMesh(hatMount, toothGeo, trimMat,
        [Math.cos(a) * 0.315, -0.42 + Math.sin(a) * 0.345, 0.26],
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
    addMesh(torsoMount, bellyGeo, trimMat, [0, 0.17, 0.14], [0, 0, 0], [0.2, 0.28, 0.16]);
    const buttonGeo = track(new THREE.SphereGeometry(0.022, 10, 8));
    [0.1, 0.2, 0.3].forEach((by) => {
      addMesh(torsoMount, buttonGeo, plushDark, [0, by, 0.3]);
    });
    // Blue flipper mittens on both hands + small tail.
    const mittenGeo = track(new THREE.SphereGeometry(0.1, 18, 14));
    [leftHandMount, rightHandMount].forEach((mount) => {
      addMesh(mount, mittenGeo, plushBlue, [0, -0.01, 0.02], [0, 0, 0], [0.95, 1.25, 0.8]);
    });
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
    addMesh(hatMount, shellGeo, caterMat, [0, -0.4, -0.11], [0.06, 0, 0], [1.05, 1.02, 1.0]);
    // Face rim framing the opening.
    addMesh(
      hatMount, track(new THREE.TorusGeometry(0.335, 0.075, 14, 32)),
      caterMat, [0, -0.43, 0.22], [0, 0, 0], [1, 1.06, 1],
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
    addMesh(torsoMount, bellyGeo, trimMat, [0, 0.17, 0.15], [0, 0, 0], [0.185, 0.26, 0.15]);
    [0.08, 0.3].forEach((ry, i) => {
      addMesh(
        torsoMount, flatTorusGeo(i === 0 ? 0.315 : 0.272, 0.02), caterDark,
        [0, ry, 0], [0, 0, 0], [1.02, 1, 0.95],
      );
    });
    const segmentGeo = track(new THREE.SphereGeometry(0.17, 20, 16));
    addMesh(backMount, segmentGeo, caterMat, [0, -0.16, -0.14], [0, 0, 0], [1, 0.9, 1]);
    addMesh(backMount, segmentGeo, caterDark, [0, -0.24, -0.34], [0, 0, 0], [0.8, 0.72, 0.8]);
    // Yellow mitten hands following both hand sockets.
    const mittenGeo = track(new THREE.SphereGeometry(0.098, 18, 14));
    [leftHandMount, rightHandMount].forEach((mount) => {
      addMesh(mount, mittenGeo, yellowMat, [0, -0.01, 0.01], [0, 0, 0], [0.95, 1.18, 0.95]);
    });
  } else if (outfitId === 'naidan-suit') {
    // Naidan egg suit: yellow egg hood/body, green eyes + tiny mouth on hood.
    const eggMat = makeGlossy('#FFC93C');
    const eggLight = makeGlossy('#FFD968');
    const eyeGreen = makeGlossy('#5FA83C');
    const shellGeo = track(new THREE.SphereGeometry(0.47, 28, 22));
    addMesh(hatMount, shellGeo, eggMat, [0, -0.36, -0.12], [0.05, 0, 0], [0.98, 1.12, 0.98]);
    addMesh(hatMount, track(new THREE.TorusGeometry(0.32, 0.06, 14, 32)),
      eggLight, [0, -0.44, 0.2], [0, 0, 0], [1, 1.08, 1]);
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
    addMesh(torsoMount, bellyGeo, eggLight, [0, 0.16, 0.14], [0, 0, 0], [0.2, 0.28, 0.16]);
    const mittenGeo = track(new THREE.SphereGeometry(0.09, 16, 12));
    [leftHandMount, rightHandMount].forEach((mount) => {
      addMesh(mount, mittenGeo, eggMat, [0, -0.01, 0.01], [0, 0, 0], [0.95, 1.15, 0.95]);
    });
  } else if (outfitId === 'rainbow-horn-suit') {
    // Rainbow-horn girl: big sunset horns, pink bow, white top, gradient skirt.
    const hairMat = makeMat('#F9A8C9', 0.55);
    const hairLight = makeMat('#FDE68A', 0.55);
    const hornMat = makeGlossy('#FB923C');
    const hornPink = makeGlossy('#EC4899');
    const shellGeo = track(new THREE.SphereGeometry(0.44, 26, 20));
    addMesh(hatMount, shellGeo, hairMat, [0, -0.34, -0.16], [0.1, 0, 0], [1.02, 0.95, 0.95]);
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
    addMesh(hatMount, shellGeo, hairMat, [0, -0.32, -0.15], [0.12, 0, 0], [1.02, 0.95, 0.95]);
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
    addMesh(hatMount, shellGeo, blackMat, [0, -0.32, -0.15], [0.12, 0, 0], [1.02, 0.98, 0.95]);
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
    const mittenGeo = track(new THREE.SphereGeometry(0.09, 16, 12));
    [leftHandMount, rightHandMount].forEach((mount) => {
      addMesh(mount, mittenGeo, blackMat, [0, -0.01, 0.01], [0, 0, 0], [0.95, 1.15, 0.95]);
    });
  } else if (outfitId === 'guava-suit') {
    // Guava suit: green pear-shaped body, stem + leaf, bumpy skin.
    const guavaMat = makeGlossy('#A8D93A');
    const guavaLight = makeGlossy('#C4E86B');
    const shellGeo = track(new THREE.SphereGeometry(0.46, 28, 22));
    addMesh(hatMount, shellGeo, guavaMat, [0, -0.34, -0.12], [0.05, 0, 0], [0.95, 1.08, 0.95]);
    addMesh(hatMount, track(new THREE.TorusGeometry(0.31, 0.055, 14, 32)),
      guavaLight, [0, -0.44, 0.2], [0, 0, 0], [1, 1.08, 1]);
    const stemGeo = track(new THREE.CylinderGeometry(0.035, 0.05, 0.16, 10));
    addMesh(hatMount, stemGeo, makeMat('#4E7A1E', 0.6), [0.03, 0.16, -0.05], [0, 0, -0.25]);
    addMesh(hatMount, finGeo(0.14, 0.2, 0.03), greenMat, [0.14, 0.18, -0.05], [0, 0, -0.9]);
    const bumpGeo = track(new THREE.SphereGeometry(0.045, 12, 10));
    [[-0.38, -0.2, 0.12], [0.4, -0.5, 0.05], [-0.3, -0.68, 0.18], [0.28, -0.05, 0.22], [0, -0.78, 0.2]]
      .forEach(([bx, by, bz]) => addMesh(hatMount, bumpGeo, guavaLight, [bx, by, bz]));
    hatMount.rotation.set(0, 0, 0);
    addMesh(torsoMount, torsoShellGeo(), guavaMat);
    const bellyGeo = track(new THREE.SphereGeometry(1, 24, 18));
    addMesh(torsoMount, bellyGeo, guavaLight, [0, 0.15, 0.14], [0, 0, 0], [0.2, 0.27, 0.16]);
    [[-0.26, 0.3, 0.14], [0.27, 0.12, 0.12], [-0.2, 0.05, 0.2]]
      .forEach(([bx, by, bz]) => addMesh(torsoMount, bumpGeo, guavaLight, [bx, by, bz]));
    const mittenGeo = track(new THREE.SphereGeometry(0.09, 16, 12));
    [leftHandMount, rightHandMount].forEach((mount) => {
      addMesh(mount, mittenGeo, guavaMat, [0, -0.01, 0.01], [0, 0, 0], [0.95, 1.15, 0.95]);
    });
  } else if (outfitId === 'wizard-robe-suit') {
    // Blue-robed wizard: bent pointed hat, long white beard, robe, staff.
    const robeMat = makeMat('#2563A8', 0.6);
    const robeDark = makeMat('#1B4A7A', 0.6);
    const beardMat = makeMat('#F1F5F9', 0.8);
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
    addMesh(hatMount, shellGeo, skinMat, [0, -0.36, -0.13], [0.08, 0, 0], [1.0, 1.0, 0.96]);
    addMesh(hatMount, track(new THREE.TorusGeometry(0.32, 0.055, 14, 32)),
      skinDark, [0, -0.44, 0.2], [0, 0, 0], [1, 1.08, 1]);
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
    const pelvisGeo = track(new THREE.SphereGeometry(0.256, 22, 16));
    addMesh(waistMount, pelvisGeo, pantsMat, [0, -0.02, 0], [0, 0, 0], [1.06, 0.78, 0.95]);
    const legGeo = track(new THREE.CylinderGeometry(0.106, 0.095, 0.17, 18));
    [leftHipMount, rightHipMount].forEach((mount) => {
      addMesh(mount, legGeo, pantsMat, [0, -0.08, 0]);
    });
    const mittenGeo = track(new THREE.SphereGeometry(0.09, 16, 12));
    [leftHandMount, rightHandMount].forEach((mount) => {
      addMesh(mount, mittenGeo, skinMat, [0, -0.01, 0.01], [0, 0, 0], [0.95, 1.15, 0.95]);
    });
  } else if (outfitId === 'royal-tunic') {
    // Registered (locked) in the catalog before; model it so it shows if unlocked.
    addMesh(torsoMount, torsoShellGeo(), purpleMat);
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
    const pelvisCoverGeo = new THREE.SphereGeometry(0.256, 22, 16);
    pelvisCoverGeo.scale(1.06, 0.78, 0.95);
    const thighShortGeo = new THREE.CylinderGeometry(0.106, 0.095, 0.16, 18);
    const cuffGeo = new THREE.TorusGeometry(0.096, 0.016, 8, 18);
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
      legWrap.position.y = -0.08;
      mount.add(legWrap);
      const cuff = new THREE.Mesh(
        cuffGeo,
        pantsId === 'royal-trousers' || pantsId === 'star-pajama' ? goldMat : trimMat,
      );
      cuff.position.y = -0.155;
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
    const overlayGeo = new THREE.CapsuleGeometry(0.09, 0.11, 8, 16);
    overlayGeo.rotateX(Math.PI / 2);
    overlayGeo.scale(1.04, 0.65, 1.06);
    const strapGeo = new THREE.TorusGeometry(0.08, 0.016, 8, 16);
    strapGeo.rotateX(Math.PI / 2);
    geometries.push(overlayGeo, strapGeo);

    [leftFootMount, rightFootMount].forEach((mount, sideIdx) => {
      const cover = new THREE.Mesh(overlayGeo, shoeMat);
      cover.position.set(0, 0.005, 0.012);
      mount.add(cover);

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
      strap.position.set(0, 0.052, -0.032);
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
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
