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

  // 1. HAT
  const hatId = cosmetics.hatId ?? 'none';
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
  } else {
    hatMount.rotation.set(0, 0, 0);
  }

  // 2. OUTFIT / TOP
  const outfitId = cosmetics.outfitId ?? 'none';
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
  }

  // 3. PANTS
  const pantsId = cosmetics.pantsId ?? 'none';
  if (pantsId && pantsId !== 'none') {
    const pantsMat = pantsId === 'royal-trousers' ? secondaryMat : mainMat;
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

    [leftHipMount, rightHipMount].forEach((mount) => {
      const legWrap = new THREE.Mesh(thighShortGeo, pantsMat);
      legWrap.position.y = -0.08;
      mount.add(legWrap);
      const cuff = new THREE.Mesh(cuffGeo, pantsId === 'royal-trousers' ? goldMat : trimMat);
      cuff.position.y = -0.155;
      mount.add(cuff);

      if (pantsId === 'striped-pants') {
        const stripe = new THREE.Mesh(cuffGeo, trimMat);
        stripe.position.y = -0.08;
        mount.add(stripe);
      }
    });
  }

  // 4. SHOES
  const shoesId = cosmetics.shoesId ?? 'none';
  if (shoesId && shoesId !== 'none') {
    const shoeMat = shoesId === 'star-boots' ? goldMat : mainMat;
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

      const strap = new THREE.Mesh(strapGeo, trimMat);
      strap.position.set(0, 0.052, -0.032);
      mount.add(strap);

      if (shoesId === 'wing-shoes') {
        const wingGeo = new THREE.ConeGeometry(0.04, 0.12, 8);
        geometries.push(wingGeo);
        const wing = new THREE.Mesh(wingGeo, trimMat);
        wing.position.set(sideIdx === 0 ? -0.1 : 0.1, 0.04, -0.04);
        wing.rotation.set(-0.5, 0, sideIdx === 0 ? 0.5 : -0.5);
        mount.add(wing);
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
  }

  // 6. BACK ACCESSORY
  const backId = cosmetics.backId ?? 'none';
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
      clearGroup(specialMount);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
