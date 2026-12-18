import * as THREE from 'three';

export interface ActiveVisualRitual {
  root: THREE.Group;
  startedAtMs: number;
  durationMs: number;
  midFired?: boolean;
  completed?: boolean;
  onMidpoint?: () => void;
  onComplete?: () => void;
  update: (normT: number, dt: number, elapsedSec: number) => void;
  dispose: () => void;
}

export class MeshBucket {
  readonly root = new THREE.Group();
  readonly geometries: THREE.BufferGeometry[] = [];
  readonly materials: THREE.Material[] = [];

  trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  dispose = (): void => {
    this.root.removeFromParent();
    for (let i = 0; i < this.geometries.length; i++) {
      this.geometries[i].dispose();
    }
    for (let i = 0; i < this.materials.length; i++) {
      this.materials[i].dispose();
    }
    this.geometries.length = 0;
    this.materials.length = 0;
  };
}

export function makeStarMesh(bucket: MeshBucket, radius: number, color: string): THREE.Group {
  const g = new THREE.Group();
  const mat = bucket.trackMat(
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.32,
      roughness: 0.22,
      metalness: 0.72,
    }),
  );
  const coreGeo = bucket.trackGeo(new THREE.OctahedronGeometry(radius, 0));
  const core = new THREE.Mesh(coreGeo, mat);
  g.add(core);
  const spikeGeo = bucket.trackGeo(new THREE.ConeGeometry(radius * 0.36, radius * 1.15, 5));
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Mesh(spikeGeo, mat);
    const angle = (i / 4) * Math.PI * 2;
    sp.position.set(Math.cos(angle) * radius * 0.65, Math.sin(angle) * radius * 0.65, 0);
    sp.rotation.z = angle - Math.PI / 2;
    g.add(sp);
  }
  return g;
}

