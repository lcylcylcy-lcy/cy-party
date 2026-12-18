import * as THREE from 'three';
import {
  getMapMonster,
  getMonsterDangerTiles,
  type MapMonsterEffectKind,
} from '../board/mechanics/MapMonsterMechanics';
import type { BoardDefinition } from '../board/types';

/**
 * 3D roaming monster for each board (basic-geometry models).
 *
 * The monster sits on its patrol tile for the current round (same
 * deterministic round -> tile mapping as MapMonsterMechanics), idles with a
 * map-specific animation, and hops/flies/swims to the next patrol tile when
 * the round changes. Red pulsing rings mark the current + next patrol tile
 * (the danger tiles). `lungeIfDanger` plays the attack lunge when a player
 * lands on a danger tile and falls.
 */

const HOVER_Y: Record<MapMonsterEffectKind, number> = {
  'candy-bounce': 0.62,
  'storm-blowback': 1.55,
  'claw-swap': 1.05,
  'octopus-grab': 0.85,
  'clown-juggle': 0.95,
};

function mat(color: string, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...opts });
}

function mesh(
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** Pair of cartoon eyes on the +Z face of the monster. */
function addEyes(
  group: THREE.Group,
  y: number,
  z: number,
  spread: number,
  size: number,
  angry = false,
): void {
  for (const side of [-1, 1]) {
    const white = mesh(new THREE.SphereGeometry(size, 14, 12), mat('#FFFFFF'), side * spread, y, z);
    white.scale.z = 0.55;
    const pupil = mesh(
      new THREE.SphereGeometry(size * 0.45, 10, 8),
      mat('#1F2430', { roughness: 0.3 }),
      side * spread,
      y - size * 0.1,
      z + size * 0.5,
    );
    group.add(white, pupil);
    if (angry) {
      const brow = mesh(
        new THREE.BoxGeometry(size * 1.7, size * 0.32, size * 0.3),
        mat('#2B2440'),
        side * spread,
        y + size * 1.15,
        z + size * 0.4,
      );
      brow.rotation.z = side * -0.55;
      group.add(brow);
    }
  }
}

interface BuiltMonster {
  group: THREE.Group;
  /** Animated sub-parts driven each frame. */
  animate: (elapsed: number, dt: number) => void;
}

function buildCandyMonster(): BuiltMonster {
  const g = new THREE.Group();
  const body = mesh(new THREE.SphereGeometry(0.52, 24, 18), mat('#FF5D8F'));
  body.scale.y = 0.92;
  g.add(body);
  // Wrapper twists on both sides.
  for (const side of [-1, 1]) {
    const wrap = mesh(new THREE.ConeGeometry(0.3, 0.55, 10), mat('#FFC2D4'), side * 0.72, 0.05, 0);
    wrap.rotation.z = side * (Math.PI / 2);
    wrap.scale.z = 0.45;
    g.add(wrap);
  }
  // Stripes.
  for (let i = -1; i <= 1; i++) {
    const stripe = mesh(
      new THREE.TorusGeometry(0.5, 0.055, 8, 28),
      mat('#FFF3F8'),
      0,
      i * 0.26,
      0,
    );
    stripe.rotation.x = Math.PI / 2;
    stripe.scale.set(1, 1, 0.92);
    g.add(stripe);
  }
  addEyes(g, 0.14, 0.44, 0.2, 0.13);
  const mouth = mesh(new THREE.TorusGeometry(0.14, 0.04, 8, 16, Math.PI), mat('#7A1F3D'), 0, -0.14, 0.46);
  mouth.rotation.z = Math.PI;
  g.add(mouth);
  // Lollipop antenna.
  const stick = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 8), mat('#FFFFFF'), 0.18, 0.68, 0);
  stick.rotation.z = -0.35;
  const candyTop = new THREE.Group();
  candyTop.position.set(0.27, 0.95, 0);
  candyTop.add(mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.09, 20), mat('#FF2E54')));
  const swirl = mesh(new THREE.TorusGeometry(0.13, 0.045, 8, 20), mat('#FFFFFF'), 0, 0.05, 0);
  swirl.rotation.x = Math.PI / 2;
  candyTop.add(swirl);
  candyTop.rotation.x = Math.PI / 2.6;
  g.add(stick, candyTop);
  // Feet.
  const feet: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const foot = mesh(new THREE.SphereGeometry(0.16, 12, 10), mat('#D6336C'), side * 0.26, -0.52, 0.08);
    foot.scale.set(1, 0.55, 1.35);
    feet.push(foot);
    g.add(foot);
  }
  return {
    group: g,
    animate: (t) => {
      candyTop.rotation.z = t * 2.4;
      feet[0].position.y = -0.52 + Math.max(0, Math.sin(t * 7)) * 0.09;
      feet[1].position.y = -0.52 + Math.max(0, Math.sin(t * 7 + Math.PI)) * 0.09;
      body.scale.y = 0.92 + Math.sin(t * 7) * 0.045;
    },
  };
}

