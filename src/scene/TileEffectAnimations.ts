import * as THREE from 'three';
import type { SoundEffectType } from '../audio/SFXManager';
import type { BoardTileDefinition, BoardTileType } from '../board/types';
import type { CharacterAnimationId } from '../core/types';
import type { EffectId } from '../visual/EffectRegistry';
import { MeshBucket, makeStarMesh, type ActiveVisualRitual } from './BoardVisualRituals';

/**
 * TileEffectAnimations — dedicated, per-tile-type landing performances.
 *
 * Every special board tile gets its own choreographed beat: a purpose-built
 * prop (hammer, crane claw, gift box, balance scale, shell, signpost…),
 * character squash/stretch/spin posing, pooled particles and timed SFX.
 * Rigs plug into BoardGameScene's existing ActiveVisualRitual loop, so they
 * are updated/disposed with the rest of the transient 3D rituals and never
 * block game flow: each lasts ~0.9–1.9s, front-loads its key beat, and is
 * force-finished by the scene on timeout, interruption or error.
 *
 * Performance: props are basic geometries with per-rig cached materials
 * (same approach as minigames/scenes/DecorKit), particle counts go through
 * the pooled ParticleManager budgets, and everything is disposed on finish.
 */

export interface TileActorPose {
  scaleMul?: number;
  /** Non-uniform squash: <1 flattened (hammered), >1 stretched. */
  squashY?: number;
  squashXZ?: number;
  yOffset?: number;
  spinYaw?: number;
  /** Absolute world position override (warp carry). Null releases control. */
  worldPos?: THREE.Vector3 | null;
}

export interface TileEffectContext {
  anchor: THREE.Vector3;
  headingYaw: number;
  playerColorHex: string;
  /** Outcome hints the scene observed from App's existing calls. */
  coinDeltaSign: -1 | 0 | 1;
  receivedItem: boolean;
  hint: 'celebrate' | 'fall' | 'idle' | null;
  pose: (p: TileActorPose) => void;
  anim: (id: CharacterAnimationId, durSec: number) => void;
  emit: (effect: EffectId, pos: THREE.Vector3, colorHex?: string) => void;
  sfx: (id: SoundEffectType) => void;
  shake: (magnitude: number, durSec: number) => void;
  haptic: (level: 'light' | 'medium' | 'heavy') => void;
}

export type TileEffectKind =
  | BoardTileType
  | 'cloud-boost'
  | 'conveyor-forward'
  | 'current-boost'
  | 'pearl-shell'
  | 'factory-risk'
  | 'gear-shift'
  | 'cloud-gate'
  | 'rainbow-bridge'
  | 'star-purchase';

/**
 * Map-specific mechanic tags get their own performance; a few tags only
 * modify the underlying tile (gear-shift already swapped the tile type,
 * sea-portal is a warp variant handled by the carry rig), so they either
 * layer on top of the type or defer to it.
 */
export function resolveTileEffectKind(tile: BoardTileDefinition): TileEffectKind {
  switch (tile.mechanicTag) {
    case 'cloud-boost':
    case 'conveyor-forward':
    case 'current-boost':
    case 'pearl-shell':
    case 'factory-risk':
    case 'gear-shift':
    case 'cloud-gate':
    case 'rainbow-bridge':
      return tile.mechanicTag;
    default:
      return tile.type;
  }
}

export type WarpCarryKind = 'claw' | 'tornado' | 'bubble';

export function resolveWarpCarryKind(tile: BoardTileDefinition | undefined): WarpCarryKind {
  if (!tile) return 'claw';
  if (tile.type === 'random-warp') return 'tornado';
  if (tile.mechanicTag === 'sea-portal') return 'bubble';
  return 'claw';
}

/* ------------------------------------------------------------------ */
/* Easing / timeline helpers                                           */
/* ------------------------------------------------------------------ */

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Normalized progress of t inside [a, b]. */
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const easeOutCubic = (v: number) => 1 - Math.pow(1 - v, 3);
const easeInQuad = (v: number) => v * v;
const easeOutBack = (v: number) => {
  const c = 1.70158;
  const u = v - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
};
const easeOutBounce = (v: number) => {
  if (v < 1 / 2.75) return 7.5625 * v * v;
  if (v < 2 / 2.75) return 7.5625 * (v -= 1.5 / 2.75) * v + 0.75;
  if (v < 2.5 / 2.75) return 7.5625 * (v -= 2.25 / 2.75) * v + 0.9375;
  return 7.5625 * (v -= 2.625 / 2.75) * v + 0.984375;
};
/** Pop in with overshoot, hold, shrink out. */
const popScale = (t: number, inEnd = 0.18, outStart = 0.82) =>
  t < inEnd
    ? Math.max(0.01, easeOutBack(seg(t, 0, inEnd)))
    : t > outStart
      ? Math.max(0.01, 1 - easeInQuad(seg(t, outStart, 1)))
      : 1;

/** Fires one-shot beats (SFX / particles / shake) when t crosses them. */
class Beats {
  private fired = new Set<number>();
  at(t: number, threshold: number, fn: () => void): void {
    if (t >= threshold && !this.fired.has(threshold)) {
      this.fired.add(threshold);
      fn();
    }
  }
}

/* ------------------------------------------------------------------ */
/* Prop kit — cached materials/geometries, basic-geometry props        */
/* ------------------------------------------------------------------ */

interface MatOpts {
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  opacity?: number;
}

class Kit {
  readonly bucket = new MeshBucket();
  private matCache = new Map<string, THREE.MeshStandardMaterial>();
  private basicCache = new Map<string, THREE.MeshBasicMaterial>();

  get root(): THREE.Group {
    return this.bucket.root;
  }

  mat(color: string, opts: MatOpts = {}): THREE.MeshStandardMaterial {
    const key = `${color}|${opts.roughness ?? 0.45}|${opts.metalness ?? 0.08}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? 0}|${opts.opacity ?? 1}`;
    let m = this.matCache.get(key);
    if (!m) {
      m = this.bucket.trackMat(
        new THREE.MeshStandardMaterial({
          color,
          roughness: opts.roughness ?? 0.45,
          metalness: opts.metalness ?? 0.08,
          emissive: opts.emissive ?? '#000000',
          emissiveIntensity: opts.emissiveIntensity ?? 0,
          transparent: (opts.opacity ?? 1) < 1,
          opacity: opts.opacity ?? 1,
        }),
      );
      this.matCache.set(key, m);
    }
    return m;
  }

  basic(color: string, opacity = 1): THREE.MeshBasicMaterial {
    const key = `${color}|${opacity}`;
    let m = this.basicCache.get(key);
    if (!m) {
      m = this.bucket.trackMat(
        new THREE.MeshBasicMaterial({
          color,
          transparent: opacity < 1,
          opacity,
          side: THREE.DoubleSide,
          depthWrite: opacity >= 1,
        }),
      );
      this.basicCache.set(key, m);
    }
    return m;
  }

  private add(parent: THREE.Object3D, geo: THREE.BufferGeometry, material: THREE.Material,
    x = 0, y = 0, z = 0, shadow = true): THREE.Mesh {
    const m = new THREE.Mesh(this.bucket.trackGeo(geo), material);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  box(parent: THREE.Object3D, w: number, h: number, d: number, color: string,
    x = 0, y = 0, z = 0, opts?: MatOpts): THREE.Mesh {
    return this.add(parent, new THREE.BoxGeometry(w, h, d), this.mat(color, opts), x, y, z);
  }

  cyl(parent: THREE.Object3D, rTop: number, rBottom: number, h: number, color: string,
    x = 0, y = 0, z = 0, segN = 16, opts?: MatOpts): THREE.Mesh {
    return this.add(parent, new THREE.CylinderGeometry(rTop, rBottom, h, segN),
      this.mat(color, opts), x, y, z);
  }

  sphere(parent: THREE.Object3D, r: number, color: string,
    x = 0, y = 0, z = 0, opts?: MatOpts): THREE.Mesh {
    return this.add(parent, new THREE.SphereGeometry(r, 16, 12), this.mat(color, opts), x, y, z);
  }

  cone(parent: THREE.Object3D, r: number, h: number, color: string,
    x = 0, y = 0, z = 0, segN = 14, opts?: MatOpts): THREE.Mesh {
    return this.add(parent, new THREE.ConeGeometry(r, h, segN), this.mat(color, opts), x, y, z);
  }

  torus(parent: THREE.Object3D, r: number, tube: number, color: string,
    x = 0, y = 0, z = 0, opts?: MatOpts): THREE.Mesh {
    return this.add(parent, new THREE.TorusGeometry(r, tube, 10, 28), this.mat(color, opts), x, y, z);
  }

  octa(parent: THREE.Object3D, r: number, color: string,
    x = 0, y = 0, z = 0, opts?: MatOpts): THREE.Mesh {
    return this.add(parent, new THREE.OctahedronGeometry(r, 0), this.mat(color, opts), x, y, z, false);
  }

  /** Flat glowing ring lying on the tile. */
  groundRing(parent: THREE.Object3D, r: number, color: string, y = 0.04, tube = 0.035): THREE.Mesh {
    const geo = new THREE.TorusGeometry(r, tube, 8, 36);
    geo.rotateX(Math.PI / 2);
    return this.add(parent, geo, this.basic(color, 0.9), 0, y, 0, false);
  }

  /** Translucent light pillar. */
  pillar(parent: THREE.Object3D, r: number, h: number, color: string, opacity = 0.22): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(r * 0.82, r, h, 20, 1, true);
    const m = this.add(parent, geo, this.basic(color, opacity), 0, h / 2, 0, false);
    m.receiveShadow = false;
    return m;
  }