export function createItemUsageRitual(
  itemId: string,
  anchorPos: THREE.Vector3,
  startedAtMs: number,
  onComplete?: () => void,
): ActiveVisualRitual {
  const bucket = new MeshBucket();
  bucket.root.position.copy(anchorPos);

  const goldMat = bucket.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#FFD43B',
      emissive: '#F59F00',
      emissiveIntensity: 0.28,
      roughness: 0.2,
      metalness: 0.85,
    }),
  );
  const cyanMat = bucket.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#0EA5E9',
      emissiveIntensity: 0.4,
      roughness: 0.22,
      metalness: 0.55,
    }),
  );

  // Ground subtle accent ring common to all item rituals
  const baseRingGeo = bucket.trackGeo(new THREE.TorusGeometry(0.62, 0.035, 10, 28));
  baseRingGeo.rotateX(Math.PI / 2);
  const baseRingMat = bucket.trackMat(
    new THREE.MeshBasicMaterial({
      color:
        itemId === 'turbo-ten-dice' || itemId === 'precision-dice' || itemId === 'coin-rain'
          ? '#FF4D6D'
          : itemId === 'lucky-clover'
            ? '#10B981'
            : itemId === 'star-discount-ticket'
              ? '#A855F7'
              : itemId === 'candy-shield'
                ? '#38BDF8'
                : '#FFD43B',
      transparent: true,
      opacity: 0.78,
    }),
  );
  const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
  baseRing.position.y = 0.05;
  bucket.root.add(baseRing);

  let updateFn: (t: number, dt: number, elapsedSec: number) => void;

  if (itemId === 'dice-plus') {
    const plusGroup = new THREE.Group();
    plusGroup.position.y = 1.52;
    const cubeGeo = bucket.trackGeo(new THREE.BoxGeometry(0.38, 0.38, 0.38));
    const emMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#22C55E',
        emissive: '#16A34A',
        emissiveIntensity: 0.35,
        roughness: 0.2,
        metalness: 0.45,
        transparent: true,
        opacity: 0.88,
      }),
    );
    plusGroup.add(new THREE.Mesh(cubeGeo, emMat));
    const barGeo = bucket.trackGeo(new THREE.BoxGeometry(0.56, 0.12, 0.12));
    const barV = new THREE.Mesh(barGeo, goldMat);
    barV.rotation.z = Math.PI / 2;
    plusGroup.add(new THREE.Mesh(barGeo, goldMat), barV);

    const arrowGeo = bucket.trackGeo(new THREE.ConeGeometry(0.09, 0.22, 6));
    const arrows: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const a = new THREE.Mesh(arrowGeo, goldMat);
      arrows.push(a);
      bucket.root.add(a);
    }
    bucket.root.add(plusGroup);
    updateFn = (t) => {
      plusGroup.rotation.y = t * Math.PI * 3.5;
      plusGroup.position.y = 1.38 + Math.sin(t * Math.PI) * 0.42;
      const sc = t < 0.18 ? t / 0.18 : t > 0.82 ? (1 - t) / 0.18 : 1;
      plusGroup.scale.setScalar(Math.max(0.01, sc));
      for (let i = 0; i < arrows.length; i++) {
        const ang = t * 5.2 + (i * Math.PI * 2) / 3;
        arrows[i].position.set(Math.cos(ang) * 0.65, 0.35 + ((t * 1.4 + i * 0.22) % 1) * 1.45, Math.sin(ang) * 0.65);
        arrows[i].scale.setScalar(Math.max(0.01, sc));
      }
      baseRing.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.4);
      baseRingMat.opacity = (1 - t) * 0.8;
    };
  } else if (itemId === 'double-dice') {
    const ringGeo = bucket.trackGeo(new THREE.TorusGeometry(0.75, 0.032, 10, 32));
    const r1 = new THREE.Mesh(ringGeo, cyanMat);
    const r2 = new THREE.Mesh(ringGeo, goldMat);
    r1.position.y = 1.1;
    r2.position.y = 1.1;
    r1.rotation.x = Math.PI * 0.35;
    r2.rotation.x = -Math.PI * 0.35;
    const dGeo = bucket.trackGeo(new THREE.BoxGeometry(0.32, 0.32, 0.32));
    const d1 = new THREE.Mesh(dGeo, goldMat);
    const d2 = new THREE.Mesh(dGeo, cyanMat);
    bucket.root.add(r1, r2, d1, d2);
    updateFn = (t) => {
      const sc = t < 0.16 ? t / 0.16 : t > 0.84 ? (1 - t) / 0.16 : 1;
      r1.rotation.z = t * Math.PI * 3;
      r2.rotation.z = -t * Math.PI * 3;
      r1.scale.setScalar(Math.max(0.01, sc));
      r2.scale.setScalar(Math.max(0.01, sc));
      const a1 = t * Math.PI * 5;
      d1.position.set(Math.cos(a1) * 0.68, 1.1 + Math.sin(a1 * 2) * 0.22, Math.sin(a1) * 0.68);
      d2.position.set(Math.cos(a1 + Math.PI) * 0.68, 1.1 - Math.sin(a1 * 2) * 0.22, Math.sin(a1 + Math.PI) * 0.68);
      d1.rotation.set(a1, a1 * 1.4, 0);
      d2.rotation.set(-a1, a1 * 1.2, 0);
      d1.scale.setScalar(Math.max(0.01, sc));
      d2.scale.setScalar(Math.max(0.01, sc));
      baseRingMat.opacity = (1 - t) * 0.82;
    };
  } else if (itemId === 'turbo-ten-dice') {
    const coreGeo = bucket.trackGeo(new THREE.IcosahedronGeometry(0.36, 0));
    const rubyMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FF2E54',
        emissive: '#FF5E3A',
        emissiveIntensity: 0.65,
        roughness: 0.18,
        metalness: 0.72,
      }),
    );
    const core = new THREE.Mesh(coreGeo, rubyMat);
    core.position.y = 1.55;
    const waveGeo = bucket.trackGeo(new THREE.TorusGeometry(0.55, 0.04, 10, 28));
    waveGeo.rotateX(Math.PI / 2);
    const w1 = new THREE.Mesh(waveGeo, rubyMat);
    const w2 = new THREE.Mesh(waveGeo, goldMat);
    bucket.root.add(core, w1, w2);
    updateFn = (t) => {
      const sc = t < 0.15 ? t / 0.15 : t > 0.85 ? (1 - t) / 0.15 : 1;
      core.position.y = 1.4 + Math.sin(t * Math.PI) * 0.35;
      core.rotation.set(t * 7, t * 9, 0);
      core.scale.setScalar(Math.max(0.01, sc * (1 + Math.sin(t * Math.PI * 4) * 0.12)));
      const p1 = (t * 1.8) % 1;
      const p2 = (t * 1.8 + 0.5) % 1;
      w1.position.y = 0.25 + p1 * 1.3;
      w1.scale.setScalar(0.5 + p1 * 1.15);
      w2.position.y = 0.25 + p2 * 1.3;
      w2.scale.setScalar(0.5 + p2 * 1.15);
      baseRingMat.opacity = (1 - t) * 0.85;
    };
  } else if (itemId === 'golden-coin-bag') {
    const bagGroup = new THREE.Group();
    bagGroup.position.y = 1.5;
    const pouchGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.2, 0.3, 0.36, 16));
    const pouchMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({ color: '#E11D48', roughness: 0.45, metalness: 0.15 }),
    );
    const collarGeo = bucket.trackGeo(new THREE.TorusGeometry(0.18, 0.04, 10, 20));
    collarGeo.rotateX(Math.PI / 2);
    const pouch = new THREE.Mesh(pouchGeo, pouchMat);
    const collar = new THREE.Mesh(collarGeo, goldMat);
    collar.position.y = 0.16;
    bagGroup.add(pouch, collar);
    bucket.root.add(bagGroup);

    const coinGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.036, 16));
    coinGeo.rotateX(Math.PI / 2);
    const coins: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(coinGeo, goldMat);
      coins.push(c);
      bucket.root.add(c);
    }
    updateFn = (t) => {
      const sc = t < 0.16 ? t / 0.16 : t > 0.84 ? (1 - t) / 0.16 : 1;
      bagGroup.scale.setScalar(Math.max(0.01, sc));
      bagGroup.rotation.z = Math.sin(t * Math.PI * 5) * 0.28;
      bagGroup.position.y = 1.45 + Math.sin(t * Math.PI) * 0.25;
      for (let i = 0; i < coins.length; i++) {
        const ang = (i / coins.length) * Math.PI * 2 + t * 2.5;
        const arcT = Math.max(0, Math.min(1, t * 1.25 - i * 0.05));
        const r = arcT * 0.85;
        const y = 1.55 + Math.sin(arcT * Math.PI) * 0.72 - arcT * 0.45;
        coins[i].position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
        coins[i].rotation.y = t * 12 + i;
        coins[i].scale.setScalar(arcT > 0.02 && arcT < 0.96 ? 1 : 0.01);
      }
      baseRingMat.opacity = (1 - t) * 0.8;
    };
  } else if (itemId === 'lucky-clover') {
    const clover = new THREE.Group();
    clover.position.y = 1.5;
    const leafGeo = bucket.trackGeo(new THREE.SphereGeometry(0.18, 12, 10));
    leafGeo.scale(1.1, 0.45, 1.35);
    const leafMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#10B981',
        emissive: '#059669',
        emissiveIntensity: 0.35,
        roughness: 0.26,
        metalness: 0.22,
      }),
    );
    for (let i = 0; i < 4; i++) {
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      const ang = (i * Math.PI) / 2;
      leaf.position.set(Math.cos(ang) * 0.22, 0, Math.sin(ang) * 0.22);
      leaf.rotation.y = -ang;
      clover.add(leaf);
    }
    const pillarGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.55, 0.65, 1.5, 20, 1, true));
    const pillarMat = bucket.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#34D399',
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.y = 0.78;
    bucket.root.add(clover, pillar);
    updateFn = (t) => {
      const sc = t < 0.16 ? t / 0.16 : t > 0.82 ? (1 - t) / 0.18 : 1;
      clover.position.y = 1.35 + Math.sin(t * Math.PI) * 0.45;
      clover.rotation.y = t * Math.PI * 4.5;
      clover.scale.setScalar(Math.max(0.01, sc * 1.15));
      pillar.scale.set(0.85 + t * 0.35, Math.max(0.01, sc), 0.85 + t * 0.35);
      pillarMat.opacity = (1 - t) * 0.28;
      baseRingMat.opacity = (1 - t) * 0.82;
    };
  } else if (itemId === 'dash-boots') {
    const wingGeo = bucket.trackGeo(new THREE.BoxGeometry(0.28, 0.12, 0.08));
    const coralMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FB7185',
        emissive: '#F43F5E',
        emissiveIntensity: 0.3,
        roughness: 0.24,
        metalness: 0.35,
      }),
    );
    const wings: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const w = new THREE.Mesh(wingGeo, i % 2 === 0 ? coralMat : goldMat);
      wings.push(w);
      bucket.root.add(w);
    }
    const windGeo = bucket.trackGeo(new THREE.TorusGeometry(0.64, 0.028, 8, 28, Math.PI * 1.25));
    windGeo.rotateX(Math.PI / 2);
    const wind1 = new THREE.Mesh(windGeo, cyanMat);
    const wind2 = new THREE.Mesh(windGeo, goldMat);
    bucket.root.add(wind1, wind2);
    updateFn = (t) => {
      const sc = t < 0.14 ? t / 0.14 : t > 0.84 ? (1 - t) / 0.16 : 1;
      for (let i = 0; i < wings.length; i++) {
        const ang = t * 9 + (i * Math.PI) / 2;
        wings[i].position.set(Math.cos(ang) * 0.56, 0.32 + Math.sin(t * Math.PI + i) * 0.28, Math.sin(ang) * 0.56);
        wings[i].rotation.y = -ang;
        wings[i].scale.setScalar(Math.max(0.01, sc));
      }
      wind1.position.y = 0.3 + t * 0.9;
      wind1.rotation.y = t * 11;
      wind2.position.y = 0.6 + t * 0.95;
      wind2.rotation.y = -t * 9;
      wind1.scale.setScalar(Math.max(0.01, sc));
      wind2.scale.setScalar(Math.max(0.01, sc));
      baseRingMat.opacity = (1 - t) * 0.8;
    };
  } else if (itemId === 'warp-feather') {
    const featherGroup = new THREE.Group();
    const plumeGeo = bucket.trackGeo(new THREE.SphereGeometry(0.18, 12, 10));
    plumeGeo.scale(0.65, 2.2, 0.18);
    const plume = new THREE.Mesh(plumeGeo, cyanMat);
    const quillGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.018, 0.025, 0.72, 8));
    const quill = new THREE.Mesh(quillGeo, goldMat);
    featherGroup.add(plume, quill);
    featherGroup.rotation.z = 0.35;
    bucket.root.add(featherGroup);

    const haloGeo = bucket.trackGeo(new THREE.TorusGeometry(0.6, 0.032, 10, 28));
    haloGeo.rotateX(Math.PI / 2);
    const halo = new THREE.Mesh(haloGeo, cyanMat);
    bucket.root.add(halo);

    updateFn = (t) => {
      const sc = t < 0.16 ? t / 0.16 : t > 0.84 ? (1 - t) / 0.16 : 1;
      const ang = t * Math.PI * 5;
      featherGroup.position.set(Math.cos(ang) * 0.48, 0.65 + t * 1.15, Math.sin(ang) * 0.48);
      featherGroup.rotation.y = -ang;
      featherGroup.scale.setScalar(Math.max(0.01, sc));
      halo.position.y = 0.3 + t * 1.4;
      halo.scale.setScalar(0.75 + Math.sin(t * Math.PI) * 0.45);
      baseRingMat.opacity = (1 - t) * 0.85;
    };
  } else if (itemId === 'coin-magnet') {
    const magnetGroup = new THREE.Group();
    const arcGeo = bucket.trackGeo(new THREE.TorusGeometry(0.24, 0.065, 10, 22, Math.PI));
    const redMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.25, metalness: 0.45 }),
    );
    const silverMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.2, metalness: 0.85 }),
    );
    const arc = new THREE.Mesh(arcGeo, redMat);
    const tipGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.14, 12));
    const tipL = new THREE.Mesh(tipGeo, silverMat);
    const tipR = new THREE.Mesh(tipGeo, silverMat);
    tipL.position.set(-0.24, -0.07, 0);
    tipR.position.set(0.24, -0.07, 0);
    magnetGroup.add(arc, tipL, tipR);
    magnetGroup.position.y = 1.5;
    bucket.root.add(magnetGroup);

    const coinGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.032, 14));
    coinGeo.rotateX(Math.PI / 2);
    const coins: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Mesh(coinGeo, goldMat);
      coins.push(c);
      bucket.root.add(c);
    }
    updateFn = (t) => {
      const sc = t < 0.15 ? t / 0.15 : t > 0.85 ? (1 - t) / 0.15 : 1;
      magnetGroup.rotation.y = t * Math.PI * 4;
      magnetGroup.position.y = 1.48 + Math.sin(t * Math.PI * 2) * 0.12;
      magnetGroup.scale.setScalar(Math.max(0.01, sc * 1.15));
      for (let i = 0; i < coins.length; i++) {
        const ang = (i / coins.length) * Math.PI * 2 + t * 6.5;
        const r = Math.max(0.08, (1 - t) * 1.25);
        const y = 0.4 + t * 1.05;
        coins[i].position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
        coins[i].rotation.y = t * 10;
        coins[i].scale.setScalar(Math.max(0.01, sc));
      }
      baseRingMat.opacity = (1 - t) * 0.82;
    };
  } else if (itemId === 'position-swap') {
    // Twin mirrors orbiting the actor, trading places.
    const pinkMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#EC4899',
        emissive: '#BE185D',
        emissiveIntensity: 0.4,
        roughness: 0.22,
        metalness: 0.55,
      }),
    );
    const glassMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FCE7F3',
        emissive: '#F9A8D4',
        emissiveIntensity: 0.55,
        roughness: 0.08,
        metalness: 0.85,
      }),
    );
    const mirrors: THREE.Group[] = [];
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      const frameGeo = bucket.trackGeo(new THREE.TorusGeometry(0.3, 0.045, 10, 26));
      const frame = new THREE.Mesh(frameGeo, pinkMat);
      frame.scale.y = 1.3;
      const glassGeo = bucket.trackGeo(new THREE.CircleGeometry(0.28, 26));
      const glass = new THREE.Mesh(glassGeo, glassMat);
      glass.scale.y = 1.3;
      const handleGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 10));
      const handle = new THREE.Mesh(handleGeo, goldMat);
      handle.position.y = -0.52;
      g.add(frame, glass, handle);
      mirrors.push(g);
      bucket.root.add(g);
    }
    updateFn = (t) => {
      const sc = t < 0.15 ? t / 0.15 : t > 0.85 ? (1 - t) / 0.15 : 1;
      mirrors.forEach((g, i) => {
        const ang = t * Math.PI * 4 + i * Math.PI;
        g.position.set(
          Math.cos(ang) * 0.72,
          1.05 + Math.sin(t * Math.PI * 2 + i * Math.PI) * 0.22,
          Math.sin(ang) * 0.72,
        );
        g.rotation.y = -ang + Math.PI / 2;
        g.scale.setScalar(Math.max(0.01, sc));
      });
      baseRingMat.opacity = (1 - t) * 0.85;
    };
  } else if (itemId === 'banana-peel') {
    // Peel flops down onto the tile and settles there as a trap.
    const peel = new THREE.Group();
    const peelMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFD21F',
        emissive: '#F59F00',
        emissiveIntensity: 0.3,
        roughness: 0.35,
        metalness: 0.15,
      }),
    );
    const stripGeo = bucket.trackGeo(new THREE.ConeGeometry(0.11, 0.55, 8));
    stripGeo.scale(1, 1, 0.45);
    for (let i = 0; i < 4; i++) {
      const strip = new THREE.Mesh(stripGeo, peelMat);
      const ang = (i / 4) * Math.PI * 2 + 0.4;
      strip.position.set(Math.cos(ang) * 0.22, 0.1, Math.sin(ang) * 0.22);
      strip.rotation.set(Math.sin(ang) * 1.15, 0, -Math.cos(ang) * 1.15);
      peel.add(strip);
    }
    const stemGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.035, 0.05, 0.22, 8));
    const stemMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({ color: '#65A30D', roughness: 0.5 }),
    );
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.y = 0.22;
    peel.add(stem);
    bucket.root.add(peel);
    updateFn = (t) => {
      const drop = Math.min(1, t * 1.6);
      peel.position.y = 1.5 * (1 - drop) * (1 - drop) + Math.abs(Math.sin(drop * Math.PI * 2)) * 0.12 * (1 - drop);
      peel.rotation.y = t * Math.PI * 3;
      const sc = t > 0.88 ? Math.max(0.01, (1 - t) / 0.12) : 1;
      peel.scale.setScalar(sc);
      baseRingMat.opacity = (1 - t) * 0.82;
    };
  } else if (itemId === 'candy-shield') {
    // Shield rises in front of the actor inside a protective bubble.
    const shieldGroup = new THREE.Group();
    shieldGroup.position.y = 1.15;
    const faceGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.42, 0.3, 0.1, 6));
    faceGeo.rotateX(Math.PI / 2);
    const face = new THREE.Mesh(faceGeo, cyanMat);
    const rimGeo = bucket.trackGeo(new THREE.TorusGeometry(0.42, 0.045, 10, 6));
    const rim = new THREE.Mesh(rimGeo, goldMat);
    const miniStar = makeStarMesh(bucket, 0.16, '#FF2E54');
    miniStar.position.z = 0.08;
    shieldGroup.add(face, rim, miniStar);
    const bubbleGeo = bucket.trackGeo(new THREE.SphereGeometry(0.78, 20, 14));
    const bubbleMat = bucket.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#7DD3FC',
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const bubble = new THREE.Mesh(bubbleGeo, bubbleMat);
    bubble.position.y = 1.0;
    bucket.root.add(shieldGroup, bubble);
    updateFn = (t) => {
      const sc = t < 0.16 ? t / 0.16 : t > 0.84 ? (1 - t) / 0.16 : 1;
      shieldGroup.rotation.y = Math.sin(t * Math.PI * 2) * 0.5;
      shieldGroup.position.y = 1.05 + Math.sin(t * Math.PI) * 0.3;
      shieldGroup.scale.setScalar(Math.max(0.01, sc * 1.15));
      bubble.scale.setScalar(Math.max(0.01, sc * (1 + Math.sin(t * Math.PI * 3) * 0.06)));
      bubbleMat.opacity = (1 - t) * 0.22;
      baseRingMat.opacity = (1 - t) * 0.82;
    };
  } else if (itemId === 'precision-dice') {
    // Target rings converge on a die that locks into place.
    const dieGeo = bucket.trackGeo(new THREE.BoxGeometry(0.36, 0.36, 0.36));
    const dieMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFF7ED',
        emissive: '#FF6A1A',
        emissiveIntensity: 0.35,
        roughness: 0.2,
        metalness: 0.4,
      }),
    );
    const die = new THREE.Mesh(dieGeo, dieMat);
    die.position.y = 1.45;
    const ringGeo = bucket.trackGeo(new THREE.TorusGeometry(0.55, 0.03, 10, 32));
    const ringMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FF2E54',
        emissive: '#E11D48',
        emissiveIntensity: 0.5,
        roughness: 0.25,
        metalness: 0.5,
      }),
    );
    const ring1 = new THREE.Mesh(ringGeo, ringMat);
    const ring2 = new THREE.Mesh(ringGeo, goldMat);
    ring1.position.y = 1.45;
    ring2.position.y = 1.45;
    bucket.root.add(die, ring1, ring2);
    updateFn = (t) => {
      const sc = t < 0.15 ? t / 0.15 : t > 0.85 ? (1 - t) / 0.15 : 1;
      const lock = Math.min(1, t * 1.8);
      die.rotation.set((1 - lock) * 4, (1 - lock) * 5, 0);
      die.position.y = 1.45 + Math.sin(t * Math.PI) * 0.18;
      die.scale.setScalar(Math.max(0.01, sc));
      const converge = 1.7 - lock * 0.75;
      ring1.scale.setScalar(Math.max(0.01, sc * converge));
      ring2.scale.setScalar(Math.max(0.01, sc * converge * 0.72));
      ring1.rotation.z = t * Math.PI * 2;
      ring2.rotation.z = -t * Math.PI * 2;
      baseRingMat.opacity = (1 - t) * 0.85;
    };
  } else if (itemId === 'double-coin-charm') {
    // Two coins orbit and merge into a brighter pair.
    const coinGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 20));
    coinGeo.rotateX(Math.PI / 2);
    const coin1 = new THREE.Mesh(coinGeo, goldMat);
    const coin2 = new THREE.Mesh(coinGeo, goldMat);
    bucket.root.add(coin1, coin2);
    updateFn = (t) => {
      const sc = t < 0.16 ? t / 0.16 : t > 0.84 ? (1 - t) / 0.16 : 1;
      const ang = t * Math.PI * 4;
      const r = 0.55 - Math.min(1, t * 1.5) * 0.3;
      coin1.position.set(Math.cos(ang) * r, 1.45 + Math.sin(t * Math.PI) * 0.25, Math.sin(ang) * r);
      coin2.position.set(Math.cos(ang + Math.PI) * r, 1.45 + Math.sin(t * Math.PI) * 0.25, Math.sin(ang + Math.PI) * r);
      coin1.rotation.y = t * 10;
      coin2.rotation.y = -t * 10;
      coin1.scale.setScalar(Math.max(0.01, sc));
      coin2.scale.setScalar(Math.max(0.01, sc));
      baseRingMat.opacity = (1 - t) * 0.82;
    };
  } else if (itemId === 'coin-rain') {
    // Red envelope pops open and coins rain down around the actor.
    const envelope = new THREE.Group();
    envelope.position.y = 1.85;
    const envGeo = bucket.trackGeo(new THREE.BoxGeometry(0.55, 0.72, 0.08));
    const envMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#E11D48',
        emissive: '#9F1239',
        emissiveIntensity: 0.35,
        roughness: 0.3,
        metalness: 0.3,
      }),
    );
    const envBody = new THREE.Mesh(envGeo, envMat);
    const seal = makeStarMesh(bucket, 0.14, '#FFD43B');
    seal.position.z = 0.07;
    envelope.add(envBody, seal);
    bucket.root.add(envelope);
    const coinGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 14));
    coinGeo.rotateX(Math.PI / 2);
    const coins: THREE.Mesh[] = [];
    for (let i = 0; i < 10; i++) {
      const c = new THREE.Mesh(coinGeo, goldMat);
      coins.push(c);
      bucket.root.add(c);
    }
    updateFn = (t) => {
      const sc = t < 0.14 ? t / 0.14 : t > 0.86 ? (1 - t) / 0.14 : 1;
      envelope.rotation.y = t * Math.PI * 3;
      envelope.position.y = 1.75 + Math.sin(t * Math.PI) * 0.3;
      envelope.scale.setScalar(Math.max(0.01, sc));
      for (let i = 0; i < coins.length; i++) {
        const fall = Math.max(0, Math.min(1, t * 1.3 - (i % 5) * 0.08));
        const ang = (i / coins.length) * Math.PI * 2;
        const r = 0.25 + (i % 3) * 0.28;
        coins[i].position.set(Math.cos(ang) * r, 1.9 - fall * 1.75, Math.sin(ang) * r);
        coins[i].rotation.y = t * 12 + i;
        coins[i].scale.setScalar(fall > 0.02 && fall < 0.98 ? 1 : 0.01);
      }
      baseRingMat.opacity = (1 - t) * 0.85;
    };
  } else {
    // 'star-discount-ticket'
    const ticket = new THREE.Group();
    ticket.position.y = 1.52;
    const cardGeo = bucket.trackGeo(new THREE.BoxGeometry(0.72, 0.42, 0.06));
    const violetMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#8B5CF6',
        emissive: '#6D28D9',
        emissiveIntensity: 0.35,
        roughness: 0.24,
        metalness: 0.52,
      }),
    );
    const card = new THREE.Mesh(cardGeo, violetMat);
    const rimGeo = bucket.trackGeo(new THREE.BoxGeometry(0.78, 0.48, 0.04));
    const rim = new THREE.Mesh(rimGeo, goldMat);
    const miniStar = makeStarMesh(bucket, 0.15, '#FFD43B');
    miniStar.position.set(0, 0, 0.06);
    ticket.add(rim, card, miniStar);
    bucket.root.add(ticket);

    updateFn = (t) => {
      const sc = t < 0.16 ? t / 0.16 : t > 0.84 ? (1 - t) / 0.16 : 1;
      ticket.rotation.y = t * Math.PI * 3.5;
      ticket.rotation.z = Math.sin(t * Math.PI * 2) * 0.16;
      ticket.position.y = 1.42 + Math.sin(t * Math.PI) * 0.32;
      ticket.scale.setScalar(Math.max(0.01, sc));
      baseRingMat.opacity = (1 - t) * 0.82;
    };
  }

  return {
    root: bucket.root,
    startedAtMs,
    durationMs: 1120,
    onComplete,
    update: updateFn,
    dispose: bucket.dispose,
  };
}

