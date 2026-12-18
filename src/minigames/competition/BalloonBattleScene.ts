import * as THREE from 'three';
import { audioManager } from '../../audio/AudioManager';
import type { GameSettings } from '../../core/types';
import type {
  MinigameControlInput,
  MinigameParticipant,
  MinigameSceneCallbacks,
  MinigameSceneHandle,
  MinigameScoreEntry,
} from '../core/types';
import {
  computeTeamTotals,
  detectTeamMode,
  isOpponent,
  isTeammate,
  teamColorHex,
} from '../core/teamMode';
import { ActionFeedback, jumpReadiness, timeToLand } from '../scenes/ActionFeedback';
import { MinigameArenaBase } from '../scenes/MinigameArenaBase';
import {
  balloon,
  box,
  cloud,
  cloudRing,
  cone,
  crate,
  cyl,
  flag,
  lamp,
  ringTrim,
  sphere,
  star,
} from '../scenes/DecorKit';

interface SkyBalloon {
  x: number;
  y: number;
  z: number;
  kind: 'pink' | 'gold' | 'star' | 'bomb';
  points: number;
  active: boolean;
  respawnTimer: number;
  bobPhase: number;
  mesh: THREE.Group;
}

export function createBalloonBattleScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#2563EB',
    skyBottom: '#FDE68A',
    fogColor: '#93C5FD',
    fov: 46,
  });

  const ARENA_R = 7.4;
  const MATCH_DURATION = 22;

  // --- Balloon-party set dressing (visual only; ARENA_R clamp and balloon
  // spawn/pop rules below are unchanged. Decor balloons are larger, higher,
  // anchored at the rim and in purple/teal/orange so they never read as the
  // pink/gold/blue/black poppable ones.) ---
  const add = (...objs: THREE.Object3D[]) => objs.forEach((o) => arena.scene.add(o));

  // Confetti terrace floor (canvas texture) on a floating-island underside.
  const confettiCanvas = document.createElement('canvas');
  confettiCanvas.width = 512;
  confettiCanvas.height = 512;
  const fctx = confettiCanvas.getContext('2d');
  if (fctx) {
    fctx.fillStyle = '#FEF3C7';
    fctx.fillRect(0, 0, 512, 512);
    const confettiColors = ['#FB7185', '#38BDF8', '#FFD21F', '#34D399', '#A78BFA'];
    for (let i = 0; i < 220; i++) {
      fctx.fillStyle = confettiColors[i % confettiColors.length];
      fctx.save();
      fctx.translate((i * 197) % 512, (i * 311) % 512);
      fctx.rotate(i * 0.7);
      fctx.fillRect(-7, -2.5, 14, 5);
      fctx.restore();
    }
  }
  const confettiTex = arena.trackTexture(new THREE.CanvasTexture(confettiCanvas));
  confettiTex.colorSpace = THREE.SRGBColorSpace;
  confettiTex.anisotropy = 4;
  const floorGeo = arena.trackGeometry(new THREE.CylinderGeometry(ARENA_R, ARENA_R + 0.4, 0.6, 36));
  const floorMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ map: confettiTex, roughness: 0.45 }),
  );
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.3;
  floor.receiveShadow = true;
  arena.scene.add(floor);

  const islandTip = cone(arena, 5.2, 3.6, '#C08497', 0, -2.35, 0, 24);
  islandTip.rotation.x = Math.PI;
  islandTip.castShadow = false;
  add(islandTip);
  add(ringTrim(arena, ARENA_R - 0.1, '#FB7185', 0.05, 0.16));
  add(ringTrim(arena, 4.6, '#FBCFE8', 0.03, 0.07));
  const centerStar = star(arena, 0, 0.06, 0, 1.15);
  centerStar.rotation.x = -Math.PI / 2;
  add(centerStar);

  // Sky: cloud ring plus two low clouds drifting beside the island.
  add(cloudRing(arena, 16, 4, 7.5));
  add(cloud(arena, -11.5, -0.6, -6, 2.0));

  // Balloon bundles anchored to crates at the two back rim corners.
  function balloonBundle(x: number, z: number, colors: [string, string, string]): void {
    add(crate(arena, x, z, 0.8, 0.3));
    const offsets: [number, number, number][] = [
      [-0.55, 3.55, 0.1],
      [0.5, 3.95, -0.25],
      [0, 4.45, 0.3],
    ];
    offsets.forEach(([ox, oy, oz], i) => {
      add(balloon(arena, x + ox, oy, z + oz, colors[i], 1.35));
    });
  }
  balloonBundle(-6.3, -3.6, ['#A855F7', '#14B8A6', '#FB923C']);
  balloonBundle(6.3, -3.6, ['#14B8A6', '#FB923C', '#A855F7']);

  // Bunting strung between the bundle corners across the back.
  const buntLine = cyl(arena, 0.025, 0.025, 12.6, '#FFFFFF', 0, 3.35, -3.75, 6, 0.6);
  buntLine.rotation.z = Math.PI / 2;
  buntLine.castShadow = false;
  add(buntLine);
  const buntColors = ['#FF4D6D', '#FFD21F', '#38BDF8', '#34D399', '#A78BFA'];
  buntColors.forEach((color, i) => {
    const pennant = cone(arena, 0.3, 0.7, color, -5.4 + i * 2.7, 2.95, -3.75, 4);
    pennant.rotation.z = Math.PI;
    pennant.scale.z = 0.18;
    pennant.castShadow = false;
    add(pennant);
  });

  // Party flags + lamps on the side rim (outside the movement clamp).
  add(flag(arena, -7.15, 0.6, '#FF4D6D', 1.05), flag(arena, 7.15, 0.6, '#38BDF8', 1.05));
  add(lamp(arena, -5.1, -5.35), lamp(arena, 5.1, -5.35));

  // Birthday-cake islet floating behind the terrace.
  const islet = cyl(arena, 1.7, 1.45, 0.45, '#FDE68A', 0, -0.22, -9.3, 20, 0.6);
  islet.castShadow = false;
  const isletTip = cone(arena, 1.25, 1.5, '#C08497', 0, -1.15, -9.3, 16);
  isletTip.rotation.x = Math.PI;
  isletTip.castShadow = false;
  add(islet, isletTip);
  const cakeTable = new THREE.Group();
  cakeTable.add(box(arena, 1.7, 0.12, 1.0, '#FFFFFF', 0, 0.78, 0, 0.5));
  cakeTable.add(box(arena, 0.14, 0.78, 0.14, '#E5E7EB', -0.7, 0.39, 0, 0.5));
  cakeTable.add(box(arena, 0.14, 0.78, 0.14, '#E5E7EB', 0.7, 0.39, 0, 0.5));
  cakeTable.add(cyl(arena, 0.52, 0.56, 0.34, '#F9A8D4', 0, 1.01, 0, 18, 0.5));
  cakeTable.add(cyl(arena, 0.4, 0.44, 0.28, '#FFF7ED', 0, 1.32, 0, 18, 0.5));
  cakeTable.add(sphere(arena, 0.14, '#FF2E54', 0, 1.56, 0, 0.3));
  for (const cx of [0.24]) {
    cakeTable.add(cyl(arena, 0.04, 0.04, 0.34, '#38BDF8', cx, 1.58, 0.18, 8, 0.4));
    const flame = cone(arena, 0.07, 0.18, '#FFD21F', cx, 1.84, 0.18, 8);
    flame.castShadow = false;
    cakeTable.add(flame);
  }
  cakeTable.position.set(0, 0, -9.3);
  add(cakeTable);

  // Low gift boxes at the front rim corners (kept short, clear of the view).
  function gift(x: number, z: number, body: string, ribbon: string): void {
    const g = new THREE.Group();
    g.add(box(arena, 0.85, 0.62, 0.85, body, 0, 0.31, 0, 0.55));
    g.add(box(arena, 0.9, 0.14, 0.9, ribbon, 0, 0.66, 0, 0.5));
    g.position.set(x, 0, z);
    g.rotation.y = 0.4;
    add(g);
  }
  gift(-6.55, 3.4, '#A78BFA', '#FFD21F');
  gift(6.55, 3.4, '#34D399', '#FF4D6D');

    // Spawn corners match joystick corners (camera looks from +Z, so
  // screen bottom = +Z): P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right.