  coin(parent: THREE.Object3D, r = 0.13): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(r, r, r * 0.32, 18);
    geo.rotateX(Math.PI / 2);
    const m = this.add(parent, geo,
      this.mat('#FFC93B', { roughness: 0.22, metalness: 0.85, emissive: '#B97A00', emissiveIntensity: 0.35 }),
      0, 0, 0, false);
    return m;
  }

  star(parent: THREE.Object3D, radius: number, color = '#FFD21F'): THREE.Group {
    const g = makeStarMesh(this.bucket, radius, color);
    parent.add(g);
    return g;
  }

  heart(parent: THREE.Object3D, s = 1, color = '#FF4D7E'): THREE.Group {
    const g = new THREE.Group();
    const opts: MatOpts = { roughness: 0.3, emissive: color, emissiveIntensity: 0.3 };
    this.sphere(g, 0.13, color, -0.11, 0.1, 0, opts);
    this.sphere(g, 0.13, color, 0.11, 0.1, 0, opts);
    const tip = this.cone(g, 0.19, 0.34, color, 0, -0.08, 0, 12, opts);
    tip.rotation.x = Math.PI;
    tip.scale.z = 0.55;
    g.scale.setScalar(s);
    parent.add(g);
    return g;
  }

  cloudPuff(parent: THREE.Object3D, s = 1, color = '#FFFFFF'): THREE.Group {
    const g = new THREE.Group();
    const parts: [number, number, number, number][] = [
      [0, 0, 0, 0.42], [-0.36, -0.06, 0.05, 0.3], [0.36, -0.05, -0.03, 0.32], [0.08, 0.16, 0, 0.3],
    ];
    for (const [x, y, z, r] of parts) {
      const m = this.sphere(g, r, color, x, y, z, { roughness: 0.95 });
      m.scale.y = 0.62;
      m.castShadow = false;
    }
    g.scale.setScalar(s);
    parent.add(g);
    return g;
  }

  /** Four-leaf clover on a stem. */
  clover(parent: THREE.Object3D, s = 1): THREE.Group {
    const g = new THREE.Group();
    const leafOpts: MatOpts = { roughness: 0.35, emissive: '#059669', emissiveIntensity: 0.35 };
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const leaf = this.sphere(g, 0.17, '#10B981', Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0, leafOpts);
      leaf.scale.set(1, 1, 0.38);
    }
    const stem = this.cyl(g, 0.03, 0.04, 0.55, '#047857', 0.06, -0.42, 0, 8);
    stem.rotation.z = 0.18;
    g.scale.setScalar(s);
    parent.add(g);
    return g;
  }

  /** Gift box with separate lid group so it can pop open. */
  giftBox(parent: THREE.Object3D, bodyColor: string, ribbonColor: string, s = 1):
    { group: THREE.Group; lid: THREE.Group } {
    const group = new THREE.Group();
    this.box(group, 0.62, 0.5, 0.62, bodyColor, 0, 0.25, 0, { roughness: 0.4 });
    this.box(group, 0.14, 0.52, 0.64, ribbonColor, 0, 0.25, 0, { roughness: 0.3, metalness: 0.4 });
    this.box(group, 0.64, 0.52, 0.14, ribbonColor, 0, 0.25, 0, { roughness: 0.3, metalness: 0.4 });
    const lid = new THREE.Group();
    lid.position.y = 0.5;
    this.box(lid, 0.7, 0.16, 0.7, bodyColor, 0, 0.08, 0, { roughness: 0.4 });
    this.box(lid, 0.15, 0.18, 0.72, ribbonColor, 0, 0.08, 0, { roughness: 0.3, metalness: 0.4 });
    const bowL = this.torus(lid, 0.11, 0.04, ribbonColor, -0.12, 0.24, 0, { roughness: 0.3 });
    bowL.rotation.set(0.4, 0.5, 0.6);
    const bowR = this.torus(lid, 0.11, 0.04, ribbonColor, 0.12, 0.24, 0, { roughness: 0.3 });
    bowR.rotation.set(0.4, -0.5, -0.6);
    group.add(lid);
    group.scale.setScalar(s);
    parent.add(group);
    return { group, lid };
  }

  /** Oversized cartoon mallet, pivot at the grip end of the handle. */
  hammer(parent: THREE.Object3D): THREE.Group {
    const g = new THREE.Group();
    const handle = this.cyl(g, 0.055, 0.07, 1.5, '#B7793C', 0, 0.75, 0, 10, { roughness: 0.7 });
    handle.castShadow = true;
    const head = new THREE.Group();
    head.position.y = 1.55;
    const drum = this.cyl(head, 0.42, 0.42, 0.78, '#7C3AED', 0, 0, 0, 20,
      { roughness: 0.35, emissive: '#5B21B6', emissiveIntensity: 0.25 });
    drum.rotation.z = Math.PI / 2;
    for (const sx of [-0.4, 0.4]) {
      const cap = this.cyl(head, 0.44, 0.44, 0.07, '#FFD21F', sx, 0, 0, 20,
        { roughness: 0.25, metalness: 0.7 });
      cap.rotation.z = Math.PI / 2;
      this.star(head, 0.16, '#FFF3B0').position.set(sx * 1.12, 0, 0);
    }
    const band = this.torus(head, 0.43, 0.045, '#FF4D7E', 0, 0, 0, { roughness: 0.3 });
    band.rotation.y = Math.PI / 2;
    g.add(head);
    parent.add(g);
    return g;
  }

  /** Crane claw: hub + cable + three curved fingers (openAmount via finger pivots). */
  claw(parent: THREE.Object3D): { group: THREE.Group; fingers: THREE.Group[]; cable: THREE.Mesh } {
    const group = new THREE.Group();
    const metal: MatOpts = { roughness: 0.28, metalness: 0.8 };
    const cable = this.cyl(group, 0.028, 0.028, 3.2, '#334155', 0, 1.85, 0, 8, metal);
    cable.castShadow = false;
    this.cyl(group, 0.3, 0.38, 0.34, '#FF6A1A', 0, 0.18, 0, 18,
      { roughness: 0.35, metalness: 0.45, emissive: '#C2410C', emissiveIntensity: 0.2 });
    const dome = this.sphere(group, 0.3, '#FFD21F', 0, 0.38, 0,
      { roughness: 0.25, metalness: 0.6, emissive: '#B97A00', emissiveIntensity: 0.3 });
    dome.scale.y = 0.7;
    const fingers: THREE.Group[] = [];
    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group();
      pivot.position.y = 0.05;
      pivot.rotation.y = (i / 3) * Math.PI * 2;
      const upper = this.box(pivot, 0.09, 0.62, 0.13, '#94A3B8', 0.34, -0.28, 0, metal);
      upper.rotation.z = 0.5;
      const tip = this.cone(pivot, 0.085, 0.5, '#CBD5E1', 0.42, -0.72, 0, 10, metal);
      tip.rotation.z = 2.55;
      group.add(pivot);
      fingers.push(pivot);
    }
    parent.add(group);
    return { group, fingers, cable };
  }

  gear(parent: THREE.Object3D, r: number, color: string, teeth = 8): THREE.Group {
    const g = new THREE.Group();
    const opts: MatOpts = { roughness: 0.32, metalness: 0.65 };
    const disc = this.cyl(g, r, r, r * 0.34, color, 0, 0, 0, 24, opts);
    disc.rotation.x = Math.PI / 2;
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      const tooth = this.box(g, r * 0.34, r * 0.42, r * 0.34, color,
        Math.cos(a) * r * 1.08, Math.sin(a) * r * 1.08, 0, opts);
      tooth.rotation.z = a - Math.PI / 2;
    }
    const hub = this.cyl(g, r * 0.34, r * 0.34, r * 0.44, '#FFD21F', 0, 0, 0, 16,
      { roughness: 0.25, metalness: 0.75 });
    hub.rotation.x = Math.PI / 2;
    parent.add(g);
    return g;
  }

  /** Small confetti bits that flutter down (positions driven by caller). */
  confettiBits(parent: THREE.Object3D, count: number): THREE.Mesh[] {
    const colors = ['#FF4D6D', '#FFD21F', '#38BDF8', '#34D399', '#F472B6', '#A78BFA'];
    const bits: THREE.Mesh[] = [];
    for (let i = 0; i < count; i++) {
      const b = this.box(parent, 0.09, 0.015, 0.06, colors[i % colors.length], 0, -10, 0,
        { roughness: 0.5, emissive: colors[i % colors.length], emissiveIntensity: 0.25 });
      b.castShadow = false;
      bits.push(b);
    }
    return bits;
  }

  /** Coins that spray out on ballistic arcs (driven by caller). */
  coinSpray(parent: THREE.Object3D, count: number, r = 0.11): THREE.Mesh[] {
    const coins: THREE.Mesh[] = [];
    for (let i = 0; i < count; i++) {
      const c = this.coin(parent, r);
      c.position.y = -10;
      coins.push(c);
    }
    return coins;
  }
}

/** Deterministic pseudo-random in [0,1) so arcs look organic but stable. */
const prand = (seed: number) => {
  const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Animate sprayed coins: burst from origin, gravity arc, spin, fade by scale. */
function driveCoinSpray(coins: THREE.Mesh[], p: number, originY: number, spread = 1.05, lift = 1.5): void {
  for (let i = 0; i < coins.length; i++) {
    const c = coins[i];
    const local = clamp01(p * 1.25 - prand(i + 3) * 0.18);
    if (local <= 0 || local >= 1) {
      c.visible = false;
      continue;
    }
    c.visible = true;
    const ang = prand(i + 11) * Math.PI * 2;
    const dist = (0.35 + prand(i + 23) * 0.75) * spread * easeOutCubic(local);
    c.position.set(
      Math.cos(ang) * dist,
      originY + Math.sin(local * Math.PI) * lift * (0.55 + prand(i + 31) * 0.6) - local * local * 0.55,
      Math.sin(ang) * dist,
    );
    c.rotation.y = local * (9 + prand(i + 41) * 7) + i;
    c.rotation.x = local * 5 + i * 0.7;
    const s = local < 0.12 ? local / 0.12 : local > 0.85 ? (1 - local) / 0.15 : 1;
    c.scale.setScalar(Math.max(0.01, s));
  }
}

function driveConfetti(bits: THREE.Mesh[], p: number, topY = 2.3, spread = 1.15): void {
  for (let i = 0; i < bits.length; i++) {
    const b = bits[i];
    const local = clamp01(p * 1.15 - prand(i + 51) * 0.15);
    if (local <= 0 || local >= 1) {
      b.visible = false;
      continue;
    }
    b.visible = true;
    const ang = prand(i + 61) * Math.PI * 2;
    const dist = (0.25 + prand(i + 71) * 0.85) * spread;
    b.position.set(
      Math.cos(ang) * dist + Math.sin(local * 9 + i) * 0.12,
      topY * (1 - local) + 0.06 + Math.sin(local * Math.PI) * 0.35,
      Math.sin(ang) * dist,
    );
    b.rotation.set(local * (6 + i), local * 8, local * 5);
    b.scale.setScalar(local > 0.9 ? Math.max(0.01, (1 - local) / 0.1) : 1);
  }
}

/** Orbiting sparkle stars around the actor. */
function driveOrbitStars(stars: THREE.Object3D[], t: number, radius: number, baseY: number, speed = 5): void {
  for (let i = 0; i < stars.length; i++) {
    const a = t * speed + (i / stars.length) * Math.PI * 2;
    const s = stars[i];
    s.position.set(Math.cos(a) * radius, baseY + Math.sin(t * 7 + i * 1.7) * 0.14, Math.sin(a) * radius);
    s.rotation.y = -a;
    const sc = popScale(t, 0.15, 0.85) * (0.85 + Math.sin(t * 11 + i * 2.3) * 0.2);
    s.scale.setScalar(Math.max(0.01, sc));
  }
}

/* ------------------------------------------------------------------ */
/* Per-tile performances                                               */
/* ------------------------------------------------------------------ */

interface EffectRig {
  durationMs: number;
  update: (t: number, dt: number, elapsedSec: number) => void;
}

type EffectBuilder = (kit: Kit, ctx: TileEffectContext, beats: Beats) => EffectRig;

const above = (ctx: TileEffectContext, y: number) =>
  new THREE.Vector3(ctx.anchor.x, ctx.anchor.y + y, ctx.anchor.z);

/** 起點 — banner flag pops, coin fountain, happy spin-hop. */
const fxStart: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('celebrate', 1.15);
  const ring = kit.groundRing(kit.root, 0.62, '#FF2E54');
  const pole = kit.cyl(kit.root, 0.035, 0.045, 1.7, '#F8FAFC', -0.55, 0.85, 0.3, 8);
  pole.castShadow = false;
  const flag = kit.cone(kit.root, 0.3, 0.85, '#FF2E54', -0.16, 1.5, 0.3, 4,
    { emissive: '#FF2E54', emissiveIntensity: 0.3 });
  flag.rotation.z = Math.PI / 2;
  flag.scale.z = 0.16;
  kit.sphere(kit.root, 0.09, '#FFD21F', -0.55, 1.76, 0.3, { metalness: 0.7, roughness: 0.25 });
  const coins = kit.coinSpray(kit.root, 9);
  const stars = [0, 1, 2].map(() => kit.star(kit.root, 0.13));
  return {
    durationMs: 1150,
    update: (t) => {
      beats.at(t, 0.05, () => ctx.emit('coin-gain', above(ctx, 0.9)));
      const hop = Math.sin(seg(t, 0.05, 0.62) * Math.PI);
      ctx.pose({
        scaleMul: 1, squashY: 1 + hop * 0.1, squashXZ: 1 - hop * 0.05,
        yOffset: hop * 0.34, spinYaw: easeOutCubic(seg(t, 0.05, 0.7)) * Math.PI * 2,
      });
      const sc = popScale(t, 0.16, 0.85);
      pole.scale.set(1, Math.max(0.01, sc), 1);
      flag.scale.set(Math.max(0.01, sc), Math.max(0.01, sc), 0.16);
      flag.rotation.y = Math.sin(t * 16) * 0.22;
      ring.scale.setScalar(0.7 + Math.sin(t * Math.PI) * 0.55);
      driveCoinSpray(coins, seg(t, 0.08, 0.95), 0.55, 0.95, 1.35);
      driveOrbitStars(stars, t, 0.68, 1.05);
    },
  };
};

/** 一般格 — soft cloud cushion, sit-bounce, drifting hearts. Gentle rest. */
const fxNormal: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('wave', 0.95);
  const cushion = kit.cloudPuff(kit.root, 1.15, '#FFF7ED');
  cushion.position.y = 0.1;
  const hearts = [0, 1, 2].map((i) => kit.heart(kit.root, 0.8, i === 1 ? '#F9A8D4' : '#FF8FAB'));
  return {
    durationMs: 950,
    update: (t) => {
      beats.at(t, 0.1, () => ctx.sfx('tile-land'));
      const sit = Math.sin(seg(t, 0.08, 0.9) * Math.PI);
      ctx.pose({
        scaleMul: 1, squashY: 1 - sit * 0.14, squashXZ: 1 + sit * 0.09,
        yOffset: sit * 0.1 + Math.sin(t * Math.PI * 3) * 0.02 * sit, spinYaw: 0,
      });
      const sc = popScale(t, 0.2, 0.82);
      cushion.scale.set(1.15 * sc, 1.15 * sc * (1 - sit * 0.25), 1.15 * sc);
      hearts.forEach((h, i) => {
        const p = seg(t, 0.15 + i * 0.14, 0.95);
        h.position.set(-0.3 + i * 0.3, 0.95 + p * 0.75, -0.15 + (i % 2) * 0.25);
        h.rotation.y = Math.sin(t * 6 + i * 2) * 0.4;
        h.scale.setScalar(Math.max(0.01, 0.8 * Math.sin(Math.min(1, p) * Math.PI)));
      });
    },
  };
};