export function createTeleportPortalRig(
  srcPos: THREE.Vector3,
  destPos: THREE.Vector3,
  startedAtMs: number,
  onActorMoveMidpoint: () => void,
  onActorScaleAndOffset: (scaleMul: number, yOffset: number, spinYawOffset: number) => void,
  onComplete: () => void,
): ActiveVisualRitual {
  const bucket = new MeshBucket();

  const makePortalCluster = (pos: THREE.Vector3) => {
    const g = new THREE.Group();
    g.position.copy(pos);

    const outerGeo = bucket.trackGeo(new THREE.TorusGeometry(0.68, 0.048, 12, 32));
    outerGeo.rotateX(Math.PI / 2);
    const outerMat = bucket.trackMat(
      new THREE.MeshBasicMaterial({ color: '#00E5FF', transparent: true, opacity: 0.9 }),
    );
    const innerGeo = bucket.trackGeo(new THREE.TorusGeometry(0.46, 0.036, 12, 28));
    innerGeo.rotateX(Math.PI / 2);
    const innerMat = bucket.trackMat(
      new THREE.MeshBasicMaterial({ color: '#FFD43B', transparent: true, opacity: 0.9 }),
    );
    const beamGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.5, 0.56, 2.4, 24, 1, true));
    const beamMat = bucket.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#38BDF8',
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );

    const outer = new THREE.Mesh(outerGeo, outerMat);
    outer.position.y = 0.08;
    const inner = new THREE.Mesh(innerGeo, innerMat);
    inner.position.y = 0.14;
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 1.2;
    g.add(outer, inner, beam);
    bucket.root.add(g);
    return { g, outer, inner, beam, outerMat, innerMat, beamMat };
  };

  const srcPortal = makePortalCluster(srcPos);
  const destPortal = makePortalCluster(destPos);
  destPortal.g.visible = false;

  const ritual: ActiveVisualRitual = {
    root: bucket.root,
    startedAtMs,
    durationMs: 1450,
    midFired: false,
    onMidpoint: onActorMoveMidpoint,
    onComplete,
    update: (t) => {
      if (t < 0.48) {
        const p = t / 0.48;
        srcPortal.g.visible = true;
        destPortal.g.visible = false;
        const ringExpand = 0.65 + p * 0.55;
        srcPortal.outer.scale.setScalar(ringExpand);
        srcPortal.inner.scale.setScalar(ringExpand * 0.92);
        srcPortal.outer.rotation.z = p * 6;
        srcPortal.inner.rotation.z = -p * 8;
        srcPortal.beamMat.opacity = Math.sin(p * Math.PI) * 0.44;
        srcPortal.outerMat.opacity = 1 - p * 0.3;
        srcPortal.innerMat.opacity = 1 - p * 0.3;
        const shrink = Math.max(0.14, 1 - p * 0.86);
        onActorScaleAndOffset(shrink, p * 0.85, p * Math.PI * 3.5);
      } else {
        if (!ritual.midFired) {
          ritual.midFired = true;
          ritual.onMidpoint?.();
        }
        const p = (t - 0.48) / 0.52;
        srcPortal.g.visible = p < 0.35;
        if (srcPortal.g.visible) {
          const fadeOut = 1 - p / 0.35;
          srcPortal.outerMat.opacity = fadeOut * 0.65;
          srcPortal.innerMat.opacity = fadeOut * 0.65;
          srcPortal.beamMat.opacity = fadeOut * 0.25;
        }
        destPortal.g.visible = true;
        const ringPulse = 1.2 - p * 0.35;
        destPortal.outer.scale.setScalar(ringPulse);
        destPortal.inner.scale.setScalar(ringPulse * 0.92);
        destPortal.outer.rotation.z = p * 6;
        destPortal.inner.rotation.z = -p * 8;
        const fade = p > 0.72 ? (1 - p) / 0.28 : 1;
        destPortal.outerMat.opacity = 0.92 * fade;
        destPortal.innerMat.opacity = 0.92 * fade;
        destPortal.beamMat.opacity = Math.sin(p * Math.PI) * 0.42;

        const grow = Math.min(1, 0.14 + (p / 0.7) * 0.86);
        const yOff = Math.max(0, (1 - p / 0.75) * 0.78);
        const spin = Math.max(0, (1 - p / 0.75) * Math.PI * 2.5);
        onActorScaleAndOffset(grow, yOff, spin);
      }
    },
    dispose: () => {
      onActorScaleAndOffset(1, 0, 0);
      bucket.dispose();
    },
  };

  return ritual;
}

