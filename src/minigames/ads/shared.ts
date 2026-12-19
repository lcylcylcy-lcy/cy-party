import * as THREE from 'three';
import { audioManager } from '../../audio/AudioManager';
import type {
  MinigameControlInput,
  MinigameParticipant,
  MinigameSceneFactory,
  MinigameSceneHandle,
} from '../core/types';
import { ActionFeedback } from '../scenes/ActionFeedback';
import { MinigameArenaBase, type MinigameActor } from '../scenes/MinigameArenaBase';
import { balloon, box, cloudRing, cyl, hills, tree } from '../scenes/DecorKit';

/**
 * Shared scaffold for the "ad-game" minigames （切水果 / 疊高高 / 杜拜Q餅）:
 * corner spawns matching joystick corners, human+AI input plumbing,
 * movement, stun, action feedback, HUD and finish. Each game only
 * supplies its props, AI steering and per-frame logic.
 */

export const CORNER_POS: [number, number][] = [
  [-6.4, 4.1],
  [6.4, 4.1],
  [-6.4, -4.1],
  [6.4, -4.1],
];

export interface AdSteer {
  mx: number;
  mz: number;
  act?: boolean;
}

export interface AdContext {
  arena: MinigameArenaBase;
  participants: MinigameParticipant[];
  actors: MinigameActor[];
  humans: MinigameParticipant[];
  feedback: ActionFeedback;
  scores: Record<string, number>;
  tieBreakers: Record<string, number>;
  /** Players who pressed the action button this frame. */
  pressed: Set<string>;
  /** Current stick vector per player (for dash direction etc). */
  sticks: Map<string, { mx: number; mz: number }>;
  timeLeft: number;
  running: boolean;
  rng: () => number;
  addScore: (actor: MinigameActor, points: number) => void;
  setStatus: (tag: string, seconds?: number) => void;
  stun: (actor: MinigameActor, seconds: number) => void;
  /** Action-button readiness 0..1 shown on the player's ring. */
  setReady: (actor: MinigameActor, frac: number) => void;
  /** Send a direct-tap index to the online host (no-op offline). */
  sendDirectTap: (index: number) => void;
  /** This device's player id online; null offline. */
  localPlayerId: string | null;
}

export interface SplitCameraView {
  /** Left edge and width as fractions of the canvas (0..1). */
  left: number;
  width: number;
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
  fov?: number;
}

export interface AdGameConfig {
  duration: number;
  /** Side-view camera for the ad-original station layouts. */
  camera?: { y: number; z: number; lookY: number };
  /** Actors stay in their station (no arena running); sticks drive the game. */
  stationaryActors?: boolean;
  hideCornerPads?: boolean;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  floorColor: string;
  floorStripe: string;
  startTag: string;
  objective: (ctx: AdContext) => string;
  speed?: number;
  boundX?: number;
  boundZ?: number;
  spawnFor?: (p: MinigameParticipant) => [number, number];
  boundsFor?: (actor: MinigameActor) => { minX: number; maxX: number; minZ: number; maxZ: number };
  setup: (ctx: AdContext) => void;
  /** Direct-tap games: local tap index -> online host (card-tap channel). */
  onDirectTap?: (index: number) => void;
  /** Host side: apply a remote human's direct tap. */
  applyRemoteTap?: (index: number, playerId?: string) => void;
  /** Split-screen: one camera per lane, each following its own station. */
  splitCameras?: (ctx: AdContext) => SplitCameraView[];
  steerAi: (ctx: AdContext, actor: MinigameActor, dt: number) => AdSteer;
  update: (ctx: AdContext, dt: number, elapsed: number) => void;
  /** Clean up DOM overlays the scene added to the container. */
  onDispose?: () => void;
}

/**
 * 只看自己版面：連線看本機玩家、單機同屏看所有真人（各一區）、
 * 全 AI 試玩看全部。其他人不在畫面裡（移到畫面外照常模擬計分），
 * 只在右側進度小列顯示。widths 依可見區數給每區寬度。
 */
