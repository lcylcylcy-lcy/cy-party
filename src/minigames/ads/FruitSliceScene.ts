import * as THREE from 'three';
import type { MinigameSceneFactory } from '../core/types';
import type { MinigameActor } from '../scenes/MinigameArenaBase';
import { box, cone, cyl, mat, sphere, star, torus } from '../scenes/DecorKit';
import {
  audioManager, createAdGame, createProgressStrip, makeLabelSprite, ownViewLayout,
  type AdContext,
} from './shared';

/**
 * 切水果 — 還原 Fruit Ninja 原版：只看自己的切水果畫面大畫面
 * （其他人只在右側小列顯示切了幾顆），水果從下方拋上來，
 * 手指快速滑動就是揮刀，刀光劃過水果就切成兩半噴汁。
 * 連切有連擊獎勵，黑色炸彈切到扣分暈眩。
 */

type FruitKind = 'apple' | 'orange' | 'melon' | 'gold' | 'bomb';

const FRUIT_STYLE: Record<FruitKind, { color: string; flesh: string; r: number; points: number }> = {
  apple: { color: '#FF2E54', flesh: '#FFF1D6', r: 0.42, points: 1 },
  orange: { color: '#FF8A3D', flesh: '#FFD9A8', r: 0.44, points: 1 },
  melon: { color: '#22C55E', flesh: '#FF4D6D', r: 0.56, points: 2 },
  gold: { color: '#FFC21F', flesh: '#FFF3C4', r: 0.46, points: 3 },
  bomb: { color: '#232A36', flesh: '#3A4356', r: 0.46, points: -2 },
};

interface Fruit {
  kind: FruitKind;
  mesh: THREE.Group;
  vx: number;
  vy: number;
  active: boolean;
  spin: number;
}

interface Half {
  mesh: THREE.Group;
  vx: number;
  vy: number;
  spin: number;
  spinX: number;
  life: number;
}

interface Lane {
  actor: MinigameActor;
  x: number;
  width: number;
  fruits: Fruit[];
  halves: Half[];
  spawnTimer: number;
  blade: THREE.Group;
  bladePos: THREE.Vector2;
  bladePrev: THREE.Vector2;
  trail: THREE.Mesh[];
  trailPts: THREE.Vector2[];
  combo: number;
  comboTimer: number;
  slicedCount: number;
  viewIndex: number;
  swipeSlices: number;
  swipeTimer: number;
  aiTarget: Fruit | null;
  aiRetarget: number;
  slashCd: number;
}

const LANE_TOP = 6.15;
const LANE_BOTTOM = 0.55;