export interface DuelStageRig {
  root: THREE.Group;
  guardGroup: THREE.Group | null;
  crestGroup: THREE.Group;
  coinMeshes: THREE.Mesh[];
  triggerCoinArc: (fromLeft: boolean) => void;
  update: (dt: number, elapsedSec: number) => void;
  dispose: () => void;
}

export function createDuelArenaStage(anchor: THREE.Vector3, hasGuard: boolean): DuelStageRig {
  const bucket = new MeshBucket();
  bucket.root.position.copy(anchor);

  const stageMat = bucket.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1E293B',
      roughness: 0.35,
      metalness: 0.48,
    }),
  );
  const rimGoldMat = bucket.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#FFB703',
      emissive: '#F59E0B',
      emissiveIntensity: 0.24,
      roughness: 0.2,
      metalness: 0.82,
    }),
  );
  const orangeGlowMat = bucket.trackMat(
    new THREE.MeshBasicMaterial({
      color: '#FF6A1A',
      transparent: true,
      opacity: 0.82,
    }),
  );

  // Obsidian duel dais
  const deckGeo = bucket.trackGeo(new THREE.CylinderGeometry(2.45, 2.65, 0.18, 32));
  const deck = new THREE.Mesh(deckGeo, stageMat);
  deck.position.y = -0.09;
  deck.receiveShadow = true;
  bucket.root.add(deck);

  const rimGeo = bucket.trackGeo(new THREE.TorusGeometry(2.44, 0.055, 12, 48));
  rimGeo.rotateX(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimGoldMat);
  rim.position.y = 0.02;
  bucket.root.add(rim);

  const innerRingGeo = bucket.trackGeo(new THREE.TorusGeometry(1.72, 0.025, 10, 40));
  innerRingGeo.rotateX(Math.PI / 2);
  const innerRing = new THREE.Mesh(innerRingGeo, orangeGlowMat);
  innerRing.position.y = 0.02;
  bucket.root.add(innerRing);

  // Overhead crossed swords crest
  const crestGroup = new THREE.Group();
  crestGroup.position.set(0, 2.32, -0.35);
  const bladeGeo = bucket.trackGeo(new THREE.BoxGeometry(0.11, 0.92, 0.04));
  const silverMat = bucket.trackMat(
    new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.16, metalness: 0.88 }),
  );
  const guardGeo = bucket.trackGeo(new THREE.BoxGeometry(0.32, 0.07, 0.08));

  for (const dir of [-1, 1]) {
    const sw = new THREE.Group();
    const blade = new THREE.Mesh(bladeGeo, silverMat);
    const hiltGuard = new THREE.Mesh(guardGeo, rimGoldMat);
    hiltGuard.position.y = -0.32;
    sw.add(blade, hiltGuard);
    sw.rotation.z = dir * 0.56;
    crestGroup.add(sw);
  }
  bucket.root.add(crestGroup);

  // Optional 3D Guardian Knight Crest (Shield + Twin Blades + Crown Visor) when battling Castle Guard
  let guardGroup: THREE.Group | null = null;
  if (hasGuard) {
    guardGroup = new THREE.Group();
    guardGroup.position.set(1.18, 0.72, 0);
    guardGroup.rotation.y = -Math.PI * 0.38;

    const shieldGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.46, 0.28, 0.82, 6));
    shieldGeo.scale(1, 1, 0.28);
    const shieldMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2563EB',
        emissive: '#1D4ED8',
        emissiveIntensity: 0.22,
        roughness: 0.28,
        metalness: 0.62,
      }),
    );
    const shield = new THREE.Mesh(shieldGeo, shieldMat);
    const shieldRimGeo = bucket.trackGeo(new THREE.TorusGeometry(0.38, 0.045, 10, 24));
    const shieldRim = new THREE.Mesh(shieldRimGeo, rimGoldMat);
    shieldRim.position.z = 0.08;

    const visorGeo = bucket.trackGeo(new THREE.OctahedronGeometry(0.18, 0));
    const visorMat = bucket.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFD43B',
        emissive: '#F59E0B',
        emissiveIntensity: 0.45,
        roughness: 0.16,
        metalness: 0.85,
      }),
    );
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 0.55, 0.04);

    guardGroup.add(shield, shieldRim, visor);
    bucket.root.add(guardGroup);
  }

  // Arcing duel reward coins
  const coinGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.036, 16));
  coinGeo.rotateX(Math.PI / 2);
  const coinMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const cm = new THREE.Mesh(coinGeo, rimGoldMat);
    cm.visible = false;
    coinMeshes.push(cm);
    bucket.root.add(cm);
  }

  let coinArcActive = false;
  let coinArcProgress = 0;
  let coinFromLeft = true;

  return {
    root: bucket.root,
    guardGroup,
    crestGroup,
    coinMeshes,
    triggerCoinArc: (fromLeft: boolean) => {
      coinArcActive = true;
      coinArcProgress = 0;
      coinFromLeft = fromLeft;
      for (let i = 0; i < coinMeshes.length; i++) {
        coinMeshes[i].visible = true;
      }
    },
    update: (dt, elapsedSec) => {
      crestGroup.position.y = 2.3 + Math.sin(elapsedSec * 2.8) * 0.08;
      crestGroup.rotation.y = Math.sin(elapsedSec * 1.4) * 0.16;
      if (guardGroup) {
        guardGroup.position.y = 0.72 + Math.sin(elapsedSec * 3.1) * 0.07;
      }
      if (coinArcActive) {
        coinArcProgress += dt * 1.45;
        const startX = coinFromLeft ? -1.18 : 1.18;
        const endX = -startX;
        for (let i = 0; i < coinMeshes.length; i++) {
          const localP = THREE.MathUtils.clamp(coinArcProgress * 1.35 - i * 0.08, 0, 1);
          const cm = coinMeshes[i];
          if (localP <= 0 || localP >= 1) {
            cm.visible = false;
            continue;
          }
          cm.visible = true;
          cm.position.set(
            THREE.MathUtils.lerp(startX, endX, localP),
            0.78 + Math.sin(localP * Math.PI) * (0.95 + (i % 3) * 0.14),
            Math.sin(localP * Math.PI + i) * 0.25,
          );
          cm.rotation.y = elapsedSec * 10 + i;
        }
        if (coinArcProgress >= 1.55) {
          coinArcActive = false;
        }
      }
    },
    dispose: bucket.dispose,
  };
}