/** 金幣格 — giant coin flips up from the tile, coin arcs rain into the actor. */
const fxCoin: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('celebrate', 1.2);
  const ring = kit.groundRing(kit.root, 0.6, '#FFB800');
  const big = kit.coin(kit.root, 0.42);
  const inner = kit.star(kit.root, 0.2, '#FFF3B0');
  const coins = kit.coinSpray(kit.root, 11);
  return {
    durationMs: 1200,
    update: (t) => {
      beats.at(t, 0.3, () => ctx.sfx('coin'));
      beats.at(t, 0.32, () => ctx.emit('coin-gain', above(ctx, 1.0)));
      const jump = Math.sin(seg(t, 0.22, 0.78) * Math.PI);
      ctx.pose({
        scaleMul: 1, squashY: 1 + jump * 0.12, squashXZ: 1 - jump * 0.06,
        yOffset: jump * 0.4, spinYaw: Math.sin(seg(t, 0.22, 0.78) * Math.PI) * 0.5,
      });
      const p = seg(t, 0.04, 0.92);
      const y = 0.25 + Math.sin(p * Math.PI) * 1.55;
      big.position.set(0, y, 0.45);
      big.rotation.y = p * Math.PI * 7;
      big.scale.setScalar(Math.max(0.01, popScale(t, 0.14, 0.86)));
      inner.position.copy(big.position);
      inner.rotation.y = big.rotation.y;
      inner.scale.setScalar(Math.max(0.01, popScale(t, 0.14, 0.86)));
      ring.scale.setScalar(0.75 + Math.sin(t * Math.PI) * 0.5);
      driveCoinSpray(coins, seg(t, 0.3, 1), 1.15, 0.8, 0.9);
    },
  };
};

/** 負面格 — giant mallet slams down, actor squashed flat, coins spray out,
 *  dizzy stars circle. If a clover shielded the loss, the hammer bounces
 *  off a green barrier instead. */
const fxMinus: EffectBuilder = (kit, ctx, beats) => {
  const shielded = ctx.hint === 'celebrate' && ctx.coinDeltaSign >= 0;
  ctx.anim(shielded ? 'surprise' : 'fall', 1.35);
  const hammer = kit.hammer(kit.root);
  hammer.position.set(0.55, 0.05, -0.15);
  const ring = kit.groundRing(kit.root, 0.66, '#7C3AED');
  const coins = kit.coinSpray(kit.root, 10);
  const dizzy = [0, 1, 2].map(() => kit.star(kit.root, 0.12, '#FDE68A'));
  const barrier = shielded
    ? (() => {
        const geo = new THREE.SphereGeometry(0.72, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2);
        const m = new THREE.Mesh(kit.bucket.trackGeo(geo), kit.basic('#34D399', 0.32));
        m.position.y = 0.02;
        kit.root.add(m);
        const cl = kit.clover(kit.root, 0.85);
        cl.position.set(0, 1.45, 0);
        return { dome: m, clover: cl };
      })()
    : null;
  return {
    durationMs: 1350,
    update: (t) => {
      // Wind up (raise + tilt back), slam, rebound, fade.
      const wind = seg(t, 0, 0.26);
      const slam = seg(t, 0.26, 0.4);
      const rebound = seg(t, 0.4, 0.78);
      let rotZ: number;
      let lift: number;
      if (t < 0.26) {
        rotZ = -0.25 - easeOutCubic(wind) * 0.85;
        lift = easeOutCubic(wind) * 0.55;
      } else if (t < 0.4) {
        rotZ = -1.1 + easeInQuad(slam) * 1.42;
        lift = 0.55 * (1 - slam);
      } else {
        rotZ = 0.32 - Math.sin(rebound * Math.PI) * 0.85;
        lift = Math.sin(rebound * Math.PI) * 0.4;
      }
      hammer.rotation.z = rotZ;
      hammer.position.y = 0.05 + lift;
      hammer.scale.setScalar(Math.max(0.01, popScale(t, 0.14, 0.88)));

      beats.at(t, 0.4, () => {
        ctx.sfx('hammer-slam');
        ctx.shake(0.42, 0.3);
        ctx.haptic('heavy');
        if (!shielded) ctx.emit('coin-loss', above(ctx, 0.75));
        else ctx.emit('sparkle', above(ctx, 1.0), '#34D399');
      });

      const hit = seg(t, 0.4, 0.52);
      const recover = seg(t, 0.52, 0.95);
      const squash = shielded ? 0 : Math.sin(hit * Math.PI * 0.5) * (1 - easeOutBounce(recover) * 0.92);
      const wobble = shielded ? Math.sin(seg(t, 0.4, 0.9) * Math.PI * 3) * 0.06 : 0;
      ctx.pose({
        scaleMul: 1,
        squashY: 1 - squash * 0.58 + wobble,
        squashXZ: 1 + squash * 0.42,
        yOffset: shielded ? Math.sin(seg(t, 0.4, 0.85) * Math.PI) * 0.16 : squash * 0.02,
        spinYaw: shielded ? 0 : Math.sin(recover * Math.PI * 2) * 0.14 * (1 - recover),
      });
      ring.scale.setScalar(t < 0.4 ? 0.8 : 0.8 + seg(t, 0.4, 0.75) * 1.5);
      if (!shielded) driveCoinSpray(coins, seg(t, 0.4, 1), 0.5, 1.15, 1.25);
      driveOrbitStars(dizzy, t, 0.42, shielded ? 1.5 : 0.85, 7);
      if (barrier) {
        const bp = popScale(t, 0.3, 0.85);
        barrier.dome.scale.setScalar(Math.max(0.01, bp));
        barrier.clover.rotation.y = t * 6;
        barrier.clover.scale.setScalar(Math.max(0.01, 0.85 * bp));
      }
    },
  };
};

/** 道具格 — gift box drops in, lid pops, item orb bursts out. */
const fxItem: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('use-item', 1.25);
  const { group, lid } = kit.giftBox(kit.root, '#1689FF', '#FFD21F', 1.05);
  group.position.set(0, 0, 0.55);
  const orb = kit.octa(kit.root, 0.24, '#38BDF8',
    0, -10, 0.55, { emissive: '#0EA5E9', emissiveIntensity: 0.7, roughness: 0.2 });
  const ring = kit.groundRing(kit.root, 0.6, '#1689FF');
  const bits = kit.confettiBits(kit.root, 12);
  return {
    durationMs: 1250,
    update: (t) => {
      const drop = seg(t, 0, 0.3);
      group.position.y = (1 - easeOutBounce(drop)) * 2.1;
      group.rotation.y = (1 - drop) * 0.7;
      group.scale.setScalar(Math.max(0.01, 1.05 * popScale(t, 0.1, 0.88)));
      const pop = seg(t, 0.34, 0.62);
      lid.position.set(easeOutCubic(pop) * 0.55, 0.5 + Math.sin(pop * Math.PI) * 0.85, 0);
      lid.rotation.z = -easeOutCubic(pop) * 1.9;
      beats.at(t, 0.36, () => {
        ctx.sfx('gift-pop');
        ctx.emit('item-use', above(ctx, 1.0));
      });
      const rise = seg(t, 0.36, 0.9);
      orb.position.y = 0.62 + easeOutCubic(rise) * 1.05;
      orb.rotation.y = t * 9;
      orb.scale.setScalar(Math.max(0.01, popScale(t, 0.36, 0.88) * (1 + Math.sin(t * 14) * 0.12)));
      const jump = Math.sin(seg(t, 0.36, 0.9) * Math.PI);
      ctx.pose({
        scaleMul: 1, squashY: 1 + jump * 0.1, squashXZ: 1 - jump * 0.05,
        yOffset: jump * 0.3, spinYaw: 0,
      });
      ring.scale.setScalar(0.75 + Math.sin(t * Math.PI) * 0.45);
      driveConfetti(bits, seg(t, 0.36, 1), 1.7, 0.95);
    },
  };
};

/** 道具強化 — deluxe golden gift, light pillar, rare-item starburst + spin. */
const fxItemBoost: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('celebrate', 1.45);
  const pillar = kit.pillar(kit.root, 0.72, 2.6, '#FDE68A', 0.2);
  const { group, lid } = kit.giftBox(kit.root, '#F59E0B', '#FF2E54', 1.25);
  group.position.set(0, 0, 0.5);
  const gem = kit.octa(kit.root, 0.3, '#A855F7',
    0, -10, 0.5, { emissive: '#9333EA', emissiveIntensity: 0.85, roughness: 0.15, metalness: 0.4 });
  const stars = [0, 1, 2, 3].map(() => kit.star(kit.root, 0.15));
  const bits = kit.confettiBits(kit.root, 16);
  return {
    durationMs: 1450,
    update: (t) => {
      const drop = seg(t, 0, 0.28);
      group.position.y = (1 - easeOutBounce(drop)) * 2.3;
      group.scale.setScalar(Math.max(0.01, 1.25 * popScale(t, 0.1, 0.88)));
      const pop = seg(t, 0.32, 0.6);
      lid.position.set(-easeOutCubic(pop) * 0.7, 0.5 + Math.sin(pop * Math.PI) * 1.0, 0);
      lid.rotation.z = easeOutCubic(pop) * 2.2;
      beats.at(t, 0.34, () => {
        ctx.sfx('gift-pop');
        ctx.sfx('star');
        ctx.emit('star-gain', above(ctx, 1.15));
        ctx.shake(0.24, 0.22);
      });
      const rise = seg(t, 0.34, 0.92);
      gem.position.y = 0.7 + easeOutCubic(rise) * 1.25;
      gem.rotation.y = t * 11;
      gem.scale.setScalar(Math.max(0.01, popScale(t, 0.34, 0.88) * (1 + Math.sin(t * 16) * 0.14)));
      pillar.scale.set(1, Math.max(0.01, Math.sin(Math.min(1, t * 1.15) * Math.PI)), 1);
      const spin = easeOutCubic(seg(t, 0.34, 0.92));
      ctx.pose({
        scaleMul: 1, squashY: 1 + Math.sin(spin * Math.PI) * 0.12,
        squashXZ: 1 - Math.sin(spin * Math.PI) * 0.06,
        yOffset: Math.sin(spin * Math.PI) * 0.42, spinYaw: spin * Math.PI * 2,
      });
      driveOrbitStars(stars, t, 0.78, 1.25, 6.5);
      driveConfetti(bits, seg(t, 0.34, 1), 2.1, 1.15);
    },
  };
};

/** 商店格 — striped awning + hanging lanterns pop up, welcome wave. */
const fxShop: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('shop', 1.3);
  const shop = new THREE.Group();
  shop.position.set(0, 0, 0.95);
  kit.root.add(shop);
  for (const sx of [-0.72, 0.72]) {
    kit.cyl(shop, 0.045, 0.045, 1.55, '#92400E', sx, 0.78, 0, 8, { roughness: 0.7 });
  }
  const awning = new THREE.Group();
  awning.position.y = 1.62;
  awning.rotation.x = 0.32;
  shop.add(awning);
  const stripeColors = ['#0AC470', '#FFFFFF', '#0AC470', '#FFFFFF', '#0AC470'];
  stripeColors.forEach((c, i) => {
    kit.box(awning, 0.34, 0.06, 0.78, c, -0.68 + i * 0.34, 0, 0, { roughness: 0.55 });
    const scallop = kit.sphere(awning, 0.17, c, -0.68 + i * 0.34, -0.05, -0.39, { roughness: 0.55 });
    scallop.scale.set(1, 0.55, 0.4);
  });
  const sign = kit.box(shop, 0.95, 0.34, 0.07, '#065F46', 0, 1.18, -0.06,
    { emissive: '#059669', emissiveIntensity: 0.35, roughness: 0.4 });
  sign.castShadow = false;
  const coinBadge = kit.coin(shop, 0.16);
  coinBadge.position.set(0, 1.18, -0.14);
  const lanterns = [-0.55, 0, 0.55].map((x, i) => {
    const g = new THREE.Group();
    g.position.set(x, 1.45, -0.3);
    kit.cyl(g, 0.012, 0.012, 0.3, '#475569', 0, -0.12, 0, 6);
    const bulb = kit.sphere(g, 0.13, ['#FFD21F', '#FF8FAB', '#7DD3FC'][i], 0, -0.38, 0,
      { emissive: ['#FFD21F', '#FF8FAB', '#7DD3FC'][i], emissiveIntensity: 0.85, roughness: 0.3 });
    bulb.scale.y = 1.15;
    shop.add(g);
    return g;
  });
  const ring = kit.groundRing(kit.root, 0.62, '#0AC470');
  return {
    durationMs: 1300,
    update: (t) => {
      beats.at(t, 0.12, () => ctx.sfx('shop'));
      beats.at(t, 0.2, () => ctx.emit('sparkle', above(ctx, 1.2), '#34D399'));
      const sc = popScale(t, 0.22, 0.86);
      shop.scale.set(sc, Math.max(0.01, easeOutBack(seg(t, 0, 0.3)) * (t > 0.86 ? (1 - t) / 0.14 : 1)), sc);
      lanterns.forEach((l, i) => {
        l.rotation.z = Math.sin(t * 7 + i * 1.9) * 0.28;
        l.rotation.x = Math.cos(t * 5.6 + i) * 0.16;
      });
      coinBadge.rotation.y = t * 6;
      const bow = Math.sin(seg(t, 0.15, 0.75) * Math.PI);
      ctx.pose({
        scaleMul: 1, squashY: 1 - bow * 0.08, squashXZ: 1 + bow * 0.04,
        yOffset: Math.sin(seg(t, 0.55, 0.95) * Math.PI) * 0.14, spinYaw: 0,
      });
      ring.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.4);
    },
  };
};

