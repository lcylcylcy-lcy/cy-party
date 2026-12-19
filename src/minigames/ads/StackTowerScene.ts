import * as THREE from 'three';
import type { MinigameSceneFactory } from '../core/types';
import type { MinigameActor } from '../scenes/MinigameArenaBase';
import { box, sphere } from '../scenes/DecorKit';
import {
  audioManager, createAdGame, makeLabelSprite, stationLayout, type AdContext,
} from './shared';

/**
 * 疊高高大作戰 — 還原廣告原版吊車疊疊樂：每位玩家一座塔，
 * 方塊被吊車吊著左右擺動，抓準時機按鍵放下；沒對準的部分會被切掉掉下去，
 * 塔越疊越窄、擺得越快。PERFECT 對準 +3。
 * 只看自己：單機只顯示自己那座塔大畫面，AI 只在右側小列顯示層數進度；
 * 多人同屏真人各看自己一區（分割鏡頭跟著自己的塔往上運鏡，吊車也跟著升），
 * 連線只看自己。疊再高都不會穿模或跑出畫面。
 */

const BLOCK_COLORS = ['#FF2E54', '#FF8A3D', '#FFC21F', '#22C55E', '#00C2FF', '#A855F7', '#FF4D8D'];
const BLOCK_H = 0.42;
const BASE_Y = 0.55;
const CRANE_Y = 5.55;
const START_W = 1.95;
const MAX_LEVELS = 24;

interface Tower {
  actor: MinigameActor;
  x: number;
  width: number;
  topX: number;
  topY: number;
  blockW: number;
  levels: number;
  group: THREE.Group;
  crane: THREE.Group;
  craneY: number;
  camY: number;
  lift: THREE.Mesh;
  trolley: THREE.Group;
  cable: THREE.Mesh;
  held: THREE.Mesh | null;
  heldX: number;
  swingPhase: number;
  falling: { mesh: THREE.Mesh; vy: number; scored: boolean } | null;
  trims: { mesh: THREE.Mesh; vy: number; vx: number; spin: number }[];
  respawnTimer: number;
  aiTargetOffset: number;
  levelLabel: THREE.Sprite | null;
}