function buildStormMonster(): BuiltMonster {
  const g = new THREE.Group();
  const cloudMat = mat('#6C63A6', { roughness: 0.85 });
  const puffs: [number, number, number, number][] = [
    [0, 0, 0, 0.52],
    [-0.45, -0.08, 0.05, 0.38],
    [0.45, -0.08, 0.05, 0.4],
    [-0.2, 0.3, -0.05, 0.4],
    [0.25, 0.32, -0.08, 0.36],
    [0, -0.22, 0.18, 0.42],
  ];
  for (const [x, y, z, r] of puffs) g.add(mesh(new THREE.SphereGeometry(r, 18, 14), cloudMat, x, y, z));
  addEyes(g, 0.08, 0.46, 0.21, 0.12, true);
  const mouth = mesh(new THREE.TorusGeometry(0.13, 0.04, 8, 16, Math.PI), mat('#241E3E'), 0, -0.3, 0.44);
  g.add(mouth); // frown (arc opening downward is flipped by default orientation)
  // Lightning bolt under the cloud: three angled boxes.
  const bolt = new THREE.Group();
  const boltMat = mat('#FFD21F', { emissive: '#B8860B', emissiveIntensity: 0.55 });
  const seg1 = mesh(new THREE.BoxGeometry(0.16, 0.5, 0.08), boltMat, 0.08, -0.62, 0);
  seg1.rotation.z = 0.35;
  const seg2 = mesh(new THREE.BoxGeometry(0.15, 0.48, 0.08), boltMat, -0.06, -0.98, 0);
  seg2.rotation.z = -0.3;
  bolt.add(seg1, seg2);
  g.add(bolt);
  // Rain drops.
  const drops: THREE.Mesh[] = [];
  const dropMat = mat('#7FD4FF', { transparent: true, opacity: 0.85 });
  for (let i = 0; i < 7; i++) {
    const drop = mesh(
      new THREE.ConeGeometry(0.045, 0.16, 8),
      dropMat,
      -0.55 + i * 0.18,
      -0.7,
      (i % 3) * 0.16 - 0.16,
    );
    drop.rotation.x = Math.PI;
    drops.push(drop);
    g.add(drop);
  }
  return {
    group: g,
    animate: (t) => {
      bolt.scale.setScalar(1 + Math.sin(t * 9) * 0.08);
      (boltMat as THREE.MeshStandardMaterial).emissiveIntensity =
        0.45 + (Math.sin(t * 13) > 0.82 ? 0.9 : 0);
      drops.forEach((d, i) => {
        const cycle = (t * 1.6 + i * 0.37) % 1;
        d.position.y = -0.55 - cycle * 0.75;
        d.visible = cycle < 0.9;
      });
    },
  };
}