/** 偷竊商店格 — dark black-market stall, bandit mask, loot sack + star. */
const fxThiefShop: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('shop', 1.35);
  const stall = new THREE.Group();
  stall.position.set(0, 0, 0.95);
  kit.root.add(stall);
  for (const sx of [-0.72, 0.72]) {
    kit.cyl(stall, 0.045, 0.045, 1.55, '#334155', sx, 0.78, 0, 8, { roughness: 0.7 });
  }
  const awning = new THREE.Group();
  awning.position.y = 1.62;
  awning.rotation.x = 0.32;
  stall.add(awning);
  ['#1E293B', '#EC4899', '#1E293B', '#EC4899', '#1E293B'].forEach((c, i) => {
    kit.box(awning, 0.34, 0.06, 0.78, c, -0.68 + i * 0.34, 0, 0, { roughness: 0.55 });
    const scallop = kit.sphere(awning, 0.17, c, -0.68 + i * 0.34, -0.05, -0.39, { roughness: 0.55 });
    scallop.scale.set(1, 0.55, 0.4);
  });
  // Bandit mask sign: dark band + two white eyes.
  const mask = kit.box(stall, 1.0, 0.3, 0.07, '#0F172A', 0, 1.18, -0.06,
    { emissive: '#EC4899', emissiveIntensity: 0.22, roughness: 0.4 });
  mask.castShadow = false;
  for (const ex of [-0.22, 0.22]) {
    const eye = kit.sphere(stall, 0.075, '#FFFFFF', ex, 1.18, -0.12,
      { emissive: '#FFFFFF', emissiveIntensity: 0.8, roughness: 0.25 });
    eye.scale.set(1.25, 0.8, 0.4);
    eye.castShadow = false;
  }
  const sack = kit.sphere(stall, 0.3, '#92400E', -0.5, 0.42, -0.35, { roughness: 0.8 });
  sack.scale.set(1, 1.15, 1);
  const lootCoin = kit.coin(stall, 0.15);
  lootCoin.position.set(0.42, 0.62, -0.35);
  const lootStar = kit.star(stall, 0.2);
  lootStar.position.set(0.42, 1.02, -0.35);
  const ring = kit.groundRing(kit.root, 0.62, '#EC4899');
  return {
    durationMs: 1350,
    update: (t) => {
      beats.at(t, 0.12, () => ctx.sfx('shop'));
      beats.at(t, 0.3, () => {
        ctx.sfx('coin');
        ctx.emit('sparkle', above(ctx, 1.2), '#F472B6');
      });
      const sc = popScale(t, 0.22, 0.86);
      stall.scale.set(sc, Math.max(0.01, easeOutBack(seg(t, 0, 0.3)) * (t > 0.86 ? (1 - t) / 0.14 : 1)), sc);
      lootCoin.rotation.y = t * 7;
      lootCoin.position.y = 0.62 + Math.sin(t * 9) * 0.05;
      lootStar.rotation.y = -t * 5;
      lootStar.position.y = 1.02 + Math.cos(t * 7) * 0.06;
      const sneak = Math.sin(seg(t, 0.15, 0.8) * Math.PI);
      ctx.pose({
        scaleMul: 1, squashY: 1 - sneak * 0.14, squashXZ: 1 + sneak * 0.06,
        yOffset: Math.sin(seg(t, 0.55, 0.95) * Math.PI) * 0.1,
        spinYaw: Math.sin(t * Math.PI * 2) * 0.35 * sneak,
      });
      ring.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.4);
    },
  };
};

/** 星星格 — giant star descends in a light pillar, halo ring, actor reaches up.
 *  Also reused (bigger) when a star is actually purchased. */
const fxStar: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('celebrate', 1.5);
  const pillar = kit.pillar(kit.root, 0.8, 3.0, '#FDE68A', 0.2);
  const big = kit.star(kit.root, 0.52);
  const halo = kit.torus(kit.root, 0.78, 0.04, '#FFD21F', 0, 0, 0,
    { emissive: '#F59E0B', emissiveIntensity: 0.7, metalness: 0.6, roughness: 0.25 });
  halo.rotation.x = Math.PI / 2.4;
  const small = [0, 1, 2, 3, 4].map(() => kit.star(kit.root, 0.13, '#FDE68A'));
  const ring = kit.groundRing(kit.root, 0.68, '#FFD21F');
  return {
    durationMs: 1500,
    update: (t) => {
      beats.at(t, 0.18, () => {
        ctx.sfx('star');
        ctx.emit('star-gain', above(ctx, 1.35));
      });
      const descend = easeOutCubic(seg(t, 0, 0.45));
      const bobY = 2.35 - descend * 0.75 + Math.sin(t * 9) * 0.05;
      big.position.set(0, bobY, 0.3);
      big.rotation.y = t * 4.2;
      big.scale.setScalar(Math.max(0.01, popScale(t, 0.2, 0.86) * (1 + Math.sin(t * 12) * 0.06)));
      halo.position.copy(big.position);
      halo.rotation.z = t * 2.6;
      halo.scale.setScalar(Math.max(0.01, popScale(t, 0.25, 0.86)));
      pillar.scale.set(1, Math.max(0.01, Math.sin(Math.min(1, t * 1.1) * Math.PI)), 1);
      const reach = Math.sin(seg(t, 0.3, 0.95) * Math.PI);
      ctx.pose({
        scaleMul: 1, squashY: 1 + reach * 0.16, squashXZ: 1 - reach * 0.07,
        yOffset: reach * 0.36, spinYaw: Math.sin(seg(t, 0.3, 0.95) * Math.PI * 2) * 0.35,
      });
      driveOrbitStars(small, t, 0.85, 1.15, 5.5);
      ring.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.5);
    },
  };
};

/** 對戰格 — crossed swords clash overhead, shockwave ring, actor flinches
 *  then strikes a fighting pose. (The duel ceremony itself follows.) */
const fxBattle: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('surprise', 1.2);
  const makeSword = (bladeColor: string) => {
    const g = new THREE.Group();
    const blade = kit.box(g, 0.09, 1.05, 0.035, bladeColor, 0, 0.62, 0,
      { metalness: 0.85, roughness: 0.18 });
    blade.castShadow = false;
    const tip = kit.cone(g, 0.065, 0.24, bladeColor, 0, 1.26, 0, 4,
      { metalness: 0.85, roughness: 0.18 });
    tip.scale.z = 0.4;
    kit.box(g, 0.34, 0.07, 0.09, '#FFB703', 0, 0.08, 0, { metalness: 0.75, roughness: 0.25 });
    kit.cyl(g, 0.04, 0.045, 0.3, '#7C2D12', 0, -0.1, 0, 8, { roughness: 0.7 });
    kit.sphere(g, 0.07, '#FF2E54', 0, -0.28, 0, { emissive: '#FF2E54', emissiveIntensity: 0.4 });
    kit.root.add(g);
    return g;
  };
  const swordL = makeSword('#E2E8F0');
  const swordR = makeSword('#FDE68A');
  const shield = kit.cyl(kit.root, 0.42, 0.3, 0.75, '#2563EB', 0, -10, 0.55, 6,
    { metalness: 0.55, roughness: 0.3, emissive: '#1D4ED8', emissiveIntensity: 0.25 });
  shield.scale.z = 0.3;
  const ring = kit.groundRing(kit.root, 0.62, '#FF6A1A');
  const shock = kit.groundRing(kit.root, 0.62, '#FDBA74', 0.06, 0.05);
  return {
    durationMs: 1200,
    update: (t) => {
      const swing = seg(t, 0.08, 0.34);
      const clash = easeInQuad(swing);
      const settle = seg(t, 0.34, 0.9);
      const sc = popScale(t, 0.14, 0.86);
      swordL.position.set(-0.85 + clash * 0.42, 1.05 + Math.sin(settle * Math.PI) * 0.18, 0.3);
      swordR.position.set(0.85 - clash * 0.42, 1.05 + Math.sin(settle * Math.PI) * 0.18, 0.3);
      swordL.rotation.z = 0.95 - clash * 0.55 + Math.sin(t * 10) * 0.04 * settle;
      swordR.rotation.z = -0.95 + clash * 0.55 - Math.sin(t * 10) * 0.04 * settle;
      swordL.scale.setScalar(Math.max(0.01, sc));
      swordR.scale.setScalar(Math.max(0.01, sc));
      beats.at(t, 0.34, () => {
        ctx.sfx('hit');
        ctx.shake(0.34, 0.24);
        ctx.haptic('medium');
        ctx.emit('event-trigger', above(ctx, 1.7), '#FF6A1A');
      });
      shield.position.y = 0.42;
      shield.scale.set(sc, sc, 0.3 * sc);
      shield.rotation.y = Math.sin(t * 6) * 0.15;
      const flinch = Math.sin(seg(t, 0.34, 0.62) * Math.PI);
      const poseUp = Math.sin(seg(t, 0.55, 1) * Math.PI);
      ctx.pose({
        scaleMul: 1, squashY: 1 - flinch * 0.2 + poseUp * 0.1,
        squashXZ: 1 + flinch * 0.12,
        yOffset: poseUp * 0.22, spinYaw: flinch * -0.3 + poseUp * 0.2,
      });
      ring.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.35);
      shock.scale.setScalar(t < 0.34 ? 0.01 : 0.6 + seg(t, 0.34, 0.8) * 1.9);
    },
  };
};

/** 幸運格 — four-leaf clover blooms, rainbow arc, hearts & sparkles. */
const fxLucky: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('celebrate', 1.35);
  const clover = kit.clover(kit.root, 1.5);
  clover.position.set(0, 1.5, 0.35);
  const rainbowColors = ['#FF4D6D', '#FFB703', '#34D399', '#38BDF8'];
  const arcs = rainbowColors.map((c, i) => {
    const geo = new THREE.TorusGeometry(0.95 - i * 0.11, 0.05, 8, 32, Math.PI);
    const m = new THREE.Mesh(kit.bucket.trackGeo(geo),
      kit.mat(c, { emissive: c, emissiveIntensity: 0.45, roughness: 0.4 }));
    m.position.set(0, 0.12, 0.55);
    m.castShadow = false;
    kit.root.add(m);
    return m;
  });
  const hearts = [0, 1, 2].map(() => kit.heart(kit.root, 0.75));
  const ring = kit.groundRing(kit.root, 0.62, '#10B981');
  return {
    durationMs: 1350,
    update: (t) => {
      beats.at(t, 0.15, () => {
        ctx.sfx('gift-pop');
        ctx.emit('sparkle', above(ctx, 1.2), '#34D399');
      });
      const sc = popScale(t, 0.2, 0.85);
      clover.scale.setScalar(Math.max(0.01, 1.5 * sc));
      clover.rotation.y = Math.sin(t * 5) * 0.5;
      clover.position.y = 1.35 + Math.sin(t * 8) * 0.07;
      arcs.forEach((a, i) => {
        const p = seg(t, 0.1 + i * 0.06, 0.55 + i * 0.06);
        a.scale.setScalar(Math.max(0.01, easeOutBack(p) * (t > 0.86 ? (1 - t) / 0.14 : 1)));
      });
      const spin = easeOutCubic(seg(t, 0.12, 0.85));
      ctx.pose({
        scaleMul: 1, squashY: 1 + Math.sin(spin * Math.PI) * 0.1,
        squashXZ: 1 - Math.sin(spin * Math.PI) * 0.05,
        yOffset: Math.sin(spin * Math.PI) * 0.38, spinYaw: spin * Math.PI * 2,
      });
      hearts.forEach((h, i) => {
        const p = seg(t, 0.2 + i * 0.13, 0.98);
        h.position.set(-0.45 + i * 0.45, 0.8 + p * 0.95, 0.15);
        h.scale.setScalar(Math.max(0.01, 0.75 * Math.sin(Math.min(1, p) * Math.PI)));
      });
      ring.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.45);
    },
  };
};

