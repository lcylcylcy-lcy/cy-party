import * as THREE from 'three';
import type { MinigameSceneFactory } from '../core/types';
import type { MinigameActor } from '../scenes/MinigameArenaBase';
import { box, cone, cyl, sphere, star, torus } from '../scenes/DecorKit';
import { audioManager, createAdGame, steerToward, type AdContext } from './shared';

/**
 * 拉針救寶 — 抖音廣告款「拔栓救人」：中央寶箱櫃有 6 根拉針，
 * 跑到針頭旁按鍵拔針：金幣針噴金幣撿、寶石針噴寶石、炸彈針爆炸暈眩扣分。
 * 全部拔完寶箱櫃補滿再來一輪。規則一秒懂，手速搶金幣。
 */

type PinKind = 'coin' | 'gem' | 'bomb';

interface Pin {
  kind: PinKind;
  group: THREE.Group;
  handleX: number;
  handleZ: number;
  dirX: number;
  pulled: boolean;
  pullAnim: number;
}

interface Drop {
  mesh: THREE.Group;
  kind: 'coin' | 'gem';
  vx: number;
  vz: number;
  vy: number;
  active: boolean;
  spin: number;
}

const PIN_SLOTS: { x: number; z: number; dirX: number; y: number }[] = [
  { x: -1.55, z: -1.5, dirX: -1, y: 2.35 },
  { x: -1.55, z: 0, dirX: -1, y: 1.75 },
  { x: -1.55, z: 1.5, dirX: -1, y: 1.15 },
  { x: 1.55, z: -1.5, dirX: 1, y: 1.15 },
  { x: 1.55, z: 0, dirX: 1, y: 1.75 },
  { x: 1.55, z: 1.5, dirX: 1, y: 2.35 },
];

