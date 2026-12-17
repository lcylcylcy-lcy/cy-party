import * as THREE from 'three';
import type { PlayerCosmetics } from '../../players/types';
import { applyCharacterOutfit, type AppliedOutfitHandle } from '../cosmetics/OutfitApplier';
import { createCharacterMaterialSet } from './CharacterMaterials';
import type { CharacterAttachmentSockets, CharacterJoints, CharacterModelInstance } from './types';

function createLimbSegmentGeometry(
  radiusTop: number,
  radiusBottom: number,
  length: number,
  radialSegments = 20,
): THREE.BufferGeometry {
  // Lathe profile creating a soft rounded capsule-like tapered limb segment from y=0 down to y=-length
  const points: THREE.Vector2[] = [];
  const capSteps = 6;
  // Top hemispherical cap centered at y=0
  for (let i = 0; i <= capSteps; i++) {
    const theta = (i / capSteps) * (Math.PI / 2);
    const r = Math.sin(theta) * radiusTop;
    const y = Math.cos(theta) * radiusTop * 0.72;
    points.push(new THREE.Vector2(r, y));
  }
  // Tapered shaft
  points.push(new THREE.Vector2(radiusTop * 0.98, -length * 0.25));
  points.push(new THREE.Vector2((radiusTop + radiusBottom) * 0.5, -length * 0.55));
  points.push(new THREE.Vector2(radiusBottom * 0.98, -length * 0.85));
  // Bottom hemispherical cap centered at y=-length
  for (let i = 0; i <= capSteps; i++) {
    const theta = (i / capSteps) * (Math.PI / 2);
    const r = Math.cos(theta) * radiusBottom;
    const y = -length - Math.sin(theta) * radiusBottom * 0.72;
    points.push(new THREE.Vector2(r, y));
  }

  const geo = new THREE.LatheGeometry(points, radialSegments);
  geo.computeVertexNormals();
  return geo;
}

function createChibiTorsoGeometry(): THREE.BufferGeometry {
  // Smooth chubby pear/bean torso rising from y=-0.05 to y=0.47
  const points: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.06),
    new THREE.Vector2(0.14, -0.05),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.295, 0.09),
    new THREE.Vector2(0.29, 0.2),
    new THREE.Vector2(0.26, 0.31),
    new THREE.Vector2(0.21, 0.4),
    new THREE.Vector2(0.14, 0.455),
    new THREE.Vector2(0.08, 0.47),
    new THREE.Vector2(0.0, 0.475),
  ];
  const geo = new THREE.LatheGeometry(points, 32);
  geo.computeVertexNormals();
  return geo;
}

function createShoeGroup(
  side: -1 | 1,
  upperMat: THREE.Material,
  soleMat: THREE.Material,
  seamMat: THREE.Material,
  geometriesToDispose: THREE.BufferGeometry[],
): THREE.Group {
  const shoe = new THREE.Group();
  shoe.name = side < 0 ? 'LeftShoe' : 'RightShoe';

  // Sole (bottom sits flush at y = -0.14 relative to ankle pivot)
  const soleGeo = new THREE.CapsuleGeometry(0.088, 0.115, 8, 18);
  soleGeo.rotateX(Math.PI / 2);
  soleGeo.scale(1.02, 0.38, 1.08);
  geometriesToDispose.push(soleGeo);
  const soleMesh = new THREE.Mesh(soleGeo, soleMat);
  soleMesh.position.set(0, -0.106, 0.042);
  soleMesh.castShadow = true;
  soleMesh.receiveShadow = true;
  shoe.add(soleMesh);

  // Rounded toy sneaker upper
  const upperGeo = new THREE.CapsuleGeometry(0.084, 0.1, 10, 20);
  upperGeo.rotateX(Math.PI / 2);
  upperGeo.scale(1.0, 0.72, 1.05);
  geometriesToDispose.push(upperGeo);
  const upperMesh = new THREE.Mesh(upperGeo, upperMat);
  upperMesh.position.set(0, -0.064, 0.04);
  upperMesh.castShadow = true;
  upperMesh.receiveShadow = true;
  shoe.add(upperMesh);

  // Cute toe cap dome
  const toeGeo = new THREE.SphereGeometry(0.082, 18, 14);
  toeGeo.scale(0.98, 0.72, 1.05);
  geometriesToDispose.push(toeGeo);
  const toeMesh = new THREE.Mesh(toeGeo, upperMat);
  toeMesh.position.set(0, -0.062, 0.095);
  toeMesh.castShadow = true;
  toeMesh.receiveShadow = true;
  shoe.add(toeMesh);

  // Ankle collar cuff
  const cuffGeo = new THREE.TorusGeometry(0.072, 0.018, 10, 20);
  cuffGeo.rotateX(Math.PI / 2);
  geometriesToDispose.push(cuffGeo);
  const cuffMesh = new THREE.Mesh(cuffGeo, seamMat);
  cuffMesh.position.set(0, -0.015, 0.0);
  cuffMesh.castShadow = true;
  shoe.add(cuffMesh);

  return shoe;
}