function buildClawMonster(): BuiltMonster {
  const g = new THREE.Group();
  const steel = mat('#8A93A6', { metalness: 0.65, roughness: 0.35 });
  const darkSteel = mat('#4A5164', { metalness: 0.6, roughness: 0.45 });
  const body = mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.62, 18), steel, 0, 0.1, 0);
  const dome = mesh(
    new THREE.SphereGeometry(0.44, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    mat('#FF8A3D', { metalness: 0.3, roughness: 0.4 }),
    0,
    0.41,
    0,
  );
  g.add(body, dome);
  // Single red scanner eye.
  const eyeRing = mesh(new THREE.TorusGeometry(0.17, 0.05, 10, 20), darkSteel, 0, 0.18, 0.47);
  const eye = mesh(
    new THREE.SphereGeometry(0.13, 14, 12),
    mat('#FF2E54', { emissive: '#FF2E54', emissiveIntensity: 0.8 }),
    0,
    0.18,
    0.48,
  );
  eye.scale.z = 0.6;
  g.add(eyeRing, eye);
  // Rotating side gear.
  const gear = new THREE.Group();
  gear.position.set(-0.56, 0.12, 0);
  gear.rotation.z = Math.PI / 2;
  gear.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 18), mat('#FFB800', { metalness: 0.5, roughness: 0.35 })));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tooth = mesh(new THREE.BoxGeometry(0.13, 0.13, 0.12), mat('#FFB800', { metalness: 0.5 }), Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34);
    tooth.rotation.y = -a;
    gear.add(tooth);
  }
  g.add(gear);
  // Articulated claw arm on the other side.
  const shoulder = new THREE.Group();
  shoulder.position.set(0.5, 0.32, 0);
  const upperArm = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.55, 10), darkSteel, 0.22, -0.12, 0);
  upperArm.rotation.z = 1.1;
  shoulder.add(upperArm);
  const elbow = new THREE.Group();
  elbow.position.set(0.44, -0.26, 0);
  const foreArm = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.5, 10), steel, 0.1, -0.2, 0);
  foreArm.rotation.z = 0.45;
  elbow.add(foreArm);
  const clawBase = new THREE.Group();
  clawBase.position.set(0.22, -0.44, 0);
  clawBase.add(mesh(new THREE.SphereGeometry(0.13, 12, 10), darkSteel));
  const fingers: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const finger = mesh(new THREE.ConeGeometry(0.085, 0.42, 10), steel, side * 0.13, -0.24, 0);
    finger.rotation.x = Math.PI;
    fingers.push(finger);
    clawBase.add(finger);
  }
  elbow.add(clawBase);
  shoulder.add(elbow);
  g.add(shoulder);
  // Hover base ring + thruster glow.
  const base = mesh(new THREE.TorusGeometry(0.42, 0.09, 10, 24), darkSteel, 0, -0.28, 0);
  base.rotation.x = Math.PI / 2;
  const glow = mesh(
    new THREE.ConeGeometry(0.3, 0.4, 16),
    mat('#53E0FF', { emissive: '#1B9BC4', emissiveIntensity: 0.9, transparent: true, opacity: 0.75 }),
    0,
    -0.55,
    0,
  );
  glow.rotation.x = Math.PI;
  g.add(base, glow);
  return {
    group: g,
    animate: (t) => {
      gear.rotation.y = t * 1.8;
      shoulder.rotation.z = Math.sin(t * 1.7) * 0.16;
      elbow.rotation.z = Math.sin(t * 2.3 + 1) * 0.22;
      const open = 0.32 + Math.sin(t * 3.1) * 0.24;
      fingers[0].rotation.z = open;
      fingers[1].rotation.z = -open;
      eye.position.x = Math.sin(t * 1.3) * 0.07;
      glow.scale.y = 1 + Math.sin(t * 11) * 0.18;
    },
  };
}