/** 事件格 — mystery roulette wheel spins up behind the actor, question
 *  sparkles burst; the outcome modal follows. */
const fxEvent: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('surprise', 1.4);
  const wheel = new THREE.Group();
  wheel.position.set(0, 1.35, 0.8);
  kit.root.add(wheel);
  const segmentColors = ['#D946EF', '#FFD21F', '#38BDF8', '#34D399', '#FF4D6D', '#A78BFA'];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const segMesh = kit.box(wheel, 0.34, 0.62, 0.09, segmentColors[i],
      Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0,
      { emissive: segmentColors[i], emissiveIntensity: 0.35, roughness: 0.4 });
    segMesh.rotation.z = a - Math.PI / 2;
    segMesh.castShadow = false;
  }
  const rim = kit.torus(wheel, 0.78, 0.055, '#F8FAFC', 0, 0, 0, { metalness: 0.5, roughness: 0.3 });
  rim.castShadow = false;
  const hub = kit.star(wheel, 0.22, '#FFD21F');
  hub.position.z = -0.08;
  const pointer = kit.cone(kit.root, 0.13, 0.34, '#FF2E54', 0, 2.32, 0.8, 4,
    { emissive: '#FF2E54', emissiveIntensity: 0.5 });
  pointer.rotation.x = Math.PI;
  pointer.scale.z = 0.45;
  const bits = kit.confettiBits(kit.root, 12);
  const ring = kit.groundRing(kit.root, 0.62, '#D946EF');
  return {
    durationMs: 1400,
    update: (t) => {
      beats.at(t, 0.1, () => ctx.sfx('event-trigger'));
      beats.at(t, 0.62, () => {
        ctx.sfx('roulette-win');
        ctx.emit('event-trigger', above(ctx, 1.3));
      });
      const sc = popScale(t, 0.18, 0.86);
      wheel.scale.setScalar(Math.max(0.01, sc));
      // Spin fast, ease to a stop like a prize wheel.
      const spinP = seg(t, 0.05, 0.72);
      wheel.rotation.z = easeOutCubic(spinP) * Math.PI * 7;
      hub.rotation.y = t * 8;
      pointer.scale.set(sc, sc, 0.45 * sc);
      pointer.position.y = 2.32 + Math.sin(t * 26) * 0.03 * (1 - spinP);
      const hop = Math.sin(seg(t, 0.55, 0.95) * Math.PI);
      const tremble = Math.sin(t * 40) * 0.03 * (1 - spinP);
      ctx.pose({
        scaleMul: 1, squashY: 1 + hop * 0.1, squashXZ: 1 - hop * 0.05,
        yOffset: hop * 0.3, spinYaw: tremble + hop * 0.4,
      });
      driveConfetti(bits, seg(t, 0.62, 1), 2.0, 1.0);
      ring.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.45);
    },
  };
};

/** 連鎖格 — chain links snap together overhead, multiplier rings stack up,
 *  actor bounces higher with each link. */
const fxChainBonus: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('celebrate', 1.35);
  const links: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const link = kit.torus(kit.root, 0.2, 0.055, i % 2 ? '#F59E0B' : '#FFD21F', 0, -10, 0.35,
      { metalness: 0.8, roughness: 0.22, emissive: '#B45309', emissiveIntensity: 0.3 });
    link.scale.y = 1.45;
    links.push(link);
  }
  const rings = [0, 1, 2].map((i) => kit.groundRing(kit.root, 0.5 + i * 0.16, '#F59E0B', 0.04 + i * 0.02));
  const coins = kit.coinSpray(kit.root, 12);
  return {
    durationMs: 1350,
    update: (t) => {
      links.forEach((link, i) => {
        const p = seg(t, 0.08 + i * 0.15, 0.4 + i * 0.15);
        const x = -0.66 + i * 0.44;
        link.position.set(x, 1.55 + (1 - easeOutBack(p)) * 0.9, 0.35);
        link.rotation.y = i % 2 ? Math.PI / 2 : 0;
        link.rotation.z = Math.sin(t * 6 + i * 1.6) * 0.14;
        const s = Math.max(0.01, easeOutBack(p) * (t > 0.88 ? (1 - t) / 0.12 : 1));
        link.scale.set(s, 1.45 * s, s);
        beats.at(t, 0.3 + i * 0.15, () => ctx.sfx('combo'));
      });
      beats.at(t, 0.68, () => ctx.emit('coin-gain', above(ctx, 1.1)));
      rings.forEach((r, i) => {
        const p = seg(t, 0.15 + i * 0.18, 0.9);
        r.scale.setScalar(0.6 + easeOutCubic(p) * 0.9);
        r.position.y = 0.04 + easeOutCubic(p) * 0.5;
      });
      const bounce = Math.abs(Math.sin(seg(t, 0.1, 0.95) * Math.PI * 2.5));
      ctx.pose({
        scaleMul: 1, squashY: 1 + bounce * 0.1, squashXZ: 1 - bounce * 0.05,
        yOffset: bounce * 0.3, spinYaw: Math.sin(t * Math.PI * 2) * 0.25,
      });
      driveCoinSpray(coins, seg(t, 0.55, 1), 1.3, 0.9, 1.0);
    },
  };
};

/** 金幣交換 — golden balance scale seesaws, coin pans trade arcs of coins. */
const fxCoinSwap: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('wave', 1.5);
  const scale = new THREE.Group();
  scale.position.set(0, 0, 0.65);
  kit.root.add(scale);
  kit.cyl(scale, 0.3, 0.4, 0.14, '#9D2C5F', 0, 0.07, 0, 18, { roughness: 0.4 });
  kit.cyl(scale, 0.05, 0.07, 1.6, '#EC4899', 0, 0.9, 0, 10,
    { metalness: 0.55, roughness: 0.3, emissive: '#BE185D', emissiveIntensity: 0.25 });
  kit.star(scale, 0.17, '#FFD21F').position.set(0, 1.85, 0);
  const beam = new THREE.Group();
  beam.position.y = 1.68;
  scale.add(beam);
  kit.box(beam, 1.9, 0.07, 0.07, '#F9A8D4', 0, 0, 0, { metalness: 0.6, roughness: 0.28 });
  const pans: THREE.Group[] = [];
  for (const sx of [-0.88, 0.88]) {
    const pan = new THREE.Group();
    pan.position.set(sx, 0, 0);
    beam.add(pan);
    for (const a of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) {
      const chain = kit.cyl(pan, 0.012, 0.012, 0.55, '#CBD5E1',
        Math.cos(a) * 0.16, -0.26, Math.sin(a) * 0.16, 5, { metalness: 0.7, roughness: 0.3 });
      chain.rotation.z = Math.cos(a) * 0.32;
      chain.rotation.x = -Math.sin(a) * 0.32;
      chain.castShadow = false;
    }
    const dish = kit.cyl(pan, 0.34, 0.16, 0.13, '#FFD21F', 0, -0.56, 0, 18,
      { metalness: 0.8, roughness: 0.22 });
    dish.castShadow = false;
    for (let i = 0; i < 3; i++) {
      const c = kit.coin(pan, 0.11);
      c.position.set(-0.13 + i * 0.13, -0.44 + (i === 1 ? 0.07 : 0), (i % 2) * 0.1 - 0.05);
      c.rotation.x = Math.PI / 2.4;
    }
    pans.push(pan);
  }
  const flying = kit.coinSpray(kit.root, 7, 0.1);
  const ring = kit.groundRing(kit.root, 0.62, '#EC4899');
  return {
    durationMs: 1500,
    update: (t) => {
      beats.at(t, 0.15, () => ctx.sfx('event-trigger'));
      beats.at(t, 0.55, () => ctx.emit('sparkle', above(ctx, 1.4), '#F472B6'));
      const sc = popScale(t, 0.2, 0.86);
      scale.scale.setScalar(Math.max(0.01, sc));
      const seesaw = Math.sin(seg(t, 0.12, 0.95) * Math.PI * 2.2) * 0.24 * (1 - seg(t, 0.8, 1));
      beam.rotation.z = seesaw;
      pans.forEach((pan) => {
        pan.rotation.z = -seesaw * 0.85;
      });
      // Coins arc from the high pan to the low pan and back.
      flying.forEach((c, i) => {
        const p = clamp01(seg(t, 0.25, 0.92) * 1.2 - i * 0.07);
        if (p <= 0 || p >= 1) {
          c.visible = false;
          return;
        }
        c.visible = true;
        const dir = i % 2 === 0 ? 1 : -1;
        c.position.set(
          dir * (-0.88 + easeOutCubic(p) * 1.76),
          1.15 + Math.sin(p * Math.PI) * 0.75,
          0.65 + Math.sin(p * Math.PI + i) * 0.14,
        );
        c.rotation.y = p * 11 + i;
        c.scale.setScalar(Math.max(0.01, Math.sin(p * Math.PI)));
      });
      const sway = Math.sin(seg(t, 0.12, 0.95) * Math.PI * 2.2);
      ctx.pose({
        scaleMul: 1, squashY: 1 - Math.abs(sway) * 0.05, squashXZ: 1 + Math.abs(sway) * 0.03,
        yOffset: Math.abs(Math.sin(seg(t, 0.4, 0.9) * Math.PI)) * 0.18,
        spinYaw: sway * 0.22,
      });
      ring.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.4);
    },
  };
};

/** 路線轉換 — signpost arrows spin and flip, ripple rings roll outward. */
const fxRouteShift: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('surprise', 1.4);
  const post = new THREE.Group();
  post.position.set(0.62, 0, 0.3);
  kit.root.add(post);
  kit.cyl(post, 0.05, 0.07, 1.7, '#0F766E', 0, 0.85, 0, 10, { roughness: 0.5 });
  kit.sphere(post, 0.1, '#14B8A6', 0, 1.78, 0, { emissive: '#0D9488', emissiveIntensity: 0.5 });
  const arrows: THREE.Group[] = [];
  const arrowColors = ['#14B8A6', '#FFD21F', '#38BDF8'];
  for (let i = 0; i < 3; i++) {
    const a = new THREE.Group();
    a.position.y = 1.45 - i * 0.38;
    kit.box(a, 0.78, 0.2, 0.06, arrowColors[i], 0.22, 0, 0,
      { emissive: arrowColors[i], emissiveIntensity: 0.3, roughness: 0.4 });
    const tip = kit.cone(a, 0.17, 0.34, arrowColors[i], 0.74, 0, 0, 4,
      { emissive: arrowColors[i], emissiveIntensity: 0.3, roughness: 0.4 });
    tip.rotation.z = -Math.PI / 2;
    tip.scale.z = 0.35;
    post.add(a);
    arrows.push(a);
  }
  const ripples = [0, 1, 2].map(() => kit.groundRing(kit.root, 0.55, '#14B8A6', 0.05, 0.045));
  return {
    durationMs: 1400,
    update: (t) => {
      beats.at(t, 0.12, () => ctx.sfx('gear'));
      beats.at(t, 0.5, () => ctx.emit('event-trigger', above(ctx, 1.1), '#14B8A6'));
      const sc = popScale(t, 0.18, 0.86);
      post.scale.set(sc, Math.max(0.01, easeOutBack(seg(t, 0, 0.28)) * (t > 0.86 ? (1 - t) / 0.14 : 1)), sc);
      arrows.forEach((a, i) => {
        const spin = easeOutCubic(seg(t, 0.15 + i * 0.12, 0.75 + i * 0.08));
        a.rotation.y = spin * Math.PI * (i % 2 ? -2.5 : 2.5) + i * 0.7;
      });
      ripples.forEach((r, i) => {
        const p = seg(t, 0.2 + i * 0.16, 0.95);
        r.scale.setScalar(0.5 + easeOutCubic(p) * 2.3);
        r.position.y = 0.05 + p * 0.12;
      });
      const look = Math.sin(seg(t, 0.15, 0.9) * Math.PI * 2);
      ctx.pose({
        scaleMul: 1, squashY: 1 + Math.abs(look) * 0.05, squashXZ: 1,
        yOffset: Math.abs(Math.sin(seg(t, 0.3, 0.9) * Math.PI)) * 0.2,
        spinYaw: look * 0.55,
      });
    },
  };
};