export function ownViewLayout(
  options: Parameters<MinigameSceneFactory>[0],
  widths: number[] = [4.4, 4.1, 3.6, 3.3],
): { visibleIds: string[]; visibleSet: Set<string>; laneX: Map<string, number>; width: number } {
  const humans = options.participants
    .filter((p) => p.controlType === 'human')
    .sort((a, b) => a.slotIndex - b.slotIndex)
    .map((p) => p.playerId);
  const visibleIds = options.localPlayerId
    ? [options.localPlayerId]
    : humans.length > 0 ? humans : options.participants.map((p) => p.playerId);
  const visibleSet = new Set(visibleIds);
  const width = widths[Math.min(visibleIds.length, widths.length) - 1] ?? widths[widths.length - 1];
  const laneX = new Map<string, number>();
  const spacing = width + 0.9;
  visibleIds.forEach((id, i) => laneX.set(id, (i - (visibleIds.length - 1) / 2) * spacing));
  let hiddenIdx = 0;
  for (const p of options.participants) {
    if (!laneX.has(p.playerId)) laneX.set(p.playerId, 80 + hiddenIdx++ * 12);
  }
  return { visibleIds, visibleSet, laneX, width };
}

/** 右側進度小列：不在畫面裡的玩家只顯示名字＋一句進度。 */
export function createProgressStrip(
  container: HTMLElement,
  participants: MinigameParticipant[],
  visibleSet: Set<string>,
  labelFor: (p: MinigameParticipant) => string,
): { refresh: () => void; dispose: () => void } {
  let strip: HTMLDivElement | null = null;
  let lastText = '';
  const escapeHtml = (t: string) => t.replace(/[&<>"]/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c
  ));
  return {
    refresh: () => {
      const others = participants.filter((p) => !visibleSet.has(p.playerId));
      if (others.length === 0) return;
      if (!strip) {
        if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
        strip = document.createElement('div');
        strip.style.cssText = [
          'position:absolute', 'right:10px', 'top:64px', 'z-index:5',
          'display:flex', 'flex-direction:column', 'gap:4px',
          'pointer-events:none', 'font-family:system-ui,sans-serif',
        ].join(';');
        container.appendChild(strip);
      }
      const text = others.map((p) => `${p.name}|${labelFor(p)}`).join(';;');
      if (text === lastText) return;
      lastText = text;
      strip.innerHTML = others.map((p) => (
        `<div style="display:flex;align-items:center;gap:5px;background:rgba(15,23,42,.55);` +
        `backdrop-filter:blur(6px);border-radius:999px;padding:3px 9px 3px 5px;` +
        `color:#fff;font-size:11px;font-weight:700;line-height:1">` +
        `<span style="width:8px;height:8px;border-radius:50%;background:${p.colorHex}"></span>` +
        `${escapeHtml(p.name)} · ${escapeHtml(labelFor(p))}</div>`
      )).join('');
    },
    dispose: () => { strip?.remove(); strip = null; },
  };
}