const spawnCoords: [number, number, number][] = [
    [-2.8, 0.05, 2.8],
    [2.8, 0.05, 2.8],
    [-2.8, 0.05, -2.8],
    [2.8, 0.05, -2.8],
  ];
  const actors = arena.spawnActors(participants, spawnCoords, 0.9);
  const feedback = new ActionFeedback(actors);
  const teamMode = detectTeamMode(participants);
  /** Effect colour: team colour in team mode, personal colour otherwise. */
  const effectColorOf = (p: MinigameParticipant): string =>
    teamMode ? (teamColorHex(p) ?? p.colorHex) : p.colorHex;
  const teamPrefixOf = (p: MinigameParticipant): string =>
    !teamMode
      ? ''
      : teamMode === '1v3'
        ? p.isSolo
          ? '👑王者 '
          : '挑戰者 '
        : p.teamIndex === 0
          ? '🔴紅隊 '
          : '🔵藍隊 ';

  // Spawn colourful balloons
  const balloons: SkyBalloon[] = [];
  const sphereGeo = arena.trackGeometry(new THREE.SphereGeometry(0.42, 14, 12));
  const stringGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6));
  const stringMat = arena.trackMaterial(new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));

  const matPink = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#EC4899', roughness: 0.2 }));
  const matGold = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FFB800', emissive: '#D97706', emissiveIntensity: 0.25, roughness: 0.18 }),
  );
  const matStar = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#38BDF8', emissive: '#0284C7', emissiveIntensity: 0.35, roughness: 0.15 }),
  );
  const matBomb = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.4 }));

  // Fair placement: initial balloons are stratified one quadrant at a time
  // (kinds rotate through quadrants, so no spawn corner starts next to all
  // the stars/bombs); respawns sample candidates and keep the one farthest
  // from every actor and active balloon, so nothing pops / bombs a player
  // the instant it appears.
  function placeBalloon(b: SkyBalloon, quadrant?: number): void {
    let bestX = 0;
    let bestZ = 0;
    let bestScore = -Infinity;
    for (let attempt = 0; attempt < 14; attempt++) {
      const r = 1.1 + Math.random() * (ARENA_R - 2.0);
      const a =
        quadrant === undefined
          ? Math.random() * Math.PI * 2
          : quadrant * (Math.PI / 2) + 0.35 + Math.random() * (Math.PI / 2 - 0.7);
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      let nearest = Infinity;
      for (const actor of actors) {
        nearest = Math.min(nearest, Math.hypot(cx - actor.group.position.x, cz - actor.group.position.z));
      }
      for (const other of balloons) {
        if (other !== b && other.active) nearest = Math.min(nearest, Math.hypot(cx - other.x, cz - other.z) * 0.8);
      }
      // Bombs must never materialise on top of someone; stars stay contestable.
      const score = nearest + (b.kind === 'bomb' ? Math.min(nearest, 2.4) : 0);
      if (score > bestScore) {
        bestScore = score;
        bestX = cx;
        bestZ = cz;
      }
      if (nearest > 2.2) break;
    }
    b.x = bestX;
    b.z = bestZ;
    // Pink/bomb float at hand height (walk into them); gold/star float
    // high enough that they can only be poked mid-jump, so the 跳戳
    // button is actually required for the valuable balloons.
    b.y = b.kind === 'star' ? 2.05 : b.kind === 'gold' ? 1.78 : 0.88;
    b.active = true;
    b.mesh.visible = true;
    b.mesh.position.set(b.x, b.y, b.z);
  }

  for (let i = 0; i < 16; i++) {
    const kind: SkyBalloon['kind'] =
      i < 2 ? 'star' : i < 6 ? 'gold' : i < 9 ? 'bomb' : 'pink';
    const points = kind === 'star' ? 5 : kind === 'gold' ? 3 : kind === 'pink' ? 1 : -2;
    const mat = kind === 'star' ? matStar : kind === 'gold' ? matGold : kind === 'bomb' ? matBomb : matPink;

    const g = new THREE.Group();
    const bulb = new THREE.Mesh(sphereGeo, mat);
    bulb.castShadow = true;
    bulb.scale.y = 1.18;
    g.add(bulb);
    const str = new THREE.Mesh(stringGeo, stringMat);
    str.position.y = -0.68;
    g.add(str);
    arena.scene.add(g);

    const b: SkyBalloon = {
      x: 0,
      y: 1,
      z: 0,
      kind,
      points,
      active: true,
      respawnTimer: 0,
      bobPhase: i * 0.9,
      mesh: g,
    };
    placeBalloon(b, i % 4);
    balloons.push(b);
  }

  const scores: Record<string, number> = {};
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    }
  });

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;
  let statusTag: string | null = null;
  let statusTagTimer = 0;
  const jumpBuffers: Record<string, number> = {};
  const comboCount: Record<string, number> = {};
  const comboTimers: Record<string, number> = {};
  const popCounts: Record<string, number> = {};
  const ringPulses: Record<string, number> = {};
  // AI memory: sticky target + retarget clock, so AIs commit to a balloon
  // (and can be beaten to it) instead of perfectly re-solving every frame.
  const aiMemory = new Map<string, { target: SkyBalloon | null; timer: number; wobble: number }>();
  participants.forEach((p) => {
    jumpBuffers[p.playerId] = 0;
    comboCount[p.playerId] = 0;
    comboTimers[p.playerId] = 0;
    popCounts[p.playerId] = 0;
    ringPulses[p.playerId] = 0;
    aiMemory.set(p.playerId, { target: null, timer: Math.random() * 0.3, wobble: Math.random() * Math.PI * 2 });
  });

  arena.camera.position.set(0, 11.4, 12.2);
  arena.camera.lookAt(0, 0.7, 0);

  function teamObjectiveLabel(): string {
    const totals = computeTeamTotals(participants, scores);
    return teamMode === '1v3'
      ? `👑 王者 ${totals[0]} 分 vs 挑戰者 ${totals[1]} 分`
      : `🔴 紅隊 ${totals[0]} 分 vs 🔵 藍隊 ${totals[1]} 分`;
  }

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    callbacks.onHudUpdate({
      timeRemainingSec: 0,
      scores: { ...scores },
      statusTag: '時間到！',
      ...(teamMode ? { objectiveLabel: teamObjectiveLabel() } : {}),
    });
    callbacks.onFinish(
      participants.map((p) => ({
        playerId: p.playerId,
        score: scores[p.playerId] ?? 0,
        tieBreaker: popCounts[p.playerId] ?? 0,
      })),
    );
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;

    for (const b of balloons) {
      if (b.active) {
        b.mesh.position.y = b.y + Math.sin(elapsed * 3.2 + b.bobPhase) * 0.16;
      } else if (running) {
        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) placeBalloon(b);
      }
    }

    if (!running) return;
    // Clamp the final frame so no pop can score after the clock hits zero.
    dt = Math.min(dt, timeLeft);
    timeLeft = Math.max(0, timeLeft - dt);
    if (statusTagTimer > 0) {
      statusTagTimer -= dt;
      if (statusTagTimer <= 0) statusTag = null;
    }

    for (const actor of actors) {
      const pid = actor.participant.playerId;
      if (actor.stunTimer > 0) actor.stunTimer -= dt;

      let mx = 0;
      let mz = 0;
      let wantJump = false;

      if (actor.participant.controlType === 'human') {
        const inp = humanInputs.get(pid);
        if (inp) {
          mx = inp.moveX;
          mz = inp.moveY;
          const prev = lastActionCounts.get(pid) ?? 0;
          if (inp.actionTriggerCount > prev) {
            lastActionCounts.set(pid, inp.actionTriggerCount);
            wantJump = true;
            // Pressed too early to buffer into a jump: say so instead of
            // silently eating the press.
            const tooEarly =
              (!actor.grounded && timeToLand(actor.yOffset, actor.vy, 19) > 0.16) ||
              actor.stunTimer > 0.16;
            if (tooEarly) {
              if (feedback.denied(actor)) audioManager.play('back');
              statusTag =
                actor.stunTimer > 0.16
                  ? `${actor.participant.name} 被炸暈了，稍等一下！`
                  : '還在空中，落地才能再跳戳！';
              statusTagTimer = 0.75;
            }
          }
        }
      } else {
        const diff = actor.participant.aiDifficulty;
        const speedMul = diff === 'hard' ? 0.97 : diff === 'normal' ? 0.84 : 0.66;
        const mem = aiMemory.get(pid)!;
        mem.timer -= dt;
        mem.wobble += dt * 2.1;
        const targetGone = !mem.target || !mem.target.active;
        if (targetGone || mem.timer <= 0) {
          mem.timer = diff === 'hard' ? 0.45 : diff === 'normal' ? 0.7 : 1.05;
          let bestTarget: SkyBalloon | null = null;
          let bestVal = -999;
          // Team mode: a teammate's claimed balloon is off-limits while any
          // unclaimed alternative exists, so teammates spread out instead
          // of racing each other to the same balloon.
          const claimedByTeammate = (b: SkyBalloon): boolean =>
            !!teamMode &&
            actors.some(
              (o) =>
                isTeammate(actor.participant, o.participant) &&
                aiMemory.get(o.participant.playerId)?.target === b,
            );
          const hasUnclaimedAlternative =
            !!teamMode &&
            balloons.some(
              (b) => b.active && b.kind !== 'bomb' && !claimedByTeammate(b),
            );
          for (const b of balloons) {
            if (!b.active || b.kind === 'bomb') continue;
            if (hasUnclaimedAlternative && claimedByTeammate(b)) continue;
            const dist = Math.hypot(b.x - actor.group.position.x, b.z - actor.group.position.z);
            // Easy AIs mostly chase what's near; hard AIs value stars but
            // still discount distance, and every AI has a little noise so
            // they don't all pile onto the same balloon in lockstep.
            const valueWeight = diff === 'hard' ? 1.55 : diff === 'normal' ? 1.05 : 0.55;
            const claimedByOpponent =
              !!teamMode &&
              actors.some(
                (o) =>
                  isOpponent(actor.participant, o.participant) &&
                  aiMemory.get(o.participant.playerId)?.target === b,
              );
            // Contesting an opponent's balloon is denial, so it is barely
            // penalised; a teammate's (only reachable with no alternative)
            // stays heavily penalised.
            const claimed = claimedByTeammate(b)
              ? 3.2
              : claimedByOpponent
                ? 0.3
                : actors.some(
                      (o) => o !== actor && aiMemory.get(o.participant.playerId)?.target === b,
                    )
                  ? 1.1
                  : 0;
            // Denial bonus: high-value balloons near an opponent are worth
            // racing for before the other team pops them.
            let denialBonus = 0;
            if (teamMode) {
              let nearestOpponent = Infinity;
              for (const o of actors) {
                if (!isOpponent(actor.participant, o.participant)) continue;
                nearestOpponent = Math.min(
                  nearestOpponent,
                  Math.hypot(b.x - o.group.position.x, b.z - o.group.position.z),
                );
              }
              if (nearestOpponent < 3.5) {
                denialBonus = (3.5 - nearestOpponent) * (0.18 + b.points * 0.07);
              }
            }
            const val =
              b.points * valueWeight - dist * 0.5 - claimed + denialBonus + Math.random() * 0.7;
            if (val > bestVal) {
              bestVal = val;
              bestTarget = b;
            }
          }
          mem.target = bestTarget;
        }
        const bestTarget = mem.target;
        if (bestTarget && bestTarget.active) {
          const dx = bestTarget.x - actor.group.position.x;
          const dz = bestTarget.z - actor.group.position.z;
          const d = Math.hypot(dx, dz) || 1;
          // Slight steering wobble on lower difficulties = human-like lines.
          const wob = diff === 'hard' ? 0 : Math.sin(mem.wobble) * (diff === 'easy' ? 0.35 : 0.16);
          mx = ((dx / d) - (dz / d) * wob) * speedMul;
          mz = ((dz / d) + (dx / d) * wob) * speedMul;
          // Bomb avoidance: steer away from nearby bombs (easy reacts late).
          const avoidR = diff === 'hard' ? 1.7 : diff === 'normal' ? 1.35 : 0.95;
          for (const b of balloons) {
            if (!b.active || b.kind !== 'bomb') continue;
            const bd = Math.hypot(actor.group.position.x - b.x, actor.group.position.z - b.z);
            if (bd > 0.01 && bd < avoidR) {
              mx += ((actor.group.position.x - b.x) / bd) * (1 - bd / avoidR) * 1.3;
              mz += ((actor.group.position.z - b.z) / bd) * (1 - bd / avoidR) * 1.3;
            }
          }
          if (d < 1.05 && bestTarget.y > 1.1 && actor.grounded) {
            wantJump = true;
          }
        }
      }

      // Jump buffering: a press just before landing still jumps, instead of
      // being eaten (the classic "I pressed it!" frustration).
      if (wantJump) jumpBuffers[pid] = 0.14;
      else if (jumpBuffers[pid] > 0) jumpBuffers[pid] -= dt;
      if (jumpBuffers[pid] > 0 && actor.grounded && actor.stunTimer <= 0) {
        jumpBuffers[pid] = 0;
        actor.vy = 7.8;
        actor.grounded = false;
        feedback.success(actor);
        if (actor.participant.controlType === 'human') audioManager.play('jump');
        arena.spawnBurst(
          actor.group.position.clone().add(new THREE.Vector3(0, 0.12, 0)),
          effectColorOf(actor.participant),
          11,
        );
        arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.3, 0)), '#FFFFFF', 6);
      }

      if (!actor.grounded || actor.yOffset > 0) {
        actor.vy -= 19 * dt;
        actor.yOffset += actor.vy * dt;
        if (actor.yOffset <= 0) {
          actor.yOffset = 0;
          actor.vy = 0;
          actor.grounded = true;
          feedback.land(actor);
          arena.spawnBurst(
            actor.group.position.clone().add(new THREE.Vector3(0, 0.1, 0)),
            '#FFFFFF',
            5,
          );
        }
      }

      const len = Math.hypot(mx, mz);
      if (actor.stunTimer > 0) {
        // Bomb knockback carries; input is locked while stunned.
        const decay = Math.exp(-3.2 * dt);
        actor.vx *= decay;
        actor.vz *= decay;
      } else {
        const spd = 5.4;
        const targetVx = len > 0.05 ? (mx / Math.max(1, len)) * spd * Math.min(1, len) : 0;
        const targetVz = len > 0.05 ? (mz / Math.max(1, len)) * spd * Math.min(1, len) : 0;
        // Frame-rate independent acceleration; snappier on ground, floatier
        // in the air so jumps keep their arc.
        const accel = actor.grounded ? 14 : 6.5;
        actor.vx = THREE.MathUtils.damp(actor.vx, targetVx, accel, dt);
        actor.vz = THREE.MathUtils.damp(actor.vz, targetVz, accel, dt);
        if (len > 0.12) actor.headingYaw = Math.atan2(targetVx, targetVz);
      }
      if (comboTimers[pid] > 0) {
        comboTimers[pid] -= dt;
        if (comboTimers[pid] <= 0) comboCount[pid] = 0;
      }
      if (ringPulses[pid] > 0) ringPulses[pid] -= dt;
      feedback.update(
        actor,
        dt,
        jumpReadiness(actor.grounded, actor.yOffset, actor.vy, 19),
        1 + Math.max(0, ringPulses[pid]) * 1.6,
      );

      actor.group.position.x += actor.vx * dt;
      actor.group.position.z += actor.vz * dt;
      const rad = Math.hypot(actor.group.position.x, actor.group.position.z);
      if (rad > ARENA_R - 0.55) {
        actor.group.position.x *= (ARENA_R - 0.55) / rad;
        actor.group.position.z *= (ARENA_R - 0.55) / rad;
      }
      actor.group.position.y = 0.05 + actor.yOffset;

      arena.setActorAnimation(
        actor,
        actor.stunTimer > 0 ? 'fall' : !actor.grounded ? 'jump' : len > 0.15 ? 'run' : 'idle',
      );

    }

    // Balloon pops resolve after everyone has moved: if two players reach a
    // balloon on the same frame the closer one gets it, not whoever happens
    // to be earlier in the participant list.
    for (const b of balloons) {
      if (!b.active) continue;
      let winner: (typeof actors)[number] | null = null;
      let winnerDist = Infinity;
      for (const actor of actors) {
        const dx = actor.group.position.x - b.x;
        const dz = actor.group.position.z - b.z;
        const dy = actor.group.position.y + 0.85 - b.mesh.position.y;
        const d2 = dx * dx + dz * dz;
        if (d2 < 0.82 * 0.82 && Math.abs(dy) < 0.62 && d2 < winnerDist) {
          winnerDist = d2;
          winner = actor;
        }
      }
      if (!winner) continue;
      const pid = winner.participant.playerId;
      b.active = false;
      b.mesh.visible = false;
      b.respawnTimer = b.kind === 'star' ? 3.4 : b.kind === 'gold' ? 2.9 : 2.3;
      ringPulses[pid] = 0.28;
      if (b.kind === 'bomb') {
        scores[pid] = Math.max(0, (scores[pid] ?? 0) - 2);
        comboCount[pid] = 0;
        comboTimers[pid] = 0;
        winner.stunTimer = 0.85;
        const kd = Math.hypot(winner.group.position.x - b.x, winner.group.position.z - b.z) || 1;
        winner.vx = ((winner.group.position.x - b.x) / kd) * 5.2;
        winner.vz = ((winner.group.position.z - b.z) / kd) * 5.2;
        winner.vy = Math.max(winner.vy, 3.4);
        winner.grounded = false;
        statusTag = `${winner.participant.name} 踩到炸彈氣球 -2！`;
        statusTagTimer = 1.3;
        audioManager.play('fall');
        arena.emitEffect('coin-loss', b.mesh.position.clone());
        arena.spawnBurst(b.mesh.position, '#475569', 10);
      } else {
        scores[pid] = (scores[pid] ?? 0) + b.points;
        popCounts[pid] = (popCounts[pid] ?? 0) + 1;
        comboCount[pid] = (comboCount[pid] ?? 0) + 1;
        comboTimers[pid] = 2.6;
        const combo = comboCount[pid];
        statusTag =
          combo >= 3
            ? `${teamPrefixOf(winner.participant)}${winner.participant.name} ${combo} 連戳！+${b.points}`
            : `${teamPrefixOf(winner.participant)}${winner.participant.name} +${b.points}`;
        statusTagTimer = 1.1;
        audioManager.play(b.points >= 3 ? 'confirm' : 'coin');
        arena.emitEffect(
          b.kind === 'star' ? 'star-gain' : combo >= 3 ? 'mg-combo' : 'mg-score',
          b.mesh.position.clone(),
          effectColorOf(winner.participant),
        );
        arena.spawnBurst(
          b.mesh.position,
          b.kind === 'star' ? '#38BDF8' : b.kind === 'gold' ? '#FFB800' : '#EC4899',
          6 + b.points * 3,
        );
        // Team-colour accent burst so pops read as red/blue at a glance.
        if (teamMode) {
          arena.spawnBurst(b.mesh.position, effectColorOf(winner.participant), 5);
        }
      }
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.1) {
      lastHudEmit = 0;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        statusTag:
          statusTag ??
          (teamMode
            ? '和隊友分工戳氣球，避開黑色炸彈！'
            : '戳破氣球得分，避開黑色炸彈！'),
        ...(teamMode ? { objectiveLabel: teamObjectiveLabel() } : {}),
      });
    }

    if (timeLeft <= 0) finishMatch();
  });

  return {
    startPlay: () => {
      if (running || finished) return;
      running = true;
      // Discard action presses queued during the countdown (no early jump).
      for (const [pid, inp] of humanInputs) lastActionCounts.set(pid, inp.actionTriggerCount);
      actors.forEach((a) => {
        a.vx = 0;
        a.vz = 0;
      });
    },
    resumeAfterHandoff: () => {},
    setHumanInput: (playerId, input) => {
      humanInputs.set(playerId, input);
    },
    dispose: () => {
      finished = true;
      running = false;
      arena.dispose();
    },
  };
}