export const createFruitSliceScene: MinigameSceneFactory = (options) => {
  const lanes = new Map<string, Lane>();
  // 只看自己：自己的畫面大畫面，其他人進右側進度小列。
  const { visibleIds, visibleSet, laneX, width: laneWidth } =
    ownViewLayout(options, [7.4, 5.4, 4.4, 3.6]);
  const strip = createProgressStrip(options.container, options.participants, visibleSet, (p) => {
    const lane = lanes.get(p.playerId);
    return `🍉 ${lane?.slicedCount ?? 0}顆`;
  });

  function buildFruit(ctx: AdContext, kind: FruitKind): THREE.Group {
    const { arena } = ctx;
    const style = FRUIT_STYLE[kind];
    const g = new THREE.Group();
    const body = sphere(arena, style.r, style.color, 0, 0, 0, 0.35);
    if (kind === 'melon') body.scale.set(1.25, 0.92, 0.92);
    g.add(body);
    if (kind === 'melon') {
      for (const off of [-0.3, 0, 0.3]) {
        const stripe = torus(arena, style.r * 0.94, 0.045, '#15803D', off, 0, 0);
        stripe.rotation.y = Math.PI / 2;
        g.add(stripe);
      }
    } else if (kind === 'bomb') {
      g.add(cyl(arena, 0.12, 0.16, 0.24, '#5B6472', 0, style.r + 0.08, 0, 10, 0.4));
      g.add(star(arena, 0, style.r + 0.38, 0, 0.42, '#FF8A3D'));
      const skull = sphere(arena, 0.16, '#FFFFFF', 0, 0.05, style.r * 0.82, 0.4);
      skull.scale.set(1, 1.15, 0.5);
      g.add(skull);
    } else {
      g.add(cyl(arena, 0.045, 0.06, 0.3, '#7A4A21', 0, style.r + 0.1, 0, 8, 0.6));
      const leaf = cone(arena, 0.16, 0.34, '#2FA85C', 0.16, style.r + 0.2, 0, 6);
      leaf.rotation.z = -0.9;
      g.add(leaf);
      if (kind === 'gold') g.add(star(arena, 0, 0.55, 0, 0.45, '#FFE066'));
    }
    return g;
  }

  function spawnFruit(ctx: AdContext, lane: Lane): void {
    const roll = ctx.rng();
    const kind: FruitKind = roll < 0.13 ? 'bomb'
      : roll < 0.23 ? 'gold'
        : roll < 0.45 ? 'melon'
          : roll < 0.72 ? 'apple' : 'orange';
    const mesh = buildFruit(ctx, kind);
    const sx = lane.x + (ctx.rng() * 2 - 1) * (lane.width / 2 - 0.55);
    mesh.position.set(sx, LANE_BOTTOM - 0.4, 0.15);
    ctx.arena.scene.add(mesh);
    lane.fruits.push({
      kind,
      mesh,
      vx: (lane.x - sx) * (0.25 + ctx.rng() * 0.35),
      vy: 7.6 + ctx.rng() * 1.9,
      active: true,
      spin: (ctx.rng() - 0.5) * 6,
    });
  }

  function spawnHalves(ctx: AdContext, lane: Lane, fruit: Fruit, bladeDir: THREE.Vector2): void {
    const { arena } = ctx;
    const style = FRUIT_STYLE[fruit.kind];
    const perp = new THREE.Vector2(-bladeDir.y, bladeDir.x);
    for (const side of [-1, 1]) {
      const g = new THREE.Group();
      // True hemisphere: dome along local +Y, flat cut face at y=0.
      const shell = new THREE.Mesh(
        arena.trackGeometry(new THREE.SphereGeometry(style.r, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2)),
        mat(arena, style.color, 0.35),
      );
      shell.castShadow = true;
      g.add(shell);
      // Cut face: flesh disc closing the hemisphere, with rind ring,
      // inner flesh and seeds so it reads as a real fruit cross-section.
      const flesh = new THREE.Mesh(
        arena.trackGeometry(new THREE.CircleGeometry(style.r * 0.98, 28)),
        mat(arena, style.flesh, 0.55),
      );
      flesh.rotation.x = Math.PI / 2; // normal -Y (out of the cut face)
      g.add(flesh);
      const inner = new THREE.Mesh(
        arena.trackGeometry(new THREE.CircleGeometry(style.r * 0.68, 24)),
        mat(arena, fruit.kind === 'melon' ? '#FF7A93' : style.color, 0.55),
      );
      inner.rotation.x = Math.PI / 2;
      inner.position.y = -0.012;
      g.add(inner);
      const rind = torus(arena, style.r * 0.97, 0.035, style.color, 0, 0, 0);
      rind.rotation.x = Math.PI / 2;
      g.add(rind);
      const seedColor = fruit.kind === 'melon' ? '#1F2937' : '#8A5A2B';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.4;
        const seed = sphere(arena, 0.045, seedColor,
          Math.cos(a) * style.r * 0.45, -0.03, Math.sin(a) * style.r * 0.45, 0.5);
        seed.scale.set(0.7, 0.45, 1.15);
        g.add(seed);
      }
      if (fruit.kind === 'melon') g.scale.set(1.22, 0.95, 0.95);
      g.position.copy(fruit.mesh.position);
      // Dome points away from the blade line; cut face toward the other half.
      const outward = perp.clone().multiplyScalar(side);
      g.rotation.z = Math.atan2(outward.y, outward.x) - Math.PI / 2;
      g.rotation.x = side * 0.55; // flesh partly visible right away
      arena.scene.add(g);
      lane.halves.push({
        mesh: g,
        vx: fruit.vx + perp.x * side * 2.3,
        vy: Math.max(fruit.vy, 0) * 0.45 + 1.3,
        spin: side * (2.6 + ctx.rng() * 2),
        spinX: side * (5.5 + ctx.rng() * 3),
        life: 1.25,
      });
    }
  }

  function sliceFruit(
    ctx: AdContext, lane: Lane, fruit: Fruit, bladeDir: THREE.Vector2,
  ): void {
    fruit.active = false;
    fruit.mesh.visible = false;
    const actor = lane.actor;
    const pos = fruit.mesh.position.clone();
    if (fruit.kind === 'bomb') {
      lane.combo = 0;
      lane.swipeSlices = 0;
      ctx.addScore(actor, -2);
      ctx.stun(actor, 0.95);
      if (actor.participant.controlType === 'human') {
        ctx.setStatus(`💣 ${actor.participant.name} 切到炸彈！-2`, 1.6);
      }
      ctx.arena.spawnBurst(pos, '#3A4356', 22);
      ctx.arena.spawnBurst(pos, '#FF8A3D', 16);
      audioManager.play('hit');
      return;
    }
    spawnHalves(ctx, lane, fruit, bladeDir);
    lane.combo = lane.comboTimer > 0 ? lane.combo + 1 : 1;
    lane.comboTimer = 2.6;
    lane.slicedCount += 1;
    lane.swipeSlices += 1;
    lane.swipeTimer = 0.4;
    const points = FRUIT_STYLE[fruit.kind].points;
    ctx.addScore(actor, points);
    // Juice splash in the fruit's flesh colour.
    ctx.arena.spawnBurst(pos, FRUIT_STYLE[fruit.kind].flesh, 14);
    ctx.arena.spawnBurst(pos, FRUIT_STYLE[fruit.kind].color, 8);
    if (actor.participant.controlType === 'human') {
      audioManager.play(fruit.kind === 'gold' ? 'star' : 'tap');
    }
    if (lane.combo >= 3) {
      ctx.addScore(actor, 2);
      if (actor.participant.controlType === 'human') {
        ctx.setStatus(`🔥 ${actor.participant.name} ${lane.combo} 連切！連擊獎勵 +2`, 1.6);
      }
      lane.combo = 0;
      lane.comboTimer = 0;
      ctx.arena.emitEffect('mg-score', pos.clone().add(new THREE.Vector3(0, 0.5, 0)), actor.participant.colorHex);
      audioManager.play('score');
    } else if (fruit.kind === 'gold' && actor.participant.controlType === 'human') {
      ctx.setStatus(`✨ ${actor.participant.name} 切到金水果 +3！`, 1.4);
    }
  }

  function buildBlade(ctx: AdContext, lane: Lane): void {
    const { arena } = ctx;
    const blade = new THREE.Group();
    const edge = box(arena, 1.05, 0.13, 0.05, '#E8F2FF', 0.62, 0, 0, 0.2);
    edge.material = mat(arena, '#E8F2FF', 0.2, { emissive: '#BFE3FF', emissiveIntensity: 0.55 });
    blade.add(edge);
    const tip = cone(arena, 0.09, 0.34, '#E8F2FF', 1.28, 0, 0, 8);
    tip.rotation.z = -Math.PI / 2;
    blade.add(tip);
    const grip = cyl(arena, 0.07, 0.07, 0.42, '#7A4A21', -0.12, 0, 0, 8, 0.6);
    grip.rotation.z = Math.PI / 2;
    blade.add(grip);
    const guard = cyl(arena, 0.14, 0.14, 0.06, '#FFC21F', 0.08, 0, 0, 12, 0.35);
    guard.rotation.z = Math.PI / 2;
    blade.add(guard);
    blade.position.set(lane.x, 3, 0.85);
    arena.scene.add(blade);
    lane.blade = blade;
    // Fading blade trail segments.
    for (let i = 0; i < 9; i++) {
      const seg = new THREE.Mesh(
        arena.trackGeometry(new THREE.PlaneGeometry(1, 0.16)),
        arena.trackMaterial(new THREE.MeshBasicMaterial({
          color: '#FFFFFF', transparent: true, opacity: 0,
          side: THREE.DoubleSide, depthWrite: false,
        })),
      );
      seg.position.z = 0.8;
      seg.visible = false;
      arena.scene.add(seg);
      lane.trail.push(seg);
    }
  }

  return createAdGame(options, {
    duration: 38,
    skyTop: '#FF8A3D',
    skyBottom: '#FFF3C4',
    fogColor: '#FED7AA',
    floorColor: '#FFF7E6',
    floorStripe: '#FFE8C2',
    camera: { y: 3.35, z: 7.0, lookY: 3.35 },
    stationaryActors: true,
    hideCornerPads: true,
    startTag: '🍉 水果從下面拋上來！手指滑動揮刀切，別切炸彈',
    objective: (ctx) => ctx.timeLeft <= 6
      ? '⏰ 最後水果！連切衝分'
      : '🍉 只看自己的畫面 · 手指滑動揮刀 · 連切 3 次 +2',
    spawnFor: (p) => [(laneX.get(p.playerId) ?? 0) - laneWidth / 2 + 0.55, 0],
    onDispose: () => strip.dispose(),
    // Own slicing screen fills the view (split per visible human), centered.
    splitCameras: (ctx) => {
      const count = visibleIds.length;
      const canvas = ctx.arena.renderer.domElement;
      const laneAspect = (Math.max(1, canvas.clientWidth) / count)
        / Math.max(1, canvas.clientHeight);
      const fov = 50;
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(fov / 2));
      const dist = Math.max(3.25 / tanHalf, (laneWidth / 2 + 0.35) / (tanHalf * laneAspect));
      return visibleIds.map((id, i) => ({
        left: i / count,
        width: 1 / count,
        position: new THREE.Vector3(laneX.get(id) ?? 0, 3.35, dist),
        lookAt: new THREE.Vector3(laneX.get(id) ?? 0, 3.35, 0),
        fov,
      }));
    },
    setup: (ctx) => {
      const { arena } = ctx;
      for (const actor of ctx.actors) {
        const x = laneX.get(actor.participant.playerId) ?? 0;
        const w = laneWidth;
        const color = actor.participant.colorHex;
        // Own slicing screen: light back panel + player-colour frame.
        const back = new THREE.Mesh(
          arena.trackGeometry(new THREE.BoxGeometry(w, LANE_TOP - LANE_BOTTOM, 0.08)),
          arena.trackMaterial(new THREE.MeshBasicMaterial({
            color: '#FFF7E6', transparent: true, opacity: 0.4, depthWrite: false,
          })),
        );
        back.position.set(x, (LANE_TOP + LANE_BOTTOM) / 2, -0.55);
        arena.scene.add(back);
        arena.scene.add(box(arena, w + 0.5, 0.5, 1.7, color, x, 0.3, 0, 0.45));
        for (const px of [x - w / 2, x + w / 2]) {
          arena.scene.add(box(arena, 0.13, LANE_TOP - LANE_BOTTOM, 0.13, color, px, (LANE_TOP + LANE_BOTTOM) / 2, 0.55, 0.4));
        }
        arena.scene.add(box(arena, w + 0.25, 0.16, 1.25, color, x, LANE_TOP + 0.05, 0, 0.4));
        const label = makeLabelSprite(arena, actor.participant.name, color, '#FFFFFF', 1.7);
        label.position.set(x, 0.3, 1.05);
        arena.scene.add(label);

        const lane: Lane = {
          actor, x, width: w,
          fruits: [], halves: [],
          spawnTimer: 0.3 + ctx.rng() * 0.5,
          blade: new THREE.Group(),
          bladePos: new THREE.Vector2(x, 3),
          bladePrev: new THREE.Vector2(x, 3),
          trail: [], trailPts: [],
          combo: 0, comboTimer: 0, slicedCount: 0,
          viewIndex: visibleIds.indexOf(actor.participant.playerId),
          swipeSlices: 0, swipeTimer: 0,
          aiTarget: null, aiRetarget: 0, slashCd: 0,
        };
        lanes.set(actor.participant.playerId, lane);
        buildBlade(ctx, lane);
        actor.group.visible = visibleSet.has(actor.participant.playerId);
        actor.group.position.set(x - w / 2 + 0.55, LANE_BOTTOM + 0.05, 0.35);
        actor.headingYaw = 0;
      }
    },
    steerAi: () => ({ mx: 0, mz: 0 }),
    update: (ctx, dt) => {
      strip.refresh();
      for (const actor of ctx.actors) {
        const pid = actor.participant.playerId;
        const lane = lanes.get(pid)!;
        const isHuman = actor.participant.controlType === 'human';
        actor.group.position.set(lane.x - lane.width / 2 + 0.55, LANE_BOTTOM + 0.05, 0.35);
        actor.headingYaw = 0;
        if (lane.comboTimer > 0) lane.comboTimer -= dt;
        if (lane.slashCd > 0) lane.slashCd -= dt;
        if (lane.swipeTimer > 0) {
          lane.swipeTimer -= dt;
          if (lane.swipeTimer <= 0) lane.swipeSlices = 0;
        }
        ctx.setReady(actor, 1 - Math.max(0, lane.slashCd) / 0.5);

        // Spawn: fruit tossed up from the bottom of the lane, like the original.
        lane.spawnTimer -= dt;
        const activeCount = lane.fruits.filter((f) => f.active).length;
        if (lane.spawnTimer <= 0 && activeCount < 6 && ctx.timeLeft > 1) {
          spawnFruit(ctx, lane);
          if (ctx.timeLeft < 16 && ctx.rng() < 0.5) spawnFruit(ctx, lane);
          lane.spawnTimer = Math.max(0.55, 1.0 - (38 - ctx.timeLeft) * 0.012) * (0.75 + ctx.rng() * 0.5);
        }

        // Fruit physics.
        for (const f of lane.fruits) {
          if (!f.active) continue;
          f.vy -= 8.8 * dt;
          f.mesh.position.x += f.vx * dt;
          f.mesh.position.y += f.vy * dt;
          f.mesh.rotation.z += f.spin * dt;
          if (f.mesh.position.y < LANE_BOTTOM - 0.7 && f.vy < 0) {
            f.active = false;
            f.mesh.visible = false;
            if (f.kind !== 'bomb') lane.combo = 0;
          }
        }
        lane.fruits = lane.fruits.filter((f) => f.active);

        // Halves fly apart and fall.
        for (const h of lane.halves) {
          h.life -= dt;
          h.vy -= 9.5 * dt;
          h.mesh.position.x += h.vx * dt;
          h.mesh.position.y += h.vy * dt;
          h.mesh.rotation.z += h.spin * dt;
          h.mesh.rotation.x += h.spinX * dt; // tumble so the cut face shows
          if (h.life <= 0 || h.mesh.position.y < LANE_BOTTOM - 0.8) h.mesh.visible = false;
        }
        lane.halves = lane.halves.filter((h) => h.mesh.visible);

        // ----- Blade control: the stick IS the swipe. -----
        lane.bladePrev.copy(lane.bladePos);
        if (actor.stunTimer <= 0) {
          if (isHuman) {
            // Direct touch: stick carries the finger NDC (moveX=10 = no touch).
            // Map it through this lane's split-screen column onto the blade
            // plane (straight-on camera, so the mapping is exact).
            const stick = ctx.sticks.get(pid) ?? { mx: 10, mz: 10 };
            if (Math.abs(stick.mx) <= 1.01 && Math.abs(stick.mz) <= 1.01
              && lane.viewIndex >= 0) {
              const count = Math.max(1, visibleIds.length);
              const cw = Math.max(1, options.container.clientWidth);
              const ch = Math.max(1, options.container.clientHeight);
              const laneAspect = (cw / count) / ch;
              const tanHalf = Math.tan(THREE.MathUtils.degToRad(25));
              const dist = Math.max(
                3.25 / tanHalf, (laneWidth / 2 + 0.35) / (tanHalf * laneAspect),
              );
              const localX = ((stick.mx + 1) / 2) * count - lane.viewIndex;
              const ndcX = localX * 2 - 1;
              const halfH = tanHalf * (dist - 0.85); // blade plane z=0.85
              lane.bladePos.set(
                lane.x + ndcX * halfH * laneAspect,
                3.35 + stick.mz * halfH,
              );
            }
          } else {
            // AI blade hunts fruit, sweeping through it; avoids bombs.
            const diff = actor.participant.aiDifficulty;
            lane.aiRetarget -= dt;
            if (!lane.aiTarget?.active || lane.aiRetarget <= 0) {
              lane.aiRetarget = 0.4;
              let best: Fruit | null = null;
              let bestD = Infinity;
              for (const f of lane.fruits) {
                if (!f.active || f.kind === 'bomb') continue;
                const d = Math.hypot(
                  f.mesh.position.x - lane.bladePos.x,
                  f.mesh.position.y - lane.bladePos.y,
                ) - FRUIT_STYLE[f.kind].points;
                if (d < bestD) { bestD = d; best = f; }
              }
              lane.aiTarget = best;
            }
            const speed = diff === 'hard' ? 12.5 : diff === 'normal' ? 10 : 7.5;
            const t = lane.aiTarget;
            const tx = t ? t.mesh.position.x + t.vx * 0.12 : lane.x;
            const ty = t ? t.mesh.position.y + t.vy * 0.12 : 3;
            const dx = tx - lane.bladePos.x;
            const dy = ty - lane.bladePos.y;
            const d = Math.hypot(dx, dy) || 1;
            const step = Math.min(d, speed * dt);
            lane.bladePos.x += (dx / d) * step;
            lane.bladePos.y += (dy / d) * step;
          }
        }
        lane.bladePos.x = THREE.MathUtils.clamp(
          lane.bladePos.x, lane.x - lane.width / 2 + 0.2, lane.x + lane.width / 2 - 0.2,
        );
        lane.bladePos.y = THREE.MathUtils.clamp(lane.bladePos.y, LANE_BOTTOM + 0.4, LANE_TOP - 0.2);

        const bladeDelta = lane.bladePos.clone().sub(lane.bladePrev);
        const bladeSpeed = dt > 0 ? bladeDelta.length() / dt : 0;
        const bladeDir = bladeDelta.lengthSq() > 0.0001
          ? bladeDelta.clone().normalize()
          : new THREE.Vector2(1, 0);

        // Blade mesh follows, angled along the swipe.
        lane.blade.position.set(lane.bladePos.x, lane.bladePos.y, 0.85);
        if (bladeSpeed > 1.2) {
          lane.blade.rotation.z = Math.atan2(bladeDir.y, bladeDir.x);
        }
        lane.blade.visible = actor.stunTimer <= 0;

        // Trail ribbon behind the blade.
        lane.trailPts.unshift(lane.bladePos.clone());
        if (lane.trailPts.length > lane.trail.length + 1) lane.trailPts.pop();
        lane.trail.forEach((seg, i) => {
          const a = lane.trailPts[i];
          const b = lane.trailPts[i + 1];
          if (!a || !b || a.distanceTo(b) < 0.03) {
            seg.visible = false;
            return;
          }
          seg.visible = actor.stunTimer <= 0;
          seg.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, 0.8);
          seg.scale.set(a.distanceTo(b), 1 - i / (lane.trail.length + 2), 1);
          seg.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
          (seg.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - i / lane.trail.length);
        });

        // Slice check: blade segment passes through fruit at swipe speed.
        const swipeCut = bladeSpeed > 2.4 && actor.stunTimer <= 0;
        const buttonCut = ctx.pressed.has(pid) && lane.slashCd <= 0 && actor.stunTimer <= 0;
        if (buttonCut) {
          lane.slashCd = 0.5;
          ctx.feedback.success(actor);
          if (isHuman) audioManager.play('switch');
        }
        if (swipeCut || buttonCut) {
          const reach = buttonCut && !swipeCut ? 1.25 : 0.45;
          for (const f of [...lane.fruits]) {
            if (!f.active) continue;
            const fp = new THREE.Vector2(f.mesh.position.x, f.mesh.position.y);
            // Distance from fruit centre to the blade segment.
            const ab = bladeDelta;
            const t = ab.lengthSq() > 0
              ? THREE.MathUtils.clamp(
                fp.clone().sub(lane.bladePrev).dot(ab) / ab.lengthSq(), 0, 1,
              )
              : 0;
            const closest = lane.bladePrev.clone().add(ab.clone().multiplyScalar(t));
            const dist = fp.distanceTo(closest);
            if (dist < FRUIT_STYLE[f.kind].r + reach) {
              sliceFruit(ctx, lane, f, bladeDir);
              if (actor.stunTimer > 0) break;
            }
          }
        }
      }
    },
  });
};