export function seededRng(seed?: number): () => number {
  if (seed === undefined) return Math.random;
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createAdGame(
  options: Parameters<MinigameSceneFactory>[0],
  config: AdGameConfig,
): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const boundX = config.boundX ?? 7.7;
  const boundZ = config.boundZ ?? 5.3;
  const speed = config.speed ?? 6.0;

  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: config.skyTop,
    skyBottom: config.skyBottom,
    fogColor: config.fogColor,
    fov: 46,
  });

  // Platform island.
  const surround = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(30, 30, 0.4, 40)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#17A8E8', roughness: 0.3 })),
  );
  surround.position.y = -1.1;
  arena.scene.add(surround);
  arena.scene.add(box(arena, boundX * 2 + 1.9, 0.85, boundZ * 2 + 1.9, '#9A6836', 0, -0.48, 0, 0.85));
  const floor = box(arena, boundX * 2 + 1.3, 0.22, boundZ * 2 + 1.3, config.floorColor, 0, -0.08, 0, 0.7);
  floor.castShadow = false;
  arena.scene.add(floor);
  const stripeCount = 8;
  const stripeW = (boundX * 2 + 1.3) / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    if (i % 2 === 0) continue;
    const stripe = box(arena, stripeW, 0.03, boundZ * 2 + 1.3, config.floorStripe,
      -boundX - 0.65 + stripeW * (i + 0.5), 0.045, 0, 0.7);
    stripe.castShadow = false;
    arena.scene.add(stripe);
  }
  // Corner pads in player colours (match joystick corners).
  for (const p of config.hideCornerPads ? [] : participants) {
    const [cx, cz] = CORNER_POS[Math.min(Math.max(p.slotIndex, 0), 3)];
    const pad = cyl(arena, 0.95, 1.05, 0.06, p.colorHex, cx, 0.05, cz, 22, 0.5);
    pad.castShadow = false;
    arena.scene.add(pad);
  }
  arena.scene.add(tree(arena, -10.8, -4.6, '#2FA85C', 1.05));
  arena.scene.add(tree(arena, 10.8, -4.6, '#3DBE6C', 0.95));
  arena.scene.add(hills(arena, 27, '#6FD68A', 6));
  arena.scene.add(balloon(arena, -9.5, 5.4, -8, '#FF4D6D', 1.05));
  arena.scene.add(balloon(arena, 9.5, 5.8, -8, '#FFD21F', 1.05));
  arena.scene.add(cloudRing(arena, 19, 6, 10));

  const spawnCoords: [number, number, number][] = participants.map((p) => {
    const [sx, sz] = config.spawnFor
      ? config.spawnFor(p)
      : CORNER_POS[Math.min(Math.max(p.slotIndex, 0), 3)];
    return [sx, 0.06, sz];
  });
  const actors = arena.spawnActors(participants, spawnCoords, 0.92);
  const feedback = new ActionFeedback(actors);
  const humans = participants.filter((p) => p.controlType === 'human');
  const multiHuman = humans.length > 1;

  const scores: Record<string, number> = {};
  const tieBreakers: Record<string, number> = {};
  const readyFrac: Record<string, number> = {};
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();
  participants.forEach((p) => {
    scores[p.playerId] = 0;
    tieBreakers[p.playerId] = 0;
    readyFrac[p.playerId] = 1;
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    }
  });

  let running = false;
  let finished = false;
  let timeLeft = config.duration;
  let lastHudEmit = 0;
  let statusTag: string | null = null;
  let statusTimer = 0;

  const ctx: AdContext = {
    arena,
    participants,
    actors,
    humans,
    feedback,
    scores,
    tieBreakers,
    pressed: new Set(),
    sticks: new Map(),
    timeLeft,
    running: false,
    rng: seededRng(options.seed),
    addScore: (actor, points) => {
      const pid = actor.participant.playerId;
      scores[pid] = Math.max(0, (scores[pid] ?? 0) + points);
      tieBreakers[pid] = (tieBreakers[pid] ?? 0) + Math.max(0, points);
    },
    setStatus: (tag, seconds = 1.6) => {
      statusTag = tag;
      statusTimer = seconds;
    },
    stun: (actor, seconds) => {
      actor.stunTimer = Math.max(actor.stunTimer, seconds);
    },
    setReady: (actor, frac) => {
      readyFrac[actor.participant.playerId] = THREE.MathUtils.clamp(frac, 0, 1);
    },
    sendDirectTap: (index) => {
      options.callbacks.onCardTap?.(index);
    },
    localPlayerId: options.localPlayerId ?? null,
  };

  actors.forEach((actor, idx) => {
    const sp = spawnCoords[idx];
    actor.group.position.set(sp[0], sp[1], sp[2]);
    actor.headingYaw = Math.atan2(-sp[0], -sp[2]);
    arena.setActorAnimation(actor, 'idle');
  });
  const camY = config.camera?.y ?? 13.4;
  const camZ = config.camera?.z ?? 13.2;
  const camLookY = config.camera?.lookY ?? 0.2;
  arena.camera.position.set(0, camY, camZ);
  arena.camera.lookAt(0, camLookY, 0.1);

  config.setup(ctx);

  if (config.splitCameras) {
    const splitCameras = config.splitCameras;
    const laneCameras = new Map<number, THREE.PerspectiveCamera>();
    arena.customRender = () => {
      const { renderer, scene } = arena;
      // setViewport/setScissor take CSS pixels (three multiplies by the
      // pixel ratio internally). Passing the drawing-buffer size here made
      // the viewport pixelRatio-times too big on phones, pushing the lane
      // to the bottom-right corner, cut off.
      const size = renderer.getSize(new THREE.Vector2());
      const views = splitCameras(ctx);
      renderer.setScissorTest(true);
      views.forEach((view, i) => {
        let cam = laneCameras.get(i);
        if (!cam) {
          cam = new THREE.PerspectiveCamera(view.fov ?? 55, 1, 0.1, 140);
          laneCameras.set(i, cam);
        }
        const w = Math.max(1, Math.round(size.x * view.width));
        const h = Math.max(1, Math.round(size.y));
        const x = Math.round(size.x * view.left);
        cam.fov = view.fov ?? 55;
        cam.aspect = w / h;
        cam.position.copy(view.position);
        cam.lookAt(view.lookAt);
        cam.updateProjectionMatrix();
        renderer.setViewport(x, 0, w, h);
        renderer.setScissor(x, 0, w, h);
        renderer.render(scene, cam);
      });
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, size.x, size.y);
    };
  }

  function finish(): void {
    if (finished) return;
    finished = true;
    running = false;
    ctx.running = false;
    callbacks.onHudUpdate({ timeRemainingSec: 0, scores: { ...scores }, statusTag: '時間到！' });
    callbacks.onFinish(participants.map((p) => ({
      playerId: p.playerId,
      score: scores[p.playerId] ?? 0,
      tieBreaker: tieBreakers[p.playerId] ?? 0,
    })));
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;
    arena.camera.position.lerp(
      new THREE.Vector3(
        0,
        config.camera ? camY : multiHuman ? 14.1 : 13.4,
        config.camera ? camZ + (multiHuman ? 0.7 : 0) : multiHuman ? 13.8 : 13.1,
      ),
      1 - Math.exp(-4 * dt),
    );
    arena.camera.lookAt(0, camLookY, 0.1);
    if (!running) return;

    dt = Math.min(dt, timeLeft);
    timeLeft = Math.max(0, timeLeft - dt);
    ctx.timeLeft = timeLeft;
    if (statusTimer > 0) {
      statusTimer -= dt;
      if (statusTimer <= 0) statusTag = null;
    }

    // ----- Inputs -----
    ctx.pressed.clear();
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const isHuman = actor.participant.controlType === 'human';
      let mx = 0;
      let mz = 0;
      let act = false;
      if (isHuman) {
        const input = humanInputs.get(pid) ?? { moveX: 0, moveY: 0, actionTriggerCount: 0 };
        const prev = lastActionCounts.get(pid) ?? 0;
        act = input.actionTriggerCount > prev;
        lastActionCounts.set(pid, input.actionTriggerCount);
        mx = input.moveX;
        mz = input.moveY;
      } else {
        const steer = config.steerAi(ctx, actor, dt);
        mx = steer.mx;
        mz = steer.mz;
        act = !!steer.act;
      }
      if (actor.stunTimer > 0) {
        actor.stunTimer -= dt;
        mx = 0; mz = 0; act = false;
      }
      ctx.sticks.set(pid, { mx, mz });
      if (act) ctx.pressed.add(pid);

      // ----- Movement -----
      if (config.stationaryActors) {
        actor.vx = 0;
        actor.vz = 0;
        if (actor.boostTimer > 0) actor.boostTimer -= dt;
        arena.setActorAnimation(actor, actor.stunTimer > 0.12 ? 'fall' : 'idle');
        feedback.update(actor, dt, readyFrac[pid], isHuman ? 1.15 : 0.95);
        continue;
      }
      const moveLen = Math.hypot(mx, mz);
      const boost = actor.boostTimer > 0;
      if (boost) actor.boostTimer -= dt;
      const spd = speed * (boost ? 1.45 : 1);
      const targetVx = moveLen > 0.08 ? (mx / Math.max(1, moveLen)) * spd * Math.min(1, moveLen) : 0;
      const targetVz = moveLen > 0.08 ? (mz / Math.max(1, moveLen)) * spd * Math.min(1, moveLen) : 0;
      actor.vx = THREE.MathUtils.damp(actor.vx, targetVx, 12, dt);
      actor.vz = THREE.MathUtils.damp(actor.vz, targetVz, 12, dt);
      if (moveLen > 0.12) actor.headingYaw = Math.atan2(targetVx, targetVz);
      const b = config.boundsFor?.(actor) ?? { minX: -boundX, maxX: boundX, minZ: -boundZ, maxZ: boundZ };
      actor.group.position.x = THREE.MathUtils.clamp(actor.group.position.x + actor.vx * dt, b.minX, b.maxX);
      actor.group.position.z = THREE.MathUtils.clamp(actor.group.position.z + actor.vz * dt, b.minZ, b.maxZ);
      actor.group.position.y = 0.06;
      const cur = Math.hypot(actor.vx, actor.vz);
      if (actor.stunTimer > 0.12) arena.setActorAnimation(actor, 'fall');
      else arena.setActorAnimation(actor, cur > 3.4 ? 'run' : cur > 0.45 ? 'walk' : 'idle');
      feedback.update(actor, dt, readyFrac[pid], isHuman ? 1.15 : 0.95);
    }

    // Soft separation.
    for (let i = 0; i < actors.length; i++) {
      for (let j = i + 1; j < actors.length; j++) {
        const a = actors[i].group.position;
        const b = actors[j].group.position;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 0.82) {
          const push = (0.82 - d) * 0.5;
          a.x -= (dx / d) * push; a.z -= (dz / d) * push;
          b.x += (dx / d) * push; b.z += (dz / d) * push;
        }
      }
    }

    config.update(ctx, dt, elapsed);

    if (elapsed - lastHudEmit > 0.1 || timeLeft <= 0) {
      lastHudEmit = elapsed;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        statusTag,
        objectiveLabel: config.objective(ctx),
      });
    }
    if (timeLeft <= 0) finish();
  });

  return {
    startPlay: () => {
      if (running || finished) return;
      running = true;
      ctx.running = true;
      for (const [pid, inp] of humanInputs) lastActionCounts.set(pid, inp.actionTriggerCount);
      actors.forEach((a) => { a.vx = 0; a.vz = 0; });
      callbacks.onHudUpdate({
        timeRemainingSec: config.duration,
        scores: { ...scores },
        statusTag: config.startTag,
        objectiveLabel: config.objective(ctx),
      });
    },
    resumeAfterHandoff: () => {},
    setHumanInput: (playerId, input) => {
      humanInputs.set(playerId, input);
    },
    tapCard: (index, playerId) => {
      config.applyRemoteTap?.(index, playerId);
    },
    dispose: () => {
      finished = true;
      config.onDispose?.();
      arena.dispose();
    },
  };
}