/** 派對挑戰 — trophy rises, dice rain, confetti cannons, big celebrate. */
const fxPartyChallenge: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('celebrate', 1.55);
  const trophy = new THREE.Group();
  trophy.position.set(0, 0, 0.65);
  kit.root.add(trophy);
  const gold: MatOpts = { metalness: 0.85, roughness: 0.2, emissive: '#B97A00', emissiveIntensity: 0.35 };
  kit.cyl(trophy, 0.34, 0.2, 0.5, '#FFC93B', 0, 0.85, 0, 18, gold);
  kit.cyl(trophy, 0.09, 0.13, 0.34, '#FFC93B', 0, 0.45, 0, 12, gold);
  kit.box(trophy, 0.52, 0.16, 0.52, '#92400E', 0, 0.2, 0, { roughness: 0.55 });
  for (const sx of [-1, 1]) {
    const handle = kit.torus(trophy, 0.2, 0.045, '#FFC93B', sx * 0.38, 0.88, 0, gold);
    handle.rotation.y = Math.PI / 2;
  }
  kit.star(trophy, 0.18, '#FFF3B0').position.set(0, 0.88, -0.3);
  const dice: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const d = new THREE.Group();
    kit.box(d, 0.3, 0.3, 0.3, '#FFFFFF', 0, 0, 0, { roughness: 0.35 });
    const pipColor = ['#FF2E54', '#1689FF', '#0AC470'][i];
    for (const [px, py] of [[-0.08, 0.08], [0.08, -0.08], [0, 0]] as const) {
      const pip = kit.sphere(d, 0.045, pipColor, px, py, 0.16, { roughness: 0.4 });
      pip.scale.z = 0.4;
    }
    kit.root.add(d);
    dice.push(d);
  }
  const bits = kit.confettiBits(kit.root, 18);
  const ring = kit.groundRing(kit.root, 0.66, '#F43F5E');
  return {
    durationMs: 1550,
    update: (t) => {
      beats.at(t, 0.2, () => {
        ctx.sfx('roulette-win');
        ctx.emit('confetti', above(ctx, 2.0));
        ctx.shake(0.26, 0.22);
      });
      const rise = easeOutBack(seg(t, 0.05, 0.45));
      trophy.position.y = (rise - 1) * 0.6 + Math.sin(t * 7) * 0.04;
      trophy.rotation.y = Math.sin(t * 4) * 0.35;
      trophy.scale.setScalar(Math.max(0.01, popScale(t, 0.2, 0.86)));
      dice.forEach((d, i) => {
        const p = seg(t, 0.12 + i * 0.1, 0.85);
        const x = -0.85 + i * 0.85;
        d.position.set(x, 0.35 + Math.sin(p * Math.PI) * (1.5 - i * 0.22), 0.35);
        d.rotation.set(p * (5 + i * 2), p * 7, p * 3);
        d.scale.setScalar(Math.max(0.01, popScale(t, 0.16, 0.86)));
      });
      const spin = easeOutCubic(seg(t, 0.15, 0.9));
      ctx.pose({
        scaleMul: 1, squashY: 1 + Math.sin(spin * Math.PI) * 0.12,
        squashXZ: 1 - Math.sin(spin * Math.PI) * 0.06,
        yOffset: Math.sin(spin * Math.PI) * 0.45, spinYaw: spin * Math.PI * 2,
      });
      driveConfetti(bits, seg(t, 0.2, 1), 2.4, 1.3);
      ring.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.5);
    },
  };
};

/** 雲朵彈跳 (cloud-boost) — trampoline cloud squashes then launches the
 *  actor skyward with a spin; wind streaks trail. Extra steps follow. */
const fxCloudBoost: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('jump', 1.15);
  const cloud = kit.cloudPuff(kit.root, 1.5, '#F0F9FF');
  cloud.position.y = 0.12;
  const streaks: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const s = kit.box(kit.root, 0.05, 0.55, 0.05, '#7DD3FC', 0, -10, 0,
      { emissive: '#38BDF8', emissiveIntensity: 0.6, roughness: 0.4 });
    s.castShadow = false;
    streaks.push(s);
  }
  const ring = kit.groundRing(kit.root, 0.64, '#38BDF8');
  return {
    durationMs: 1150,
    update: (t) => {
      const press = Math.sin(seg(t, 0.05, 0.38) * Math.PI);
      const launch = seg(t, 0.34, 0.8);
      beats.at(t, 0.36, () => {
        ctx.sfx('boost');
        ctx.emit('sparkle', above(ctx, 0.7), '#7DD3FC');
      });
      const airY = Math.sin(launch * Math.PI) * 1.05;
      ctx.pose({
        scaleMul: 1,
        squashY: 1 - press * 0.3 + Math.sin(launch * Math.PI) * 0.18,
        squashXZ: 1 + press * 0.2 - Math.sin(launch * Math.PI) * 0.08,
        yOffset: airY - press * 0.08,
        spinYaw: easeOutCubic(launch) * Math.PI * 2,
      });
      const rebound = Math.sin(seg(t, 0.34, 0.75) * Math.PI);
      cloud.scale.set(1.5 * (1 + press * 0.25 - rebound * 0.12),
        1.5 * Math.max(0.3, 1 - press * 0.55 + rebound * 0.3), 1.5 * (1 + press * 0.25));
      cloud.position.y = 0.12 + rebound * 0.14;
      streaks.forEach((s, i) => {
        const p = seg(t, 0.36 + i * 0.05, 0.85);
        const a = (i / streaks.length) * Math.PI * 2 + 0.5;
        s.position.set(Math.cos(a) * 0.5, 0.4 + easeOutCubic(p) * 1.5, Math.sin(a) * 0.5);
        s.scale.set(1, Math.max(0.01, Math.sin(p * Math.PI)), 1);
        s.visible = p > 0 && p < 1;
      });
      ring.scale.setScalar(0.75 + press * 0.5 + launch * 0.4);
    },
  };
};

/** 輸送帶 (conveyor-forward) — belt rollers spin, chevrons stream past,
 *  actor leans into the ride. Extra steps follow. */
const fxConveyor: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('surprise', 1.2);
  const belt = new THREE.Group();
  belt.position.y = 0.06;
  kit.root.add(belt);
  kit.box(belt, 0.95, 0.09, 2.0, '#334155', 0, 0, 0, { roughness: 0.6, metalness: 0.3 });
  for (const sx of [-0.52, 0.52]) {
    kit.box(belt, 0.09, 0.2, 2.05, '#F59E0B', sx, 0.06, 0, { metalness: 0.5, roughness: 0.35 });
  }
  const rollers: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const r = kit.cyl(belt, 0.09, 0.09, 0.9, '#94A3B8', 0, 0.1, -0.85 + i * 0.42, 12,
      { metalness: 0.75, roughness: 0.28 });
    r.rotation.z = Math.PI / 2;
    rollers.push(r);
  }
  const chevrons: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const c = kit.cone(belt, 0.2, 0.34, '#FFD21F', 0, 0.17, 0, 4,
      { emissive: '#F59E0B', emissiveIntensity: 0.55, roughness: 0.4 });
    c.rotation.x = Math.PI / 2;
    chevrons.push(c);
  }
  const gearL = kit.gear(kit.root, 0.3, '#B45309', 8);
  gearL.position.set(-0.78, 0.55, -0.7);
  const gearR = kit.gear(kit.root, 0.24, '#92400E', 8);
  gearR.position.set(0.78, 0.45, 0.7);
  return {
    durationMs: 1200,
    update: (t) => {
      beats.at(t, 0.1, () => ctx.sfx('conveyor'));
      const sc = popScale(t, 0.16, 0.86);
      belt.scale.set(sc, 1, sc);
      rollers.forEach((r) => {
        r.rotation.x = t * 22;
      });
      chevrons.forEach((c, i) => {
        const p = (t * 1.6 + i * 0.25) % 1;
        c.position.z = -0.95 + p * 1.9;
        c.scale.set(sc, sc * Math.sin(p * Math.PI), 0.35);
      });
      gearL.rotation.z = t * 9;
      gearR.rotation.z = -t * 11;
      gearL.scale.setScalar(Math.max(0.01, sc));
      gearR.scale.setScalar(Math.max(0.01, sc));
      const ride = Math.sin(seg(t, 0.1, 0.92) * Math.PI);
      ctx.pose({
        scaleMul: 1, squashY: 1 - ride * 0.06 + Math.abs(Math.sin(t * 18)) * 0.04 * ride,
        squashXZ: 1 + ride * 0.04,
        yOffset: 0.14 + Math.abs(Math.sin(t * 18)) * 0.05 * ride,
        spinYaw: Math.sin(t * 9) * 0.08 * ride,
      });
    },
  };
};

/** 海流推進 (current-boost) — a wave swell lifts and bobs the actor,
 *  bubbles and splash rings. Extra steps follow. */
const fxCurrentBoost: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('jump', 1.25);
  const wave = kit.sphere(kit.root, 0.85, '#0EA5E9', 0, -0.35, 0.1,
    { roughness: 0.25, emissive: '#0369A1', emissiveIntensity: 0.35, opacity: 0.92 });
  wave.scale.set(1.15, 0.62, 1);
  const crest = kit.torus(kit.root, 0.62, 0.11, '#E0F2FE', 0, 0.28, 0.1, { roughness: 0.5 });
  crest.rotation.x = Math.PI / 2.3;
  crest.scale.set(1.15, 1, 0.7);
  const bubbles: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const b = kit.sphere(kit.root, 0.07 + prand(i + 7) * 0.07, '#BAE6FD', 0, -10, 0,
      { roughness: 0.15, opacity: 0.75, emissive: '#7DD3FC', emissiveIntensity: 0.4 });
    b.castShadow = false;
    bubbles.push(b);
  }
  const splash = kit.groundRing(kit.root, 0.6, '#38BDF8', 0.07, 0.05);
  return {
    durationMs: 1250,
    update: (t) => {
      beats.at(t, 0.14, () => {
        ctx.sfx('boost');
        ctx.emit('sparkle', above(ctx, 0.8), '#38BDF8');
      });
      const swell = Math.sin(seg(t, 0.05, 0.95) * Math.PI);
      const sc = popScale(t, 0.2, 0.85);
      wave.scale.set(1.15 * sc, 0.62 * sc * (0.5 + swell * 0.8), sc);
      wave.position.y = -0.35 + swell * 0.3;
      crest.position.y = 0.05 + swell * 0.5;
      crest.scale.set(1.15 * sc, sc, 0.7 * sc);
      crest.rotation.z = Math.sin(t * 6) * 0.12;
      bubbles.forEach((b, i) => {
        const p = clamp01(seg(t, 0.1, 0.95) * 1.2 - prand(i + 13) * 0.25);
        const a = prand(i + 17) * Math.PI * 2;
        b.position.set(
          Math.cos(a) * 0.55 + Math.sin(p * 9 + i) * 0.08,
          0.15 + p * 1.5,
          Math.sin(a) * 0.55,
        );
        b.visible = p > 0 && p < 1;
      });
      ctx.pose({
        scaleMul: 1, squashY: 1 + swell * 0.08, squashXZ: 1 - swell * 0.04,
        yOffset: swell * 0.52 + Math.sin(t * 11) * 0.05 * swell,
        spinYaw: Math.sin(seg(t, 0.1, 0.9) * Math.PI * 2) * 0.4,
      });
      splash.scale.setScalar(0.7 + seg(t, 0.15, 0.9) * 1.6);
    },
  };
};

