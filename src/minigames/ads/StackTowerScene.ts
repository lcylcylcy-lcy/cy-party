import * as THREE from 'three';
import type { MinigameParticipant, MinigameSceneFactory } from '../core/types';
import type { MinigameActor } from '../scenes/MinigameArenaBase';
import { box, cone, cyl, sphere, star } from '../scenes/DecorKit';
import { audioManager, createAdGame, steerToward, type AdContext, CORNER_POS } from './shared';

/**
 * 疊高高大作戰 — 廣告款疊疊樂：每人一座塔，搖桿移動吊著的方塊，
 * 按鍵放下疊上去。對準中心 PERFECT +3，歪太多方塊掉下去沒分。
 * 方塊越疊越小，手要越來越穩。
 */

const BLOCK_COLORS = ['#FF2E54', '#FF8A3D', '#FFC21F', '#22C55E', '#00C2FF', '#A855F7', '#FF4D8D'];
const BLOCK_H = 0.42;

interface Tower {
  baseX: number;
  baseZ: number;
  topX: number;
  topZ: number;
  levels: number;
  group: THREE.Group;
  held: THREE.Mesh | null;
  heldSize: number;
  ghost: THREE.Mesh;
  guide: THREE.Mesh;
  falling: { mesh: THREE.Mesh; vy: number; spin: number; scored: boolean } | null;
  respawnTimer: number;
  wobble: number;
  aiErrorX: number;
  aiErrorZ: number;
  aiWait: number;
}

