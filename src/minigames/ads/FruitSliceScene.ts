import * as THREE from 'three';
import type { MinigameSceneFactory } from '../core/types';
import type { MinigameActor } from '../scenes/MinigameArenaBase';
import { box, cone, cyl, sphere, star, torus } from '../scenes/DecorKit';
import { audioManager, createAdGame, steerToward, type AdContext } from './shared';

/**
 * 切水果大亂鬥 — 廣告款切水果：水果從四周拋進場，跑到落點旁按鍵揮刀切。
 * 連切有連擊獎勵，金西瓜 +3，黑色炸彈切到 -2 暈眩。
 */

type FruitKind = 'apple' | 'orange' | 'melon' | 'gold' | 'bomb';

interface Fruit {
  kind: FruitKind;
  mesh: THREE.Group;
  vx: number;
  vz: number;
  vy: number;
  active: boolean;
  spin: number;
}

const FRUIT_STYLE: Record<FruitKind, { color: string; r: number; points: number }> = {
  apple: { color: '#FF2E54', r: 0.42, points: 1 },
  orange: { color: '#FF8A3D', r: 0.44, points: 1 },
  melon: { color: '#22C55E', r: 0.55, points: 2 },
  gold: { color: '#FFC21F', r: 0.46, points: 3 },
  bomb: { color: '#232A36', r: 0.46, points: -2 },
};