/** 珍珠貝 (pearl-shell) — giant shell opens, glowing pearl rises out. */
const fxPearlShell: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('celebrate', 1.45);
  const shellGroup = new THREE.Group();
  shellGroup.position.set(0, 0.08, 0.5);
  kit.root.add(shellGroup);
  const shellOpts: MatOpts = { roughness: 0.35, emissive: '#DB2777', emissiveIntensity: 0.18 };
  const bottom = kit.sphere(shellGroup, 0.55, '#F9A8D4', 0, 0.05, 0, shellOpts);
  bottom.scale.set(1.15, 0.42, 1);
  const topPivot = new THREE.Group();
  topPivot.position.set(0, 0.12, -0.42);
  shellGroup.add(topPivot);
  const top = kit.sphere(topPivot, 0.55, '#F472B6', 0, 0.1, 0.42, shellOpts);
  top.scale.set(1.15, 0.48, 1);
  for (let i = -2; i <= 2; i++) {
    const ridge = kit.torus(topPivot, 0.5, 0.035, '#FBCFE8', i * 0.2, 0.16, 0.42, { roughness: 0.5 });
    ridge.rotation.y = Math.PI / 2;
    ridge.scale.set(1, 0.62, 1);
    ridge.castShadow = false;
  }
  const pearl = kit.sphere(kit.root, 0.27, '#FFF7ED', 0, -10, 0.5,
    { roughness: 0.12, metalness: 0.25, emissive: '#FDE68A', emissiveIntensity: 0.75 });
  const stars = [0, 1, 2].map(() => kit.star(kit.root, 0.13, '#FBCFE8'));
  const ring = kit.groundRing(kit.root, 0.64, '#F472B6');
  return {
    durationMs: 1450,
    update: (t) => {
      const open = easeOutBack(seg(t, 0.14, 0.5));
      topPivot.rotation.x = -open * 1.15 * (t > 0.88 ? (1 - t) / 0.12 : 1);
      shellGroup.scale.setScalar(Math.max(0.01, popScale(t, 0.16, 0.88)));
      beats.at(t, 0.34, () => {
        ctx.sfx('pearl');
        ctx.emit('star-gain', above(ctx, 1.0), '#F9A8D4');
      });
      const rise = seg(t, 0.3, 0.9);
      pearl.position.y = 0.35 + easeOutCubic(rise) * 1.15 + Math.sin(t * 8) * 0.04;
      pearl.scale.setScalar(Math.max(0.01, popScale(t, 0.3, 0.88) * (1 + Math.sin(t * 13) * 0.07)));
      const jump = Math.sin(seg(t, 0.34, 0.92) * Math.PI);
      ctx.pose({
        scaleMul: 1, squashY: 1 + jump * 0.11, squashXZ: 1 - jump * 0.05,
        yOffset: jump * 0.36, spinYaw: Math.sin(seg(t, 0.34, 0.92) * Math.PI) * 0.45,
      });
      driveOrbitStars(stars, t, 0.72, 1.2, 5);
      ring.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.45);
    },
  };
};

/** 高壓風險閥 (factory-risk) — pressure gauge needle sweeps into the red,
 *  steam jets burst, actor trembles. Choice modal follows. */
const fxFactoryRisk: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('surprise', 1.35);
  const valve = new THREE.Group();
  valve.position.set(0, 0, 0.8);
  kit.root.add(valve);
  kit.cyl(valve, 0.16, 0.22, 0.9, '#B45309', 0, 0.45, 0, 14, { metalness: 0.6, roughness: 0.35 });
  const wheel = kit.torus(valve, 0.34, 0.055, '#EF4444', 0, 1.05, -0.18,
    { metalness: 0.5, roughness: 0.32, emissive: '#B91C1C', emissiveIntensity: 0.3 });
  for (let i = 0; i < 3; i++) {
    const spoke = kit.box(valve, 0.62, 0.06, 0.06, '#EF4444', 0, 1.05, -0.18,
      { metalness: 0.5, roughness: 0.32 });
    spoke.rotation.z = (i / 3) * Math.PI;
    spoke.castShadow = false;
  }
  const gauge = kit.cyl(valve, 0.3, 0.3, 0.1, '#F8FAFC', 0.55, 1.35, -0.1, 20, { roughness: 0.3 });
  gauge.rotation.x = Math.PI / 2;
  const needle = kit.box(valve, 0.045, 0.26, 0.03, '#DC2626', 0.55, 1.42, -0.17,
    { emissive: '#DC2626', emissiveIntensity: 0.5 });
  needle.geometry.translate(0, 0.09, 0);
  needle.position.y = 1.35;
  const steam: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const puff = kit.sphere(kit.root, 0.3, '#F1F5F9', 0, -10, 0,
      { roughness: 0.95, opacity: 0.9 });
    puff.castShadow = false;
    steam.push(puff);
  }
  const ring = kit.groundRing(kit.root, 0.62, '#F59E0B');
  return {
    durationMs: 1350,
    update: (t) => {
      beats.at(t, 0.2, () => ctx.sfx('gear'));
      beats.at(t, 0.55, () => {
        ctx.sfx('tornado-wind');
        ctx.shake(0.3, 0.26);
        ctx.haptic('medium');
      });
      const sc = popScale(t, 0.18, 0.86);
      valve.scale.setScalar(Math.max(0.01, sc));
      wheel.rotation.z = seg(t, 0.1, 0.8) * Math.PI * 3;
      const pressure = seg(t, 0.15, 0.75);
      needle.rotation.z = 2.1 - easeOutCubic(pressure) * 3.6 + Math.sin(t * 34) * 0.08 * pressure;
      steam.forEach((puff, i) => {
        const p = clamp01(seg(t, 0.5, 0.98) * 1.25 - i * 0.09);
        const side = i % 2 === 0 ? -1 : 1;
        puff.position.set(side * (0.35 + p * 0.75), 1.0 + p * 0.85, 0.8 + Math.sin(p * 7 + i) * 0.12);
        const s = Math.max(0.01, Math.sin(p * Math.PI) * (0.7 + p * 0.9));
        puff.scale.set(s, s * 0.62, s);
        puff.visible = p > 0 && p < 1;
      });
      const tremble = Math.sin(t * 42) * 0.045 * seg(t, 0.3, 0.7);
      ctx.pose({
        scaleMul: 1, squashY: 1 - Math.abs(tremble) * 0.6, squashXZ: 1 + Math.abs(tremble) * 0.4,
        yOffset: Math.abs(Math.sin(seg(t, 0.55, 0.9) * Math.PI)) * 0.16,
        spinYaw: tremble * 2.2,
      });
      ring.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.45);
    },
  };
};

/** 齒輪變換格 (gear-shift) — big gear ring rotates around the actor and
 *  clicks into its new face, tinted by the tile's current type. */
const fxGearShift: EffectBuilder = (kit, ctx, beats) => {
  const negative = ctx.hint === 'fall' || ctx.coinDeltaSign < 0;
  ctx.anim(negative ? 'surprise' : 'celebrate', 1.3);
  const gearColor = negative ? '#7C3AED' : '#F59E0B';
  const gear = kit.gear(kit.root, 0.72, gearColor, 9);
  gear.position.set(0, 0.85, 0.35);
  const gearSmall = kit.gear(kit.root, 0.38, '#B45309', 8);
  gearSmall.position.set(0.85, 1.5, 0.35);
  const ring = kit.groundRing(kit.root, 0.62, gearColor);
  const coins = kit.coinSpray(kit.root, 8);
  return {
    durationMs: 1300,
    update: (t) => {
      beats.at(t, 0.12, () => ctx.sfx('gear'));
      beats.at(t, 0.62, () => {
        ctx.sfx('confirm');
        ctx.shake(0.2, 0.18);
        if (!negative) ctx.emit('coin-gain', above(ctx, 1.0));
      });
      const sc = popScale(t, 0.18, 0.86);
      gear.scale.setScalar(Math.max(0.01, sc));
      gearSmall.scale.setScalar(Math.max(0.01, sc));
      // Ratchet: fast spin easing into a final click-stop.
      const spin = easeOutCubic(seg(t, 0.05, 0.68));
      gear.rotation.z = spin * Math.PI * 2.5;
      gearSmall.rotation.z = -spin * Math.PI * 4;
      const hop = Math.sin(seg(t, 0.5, 0.95) * Math.PI);
      ctx.pose({
        scaleMul: 1, squashY: 1 + hop * 0.1, squashXZ: 1 - hop * 0.05,
        yOffset: hop * 0.3,
        spinYaw: spin * Math.PI * 2 * (negative ? -0.5 : 1) * 0.5,
      });
      if (!negative) driveCoinSpray(coins, seg(t, 0.6, 1), 0.9, 0.85, 0.95);
      ring.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.45);
    },
  };
};

/** 雲橋門 (cloud-gate) — rainbow arch gate shimmers open over the tile. */
const fxCloudGate: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('wave', 1.25);
  const archColors = ['#F472B6', '#FDE68A', '#7DD3FC'];
  const arches = archColors.map((c, i) => {
    const geo = new THREE.TorusGeometry(0.85 - i * 0.13, 0.06, 8, 32, Math.PI);
    const m = new THREE.Mesh(kit.bucket.trackGeo(geo),
      kit.mat(c, { emissive: c, emissiveIntensity: 0.5, roughness: 0.4 }));
    m.position.set(0, 0.1, 0.25);
    m.castShadow = false;
    kit.root.add(m);
    return m;
  });
  const puffL = kit.cloudPuff(kit.root, 0.85);
  puffL.position.set(-0.85, 0.14, 0.25);
  const puffR = kit.cloudPuff(kit.root, 0.85);
  puffR.position.set(0.85, 0.14, 0.25);
  const stars = [0, 1, 2].map(() => kit.star(kit.root, 0.12, '#FDE68A'));
  const ring = kit.groundRing(kit.root, 0.62, '#38BDF8');
  return {
    durationMs: 1250,
    update: (t) => {
      beats.at(t, 0.15, () => {
        ctx.sfx('pearl');
        ctx.emit('sparkle', above(ctx, 1.3), '#F9A8D4');
      });
      arches.forEach((a, i) => {
        const p = seg(t, 0.08 + i * 0.1, 0.5 + i * 0.1);
        a.scale.setScalar(Math.max(0.01, easeOutBack(p) * (t > 0.86 ? (1 - t) / 0.14 : 1)));
      });
      const sc = popScale(t, 0.2, 0.86);
      puffL.scale.setScalar(Math.max(0.01, 0.85 * sc));
      puffR.scale.setScalar(Math.max(0.01, 0.85 * sc));
      const hop = Math.sin(seg(t, 0.25, 0.85) * Math.PI);
      ctx.pose({
        scaleMul: 1, squashY: 1 + hop * 0.1, squashXZ: 1 - hop * 0.05,
        yOffset: hop * 0.34, spinYaw: Math.sin(seg(t, 0.25, 0.85) * Math.PI) * 0.4,
      });
      driveOrbitStars(stars, t, 0.7, 1.3, 4.5);
      ring.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.4);
    },
  };
};

/** 彩虹橋 (rainbow-bridge) — rainbow trail arcs over the actor with a
 *  sliding sparkle comet. */
const fxRainbowBridge: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('celebrate', 1.3);
  const colors = ['#FF4D6D', '#FFB703', '#34D399', '#38BDF8', '#A78BFA'];
  const bands = colors.map((c, i) => {
    const geo = new THREE.TorusGeometry(1.05 - i * 0.1, 0.045, 8, 36, Math.PI);
    const m = new THREE.Mesh(kit.bucket.trackGeo(geo),
      kit.mat(c, { emissive: c, emissiveIntensity: 0.5, roughness: 0.4 }));
    m.position.set(0, 0.08, 0.4);
    m.rotation.y = 0.5;
    m.castShadow = false;
    kit.root.add(m);
    return m;
  });
  const comet = kit.star(kit.root, 0.2, '#FFF3B0');
  const bits = kit.confettiBits(kit.root, 10);
  const ring = kit.groundRing(kit.root, 0.62, '#F472B6');
  return {
    durationMs: 1300,
    update: (t) => {
      beats.at(t, 0.18, () => {
        ctx.sfx('boost');
        ctx.emit('sparkle', above(ctx, 1.4), '#F472B6');
      });
      bands.forEach((b, i) => {
        const p = seg(t, 0.06 + i * 0.05, 0.45 + i * 0.05);
        b.scale.setScalar(Math.max(0.01, easeOutBack(p) * (t > 0.86 ? (1 - t) / 0.14 : 1)));
      });
      const slide = seg(t, 0.2, 0.85);
      const ang = Math.PI * (1 - slide);
      comet.position.set(Math.cos(ang) * 0.95, 0.15 + Math.sin(ang) * 0.95, 0.2);
      comet.rotation.y = t * 10;
      comet.scale.setScalar(Math.max(0.01, Math.sin(slide * Math.PI) * 1.1));
      const hop = Math.sin(seg(t, 0.3, 0.9) * Math.PI);
      ctx.pose({
        scaleMul: 1, squashY: 1 + hop * 0.1, squashXZ: 1 - hop * 0.05,
        yOffset: hop * 0.36, spinYaw: Math.sin(seg(t, 0.3, 0.9) * Math.PI * 2) * 0.3,
      });
      driveConfetti(bits, seg(t, 0.45, 1), 1.9, 1.0);
      ring.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.45);
    },
  };
};

/** 傳送格 (fallback if called directly; in-game the carry rig below is the
 *  performance) — balloon cluster lifts the actor in a swirl of sparkles. */