function buildOctopusMonster(): BuiltMonster {
  const g = new THREE.Group();
  const skin = mat('#9B5DE5', { roughness: 0.45 });
  const head = mesh(new THREE.SphereGeometry(0.52, 22, 18), skin, 0, 0.18, 0);
  head.scale.y = 1.08;
  g.add(head);
  // Spots.
  for (const [x, y, z] of [
    [-0.34, 0.52, 0.28],
    [0.38, 0.42, 0.24],
    [0.05, 0.72, 0.18],
  ] as const) {
    const spot = mesh(new THREE.SphereGeometry(0.1, 10, 8), mat('#C77DFF'), x, y, z);
    spot.scale.z = 0.4;
    g.add(spot);
  }
  addEyes(g, 0.28, 0.46, 0.21, 0.13);
  const mouth = mesh(new THREE.TorusGeometry(0.11, 0.035, 8, 16, Math.PI), mat('#3D1663'), 0, -0.02, 0.5);
  mouth.rotation.z = Math.PI;
  g.add(mouth);
  // Pearl held on top.
  const pearl = mesh(
    new THREE.SphereGeometry(0.17, 16, 14),
    mat('#FFF6EC', { roughness: 0.15, metalness: 0.25, emissive: '#8A6D3B', emissiveIntensity: 0.25 }),
    0,
    0.86,
    0,
  );
  g.add(pearl);
  // Eight tentacles: tapered cylinders pivoting at the head base.
  const tentacles: THREE.Group[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * 0.36, -0.18, Math.sin(a) * 0.36);
    const seg = mesh(new THREE.CylinderGeometry(0.07, 0.13, 0.62, 10), skin, 0, -0.28, 0);
    const tip = mesh(new THREE.SphereGeometry(0.085, 10, 8), mat('#C77DFF'), 0, -0.6, 0);
    pivot.add(seg, tip);
    pivot.rotation.z = Math.cos(a) * 0.5;
    pivot.rotation.x = -Math.sin(a) * 0.5;
    tentacles.push(pivot);
    g.add(pivot);
  }
  // Bubbles.
  const bubbles: THREE.Mesh[] = [];
  const bubbleMat = mat('#BDEBFF', { transparent: true, opacity: 0.45, roughness: 0.1 });
  for (let i = 0; i < 6; i++) {
    const b = mesh(
      new THREE.SphereGeometry(0.05 + (i % 3) * 0.025, 10, 8),
      bubbleMat,
      -0.6 + i * 0.24,
      0.4,
      -0.3 + (i % 2) * 0.5,
    );
    b.castShadow = false;
    bubbles.push(b);
    g.add(b);
  }
  return {
    group: g,
    animate: (t) => {
      tentacles.forEach((pivot, i) => {
        const a = (i / 8) * Math.PI * 2;
        const wave = Math.sin(t * 3.4 + i * 0.9) * 0.28;
        pivot.rotation.z = Math.cos(a) * (0.5 + wave);
        pivot.rotation.x = -Math.sin(a) * (0.5 + wave);
      });
      head.scale.y = 1.08 + Math.sin(t * 2.6) * 0.05;
      pearl.position.y = 0.86 + Math.sin(t * 2.6 + 0.6) * 0.04;
      bubbles.forEach((b, i) => {
        const cycle = (t * 0.45 + i * 0.29) % 1;
        b.position.y = -0.2 + cycle * 1.5;
        b.visible = cycle < 0.92;
      });
    },
  };
}