export const createStackTowerScene: MinigameSceneFactory = (options) => {
  const towers = new Map<string, Tower>();
  // 只看自己：連線看本機玩家；單機同屏看所有真人（各一區）；全 AI 試玩看全部。
  const humanIds = options.participants.filter((p) => p.controlType === 'human').map((p) => p.playerId);
  const visibleIds = options.localPlayerId
    ? [options.localPlayerId]
    : humanIds.length > 0 ? humanIds : options.participants.map((p) => p.playerId);
  const visibleSet = new Set(visibleIds);
  const layout = stationLayout(visibleIds.length);
  const towerX = new Map<string, number>();
  visibleIds.forEach((id, i) => towerX.set(id, layout.xs[i] ?? 0));
  // Non-visible towers still simulate (AI scoring) far off-screen.
  let hiddenIdx = 0;
  for (const p of options.participants) {
    if (!towerX.has(p.playerId)) towerX.set(p.playerId, 80 + hiddenIdx++ * 10);
  }
  // Right-side progress strip for everyone not on screen: name + levels only.
  let progressStrip: HTMLDivElement | null = null;
  let progressText = '';
  function refreshProgressStrip(): void {
    const others = options.participants.filter((p) => !visibleSet.has(p.playerId));
    if (others.length === 0) return;
    if (!progressStrip) {
      const container = options.container;
      if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
      progressStrip = document.createElement('div');
      progressStrip.style.cssText = [
        'position:absolute', 'right:10px', 'top:64px', 'z-index:5',
        'display:flex', 'flex-direction:column', 'gap:4px',
        'pointer-events:none', 'font-family:system-ui,sans-serif',
      ].join(';');
      container.appendChild(progressStrip);
    }
    const text = others.map((p) => `${p.name} ${towers.get(p.playerId)?.levels ?? 0}`).join('|');
    if (text === progressText) return;
    progressText = text;
    progressStrip.innerHTML = others.map((p) => {
      const lv = towers.get(p.playerId)?.levels ?? 0;
      return `<div style="display:flex;align-items:center;gap:5px;background:rgba(15,23,42,.55);` +
        `backdrop-filter:blur(6px);border-radius:999px;padding:3px 9px 3px 5px;` +
        `color:#fff;font-size:11px;font-weight:700;line-height:1">` +
        `<span style="width:8px;height:8px;border-radius:50%;background:${p.colorHex}"></span>` +
        `${p.name} · ${lv}層</div>`;
    }).join('');
  }

  function makeBlock(ctx: AdContext, w: number, color: string): THREE.Mesh {
    const mesh = box(ctx.arena, w, BLOCK_H, 0.95, color, 0, 0, 0, 0.4);
    const stripe = box(ctx.arena, w * 0.55, BLOCK_H + 0.03, 0.55, '#FFFFFF', 0, 0, 0, 0.4);
    mesh.add(stripe);
    return mesh;
  }

  function spawnHeld(ctx: AdContext, tower: Tower): void {
    const color = BLOCK_COLORS[tower.levels % BLOCK_COLORS.length];
    const mesh = makeBlock(ctx, tower.blockW, color);
    ctx.arena.scene.add(mesh);
    tower.held = mesh;
    const diff = tower.actor.participant.aiDifficulty;
    const err = diff === 'hard' ? 0.1 : diff === 'normal' ? 0.3 : 0.55;
    tower.aiTargetOffset = (ctx.rng() * 2 - 1) * err;
  }

  function updateLevelLabel(ctx: AdContext, tower: Tower): void {
    if (!visibleSet.has(tower.actor.participant.playerId)) return;
    if (tower.levelLabel) ctx.arena.scene.remove(tower.levelLabel);
    tower.levelLabel = makeLabelSprite(
      ctx.arena, `${tower.actor.participant.name} · ${tower.levels}層`,
      tower.actor.participant.colorHex, '#FFFFFF', 1.85,
    );
    tower.levelLabel.position.set(tower.x, 0.3, 1.05);
    ctx.arena.scene.add(tower.levelLabel);
  }

  return createAdGame(options, {
    duration: 30,
    skyTop: '#00C2FF',
    skyBottom: '#E0F7FF',
    fogColor: '#BAE6FD',
    floorColor: '#E8F6FF',
    floorStripe: '#D6EEFF',
    camera: { y: 5.4, z: 11.6, lookY: 3.15 },
    stationaryActors: true,
    hideCornerPads: true,
    startTag: '🧱 方塊吊著左右飛，抓準時機按按鈕落下！歪掉切掉',
    objective: (ctx) => {
      if (ctx.timeLeft <= 5) return '⏰ 最後幾塊！對準再放';
      if (visibleIds.length === 1) {
        const t = towers.get(visibleIds[0]);
        return `🧱 你的塔 ${t?.levels ?? 0} 層 · PERFECT +3／歪掉切掉`;
      }
      return '🧱 疊得越高分越多 · PERFECT +3';
    },
    spawnFor: (p) => [(towerX.get(p.playerId) ?? 0) - layout.width / 2 + 0.5, 0],
    setup: (ctx) => {
      const { arena } = ctx;
      for (const actor of ctx.actors) {
        const x = towerX.get(actor.participant.playerId) ?? 0;
        const w = layout.width;
        const color = actor.participant.colorHex;
        // Tall back panel + posts: the camera climbs with the tower, so the
        // lane backdrop extends far above the starting view.
        const TALL = 34;
        const back = new THREE.Mesh(
          arena.trackGeometry(new THREE.BoxGeometry(w-0.35, TALL, 0.08)),
          arena.trackMaterial(new THREE.MeshBasicMaterial({
            color: '#E8F6FF', transparent: true, opacity: 0.4, depthWrite: false,
          })),
        );
        back.position.set(x, BASE_Y + TALL / 2, -0.55);
        arena.scene.add(back);
        arena.scene.add(box(arena, w + 0.5, 0.5, 1.7, color, x, 0.3, 0, 0.45));
        for (const px of [x - w / 2 + 0.22, x + w / 2 - 0.22]) {
          arena.scene.add(box(arena, 0.13, TALL, 0.13, color, px, BASE_Y + TALL / 2, 0.55, 0.4));
        }
        // Height ruler ticks every 5 levels so the climb is visible.
        for (let lvl = 5; lvl <= MAX_LEVELS; lvl += 5) {
          const tickY = BASE_Y + BLOCK_H * (lvl + 1);
          const tick = box(arena, 0.55, 0.07, 0.07, '#F59E0B', x - w / 2 + 0.3, tickY, 0.55, 0.4);
          tick.castShadow = false;
          arena.scene.add(tick);
        }
        // Crane beam + trolley in a group that rises with the tower.
        const crane = new THREE.Group();
        crane.position.set(0, CRANE_Y, 0);
        crane.add(box(arena, w - 0.25, 0.2, 0.5, '#F59E0B', x, 0, 0, 0.4));
        for (let i = 0; i < 5; i++) {
          crane.add(box(arena, 0.1, 0.3, 0.54, '#B45309', x - w / 2 + i * (w / 4), 0, 0, 0.4));
        }
        const trolley = new THREE.Group();
        trolley.add(box(arena, 0.55, 0.34, 0.6, '#334155', 0, -0.22, 0, 0.4));
        trolley.add(sphere(arena, 0.13, '#FF2E54', 0, -0.48, 0.2, 0.35));
        trolley.position.set(x, 0, 0);
        crane.add(trolley);
        arena.scene.add(crane);
        // Little lift platform the hero rides up beside the tower.
        const lift = box(arena, 0.95, 0.16, 0.95, color, x - w / 2 + 0.5, BASE_Y - 0.02, 0.4, 0.4);
        arena.scene.add(lift);
        const cable = new THREE.Mesh(
          arena.trackGeometry(new THREE.CylinderGeometry(0.035, 0.035, 1, 6)),
          arena.trackMaterial(new THREE.MeshBasicMaterial({ color: '#334155' })),
        );
        arena.scene.add(cable);

        const group = new THREE.Group();
        arena.scene.add(group);
        // Foundation block the tower grows from.
        const foundation = makeBlock(ctx, START_W, color);
        foundation.position.set(x, BASE_Y + BLOCK_H / 2, 0);
        group.add(foundation);

        const tower: Tower = {
          actor, x, width: w,
          topX: x, topY: BASE_Y + BLOCK_H,
          blockW: START_W, levels: 0,
          group, crane, craneY: CRANE_Y, camY: 3.4, lift, trolley, cable,
          held: null, heldX: x,
          swingPhase: ctx.rng() * Math.PI * 2,
          falling: null, trims: [],
          respawnTimer: 0, aiTargetOffset: 0, levelLabel: null,
        };
        towers.set(actor.participant.playerId, tower);
        spawnHeld(ctx, tower);
        updateLevelLabel(ctx, tower);
        actor.group.visible = visibleSet.has(actor.participant.playerId);
        actor.group.scale.setScalar(0.72);
        actor.group.position.set(x - w / 2 + 0.5, BASE_Y + 0.05, 0.4);
        actor.headingYaw = 0;
      }
      refreshProgressStrip();
    },
    onDispose: () => { progressStrip?.remove(); progressStrip = null; },
    splitCameras: (ctx) => {
      const count = visibleIds.length;
      const canvas = ctx.arena.renderer.domElement;
      const cw = Math.max(1, canvas.clientWidth);
      const ch = Math.max(1, canvas.clientHeight);
      const laneAspect = (cw / count) / ch;
      const fov = 50;
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(fov / 2));
      return visibleIds.map((id, i) => {
        const tower = towers.get(id)!;
        // Distance so the lane width fits, with a minimum visible height
        // that keeps crane + held block + tower top in frame.
        const distForWidth = (layout.width / 2 + 0.95) / (tanHalf * laneAspect);
        const distForHeight = 4.35 / tanHalf;
        const dist = Math.max(distForWidth, distForHeight);
        return {
          left: i / count,
          width: 1 / count,
          position: new THREE.Vector3(tower.x, tower.camY + 0.55, dist),
          lookAt: new THREE.Vector3(tower.x, tower.camY, 0),
          fov,
        };
      });
    },
    steerAi: (ctx, actor) => {
      const tower = towers.get(actor.participant.playerId)!;
      if (!tower.held || tower.falling) return { mx: 0, mz: 0 };
      const target = tower.topX + tower.aiTargetOffset;
      const movingToward = Math.cos(tower.swingPhase) * (target - tower.heldX) >= 0;
      const act = Math.abs(tower.heldX - target) < 0.09 && movingToward;
      return { mx: 0, mz: 0, act };
    },
    update: (ctx, dt, elapsed) => {
      refreshProgressStrip();
      for (const actor of ctx.actors) {
        const pid = actor.participant.playerId;
        const tower = towers.get(pid)!;
        const isHuman = actor.participant.controlType === 'human';
        actor.headingYaw = 0;

        // This lane's camera climbs with its own tower (split-screen), and
        // the crane + hero lift rise with it. Nothing sinks or clips.
        const viewTopY = tower.topY;
        const targetCamY = Math.max(3.65, viewTopY + 1.15);
        tower.camY += (targetCamY - tower.camY) * Math.min(1, dt * 3.2);
        const targetCraneY = Math.max(CRANE_Y, viewTopY + 2.55);
        tower.craneY += (targetCraneY - tower.craneY) * Math.min(1, dt * 3.2);
        tower.crane.position.y = tower.craneY;
        const liftY = Math.max(BASE_Y, viewTopY - 1.35);
        tower.lift.position.y = liftY - 0.08;
        actor.group.position.set(tower.x - tower.width / 2 + 0.5, liftY + 0.02, 0.4);
        if (tower.levelLabel) {
          tower.levelLabel.position.set(tower.x, tower.camY - 3.05, 1.05);
        }

        // Swinging held block on the crane cable.
        if (tower.held) {
          const speed = Math.min(3.5, 2.0 + tower.levels * 0.1);
          tower.swingPhase += dt * speed;
          const amp = Math.min(0.85, Math.max(0.42, tower.width / 2 - 1.08));
          tower.heldX = tower.x + Math.sin(tower.swingPhase) * amp;
          const heldY = viewTopY + 1.55 + Math.cos(tower.swingPhase * 2) * 0.05;
          tower.held.position.set(tower.heldX, heldY, 0);
          tower.held.rotation.z = Math.cos(tower.swingPhase) * 0.06;
          tower.trolley.position.x = tower.heldX;
          const cableLen = Math.max(0.2, tower.craneY - 0.4 - (heldY + BLOCK_H / 2));
          tower.cable.visible = true;
          tower.cable.scale.y = cableLen;
          tower.cable.position.set(tower.heldX, heldY + BLOCK_H / 2 + cableLen / 2, 0);
          ctx.setReady(actor, 1);
        } else {
          tower.cable.visible = false;
          ctx.setReady(actor, 0.35);
        }

        // Drop!
        if (ctx.pressed.has(pid)) {
          if (tower.held && !tower.falling) {
            ctx.feedback.success(actor);
            if (isHuman) audioManager.play('tap');
            tower.falling = { mesh: tower.held, vy: 0, scored: false };
            tower.held = null;
          } else if (isHuman && ctx.feedback.denied(actor)) {
            audioManager.play('back');
          }
        }

        // Falling block resolution with overhang trim (original Stack rules).
        if (tower.falling) {
          const f = tower.falling;
          f.vy -= 17 * dt;
          f.mesh.position.y += f.vy * dt;
          const landY = viewTopY + BLOCK_H / 2;
          if (!f.scored && f.mesh.position.y <= landY) {
            f.scored = true;
            const dx = f.mesh.position.x - tower.topX;
            const overlap = tower.blockW - Math.abs(dx);
            const landPos = new THREE.Vector3(f.mesh.position.x, landY + 0.45, 0.3);
            if (overlap <= 0.14) {
              // Missed entirely: block keeps falling past the tower.
              if (isHuman) {
                ctx.setStatus('💨 完全沒疊上，方塊掉下去了！', 1.3);
                audioManager.play('hit');
              }
              ctx.arena.spawnBurst(landPos, '#94A3B8', 8);
            } else if (Math.abs(dx) < 0.13) {
              // PERFECT: snap aligned, width kept (tiny regrow), +3.
              ctx.addScore(actor, 3);
              f.mesh.position.set(tower.topX, tower.topY + BLOCK_H / 2, 0);
              f.mesh.rotation.z = 0;
              tower.group.attach(f.mesh);
              tower.levels += 1;
              tower.topY += BLOCK_H;
              tower.blockW = Math.min(START_W, tower.blockW + 0.04);
              if (visibleSet.has(pid)) ctx.setStatus(`🎯 ${actor.participant.name} PERFECT +3！塔 ${tower.levels} 層`, 1.5);
              ctx.arena.spawnBurst(landPos, '#FFD21F', 18);
              ctx.arena.emitEffect('mg-score', landPos, actor.participant.colorHex);
              audioManager.play('score');
              tower.falling = null;
              tower.respawnTimer = 0.22;
              updateLevelLabel(ctx, tower);
              if (tower.levels >= MAX_LEVELS) {
                ctx.addScore(actor, 5);
                ctx.setStatus(`🏆 ${actor.participant.name} 疊滿 ${MAX_LEVELS} 層封頂 +5！`, 2);
              }
            } else {
              // Overhang is cut off and falls; the rest stays, tower narrows.
              const points = overlap > tower.blockW * 0.62 ? 2 : 1;
              ctx.addScore(actor, points);
              const left = Math.max(f.mesh.position.x - tower.blockW / 2, tower.topX - tower.blockW / 2);
              const right = Math.min(f.mesh.position.x + tower.blockW / 2, tower.topX + tower.blockW / 2);
              const newCenter = (left + right) / 2;
              const trimW = Math.abs(dx);
              const trimCenter = dx > 0 ? right + trimW / 2 : left - trimW / 2;
              const color = BLOCK_COLORS[(tower.levels) % BLOCK_COLORS.length];
              const trim = makeBlock(ctx, trimW, color);
              trim.position.set(trimCenter, landY, 0);
              ctx.arena.scene.add(trim);
              tower.trims.push({ mesh: trim, vy: 0, vx: Math.sign(dx) * 1.1, spin: Math.sign(dx) * 3.4 });
              f.mesh.scale.x = overlap / tower.blockW;
              f.mesh.position.set(newCenter, tower.topY + BLOCK_H / 2, 0);
              f.mesh.rotation.z = 0;
              tower.group.attach(f.mesh);
              tower.topX = newCenter;
              tower.blockW = overlap;
              tower.levels += 1;
              tower.topY += BLOCK_H;
              if (isHuman) {
                ctx.setStatus(points === 2 ? '👍 疊上去了 +2，歪掉的切掉了' : '😅 好險疊住 +1，塔變窄了！', 1.25);
                audioManager.play('item');
              }
              ctx.arena.spawnBurst(landPos, '#FFFFFF', 10);
              tower.falling = null;
              tower.respawnTimer = 0.22;
              updateLevelLabel(ctx, tower);
            }
          } else if (f.scored) {
            f.mesh.rotation.z += dt * 2.6;
            if (f.mesh.position.y <= Math.max(BASE_Y + BLOCK_H / 2, viewTopY - 3.4)) {
              f.mesh.visible = false;
              tower.falling = null;
              tower.respawnTimer = 0.22;
            }
          }
        }

        // Trimmed pieces tumble away.
        for (const trim of tower.trims) {
          trim.vy -= 13 * dt;
          trim.mesh.position.y += trim.vy * dt;
          trim.mesh.position.x += trim.vx * dt;
          trim.mesh.rotation.z += trim.spin * dt;
          if (trim.mesh.position.y < viewTopY - 3.8) trim.mesh.visible = false;
        }
        tower.trims = tower.trims.filter((t) => t.mesh.visible);

        if (!tower.held && !tower.falling && tower.levels < MAX_LEVELS) {
          tower.respawnTimer -= dt;
          if (tower.respawnTimer <= 0 && ctx.timeLeft > 0.5) spawnHeld(ctx, tower);
        }
        void elapsed;
      }
    },
  });
};