export const createStackTowerScene: MinigameSceneFactory = (options) => {
  const towers = new Map<string, Tower>();

  function baseFor(p: MinigameParticipant): [number, number] {
    const [cx, cz] = CORNER_POS[Math.min(Math.max(p.slotIndex, 0), 3)];
    return [cx * 0.82, cz * 0.82];
  }

  function blockSize(levels: number): number {
    return Math.max(0.78, 1.5 - levels * 0.055);
  }

  function spawnHeld(ctx: AdContext, actor: MinigameActor, tower: Tower): void {
    const size = blockSize(tower.levels);
    const color = BLOCK_COLORS[tower.levels % BLOCK_COLORS.length];
    const mesh = box(ctx.arena, size, BLOCK_H, size, color, 0, 0, 0, 0.4);
    // White stripe so rotation/alignment reads clearly.
    const stripe = box(ctx.arena, size * 0.55, BLOCK_H + 0.03, size * 0.55, '#FFFFFF', 0, 0, 0, 0.4);
    mesh.add(stripe);
    ctx.arena.scene.add(mesh);
    tower.held = mesh;
    tower.heldSize = size;
    tower.aiErrorX = (ctx.rng() - 0.5) * 2;
    tower.aiErrorZ = (ctx.rng() - 0.5) * 2;
    tower.aiWait = 0.25 + ctx.rng() * 0.4;
    void actor;
  }

  return createAdGame(options, {
    duration: 40,
    skyTop: '#00C2FF',
    skyBottom: '#E0F7FF',
    fogColor: '#BAE6FD',
    floorColor: '#E8F6FF',
    floorStripe: '#D6EEFF',
    startTag: '🧱 搖桿移動方塊，按鍵放下疊高高！對準中心 PERFECT +3',
    objective: (ctx) => {
      if (ctx.timeLeft <= 6) return '⏰ 最後幾塊！對準再放';
      if (ctx.humans.length === 1) {
        const t = towers.get(ctx.humans[0].playerId);
        return `🧱 你的塔 ${t?.levels ?? 0} 層 · PERFECT +3／歪掉沒分`;
      }
      return '🧱 疊得越高分越多 · PERFECT +3';
    },
    speed: 4.6,
    spawnFor: (p) => {
      const [bx, bz] = baseFor(p);
      return [bx, bz - Math.sign(bz) * 1.9];
    },
    boundsFor: (actor) => {
      const [bx, bz] = baseFor(actor.participant);
      return { minX: bx - 2.1, maxX: bx + 2.1, minZ: bz - 2.1, maxZ: bz + 2.1 };
    },
    setup: (ctx) => {
      const { arena } = ctx;
      // Centre trophy podium.
      arena.scene.add(cyl(arena, 1.15, 1.35, 0.5, '#FFD21F', 0, 0.25, 0, 20, 0.35));
      arena.scene.add(star(arena, 0, 1.7, 0, 1.15, '#FFC21F'));
      arena.scene.add(cone(arena, 0.5, 1.0, '#FF8A3D', 0, 0.95, 0, 14));
      for (const actor of ctx.actors) {
        const [bx, bz] = baseFor(actor.participant);
        const group = new THREE.Group();
        arena.scene.add(group);
        // Base platform in player colour + corner flag pole.
        arena.scene.add(box(arena, 2.3, 0.3, 2.3, actor.participant.colorHex, bx, 0.15, bz, 0.45));
        arena.scene.add(box(arena, 1.7, 0.16, 1.7, '#FFFFFF', bx, 0.38, bz, 0.5));
        arena.scene.add(cyl(arena, 0.05, 0.05, 2.6, '#94A3B8', bx + Math.sign(bx) * 1.35, 1.3, bz + Math.sign(bz) * 1.35, 8, 0.4));
        arena.scene.add(sphere(arena, 0.2, actor.participant.colorHex, bx + Math.sign(bx) * 1.35, 2.75, bz + Math.sign(bz) * 1.35, 0.35));
        // Ghost landing preview + guide line.
        const ghost = new THREE.Mesh(
          arena.trackGeometry(new THREE.BoxGeometry(1, BLOCK_H, 1)),
          arena.trackMaterial(new THREE.MeshBasicMaterial({
            color: actor.participant.colorHex, transparent: true, opacity: 0.3, depthWrite: false,
          })),
        );
        arena.scene.add(ghost);
        const guide = new THREE.Mesh(
          arena.trackGeometry(new THREE.CylinderGeometry(0.035, 0.035, 1, 6)),
          arena.trackMaterial(new THREE.MeshBasicMaterial({
            color: '#FFFFFF', transparent: true, opacity: 0.65, depthWrite: false,
          })),
        );
        arena.scene.add(guide);
        const tower: Tower = {
          baseX: bx, baseZ: bz, topX: bx, topZ: bz, levels: 0, group,
          held: null, heldSize: 1.5, ghost, guide, falling: null,
          respawnTimer: 0, wobble: 0, aiErrorX: 0, aiErrorZ: 0, aiWait: 0,
        };
        towers.set(actor.participant.playerId, tower);
        spawnHeld(ctx, actor, tower);
      }
    },
    steerAi: (ctx, actor, dt) => {
      const tower = towers.get(actor.participant.playerId)!;
      const diff = actor.participant.aiDifficulty;
      if (!tower.held) return { mx: 0, mz: 0 };
      tower.aiWait -= dt;
      const errScale = diff === 'hard' ? 0.16 : diff === 'normal' ? 0.34 : 0.58;
      const tx = tower.topX + tower.aiErrorX * errScale;
      const tz = tower.topZ + tower.aiErrorZ * errScale;
      const dist = Math.hypot(tx - actor.group.position.x, tz - actor.group.position.z);
      const act = dist < 0.22 && tower.aiWait <= 0;
      return { ...steerToward(actor, tx, tz, diff === 'hard' ? 1 : 0.85), act };
    },
    update: (ctx, dt, elapsed) => {
      for (const actor of ctx.actors) {
        const pid = actor.participant.playerId;
        const tower = towers.get(pid)!;
        const topY = 0.46 + tower.levels * BLOCK_H;
        const pos = actor.group.position;

        // Tower wobble after a sloppy landing.
        if (tower.wobble > 0) {
          tower.wobble -= dt;
          const k = Math.max(0, tower.wobble);
          tower.group.rotation.z = Math.sin(elapsed * 14) * 0.035 * k;
          tower.group.rotation.x = Math.cos(elapsed * 12) * 0.03 * k;
        } else {
          tower.group.rotation.set(0, 0, 0);
        }
        tower.group.position.set(tower.baseX, 0, tower.baseZ);

        // Held block hovers above the character, bobbing.
        if (tower.held) {
          const hoverY = Math.max(2.6, topY + 1.5) + Math.sin(elapsed * 2.6 + actor.participant.slotIndex) * 0.09;
          tower.held.position.set(pos.x, hoverY, pos.z);
          tower.held.rotation.y = Math.sin(elapsed * 1.4) * 0.05;
          tower.ghost.visible = true;
          tower.guide.visible = true;
          tower.ghost.scale.set(tower.heldSize, 1, tower.heldSize);
          tower.ghost.position.set(pos.x, topY + BLOCK_H / 2, pos.z);
          const guideLen = Math.max(0.1, hoverY - topY);
          tower.guide.scale.y = guideLen;
          tower.guide.position.set(pos.x, topY + guideLen / 2, pos.z);
          // Ghost turns green when aligned for PERFECT.
          const offset = Math.hypot(pos.x - tower.topX, pos.z - tower.topZ);
          (tower.ghost.material as THREE.MeshBasicMaterial).color.set(
            offset < 0.26 ? '#22C55E' : offset < 0.75 ? '#FFC21F' : '#FF2E54',
          );
          ctx.setReady(actor, 1);
        } else {
          tower.ghost.visible = false;
          tower.guide.visible = false;
          ctx.setReady(actor, 0.35);
        }

        // Drop!
        if (ctx.pressed.has(pid)) {
          if (tower.held) {
            ctx.feedback.success(actor);
            if (actor.participant.controlType === 'human') audioManager.play('tap');
            tower.falling = { mesh: tower.held, vy: 0, spin: (ctx.rng() - 0.5) * 2, scored: false };
            tower.held = null;
          } else if (actor.participant.controlType === 'human' && ctx.feedback.denied(actor)) {
            audioManager.play('back');
          }
        }

        // Falling block resolution.
        if (tower.falling) {
          const f = tower.falling;
          f.vy -= 14 * dt;
          f.mesh.position.y += f.vy * dt;
          const landY = topY + BLOCK_H / 2;
          if (!f.scored && f.mesh.position.y <= landY) {
            f.scored = true;
            const offset = Math.hypot(f.mesh.position.x - tower.topX, f.mesh.position.z - tower.topZ);
            const landPos = new THREE.Vector3(f.mesh.position.x, landY + 0.4, f.mesh.position.z);
            if (offset < 0.26) {
              ctx.addScore(actor, 3);
              f.mesh.position.set(tower.topX, landY, tower.topZ);
              f.mesh.rotation.y = 0;
              tower.group.attach(f.mesh);
              tower.levels += 1;
              ctx.setStatus(`🎯 ${actor.participant.name} PERFECT +3！塔 ${tower.levels} 層`, 1.5);
              ctx.arena.spawnBurst(landPos, '#FFD21F', 18);
              ctx.arena.emitEffect('mg-score', landPos, actor.participant.colorHex);
              audioManager.play('score');
              tower.falling = null;
              tower.respawnTimer = 0.4;
            } else if (offset < 1.05) {
              const points = offset < 0.65 ? 2 : 1;
              ctx.addScore(actor, points);
              f.mesh.position.y = landY;
              tower.group.attach(f.mesh);
              const world = f.mesh.getWorldPosition(new THREE.Vector3());
              tower.topX = world.x;
              tower.topZ = world.z;
              tower.levels += 1;
              tower.wobble = offset > 0.65 ? 0.9 : 0.45;
              if (actor.participant.controlType === 'human') {
                ctx.setStatus(points === 2 ? '👍 疊上去了 +2' : '😅 好險疊住 +1，塔在晃！', 1.2);
                audioManager.play('item');
              }
              ctx.arena.spawnBurst(landPos, '#FFFFFF', 10);
              tower.falling = null;
              tower.respawnTimer = 0.4;
            } else {
              // Missed the tower: keeps falling to the floor.
              f.spin = (f.mesh.position.x > tower.topX ? 1 : -1) * 3.2;
              if (actor.participant.controlType === 'human') {
                ctx.setStatus('💨 歪太多，方塊掉下去了！', 1.3);
                audioManager.play('hit');
              }
              ctx.arena.spawnBurst(landPos, '#94A3B8', 8);
            }
          } else if (f.scored) {
            f.mesh.rotation.z += f.spin * dt;
            f.mesh.position.x += Math.sign(f.mesh.position.x - tower.topX || 1) * dt * 1.6;
            if (f.mesh.position.y <= BLOCK_H / 2 + 0.03) {
              f.mesh.position.y = BLOCK_H / 2 + 0.03;
              ctx.arena.spawnBurst(f.mesh.position.clone(), '#CBD5E1', 8);
              tower.falling = null;
              tower.respawnTimer = 0.35;
            }
          }
        }

        if (!tower.held && !tower.falling) {
          tower.respawnTimer -= dt;
          if (tower.respawnTimer <= 0 && ctx.timeLeft > 0.5) spawnHeld(ctx, actor, tower);
        }
      }
    },
  });
};