/** Side-view station layout: one station per player across the screen. */
export function stationLayout(count: number): { xs: number[]; width: number } {
  if (count <= 1) return { xs: [0], width: 4.4 };
  if (count === 2) return { xs: [-3.3, 3.3], width: 4.1 };
  if (count === 3) return { xs: [-5.1, 0, 5.1], width: 3.6 };
  return { xs: [-5.85, -1.95, 1.95, 5.85], width: 3.3 };
}

/** Rounded text pill sprite (always faces camera), used for station labels. */
export function makeLabelSprite(
  arena: MinigameArenaBase,
  text: string,
  bg: string,
  fg = '#FFFFFF',
  w = 1.5,
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 112;
  const c = canvas.getContext('2d');
  if (c) {
    c.beginPath();
    c.roundRect(6, 10, 372, 92, 46);
    c.fillStyle = bg;
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = 'rgba(255,255,255,0.9)';
    c.stroke();
    c.fillStyle = fg;
    c.font = '800 52px system-ui, "PingFang TC", "Microsoft JhengHei", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 192, 60, 340);
  }
  const tex = arena.trackTexture(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const sprite = new THREE.Sprite(arena.trackMaterial(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false,
  })));
  sprite.scale.set(w, w * 112 / 384, 1);
  return sprite;
}

export function steerToward(
  actor: MinigameActor,
  tx: number,
  tz: number,
  urgency = 1,
): { mx: number; mz: number } {
  const dx = tx - actor.group.position.x;
  const dz = tz - actor.group.position.z;
  const d = Math.hypot(dx, dz) || 1;
  const arrive = Math.min(1, d / 0.8);
  return { mx: (dx / d) * urgency * arrive, mz: (dz / d) * urgency * arrive };
}

export { audioManager };