export const createFruitSliceScene: MinigameSceneFactory = (options) => {
  let fruits: Fruit[] = [];
  let spawnTimer = 0.4;
  const slashCd: Record<string, number> = {};
  const combo: Record<string, number> = {};
  const comboTimer: Record<string, number> = {};
  const slashRings = new Map<string, { mesh: THREE.Mesh; t: number }>();
  const aiTarget: Record<string, Fruit | null> = {};
  const aiRetarget: Record<string, number> = {};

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

  function spawnFruit(ctx: AdContext): void {
    const roll = ctx.rng();
    const kind: FruitKind = roll < 0.14 ? 'bomb' : roll < 0.24 ? 'gold' : roll < 0.44 ? 'melon' : roll < 0.72 ? 'apple' : 'orange';
    const mesh = buildFruit(ctx, kind);
    const fromLeft = ctx.rng() < 0.5;
    const sx = fromLeft ? -8.6 : 8.6;
    const sz = (ctx.rng() * 2 - 1) * 4.2;
    mesh.position.set(sx, 0.6, sz);
    ctx.arena.scene.add(mesh);
    const flight = 1.55 + ctx.rng() * 0.5;
    const tx = (ctx.rng() * 2 - 1) * 5.6;
    const tz = THREE.MathUtils.clamp(sz + (ctx.rng() * 2 - 1) * 2.4, -4.4, 4.4);
    fruits.push({
      kind,
      mesh,
      vx: (tx - sx) / flight,
      vz: (tz - sz) / flight,
      vy: 5.6 + ctx.rng() * 1.6,
      active: true,
      spin: (ctx.rng() - 0.5) * 7,
    });
  }

  function sliceFruit(ctx: AdContext, fruit: Fruit, actor: MinigameActor): void {
    fruit.active = false;
    fruit.mesh.visible = false;
    const pid = actor.participant.playerId;
    const pos = fruit.mesh.position.clone();
    if (fruit.kind === 'bomb') {
      combo[pid] = 0;
      ctx.addScore(actor, -2);
      ctx.stun(actor, 0.95);
      ctx.setStatus(`💣 ${actor.participant.name} 切到炸彈！-2`, 1.6);
      ctx.arena.spawnBurst(pos, '#3A4356', 20);
      ctx.arena.spawnBurst(pos, '#FF8A3D', 14);
      audioManager.play('hit');
      return;
    }
    combo[pid] = comboTimer[pid] > 0 ? combo[pid] + 1 : 1;
    comboTimer[pid] = 2.6;
    const points = FRUIT_STYLE[fruit.kind].points;
    ctx.addScore(actor, points);
    ctx.arena.spawnBurst(pos, FRUIT_STYLE[fruit.kind].color, 15);
    ctx.arena.spawnBurst(pos, '#FFFFFF', 6);
    if (actor.participant.controlType === 'human') {
      audioManager.play(fruit.kind === 'gold' ? 'star' : 'tap');
    }
    if (combo[pid] >= 3) {
      ctx.addScore(actor, 2);
      ctx.setStatus(`🔥 ${actor.participant.name} ${combo[pid]} 連切！連擊獎勵 +2`, 1.6);
      combo[pid] = 0;
      comboTimer[pid] = 0;
      ctx.arena.emitEffect('mg-score', pos.clone().add(new THREE.Vector3(0, 0.5, 0)), actor.participant.colorHex);
      audioManager.play('score');
    } else if (fruit.kind === 'gold') {
      ctx.setStatus(`✨ ${actor.participant.name} 切到金水果 +3！`, 1.4);
    }
  }

  return createAdGame(options, {
    duration: 38,
    skyTop: '#FF8A3D',
    skyBottom: '#FFF3C4',
    fogColor: '#FED7AA',
    floorColor: '#FFF7E6',
    floorStripe: '#FFE8C2',
    startTag: '🍉 水果拋進來了！跑到落點按鍵揮刀切，別切炸彈',
    objective: (ctx) => ctx.timeLeft <= 6
      ? '⏰ 最後水果！連切衝分'
      : '🍉 按鍵揮刀切水果 · 連切 3 次 +2 · 炸彈別切',
    setup: (ctx) => {
      const { arena } = ctx;
      // Market stalls at the back, fruit crates at the sides.
      for (const sx of [-5.4, 0, 5.4]) {
        arena.scene.add(box(arena, 3.4, 1.0, 1.1, '#B45309', sx, 0.5, -6.3, 0.7));
        const awning = box(arena, 3.8, 0.14, 1.7, sx === 0 ? '#FF2E54' : '#FF8A3D', sx, 2.15, -6.1, 0.55);
        awning.rotation.x = 0.32;
        arena.scene.add(awning);
        for (const px of [-1.6, 1.6]) {
          arena.scene.add(cyl(arena, 0.07, 0.07, 2.1, '#7A4A21', sx + px, 1.05, -5.7, 8, 0.6));
        }
        for (let i = 0; i < 5; i++) {
          arena.scene.add(sphere(arena, 0.3,
            ['#FF2E54', '#FF8A3D', '#22C55E', '#FFC21F', '#FF4D8D'][i],
            sx - 1.2 + i * 0.6, 1.25, -6.3, 0.4));
        }
      }
      ctx.participants.forEach((p) => {
        slashCd[p.playerId] = 0;
        combo[p.playerId] = 0;
        comboTimer[p.playerId] = 0;
        aiTarget[p.playerId] = null;
        aiRetarget[p.playerId] = Math.random() * 0.4;
      });
      for (const actor of ctx.actors) {
        const ring = new THREE.Mesh(
          arena.trackGeometry(new THREE.RingGeometry(1.15, 1.42, 28)),
          arena.trackMaterial(new THREE.MeshBasicMaterial({
            color: actor.participant.colorHex, transparent: true, opacity: 0,
            side: THREE.DoubleSide, depthWrite: false,
          })),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.12;
        ring.visible = false;
        arena.scene.add(ring);
        slashRings.set(actor.participant.playerId, { mesh: ring, t: 0 });
      }
    },
    steerAi: (ctx, actor, dt) => {
      const pid = actor.participant.playerId;
      const diff = actor.participant.aiDifficulty;
      const urgency = diff === 'hard' ? 1 : diff === 'normal' ? 0.9 : 0.76;
      aiRetarget[pid] -= dt;
      let target = aiTarget[pid];
      if (!target?.active || aiRetarget[pid] <= 0) {
        aiRetarget[pid] = diff === 'hard' ? 0.35 : 0.7;
        let best: Fruit | null = null;
        let bestScore = Infinity;
        for (const f of fruits) {
          if (!f.active || f.kind === 'bomb') continue;
          const landX = f.mesh.position.x + f.vx * 0.7;
          const landZ = f.mesh.position.z + f.vz * 0.7;
          const dist = Math.hypot(landX - actor.group.position.x, landZ - actor.group.position.z)
            - FRUIT_STYLE[f.kind].points * 0.8;
          if (dist < bestScore) { bestScore = dist; best = f; }
        }
        target = best;
        aiTarget[pid] = best;
      }
      if (!target) return steerToward(actor, 0, actor.group.position.z > 0 ? 2.6 : -2.6, 0.55);
      const lead = diff === 'hard' ? 0.55 : 0.35;
      const tx = target.mesh.position.x + target.vx * lead;
      const tz = target.mesh.position.z + target.vz * lead;
      const dist = Math.hypot(target.mesh.position.x - actor.group.position.x,
        target.mesh.position.z - actor.group.position.z);
      const slashRange = diff === 'hard' ? 1.65 : diff === 'normal' ? 1.4 : 1.15;
      const act = dist < slashRange && target.mesh.position.y < 2.7 && slashCd[pid] <= 0;
      return { ...steerToward(actor, tx, tz, urgency), act };
    },
    update: (ctx, dt) => {
      // Spawning ramps up.
      spawnTimer -= dt;
      const activeCount = fruits.filter((f) => f.active).length;
      if (spawnTimer <= 0 && activeCount < 11 && ctx.timeLeft > 1.2) {
        spawnFruit(ctx);
        if (ctx.timeLeft < 16 && ctx.rng() < 0.55) spawnFruit(ctx);
        spawnTimer = Math.max(0.5, 1.05 - (38 - ctx.timeLeft) * 0.014);
      }
      // Fruit physics.
      for (const f of fruits) {
        if (!f.active) continue;
        f.vy -= 8.6 * dt;
        f.mesh.position.x += f.vx * dt;
        f.mesh.position.z += f.vz * dt;
        f.mesh.position.y += f.vy * dt;
        f.mesh.rotation.z += f.spin * dt;
        f.mesh.rotation.x += f.spin * 0.6 * dt;
        if (f.mesh.position.y < 0.4 && f.vy < 0) {
          f.active = false;
          f.mesh.visible = false;
          if (f.kind !== 'bomb') {
            ctx.arena.spawnBurst(f.mesh.position.clone(), FRUIT_STYLE[f.kind].color, 7);
          } else {
            ctx.arena.spawnBurst(f.mesh.position.clone(), '#94A3B8', 8);
          }
        }
      }
      fruits = fruits.filter((f) => f.active);

      // Slash rings animation.
      for (const actor of ctx.actors) {
        const ring = slashRings.get(actor.participant.playerId)!;
        if (ring.t > 0) {
          ring.t -= dt;
          const k = 1 - Math.max(0, ring.t) / 0.28;
          ring.mesh.visible = true;
          ring.mesh.position.set(actor.group.position.x, 0.12 + k * 0.7, actor.group.position.z);
          ring.mesh.scale.setScalar(0.5 + k * 1.15);
          (ring.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k);
        } else {
          ring.mesh.visible = false;
        }
      }

      // Actions.
      for (const actor of ctx.actors) {
        const pid = actor.participant.playerId;
        if (slashCd[pid] > 0) slashCd[pid] -= dt;
        if (comboTimer[pid] > 0) {
          comboTimer[pid] -= dt;
          if (comboTimer[pid] <= 0) combo[pid] = 0;
        }
        ctx.setReady(actor, 1 - Math.max(0, slashCd[pid]) / 0.55);
        if (!ctx.pressed.has(pid)) continue;
        if (slashCd[pid] > 0) {
          if (actor.participant.controlType === 'human' && ctx.feedback.denied(actor)) {
            audioManager.play('back');
          }
          continue;
        }
        slashCd[pid] = 0.55;
        ctx.feedback.success(actor);
        slashRings.get(pid)!.t = 0.28;
        if (actor.participant.controlType === 'human') audioManager.play('switch');
        // Slice everything in reach (bombs included — watch out!).
        let sliced = 0;
        for (const f of [...fruits]) {
          if (!f.active) continue;
          const dist = Math.hypot(
            f.mesh.position.x - actor.group.position.x,
            f.mesh.position.z - actor.group.position.z,
          );
          if (dist < 1.75 && f.mesh.position.y < 2.9) {
            sliceFruit(ctx, f, actor);
            sliced += 1;
            if (actor.stunTimer > 0) break;
          }
        }
        if (sliced === 0 && actor.participant.controlType === 'human') {
          ctx.setStatus('揮空了！等水果飛到身邊再切', 0.8);
        }
      }
    },
  });
};