function buildClownMonster(): BuiltMonster {
  const g = new THREE.Group();
  // Round striped body.
  const body = mesh(new THREE.SphereGeometry(0.46, 22, 18), mat('#7C3AED', { roughness: 0.45 }), 0, -0.18, 0);
  body.scale.y = 1.05;
  g.add(body);
  for (let i = 0; i < 3; i++) {
    const stripe = mesh(
      new THREE.TorusGeometry(0.44 - Math.abs(i - 1) * 0.06, 0.05, 8, 26),
      mat(i % 2 === 0 ? '#F472B6' : '#FFD21F'),
      0,
      -0.38 + i * 0.22,
      0,
    );
    stripe.rotation.x = Math.PI / 2;
    g.add(stripe);
  }
  // Ruffle collar.
  const collar = mesh(new THREE.TorusGeometry(0.3, 0.13, 10, 20), mat('#FFF7ED', { roughness: 0.7 }), 0, 0.3, 0);
  collar.rotation.x = Math.PI / 2;
  collar.scale.z = 0.55;
  g.add(collar);
  // White face, red nose, grin.
  const head = mesh(new THREE.SphereGeometry(0.38, 24, 18), mat('#FFFDF8', { roughness: 0.35 }), 0, 0.68, 0);
  g.add(head);
  const nose = mesh(
    new THREE.SphereGeometry(0.13, 14, 12),
    mat('#FF2E54', { emissive: '#A4133C', emissiveIntensity: 0.35, roughness: 0.25 }),
    0,
    0.64,
    0.36,
  );
  g.add(nose);
  addEyes(g, 0.82, 0.31, 0.15, 0.085);
  const grin = mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 18, Math.PI), mat('#FF2E54'), 0, 0.52, 0.33);
  grin.rotation.z = Math.PI;
  g.add(grin);
  for (const side of [-1, 1]) {
    const cheek = mesh(new THREE.SphereGeometry(0.09, 10, 8), mat('#F9A8D4'), side * 0.26, 0.56, 0.27);
    cheek.scale.z = 0.4;
    g.add(cheek);
  }
  // Rainbow wig puffs.
  const wigColors = ['#FF2E54', '#FFB800', '#10B981', '#38BDF8', '#A855F7'];
  const wigPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const puff = mesh(
      new THREE.SphereGeometry(0.16, 12, 10),
      mat(wigColors[i % wigColors.length], { roughness: 0.6 }),
      Math.cos(a) * 0.34,
      0.92 + Math.sin(a * 2) * 0.05,
      Math.sin(a) * 0.34,
    );
    wigPuffs.push(puff);
    g.add(puff);
  }
  // Party hat with pompom.
  const hat = mesh(new THREE.ConeGeometry(0.24, 0.55, 16), mat('#F472B6', { roughness: 0.4 }), 0, 1.28, 0);
  hat.rotation.z = 0.14;
  const pompom = mesh(new THREE.SphereGeometry(0.11, 12, 10), mat('#FFD21F', { emissive: '#B8860B', emissiveIntensity: 0.4 }), -0.08, 1.58, 0);
  g.add(hat, pompom);
  // Bowtie.
  for (const side of [-1, 1]) {
    const wing = mesh(new THREE.ConeGeometry(0.13, 0.3, 10), mat('#FFD21F'), side * 0.17, 0.18, 0.4);
    wing.rotation.z = side * (Math.PI / 2);
    wing.scale.z = 0.45;
    g.add(wing);
  }
  // Arms raised for juggling + big shoes.
  const arms: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.42, 0.02, 0);
    const limb = mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.55, 10), mat('#7C3AED'), side * 0.2, 0.22, 0);
    limb.rotation.z = side * -0.75;
    const hand = mesh(new THREE.SphereGeometry(0.13, 12, 10), mat('#FFFDF8'), side * 0.42, 0.44, 0);
    arm.add(limb, hand);
    arms.push(arm);
    g.add(arm);
    const shoe = mesh(new THREE.SphereGeometry(0.19, 14, 10), mat('#FF2E54', { roughness: 0.3 }), side * 0.24, -0.68, 0.14);
    shoe.scale.set(1, 0.55, 1.6);
    g.add(shoe);
  }
  // Juggling balls orbiting overhead.
  const balls: THREE.Mesh[] = [];
  const ballColors = ['#FFD21F', '#38BDF8', '#F472B6', '#10B981'];
  for (let i = 0; i < 4; i++) {
    const ball = mesh(
      new THREE.SphereGeometry(0.13, 14, 12),
      mat(ballColors[i], { emissive: ballColors[i], emissiveIntensity: 0.35, roughness: 0.25 }),
    );
    balls.push(ball);
    g.add(ball);
  }
  return {
    group: g,
    animate: (t) => {
      balls.forEach((ball, i) => {
        const phase = t * 3.4 + (i / balls.length) * Math.PI * 2;
        ball.position.set(Math.cos(phase) * 0.62, 1.05 + Math.abs(Math.sin(phase)) * 0.55, Math.sin(phase) * 0.3);
      });
      arms[0].rotation.z = Math.sin(t * 6.8) * 0.22;
      arms[1].rotation.z = Math.sin(t * 6.8 + Math.PI) * 0.22;
      head.rotation.z = Math.sin(t * 3.4) * 0.12;
      wigPuffs.forEach((puff, i) => {
        const s = 1 + Math.sin(t * 6.8 + i * 0.9) * 0.1;
        puff.scale.setScalar(s);
      });
      pompom.position.y = 1.58 + Math.abs(Math.sin(t * 6.8)) * 0.06;
    },
  };
}