export function createCharacterModel(): CharacterModelInstance {
  const materials = createCharacterMaterialSet();
  const geometries: THREE.BufferGeometry[] = [];

  const root = new THREE.Group();
  root.name = 'CharacterRoot';

  // Hips / Center-of-mass pivot (grounded height so shoe soles sit exactly at y = 0)
  const hips = new THREE.Group();
  hips.name = 'HipsPivot';
  hips.position.set(0, 0.56, 0);
  root.add(hips);

  // Rounded pelvis cap bridging hip sockets smoothly
  const pelvisGeo = new THREE.SphereGeometry(0.24, 24, 18);
  pelvisGeo.scale(0.98, 0.84, 0.94);
  geometries.push(pelvisGeo);
  const pelvisMesh = new THREE.Mesh(pelvisGeo, materials.bodyVinyl);
  pelvisMesh.position.set(0, 0.01, 0);
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  hips.add(pelvisMesh);

  // Torso pivot
  const torso = new THREE.Group();
  torso.name = 'TorsoPivot';
  torso.position.set(0, 0.02, 0);
  hips.add(torso);

  const torsoGeo = createChibiTorsoGeometry();
  torsoGeo.scale(0.98, 1.04, 0.94);
  geometries.push(torsoGeo);
  const torsoMesh = new THREE.Mesh(torsoGeo, materials.bodyVinyl);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torso.add(torsoMesh);

  // Neck & Head pivots
  const neck = new THREE.Group();
  neck.name = 'NeckPivot';
  neck.position.set(0, 0.45, 0);
  torso.add(neck);

  // Subtle neck cylinder for clean head articulation without gaps
  const neckGeo = new THREE.CylinderGeometry(0.088, 0.11, 0.12, 18);
  geometries.push(neckGeo);
  const neckMesh = new THREE.Mesh(neckGeo, materials.limbVinyl);
  neckMesh.position.set(0, 0.03, 0);
  neckMesh.castShadow = true;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.name = 'HeadPivot';
  head.position.set(0, 0.07, 0);
  neck.add(head);

  // Big cute faceless round chibi head (smooth rounded vinyl sphere)
  const headGeo = new THREE.SphereGeometry(0.42, 36, 28);
  headGeo.scale(0.99, 1.01, 0.98);
  geometries.push(headGeo);
  const headMesh = new THREE.Mesh(headGeo, materials.bodyVinyl);
  headMesh.position.set(0, 0.39, 0.01);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  head.add(headMesh);

  // Optional wardrobe preview scarf (hidden by default; shown in wardrobe preview mode)
  const scarfGroup = new THREE.Group();
  scarfGroup.name = 'WardrobePreviewScarf';
  scarfGroup.visible = false;
  const scarfRingGeo = new THREE.TorusGeometry(0.155, 0.036, 12, 26);
  scarfRingGeo.rotateX(Math.PI / 2);
  geometries.push(scarfRingGeo);
  const scarfRing = new THREE.Mesh(scarfRingGeo, materials.scarfPreview);
  scarfRing.position.set(0, 0.01, 0.01);
  scarfRing.castShadow = true;
  scarfGroup.add(scarfRing);

  const scarfTailGeo = new THREE.CapsuleGeometry(0.032, 0.14, 6, 12);
  geometries.push(scarfTailGeo);
  const scarfTail = new THREE.Mesh(scarfTailGeo, materials.scarfPreview);
  scarfTail.position.set(0.11, -0.07, 0.12);
  scarfTail.rotation.set(0.28, 0, -0.25);
  scarfTail.castShadow = true;
  scarfGroup.add(scarfTail);
  neck.add(scarfGroup);

  // Build Arms (Left & Right)
  const upperArmGeo = createLimbSegmentGeometry(0.072, 0.062, 0.17);
  const forearmGeo = createLimbSegmentGeometry(0.062, 0.056, 0.15);
  const handGeo = new THREE.SphereGeometry(0.076, 20, 16);
  handGeo.scale(0.95, 1.05, 0.92);
  const thumbGeo = new THREE.SphereGeometry(0.032, 12, 10);
  const jointCapGeo = new THREE.SphereGeometry(0.068, 16, 12);
  geometries.push(upperArmGeo, forearmGeo, handGeo, thumbGeo, jointCapGeo);

  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.name = side < 0 ? 'LeftShoulderPivot' : 'RightShoulderPivot';
    shoulder.position.set(side * 0.285, 0.365, 0);
    torso.add(shoulder);

    const shoulderBall = new THREE.Mesh(jointCapGeo, materials.limbVinyl);
    shoulderBall.castShadow = true;
    shoulder.add(shoulderBall);

    const upperArm = new THREE.Mesh(upperArmGeo, materials.limbVinyl);
    upperArm.castShadow = true;
    upperArm.receiveShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.name = side < 0 ? 'LeftElbowPivot' : 'RightElbowPivot';
    elbow.position.set(0, -0.17, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(forearmGeo, materials.limbVinyl);
    forearm.castShadow = true;
    forearm.receiveShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Group();
    hand.name = side < 0 ? 'LeftHandPivot' : 'RightHandPivot';
    hand.position.set(0, -0.165, 0);
    elbow.add(hand);

    const handMesh = new THREE.Mesh(handGeo, materials.bodyVinyl);
    handMesh.position.set(0, -0.035, 0.01);
    handMesh.castShadow = true;
    handMesh.receiveShadow = true;
    hand.add(handMesh);

    const thumbMesh = new THREE.Mesh(thumbGeo, materials.bodyVinyl);
    thumbMesh.position.set(-side * 0.055, -0.015, 0.045);
    thumbMesh.castShadow = true;
    hand.add(thumbMesh);

    return { shoulder, elbow, hand };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Build Legs & Shoes (Left & Right)
  const thighGeo = createLimbSegmentGeometry(0.095, 0.082, 0.21);
  const shinGeo = createLimbSegmentGeometry(0.08, 0.068, 0.21);
  const hipBallGeo = new THREE.SphereGeometry(0.092, 16, 12);
  geometries.push(thighGeo, shinGeo, hipBallGeo);

  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.name = side < 0 ? 'LeftHipPivot' : 'RightHipPivot';
    hip.position.set(side * 0.135, 0, 0);
    hips.add(hip);

    const hipBall = new THREE.Mesh(hipBallGeo, materials.limbVinyl);
    hipBall.castShadow = true;
    hip.add(hipBall);

    const thigh = new THREE.Mesh(thighGeo, materials.limbVinyl);
    thigh.castShadow = true;
    thigh.receiveShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.name = side < 0 ? 'LeftKneePivot' : 'RightKneePivot';
    knee.position.set(0, -0.21, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(shinGeo, materials.limbVinyl);
    shin.castShadow = true;
    shin.receiveShadow = true;
    knee.add(shin);

    const ankle = new THREE.Group();
    ankle.name = side < 0 ? 'LeftAnklePivot' : 'RightAnklePivot';
    ankle.position.set(0, -0.21, 0);
    knee.add(ankle);

    const shoe = createShoeGroup(
      side,
      materials.shoeUpper,
      materials.shoeSole,
      materials.jointSeam,
      geometries,
    );
    ankle.add(shoe);

    return { hip, knee, ankle };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Attachment Sockets for Future Dress-Up System
  const createSocket = (name: string, parent: THREE.Group, pos: [number, number, number]) => {
    const socket = new THREE.Group();
    socket.name = `Socket_${name}`;
    socket.position.set(pos[0], pos[1], pos[2]);
    parent.add(socket);
    return socket;
  };

  const sockets: CharacterAttachmentSockets = {
    hat: createSocket('hat', head, [0, 0.81, 0.01]),
    face: createSocket('face', head, [0, 0.39, 0.44]),
    neck: createSocket('neck', neck, [0, 0.01, 0]),
    back: createSocket('back', torso, [0, 0.24, -0.27]),
    waist: createSocket('waist', hips, [0, 0.04, 0]),
    leftHand: createSocket('leftHand', leftArm.hand, [0, -0.05, 0.05]),
    rightHand: createSocket('rightHand', rightArm.hand, [0, -0.05, 0.05]),
    leftFoot: createSocket('leftFoot', leftLeg.ankle, [0, -0.07, 0.04]),
    rightFoot: createSocket('rightFoot', rightLeg.ankle, [0, -0.07, 0.04]),
  };

  const joints: CharacterJoints = {
    root,
    hips,
    torso,
    neck,
    head,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    leftHand: leftArm.hand,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    rightHand: rightArm.hand,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    leftAnkle: leftLeg.ankle,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    rightAnkle: rightLeg.ankle,
  };

  let activeOutfit: AppliedOutfitHandle | null = null;

  return {
    joints,
    sockets,
    applyCosmetics: (cosmetics: PlayerCosmetics, accentHex: string) => {
      activeOutfit?.dispose();
      scarfGroup.visible = false;
      activeOutfit = applyCharacterOutfit(joints, sockets, cosmetics, accentHex);
    },
    setWardrobeScarfColor: (hex: string | null) => {
      activeOutfit?.dispose();
      activeOutfit = null;
      if (!hex) {
        scarfGroup.visible = false;
      } else {
        scarfGroup.visible = true;
        materials.scarfPreview.color.set(hex);
      }
    },
    setHighlightRingColor: (_hex: string) => {
      // Handled by stage pedestal ring
    },
    dispose: () => {
      activeOutfit?.dispose();
      geometries.forEach((g) => g.dispose());
      materials.dispose();
    },
  };
}