export const createPinPullScene: MinigameSceneFactory = (options) => {
  let pins: Pin[] = [];
  let drops: Drop[] = [];
  let refillTimer = 0;
  let round = 1;
  const dashCd: Record<string, number> = {};
  const aiThink: Record<string, number> = {};

  function buildTank(ctx: AdContext): void {
    const { arena } = ctx;
    // Glass treasure cabinet in the centre.
    arena.scene.add(box(arena, 3.6, 0.35, 4.6, '#7C3AED', 0, 0.18, 0, 0.45));
    arena.scene.add(box(arena, 3.6, 0.35, 4.6, '#7C3AED', 0, 3.05, 0, 0.45));
    for (const [px, pz] of [[-1.65, -2.15], [1.65, -2.15], [-1.65, 2.15], [1.65, 2.15]] as const) {
      arena.scene.add(cyl(arena, 0.14, 0.14, 2.9, '#5B21B6', px, 1.6, pz, 10, 0.4));
      arena.scene.add(sphere(arena, 0.22, '#FFD21F', px, 3.35, pz, 0.3));
    }
    const glass = new THREE.Mesh(
      arena.trackGeometry(new THREE.BoxGeometry(3.3, 2.6, 4.3)),
      arena.trackMaterial(new THREE.MeshBasicMaterial({
        color: '#BDEBFF', transparent: true, opacity: 0.16, depthWrite: false,
      })),
    );
    glass.position.y = 1.62;
    arena.scene.add(glass);
    // Gold pile + gems inside, visible through the glass.
    const pile = cone(arena, 1.35, 1.15, '#FFC21F', 0, 0.85, 0, 18);
    arena.scene.add(pile);
    for (let i = 0; i < 10; i++) {
      const a = ctx.rng() * Math.PI * 2;
      const r = ctx.rng() * 1.25;
      arena.scene.add(sphere(arena, 0.17, '#FFD21F', Math.cos(a) * r, 0.5 + ctx.rng() * 0.9, Math.sin(a) * r * 1.5, 0.3));
    }
    for (const [gx, gz, gc] of [[-0.8, -1.2, '#FF4D8D'], [0.7, 0.9, '#00C2FF'], [0.2, -0.4, '#4AD968']] as const) {
      const gem = cone(arena, 0.3, 0.62, gc, gx, 1.7, gz, 6);
      gem.rotation.x = Math.PI;
      arena.scene.add(gem);
    }
    arena.scene.add(star(arena, 0, 3.85, 0, 0.85, '#FFD21F'));
    // Red carpet lanes to the pin handles.
    for (const side of [-1, 1]) {
      const lane = box(arena, 2.6, 0.04, 4.4, '#FF2E54', side * 3.1, 0.05, 0, 0.7);
      lane.castShadow = false;
      arena.scene.add(lane);
    }
  }

  function resetPins(ctx: AdContext): void {
    const { arena } = ctx;
    for (const pin of pins) arena.scene.remove(pin.group);
    const kinds: PinKind[] = ['coin', 'coin', 'coin', 'gem', 'bomb', 'bomb'];
    for (let i = kinds.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.rng() * (i + 1));
      [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
    }
    pins = PIN_SLOTS.map((slot, i) => {
      const g = new THREE.Group();
      const bar = cyl(arena, 0.11, 0.11, 1.7, '#C0C8D8', 0, 0, 0, 10, 0.3);
      bar.rotation.z = Math.PI / 2;
      g.add(bar);
      const ring = torus(arena, 0.34, 0.1, '#FF2E54', slot.dirX * 1.0, 0, 0);
      ring.rotation.y = Math.PI / 2;
      g.add(ring);
      g.add(sphere(arena, 0.16, '#FFD21F', slot.dirX * 0.82, 0, 0, 0.3));
      g.position.set(slot.x + slot.dirX * 0.55, slot.y, slot.z);
      arena.scene.add(g);
      return {
        kind: kinds[i],
        group: g,
        handleX: slot.x + slot.dirX * 1.55,
        handleZ: slot.z,
        dirX: slot.dirX,
        pulled: false,
        pullAnim: 0,
      };
    });
  }

  function spawnDrops(ctx: AdContext, pin: Pin, puller: MinigameActor): void {
    const { arena } = ctx;
    const count = pin.kind === 'gem' ? 3 : 9;
    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      if (pin.kind === 'gem') {
        const gem = cone(arena, 0.26, 0.55, '#FF4D8D', 0, 0, 0, 6);
        gem.rotation.x = Math.PI;
        g.add(gem);
        g.add(star(arena, 0, 0.42, 0, 0.4, '#FFE066'));
      } else {
        const coin = cyl(arena, 0.3, 0.3, 0.09, '#FFC21F', 0, 0, 0, 16, 0.25);
        coin.rotation.x = Math.PI / 2.4;
        g.add(coin);
        g.add(star(arena, 0, 0, 0.08, 0.32, '#FFF3C4'));
      }
      g.position.set(pin.dirX * 1.8, 1.6, pin.handleZ);
      arena.scene.add(g);
      const spread = (ctx.rng() - 0.5) * 2.6;
      drops.push({
        mesh: g,
        kind: pin.kind === 'gem' ? 'gem' : 'coin',
        vx: pin.dirX * (2.6 + ctx.rng() * 2.4),
        vz: spread,
        vy: 3.4 + ctx.rng() * 1.8,
        active: true,
        spin: ctx.rng() * 6,
      });
    }
    void puller;
  }

  function pullPin(ctx: AdContext, pin: Pin, actor: MinigameActor): void {
    pin.pulled = true;
    pin.pullAnim = 0.45;
    const pos = new THREE.Vector3(pin.handleX, 1.5, pin.handleZ);
    if (pin.kind === 'bomb') {
      ctx.addScore(actor, -2);
      ctx.stun(actor, 1.15);
      ctx.setStatus(`💣 ${actor.participant.name} 拔到炸彈針！-2 暈眩`, 1.8);
      ctx.arena.spawnBurst(pos, '#3A4356', 22);
      ctx.arena.spawnBurst(pos, '#FF8A3D', 18);
      ctx.arena.emitEffect('sparkle', pos, '#FF8A3D');
      audioManager.play('hit');
      for (const other of ctx.actors) {
        if (other !== actor && other.group.position.distanceTo(actor.group.position) < 1.7) {
          ctx.stun(other, 0.6);
        }
      }
    } else {
      spawnDrops(ctx, pin, actor);
      ctx.setStatus(
        pin.kind === 'gem'
          ? `💎 ${actor.participant.name} 拔出寶石！快搶 +3`
          : `🪙 ${actor.participant.name} 拔針噴金幣！快撿`,
        1.6,
      );
      ctx.arena.spawnBurst(pos, pin.kind === 'gem' ? '#FF4D8D' : '#FFC21F', 16);
      audioManager.play(pin.kind === 'gem' ? 'star' : 'score');
    }
    if (pins.every((p) => p.pulled)) {
      refillTimer = 2.2;
      ctx.setStatus('🎁 寶箱櫃補滿中，下一輪拉針！', 2.0);
    }
  }

  return createAdGame(options, {
    duration: 40,
    skyTop: '#7C3AED',
    skyBottom: '#FFE9F3',
    fogColor: '#D8B4FE',
    floorColor: '#F5E6FF',
    floorStripe: '#E9D5FF',
    startTag: '📌 跑到紅色針頭旁按鍵拔針！金幣針賺、炸彈針慘',
    objective: (ctx) => {
      const left = pins.filter((p) => !p.pulled).length;
      return ctx.timeLeft <= 6
        ? '⏰ 最後機會！拔針搶金幣'
        : `📌 還剩 ${left} 根針 · 拔針噴寶快撿（第 ${round} 輪）`;
    },
    setup: (ctx) => {
      buildTank(ctx);
      resetPins(ctx);
      ctx.participants.forEach((p) => { dashCd[p.playerId] = 0; aiThink[p.playerId] = Math.random() * 0.5; });
    },
    steerAi: (ctx, actor, dt) => {
      const pid = actor.participant.playerId;
      const diff = actor.participant.aiDifficulty;
      const urgency = diff === 'hard' ? 1 : diff === 'normal' ? 0.9 : 0.76;
      aiThink[pid] -= dt;
      // Coins on the floor first.
      let bestDrop: Drop | null = null;
      let bestD = Infinity;
      for (const d of drops) {
        if (!d.active) continue;
        const dist = Math.hypot(d.mesh.position.x - actor.group.position.x, d.mesh.position.z - actor.group.position.z);
        const weighted = dist - (d.kind === 'gem' ? 2.2 : 0);
        if (weighted < bestD) { bestD = weighted; bestDrop = d; }
      }
      if (bestDrop && bestD < 6.5) {
        return steerToward(actor, bestDrop.mesh.position.x, bestDrop.mesh.position.z, urgency);
      }
      const open = pins.filter((p) => !p.pulled);
      if (open.length === 0) return steerToward(actor, 0, actor.group.position.z > 0 ? 3.4 : -3.4, 0.6);
      open.sort((a, b) =>
        Math.hypot(a.handleX - actor.group.position.x, a.handleZ - actor.group.position.z) -
        Math.hypot(b.handleX - actor.group.position.x, b.handleZ - actor.group.position.z));
      const target = open[0];
      const dist = Math.hypot(target.handleX - actor.group.position.x, target.handleZ - actor.group.position.z);
      if (dist < 1.45) {
        // Easy AI hesitates before pulling.
        if (diff === 'easy' && aiThink[pid] > 0) return { mx: 0, mz: 0 };
        aiThink[pid] = diff === 'easy' ? 0.9 : 0.3;
        return { mx: 0, mz: 0, act: true };
      }
      return steerToward(actor, target.handleX, target.handleZ, urgency);
    },
    update: (ctx, dt, elapsed) => {
      // Pin pull animation + refill.
      for (const pin of pins) {
        if (pin.pullAnim > 0) {
          pin.pullAnim -= dt;
          pin.group.position.x += pin.dirX * dt * 4.2;
          pin.group.rotation.z += dt * 3;
          if (pin.pullAnim <= 0) pin.group.visible = false;
        } else if (!pin.pulled) {
          pin.group.position.y += Math.sin(elapsed * 3 + pin.handleZ) * dt * 0.05;
        }
      }
      if (refillTimer > 0) {
        refillTimer -= dt;
        if (refillTimer <= 0 && ctx.timeLeft > 3) {
          round += 1;
          resetPins(ctx);
          ctx.arena.spawnBurst(new THREE.Vector3(0, 2.2, 0), '#FFD21F', 24);
          audioManager.play('item');
        }
      }

      // Drops physics + pickup.
      for (const d of drops) {
        if (!d.active) continue;
        d.vy -= 9.5 * dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.z += d.vz * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.rotation.y += dt * (4 + d.spin);
        if (d.mesh.position.y < 0.42) {
          d.mesh.position.y = 0.42;
          d.vy = Math.abs(d.vy) * 0.35;
          d.vx *= 0.72;
          d.vz *= 0.72;
        }
        d.mesh.position.x = THREE.MathUtils.clamp(d.mesh.position.x, -7.4, 7.4);
        d.mesh.position.z = THREE.MathUtils.clamp(d.mesh.position.z, -5.0, 5.0);
        for (const actor of ctx.actors) {
          if (actor.stunTimer > 0.12) continue;
          const dist = Math.hypot(
            d.mesh.position.x - actor.group.position.x,
            d.mesh.position.z - actor.group.position.z,
          );
          if (dist < 0.85 && d.mesh.position.y < 1.5) {
            d.active = false;
            d.mesh.visible = false;
            ctx.addScore(actor, d.kind === 'gem' ? 3 : 1);
            ctx.arena.spawnBurst(d.mesh.position.clone(), d.kind === 'gem' ? '#FF4D8D' : '#FFC21F', 8);
            if (actor.participant.controlType === 'human') {
              audioManager.play(d.kind === 'gem' ? 'star' : 'item');
            }
            break;
          }
        }
      }
      drops = drops.filter((d) => d.active || d.mesh.visible);

      // Actions: pull nearest pin in reach, else dash.
      for (const actor of ctx.actors) {
        const pid = actor.participant.playerId;
        if (dashCd[pid] > 0) dashCd[pid] -= dt;
        ctx.setReady(actor, 1 - Math.max(0, dashCd[pid]) / 0.9);
        if (!ctx.pressed.has(pid)) continue;
        let nearest: Pin | null = null;
        let nearestD = Infinity;
        for (const pin of pins) {
          if (pin.pulled) continue;
          const dist = Math.hypot(pin.handleX - actor.group.position.x, pin.handleZ - actor.group.position.z);
          if (dist < nearestD) { nearestD = dist; nearest = pin; }
        }
        if (nearest && nearestD < 1.6) {
          ctx.feedback.success(actor);
          actor.headingYaw = Math.atan2(-nearest.dirX, 0);
          pullPin(ctx, nearest, actor);
        } else if (dashCd[pid] <= 0) {
          dashCd[pid] = 0.9;
          actor.boostTimer = Math.max(actor.boostTimer, 0.4);
          ctx.feedback.success(actor);
          if (actor.participant.controlType === 'human') audioManager.play('boost');
        } else if (actor.participant.controlType === 'human' && ctx.feedback.denied(actor)) {
          audioManager.play('back');
          ctx.setStatus('靠近紅色針頭再按鍵拔針！', 0.9);
        }
      }
    },
  });
};