const BUILDERS: Record<MapMonsterEffectKind, () => BuiltMonster> = {
  'candy-bounce': buildCandyMonster,
  'storm-blowback': buildStormMonster,
  'claw-swap': buildClawMonster,
  'octopus-grab': buildOctopusMonster,
  'clown-juggle': buildClownMonster,
};

export class MapMonsterRig {
  readonly group = new THREE.Group();
  private boardId: string;
  private kind: MapMonsterEffectKind | null = null;
  private monster: BuiltMonster | null = null;
  private tilePos = new Map<string, THREE.Vector3>();
  private round = 1;
  private anchor = new THREE.Vector3();
  private travelFrom: THREE.Vector3 | null = null;
  private travelTo: THREE.Vector3 | null = null;
  private travelT = 1;
  private lungeT = 1;
  private lungeTarget = new THREE.Vector3();
  private dangerRings: THREE.Mesh[] = [];
  private nextMarker: THREE.Mesh | null = null;
  private nextMarkerBaseY = 0;

  constructor(board: BoardDefinition) {
    this.boardId = board.id;
    for (const tile of board.tiles) {
      this.tilePos.set(tile.id, new THREE.Vector3(tile.position[0], tile.position[1], tile.position[2]));
    }
    const def = getMapMonster(board.id);
    if (!def) return;
    this.kind = def.effectKind;
    this.monster = BUILDERS[def.effectKind]();
    this.group.add(this.monster.group);

    const ringGeo = new THREE.RingGeometry(0.52, 0.68, 36);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: '#FF2E54',
          transparent: true,
          opacity: i === 0 ? 0.85 : 0.5,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.renderOrder = 5;
      this.dangerRings.push(ring);
      this.group.add(ring);
    }
    // Floating warning marker over the next patrol tile.
    this.nextMarker = mesh(
      new THREE.OctahedronGeometry(0.17),
      mat('#FF2E54', { emissive: '#A4133C', emissiveIntensity: 0.7 }),
    );
    this.group.add(this.nextMarker);
    this.applyRound(1, true);
  }

  private anchorFor(tileId: string): THREE.Vector3 {
    const pos = this.tilePos.get(tileId) ?? new THREE.Vector3();
    return new THREE.Vector3(pos.x, pos.y + (this.kind ? HOVER_Y[this.kind] : 0.6), pos.z);
  }

  private applyRound(round: number, immediate: boolean): void {
    const danger = getMonsterDangerTiles(this.boardId, round);
    if (!danger || !this.monster) return;
    const target = this.anchorFor(danger.currentTileId);
    if (immediate) {
      this.anchor.copy(target);
      this.travelT = 1;
    } else if (target.distanceTo(this.anchor) > 0.01) {
      this.travelFrom = this.anchor.clone();
      this.travelTo = target;
      this.travelT = 0;
    }
    const currentPos = this.tilePos.get(danger.currentTileId);
    const nextPos = this.tilePos.get(danger.nextTileId);
    if (currentPos) this.dangerRings[0]?.position.set(currentPos.x, currentPos.y + 0.22, currentPos.z);
    if (nextPos) {
      this.dangerRings[1]?.position.set(nextPos.x, nextPos.y + 0.22, nextPos.z);
      this.nextMarker?.position.set(nextPos.x, nextPos.y + 1.35, nextPos.z);
      this.nextMarkerBaseY = nextPos.y + 1.35;
    }
  }

  setRound(round: number): void {
    if (round === this.round) return;
    this.round = round;
    this.applyRound(round, false);
  }

  isDangerTile(tileId: string): boolean {
    const danger = getMonsterDangerTiles(this.boardId, this.round);
    return !!danger && (tileId === danger.currentTileId || tileId === danger.nextTileId);
  }

  /** Attack lunge toward the player who landed on a danger tile. */
  lungeIfDanger(tileId: string, targetPos: THREE.Vector3): void {
    if (!this.monster || !this.isDangerTile(tileId)) return;
    this.lungeTarget.copy(targetPos);
    this.lungeT = 0;
  }

  update(dt: number, elapsed: number): void {
    if (!this.monster || !this.kind) return;
    const g = this.monster.group;

    // Travel to the new patrol tile when the round changes.
    if (this.travelT < 1 && this.travelFrom && this.travelTo) {
      this.travelT = Math.min(1, this.travelT + dt / 2.2);
      const t = this.travelT;
      const eased = t * t * (3 - 2 * t);
      this.anchor.lerpVectors(this.travelFrom, this.travelTo, eased);
      this.anchor.y += Math.sin(t * Math.PI) * 1.6;
      const dx = this.travelTo.x - this.travelFrom.x;
      const dz = this.travelTo.z - this.travelFrom.z;
      if (dx * dx + dz * dz > 0.01) g.rotation.y = Math.atan2(dx, dz);
      if (this.travelT >= 1) this.anchor.copy(this.travelTo);
    }

    // Idle: bob + slow circle around the patrol tile.
    const circleR = this.travelT < 1 ? 0 : 0.34;
    const cx = this.anchor.x + Math.cos(elapsed * 0.9) * circleR;
    const cz = this.anchor.z + Math.sin(elapsed * 0.9) * circleR;
    const bobAmp = this.kind === 'candy-bounce' ? 0.1 : 0.16;
    let px = cx;
    let py = this.anchor.y + Math.abs(Math.sin(elapsed * (this.kind === 'candy-bounce' ? 3.5 : 2.1))) * bobAmp;
    let pz = cz;
    let squash = 1;

    // Attack lunge: dart at the victim and bounce back.
    if (this.lungeT < 1) {
      this.lungeT = Math.min(1, this.lungeT + dt / 0.75);
      const t = this.lungeT;
      const reach = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.82;
      px += (this.lungeTarget.x - px) * reach;
      pz += (this.lungeTarget.z - pz) * reach;
      py += Math.sin(t * Math.PI) * 0.55;
      squash = 1 + Math.sin(t * Math.PI) * 0.22;
      g.rotation.y = Math.atan2(this.lungeTarget.x - this.anchor.x, this.lungeTarget.z - this.anchor.z);
    } else if (this.travelT >= 1) {
      // Face along the idle circle.
      g.rotation.y = Math.atan2(-Math.sin(elapsed * 0.9), Math.cos(elapsed * 0.9)) + Math.PI / 2;
    }

    g.position.set(px, py, pz);
    g.scale.set(squash, 2 - squash > 0 ? 1 / Math.sqrt(squash) : 1, squash);
    this.monster.animate(elapsed, dt);

    // Danger rings pulse; next-tile marker bobs and spins.
    this.dangerRings.forEach((ring, i) => {
      const s = 1 + Math.sin(elapsed * 4 + i * 1.6) * 0.1;
      ring.scale.set(s, 1, s);
      (ring.material as THREE.MeshBasicMaterial).opacity =
        (i === 0 ? 0.75 : 0.45) + Math.sin(elapsed * 4 + i * 1.6) * 0.18;
    });
    if (this.nextMarker) {
      this.nextMarker.rotation.y = elapsed * 2.6;
      this.nextMarker.position.y = this.nextMarkerBaseY + Math.sin(elapsed * 3.2) * 0.12;
    }
  }

  dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const material = obj.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material.dispose();
      }
    });
  }
}