const fxWarpFallback: EffectBuilder = (kit, ctx, beats) => {
  ctx.anim('teleport', 1.2);
  const balloons: THREE.Group[] = [];
  const colors = ['#00B8D9', '#FF4D7E', '#FFD21F'];
  colors.forEach((c, i) => {
    const g = new THREE.Group();
    const body = kit.sphere(g, 0.3, c, 0, 0, 0, { roughness: 0.3, emissive: c, emissiveIntensity: 0.25 });
    body.scale.y = 1.18;
    const knot = kit.cone(g, 0.07, 0.14, c, 0, -0.4, 0, 8);
    knot.rotation.x = Math.PI;
    kit.cyl(g, 0.012, 0.012, 0.7, '#F8FAFC', 0, -0.78, 0, 5);
    g.position.set((i - 1) * 0.42, 1.9, (i % 2) * 0.2 - 0.1);
    kit.root.add(g);
    balloons.push(g);
  });
  const ring = kit.groundRing(kit.root, 0.62, '#00B8D9');
  return {
    durationMs: 1200,
    update: (t) => {
      beats.at(t, 0.15, () => ctx.emit('teleport', above(ctx, 1.0)));
      const lift = Math.sin(seg(t, 0.1, 0.95) * Math.PI);
      balloons.forEach((b, i) => {
        b.position.y = 1.55 + lift * 0.75 + Math.sin(t * 9 + i * 2.1) * 0.05;
        b.rotation.z = Math.sin(t * 7 + i * 1.7) * 0.16;
        b.scale.setScalar(Math.max(0.01, popScale(t, 0.18, 0.85)));
      });
      ctx.pose({
        scaleMul: 1 - lift * 0.12, squashY: 1 + lift * 0.08, squashXZ: 1 - lift * 0.04,
        yOffset: lift * 0.85, spinYaw: easeOutCubic(seg(t, 0.1, 0.9)) * Math.PI * 2,
      });
      ring.scale.setScalar(0.8 + lift * 0.7);
    },
  };
};

const EFFECT_BUILDERS: Record<TileEffectKind, EffectBuilder> = {
  start: fxStart,
  normal: fxNormal,
  coin: fxCoin,
  minus: fxMinus,
  item: fxItem,
  'item-boost': fxItemBoost,
  shop: fxShop,
  'thief-shop': fxThiefShop,
  star: fxStar,
  'star-purchase': fxStar,
  warp: fxWarpFallback,
  'random-warp': fxWarpFallback,
  battle: fxBattle,
  lucky: fxLucky,
  event: fxEvent,
  'chain-bonus': fxChainBonus,
  'coin-swap': fxCoinSwap,
  'route-shift': fxRouteShift,
  'party-challenge': fxPartyChallenge,
  'cloud-boost': fxCloudBoost,
  'conveyor-forward': fxConveyor,
  'current-boost': fxCurrentBoost,
  'pearl-shell': fxPearlShell,
  'factory-risk': fxFactoryRisk,
  'gear-shift': fxGearShift,
  'cloud-gate': fxCloudGate,
  'rainbow-bridge': fxRainbowBridge,
};

export function createTileEffectRitual(
  kind: TileEffectKind,
  ctx: TileEffectContext,
  startedAtMs: number,
  onComplete?: () => void,
): ActiveVisualRitual {
  const kit = new Kit();
  kit.root.position.copy(ctx.anchor);
  kit.root.rotation.y = ctx.headingYaw;
  const beats = new Beats();
  const rig = EFFECT_BUILDERS[kind](kit, ctx, beats);
  return {
    root: kit.root,
    startedAtMs,
    durationMs: rig.durationMs,
    onComplete,
    update: rig.update,
    dispose: kit.bucket.dispose,
  };
}

/* ------------------------------------------------------------------ */
/* Warp carry — the actor is physically grabbed and flown to the       */
/* destination tile, then set down.                                    */
/*   warp        → crane claw descends, grabs, carries, releases       */
/*   random-warp → tornado scoops the actor up and spins them across   */
/*   sea-portal  → giant bubble encloses the actor and floats across   */
/* ------------------------------------------------------------------ */

export function createWarpCarryRitual(
  kind: WarpCarryKind,
  srcPos: THREE.Vector3,
  destPos: THREE.Vector3,
  ctx: TileEffectContext,
  startedAtMs: number,
  onMidpoint: () => void,
  onComplete: () => void,
): ActiveVisualRitual {
  const kit = new Kit();
  const beats = new Beats();
  const dist = srcPos.distanceTo(destPos);
  const durationMs = Math.round(THREE.MathUtils.clamp(1400 + dist * 45, 1500, 2000));
  const arcHeight = THREE.MathUtils.clamp(1.6 + dist * 0.22, 1.9, 3.4);

  ctx.anim('teleport', durationMs / 1000);

  // Shared ground rings at both ends.
  const ringColor = kind === 'tornado' ? '#06B6D4' : kind === 'bubble' ? '#38BDF8' : '#00B8D9';
  const srcRing = kit.groundRing(kit.root, 0.64, ringColor);
  srcRing.position.set(srcPos.x, srcPos.y + 0.05, srcPos.z);
  const destRing = kit.groundRing(kit.root, 0.64, '#FFD21F');
  destRing.position.set(destPos.x, destPos.y + 0.05, destPos.z);

  // Kind-specific carrier props.
  const clawRig = kind === 'claw' ? kit.claw(kit.root) : null;

  const tornadoRings: THREE.Mesh[] = [];
  const debris: THREE.Mesh[] = [];
  if (kind === 'tornado') {
    for (let i = 0; i < 6; i++) {
      const r = 0.32 + i * 0.17;
      const geo = new THREE.TorusGeometry(r, 0.07 + i * 0.012, 8, 26);
      geo.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(kit.bucket.trackGeo(geo),
        kit.basic(i % 2 ? '#A5F3FC' : '#E0F2FE', 0.55));
      m.castShadow = false;
      kit.root.add(m);
      tornadoRings.push(m);
    }
    for (let i = 0; i < 7; i++) {
      const d = kit.octa(kit.root, 0.07, ['#FFD21F', '#F472B6', '#7DD3FC'][i % 3], 0, -10, 0,
        { emissive: '#FFFFFF', emissiveIntensity: 0.25 });
      debris.push(d);
    }
  }

  let bubble: THREE.Mesh | null = null;
  let bubbleShine: THREE.Mesh | null = null;
  if (kind === 'bubble') {
    const geo = new THREE.SphereGeometry(0.78, 22, 16);
    bubble = new THREE.Mesh(kit.bucket.trackGeo(geo), kit.basic('#7DD3FC', 0.28));
    bubble.castShadow = false;
    kit.root.add(bubble);
    bubbleShine = kit.sphere(kit.root, 0.16, '#FFFFFF', 0, -10, 0,
      { roughness: 0.1, emissive: '#FFFFFF', emissiveIntensity: 0.7, opacity: 0.85 });
    bubbleShine.scale.set(1, 0.55, 0.4);
    bubbleShine.castShadow = false;
  }

  const actorPos = new THREE.Vector3();
  const ritual: ActiveVisualRitual = {
    root: kit.root,
    startedAtMs,
    durationMs,
    midFired: false,
    onMidpoint,
    onComplete,
    update: (t) => {
      // Phase windows: grab 0–0.2 · carry 0.2–0.8 · set down 0.8–1.
      const grab = seg(t, 0, 0.2);
      const carry = seg(t, 0.2, 0.8);
      const down = seg(t, 0.8, 1);
      const travel = easeOutCubic(carry) * 0.25 + carry * 0.75; // gentle ease, mostly linear flight
      const flightY = Math.sin(carry * Math.PI) * arcHeight;

      actorPos.lerpVectors(srcPos, destPos, t < 0.2 ? 0 : travel);
      if (t < 0.2) {
        // Startled little hop as the carrier arrives.
        actorPos.y = srcPos.y + Math.sin(grab * Math.PI) * 0.14;
      } else if (t < 0.8) {
        actorPos.y = THREE.MathUtils.lerp(srcPos.y, destPos.y, travel) + flightY + 0.55;
      } else {
        actorPos.y = destPos.y + (1 - easeOutBounce(down)) * 0.55;
      }

      beats.at(t, 0.16, () => {
        ctx.sfx(kind === 'claw' ? 'claw-grab' : kind === 'tornado' ? 'tornado-wind' : 'pearl');
        ctx.haptic('medium');
        ctx.emit('teleport', above(ctx, 0.9));
      });
      beats.at(t, 0.5, () => {
        if (!ritual.midFired) {
          ritual.midFired = true;
          ritual.onMidpoint?.();
        }
      });
      beats.at(t, 0.93, () => {
        ctx.sfx('tile-land');
        ctx.haptic('light');
        ctx.shake(0.22, 0.2);
        ctx.emit('teleport', new THREE.Vector3(destPos.x, destPos.y + 0.9, destPos.z));
      });

      const sway = Math.sin(t * Math.PI * 5) * 0.16 * Math.sin(carry * Math.PI);
      const landSquash = t > 0.9 ? Math.sin(seg(t, 0.9, 1) * Math.PI) : 0;
      ctx.pose({
        scaleMul: 1,
        squashY: (t > 0.2 && t < 0.8 ? 1.07 : 1) - landSquash * 0.24,
        squashXZ: 1 + landSquash * 0.18,
        yOffset: 0,
        spinYaw: kind === 'tornado'
          ? easeOutCubic(carry) * Math.PI * 6
          : sway,
        worldPos: actorPos,
      });

      srcRing.scale.setScalar(0.7 + Math.sin(Math.min(1, t * 2.2) * Math.PI) * 0.7);
      destRing.scale.setScalar(t < 0.72 ? 0.01 : 0.6 + seg(t, 0.72, 1) * 1.1);

      if (clawRig) {
        // Claw descends open, closes on the actor, carries, opens, retreats up.
        const descend = easeOutCubic(grab);
        const retreat = seg(t, 0.9, 1);
        const clawY = actorPos.y + 1.62 + (1 - descend) * 2.6 + retreat * 2.4;
        clawRig.group.position.set(actorPos.x, clawY, actorPos.z);
        clawRig.group.rotation.z = sway * 0.7;
        clawRig.group.rotation.x = Math.cos(t * Math.PI * 5) * 0.08 * Math.sin(carry * Math.PI);
        const close = seg(t, 0.13, 0.22) * (1 - seg(t, 0.86, 0.94));
        clawRig.fingers.forEach((f) => {
          f.rotation.z = 0.42 - close * 0.52;
        });
        const sc = t > 0.94 ? Math.max(0.01, (1 - t) / 0.06) : 1;
        clawRig.group.scale.setScalar(sc);
      }

      if (kind === 'tornado') {
        const grow = Math.min(1, grab * 1.6) * (1 - seg(t, 0.88, 1));
        tornadoRings.forEach((ring, i) => {
          ring.position.set(
            actorPos.x + Math.sin(t * 14 + i * 1.3) * 0.07,
            actorPos.y - 0.25 + i * 0.34,
            actorPos.z + Math.cos(t * 12 + i) * 0.07,
          );
          ring.rotation.y = t * (10 + i * 2.2) * (i % 2 ? -1 : 1);
          const s = Math.max(0.01, grow * (1 + Math.sin(t * 16 + i * 2) * 0.08));
          ring.scale.set(s, 1, s);
          ring.visible = grow > 0.02;
        });
        debris.forEach((d, i) => {
          const a = t * 13 + (i / debris.length) * Math.PI * 2;
          const r = 0.55 + (i % 3) * 0.22;
          d.position.set(
            actorPos.x + Math.cos(a) * r,
            actorPos.y + 0.15 + ((t * 1.7 + i * 0.19) % 1) * 1.7,
            actorPos.z + Math.sin(a) * r,
          );
          d.rotation.y = t * 12 + i;
          d.scale.setScalar(Math.max(0.01, grow));
          d.visible = grow > 0.02;
        });
      }

      if (bubble && bubbleShine) {
        const form = easeOutBack(seg(t, 0.05, 0.24));
        const pop = seg(t, 0.9, 0.97);
        const wobble = 1 + Math.sin(t * 17) * 0.045;
        const s = Math.max(0.01, form * wobble * (1 - pop));
        bubble.position.set(actorPos.x, actorPos.y + 0.62, actorPos.z);
        bubble.scale.set(s, s * (1 + Math.sin(t * 13) * 0.05), s);
        bubble.visible = pop < 1;
        bubbleShine.position.set(actorPos.x - 0.3 * s, actorPos.y + 1.05 * s, actorPos.z + 0.55 * s);
        bubbleShine.scale.set(s, 0.55 * s, 0.4 * s);
        bubbleShine.visible = bubble.visible;
      }
    },
    dispose: kit.bucket.dispose,
  };
  return ritual;
}