export function createCeremonyCrown(): { group: THREE.Group; dispose: () => void } {
  const bucket = new MeshBucket();
  const goldMat = bucket.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#FFD43B',
      emissive: '#F59E0B',
      emissiveIntensity: 0.28,
      roughness: 0.18,
      metalness: 0.88,
    }),
  );
  const rubyMat = bucket.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#FF2E54',
      emissive: '#FF2E54',
      emissiveIntensity: 0.4,
      roughness: 0.18,
      metalness: 0.55,
    }),
  );
  const velvetMat = bucket.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#9F1239',
      roughness: 0.72,
      metalness: 0.05,
    }),
  );

  const bandGeo = bucket.trackGeo(new THREE.CylinderGeometry(0.28, 0.24, 0.16, 20));
  const band = new THREE.Mesh(bandGeo, goldMat);
  const cushionGeo = bucket.trackGeo(new THREE.SphereGeometry(0.22, 16, 12));
  cushionGeo.scale(1, 0.7, 1);
  const cushion = new THREE.Mesh(cushionGeo, velvetMat);
  cushion.position.y = 0.05;
  bucket.root.add(band, cushion);

  const spireGeo = bucket.trackGeo(new THREE.ConeGeometry(0.065, 0.22, 8));
  const gemGeo = bucket.trackGeo(new THREE.OctahedronGeometry(0.042, 0));
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const sp = new THREE.Mesh(spireGeo, goldMat);
    sp.position.set(Math.cos(ang) * 0.23, 0.14, Math.sin(ang) * 0.23);
    const gm = new THREE.Mesh(gemGeo, rubyMat);
    gm.position.set(Math.cos(ang) * 0.26, 0.02, Math.sin(ang) * 0.26);
    bucket.root.add(sp, gm);
  }

  const orbGeo = bucket.trackGeo(new THREE.SphereGeometry(0.06, 12, 10));
  const orb = new THREE.Mesh(orbGeo, goldMat);
  orb.position.y = 0.23;
  bucket.root.add(orb);

  return { group: bucket.root, dispose: bucket.dispose };
}
