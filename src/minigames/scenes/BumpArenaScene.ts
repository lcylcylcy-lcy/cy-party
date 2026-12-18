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
import { SOLO_COLOR, detectTeamMode, isOpponent, isTeammate } from '../core/teamMode';
import { ActionFeedback } from './ActionFeedback';
import { MinigameArenaBase, type MinigameActor } from './MinigameArenaBase';
import { balloon, box, cloudRing, cone, cyl, flag, ringTrim, sphere } from './DecorKit';

export function createBumpArenaScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#2694FF',
    skyBottom: '#FFE6CE',
    fogColor: '#A6DCFF',
    fov: 46,
  });

  const PLATFORM_RADIUS = 6.2;
  const MATCH_DURATION = 22;
  const DASH_COOLDOWN = 1.05;
  // 1v3 王者 (solo) compensation — one player vs three needs real teeth:
  // bigger body, much harder dash hits, half knockback taken, shorter
  // dash cooldown, slightly faster feet.
  const SOLO_SCALE = 1.35;
  const SOLO_DASH_PUSH_MULT = 1.6;
  const SOLO_BODY_PUSH_MULT = 1.25;
  const SOLO_KNOCKBACK_TAKEN = 0.5;
  const SOLO_COOLDOWN_MULT = 0.6;
  const SOLO_SPEED_MULT = 1.12;
  const SOLO_DASH_SPEED_MULT = 1.15;
  const teamMode = detectTeamMode(participants);
  const isTeam = teamMode !== null;
  const isSoloActor = (actor: MinigameActor) => teamMode === '1v3' && !!actor.participant.isSolo;
  const dashCooldownMax = (actor: MinigameActor) =>
    DASH_COOLDOWN * (isSoloActor(actor) ? SOLO_COOLDOWN_MULT : 1);
  // Surround slots for the three challengers (fixed order, slowly rotating
  // around the solo so they fan out instead of queueing in one direction).
  const challengerSlot = new Map<string, number>();
  participants
    .filter((p) => !p.isSolo)
    .forEach((p, i) => challengerSlot.set(p.playerId, i));
  const multiHumanMode = participants.filter((p) => p.controlType === 'human').length > 1;

  // Water & Wafer Arena Platform
  const waterGeo = arena.trackGeometry(new THREE.CylinderGeometry(28, 28, 0.4, 40));
  const waterMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#0AA8FF', roughness: 0.2, metalness: 0.14 }),
  );
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = -1.45;
  arena.scene.add(water);

  const waferGeo = arena.trackGeometry(
    new THREE.CylinderGeometry(PLATFORM_RADIUS, PLATFORM_RADIUS * 0.92, 0.78, 8),
  );
  const waferMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#D97736', roughness: 0.52 }),
  );
  const wafer = new THREE.Mesh(waferGeo, waferMat);
  wafer.position.y = -0.39;
  wafer.receiveShadow = true;
  arena.scene.add(wafer);

  const frostingGeo = arena.trackGeometry(
    new THREE.CylinderGeometry(PLATFORM_RADIUS - 0.16, PLATFORM_RADIUS - 0.16, 0.16, 8),
  );
  const frostingMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FF9EBB', roughness: 0.35 }),
  );
  const frosting = new THREE.Mesh(frostingGeo, frostingMat);
  frosting.position.y = 0.01;
  frosting.receiveShadow = true;
  arena.scene.add(frosting);

  const hazardRingGeo = arena.trackGeometry(
    new THREE.RingGeometry(PLATFORM_RADIUS - 0.55, PLATFORM_RADIUS - 0.18, 32),
  );
  hazardRingGeo.rotateX(-Math.PI / 2);
  const hazardRingMat = arena.trackMaterial(
    new THREE.MeshBasicMaterial({
      color: '#FFE135',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  const hazardRing = new THREE.Mesh(hazardRingGeo, hazardRingMat);
  hazardRing.position.y = 0.1;
  arena.scene.add(hazardRing);

  // --- Decor: sumo / wrestling ring (all outside the bump area) ---
  // Wooden apron stage under the octagon so the rope posts have a base.
  arena.scene.add(cyl(arena, 7.7, 7.95, 0.65, '#8A5A33', 0, -0.95, 0, 28, 0.8));
  arena.scene.add(ringTrim(arena, 7.5, '#FFD21F', -0.6, 0.07));
  // Dohyo markings painted on the frosting: outer ring, inner circle,
  // centre disc and the two shikiri-sen start lines.
  arena.scene.add(ringTrim(arena, 5.9, '#E63946', 0.11, 0.05));
  arena.scene.add(ringTrim(arena, 3.6, '#FFFFFF', 0.11, 0.055));
  arena.scene.add(cyl(arena, 1.1, 1.1, 0.04, '#FFF3E0', 0, 0.1, 0, 24));
  arena.scene.add(box(arena, 0.18, 0.04, 1.15, '#FFFFFF', -0.48, 0.12, 0));
  arena.scene.add(box(arena, 0.18, 0.04, 1.15, '#FFFFFF', 0.48, 0.12, 0));
  // Straw tawara bales marking the dohyo edge (low, players bump over them).
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const bale = sphere(
      arena, 0.26, i % 2 ? '#E9C46A' : '#D9A441',
      Math.cos(a) * 5.5, 0.15, Math.sin(a) * 5.5, 0.85,
    );
    bale.scale.set(1.6, 0.55, 0.85);
    bale.rotation.y = -a;
    arena.scene.add(bale);
  }
  // Rope posts around the apron with turnbuckle pads; two rope heights on
  // the back/side chords only — the front (+Z) stays open so ring-outs and
  // the camera view are never blocked.
  const postPts: [number, number][] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * 6.95;
    const pz = Math.sin(a) * 6.95;
    postPts.push([px, pz]);
    arena.scene.add(cyl(arena, 0.09, 0.11, 2.0, '#3A4356', px, 0.35, pz, 10, 0.4));
    const pad = box(arena, 0.44, 0.62, 0.2, i % 2 ? '#2563EB' : '#E63946', px * 0.965, 0.78, pz * 0.965, 0.5);
    pad.rotation.y = Math.atan2(-px, -pz);
    arena.scene.add(pad);
  }
  for (let i = 0; i < 8; i++) {
    const [x1, z1] = postPts[i];
    const [x2, z2] = postPts[(i + 1) % 8];
    if ((z1 + z2) / 2 > 3.4) continue; // front opening
    const len = Math.hypot(x2 - x1, z2 - z1);
    for (const ry of [0.62, 1.08]) {
      const rope = box(
        arena, len, 0.07, 0.07, ry > 0.8 ? '#E63946' : '#FFFFFF',
        (x1 + x2) / 2, ry, (z1 + z2) / 2, 0.5,
      );
      rope.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
      arena.scene.add(rope);
    }
  }
  // Tiered audience stands behind the ring with colourful crowd blobs.
  const tierColors = ['#1D4ED8', '#0E7490', '#6D28D9'];
  const crowdColors = ['#FF4D6D', '#FFD21F', '#00C2FF', '#4AD968', '#FF8A3D', '#F9A8D4'];
  for (let t = 0; t < 3; t++) {
    arena.scene.add(box(arena, 15, 1.4 + t * 0.8, 1.5, tierColors[t], 0, -0.55 + t * 0.4, -10.2 - t * 1.45, 0.8));
  }
  for (let i = 0; i < 12; i++) {
    const t = i % 3;
    const fan = sphere(
      arena, 0.3, crowdColors[i % crowdColors.length],
      -6.2 + Math.floor(i / 3) * 4.1 + t * 0.7, 0.55 + t * 0.8, -10.2 - t * 1.45, 0.7,
    );
    fan.scale.y = 1.4;
    arena.scene.add(fan);
  }
  const flagL = flag(arena, -6.6, -13.1, '#E63946', 1.1);
  flagL.position.y = 1.75;
  const flagR = flag(arena, 6.6, -13.1, '#2563EB', 1.1);
  flagR.position.y = 1.75;
  arena.scene.add(flagL, flagR);
  arena.scene.add(balloon(arena, -8.4, 4.3, -6.5, '#FF4D6D', 1.15));
  arena.scene.add(balloon(arena, 8.4, 4.7, -6.5, '#00C2FF', 1.15));
  arena.scene.add(cloudRing(arena, 18, 3, 9.5));

    // Spawn corners match joystick corners (camera looks from +Z, so
  // screen bottom = +Z): P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right.
const spawnCoords: [number, number, number][] = [
    [-2.4, 0.09, 2.4],
    [2.4, 0.09, 2.4],
    [-2.4, 0.09, -2.4],
    [2.4, 0.09, -2.4],
  ];
  const actors = arena.spawnActors(participants, spawnCoords, 0.94);
  const feedback = new ActionFeedback(actors);

  const scores: Record<string, number> = {};
  const koCounts: Record<string, number> = {};
  const dashCooldowns: Record<string, number> = {};
  const dashActive: Record<string, number> = {};
  const dashBuffers: Record<string, number> = {};
  const dashTrailTimers: Record<string, number> = {};
  const lastAttacker: Record<string, string | null> = {};
  const lastHitAt: Record<string, number> = {};
  const survivalSeconds: Record<string, number> = {};
  const edgeWarned: Record<string, boolean> = {};
  // Per-pair collision cooldown so resting contact doesn't machine-gun
  // impulses / stuns / sounds every frame.
  const pairCooldowns = new Map<string, number>();
  const aiMemory = new Map<string, { targetId: string | null; timer: number }>();
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    koCounts[p.playerId] = 0;
    dashCooldowns[p.playerId] = 0;
    dashActive[p.playerId] = 0;
    dashBuffers[p.playerId] = 0;
    dashTrailTimers[p.playerId] = 0;
    lastAttacker[p.playerId] = null;
    lastHitAt[p.playerId] = -99;
    survivalSeconds[p.playerId] = 0;
    edgeWarned[p.playerId] = false;
    aiMemory.set(p.playerId, { targetId: null, timer: Math.random() * 0.4 });
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    }
  });

  actors.forEach((actor, idx) => {
    const sp = spawnCoords[idx] ?? [0, 0.09, 0];
    actor.group.position.set(sp[0], sp[1], sp[2]);
    actor.headingYaw = Math.atan2(-sp[0], -sp[2]);
    actor.ringMesh.visible = true;
    arena.setActorAnimation(actor, 'idle');
    if (isSoloActor(actor)) {
      // 王者: 1.35x body (ring scales with the group) + a gold crown.
      actor.group.scale.setScalar(0.94 * SOLO_SCALE);
      const crown = new THREE.Group();
      crown.add(cyl(arena, 0.34, 0.38, 0.22, SOLO_COLOR, 0, 0, 0, 10, 0.3));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        crown.add(cone(arena, 0.09, 0.3, '#FFD21F', Math.cos(a) * 0.3, 0.24, Math.sin(a) * 0.3, 6));
      }
      crown.position.set(0, 1.84, 0);
      crown.rotation.z = 0.12;
      actor.group.add(crown);
    }
  });

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let matchElapsed = 0;
  let shakeTime = 0;
  let lastHudEmit = 0;
  let statusTag: string | null = null;
  let statusTagTimer = 0;
  let lastTeammateWarnAt = -99;
  const humanCount = participants.filter((p) => p.controlType === 'human').length;
  const soloHuman = participants.some((p) => p.isSolo && p.controlType === 'human');
  const defaultTag =
    teamMode === '2v2'
      ? '2v2 對撞！撞飛敵隊得分，別撞隊友！'
      : teamMode === '1v3'
        ? humanCount === 1 && soloHuman
          ? '👑 你是王者！體型/力量/冷卻強化，撞飛 3 位挑戰者！'
          : humanCount === 1
            ? '👑 王者強化中！和隊友包抄圍攻王者！'
            : '1v3 王者戰！王者強化，挑戰者圍攻！'
        : multiHumanMode
          ? '全員即時亂鬥對撞！'
          : '衝刺撞飛對手！';

  arena.camera.position.set(0, 11.2, 12.2);
  arena.camera.lookAt(0, 0.3, 0);

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    // Final score is derived once from survival time + KOs (survivor bonus
    // included), so an eliminated player's score can't keep ticking or be
    // double-counted by the per-frame HUD score.
    actors.forEach((actor) => {
      const pid = actor.participant.playerId;
      scores[pid] =
        Math.floor(survivalSeconds[pid] ?? 0) +
        (koCounts[pid] ?? 0) * 5 +
        (actor.eliminated ? 0 : 5);
    });
    // Early team wipe gets a winner callout; a time-up finish leaves the
    // verdict to the team totals outside the scene.
    let finalTag = '比賽結束！';
    if (isTeam) {
      const teamAlive = [0, 0];
      for (const a of actors) {
        if (!a.eliminated && a.participant.teamIndex !== undefined) {
          teamAlive[a.participant.teamIndex] += 1;
        }
      }
      if (teamMode === '1v3') {
        if (teamAlive[0] === 0) finalTag = '挑戰者撞飛王者，挑戰者獲勝！';
        else if (teamAlive[1] === 0) finalTag = '👑 王者守擂成功！';
      } else if (teamAlive[0] === 0 && teamAlive[1] > 0) finalTag = '藍隊獲勝！';
      else if (teamAlive[1] === 0 && teamAlive[0] > 0) finalTag = '紅隊獲勝！';
    }
    callbacks.onHudUpdate({
      timeRemainingSec: Math.max(0, Math.ceil(timeLeft)),
      scores: { ...scores },
      eliminatedIds: actors.filter((a) => a.eliminated).map((a) => a.participant.playerId),
      statusTag: finalTag,
    });
    const results: MinigameScoreEntry[] = participants.map((p) => ({
      playerId: p.playerId,
      score: scores[p.playerId] ?? 0,
      tieBreaker: (koCounts[p.playerId] ?? 0) * 100 + Math.round((survivalSeconds[p.playerId] ?? 0) * 10),
    }));
    callbacks.onFinish(results);
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;

    const shakeOffset =
      shakeTime > 0
        ? new THREE.Vector3((Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.16, 0)
        : new THREE.Vector3();
    if (shakeTime > 0) shakeTime -= dt;

    arena.camera.position.lerp(
      new THREE.Vector3(0, multiHumanMode ? 11.4 : 10.6, multiHumanMode ? 12.4 : 11.4).add(
        shakeOffset,
      ),
      1 - Math.exp(-7 * dt),
    );
    arena.camera.lookAt(0, 0.3, 0);

    if (!running) return;

    dt = Math.min(dt, timeLeft);
    timeLeft = Math.max(0, timeLeft - dt);
    matchElapsed += dt;
    if (statusTagTimer > 0) {
      statusTagTimer -= dt;
      if (statusTagTimer <= 0) statusTag = null;
    }

    // 1. Movement & Dash Input (simultaneous per-player)
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      if (dashCooldowns[pid] > 0) {
        dashCooldowns[pid] -= dt;
        if (dashCooldowns[pid] <= 0 && !actor.eliminated) {
          feedback.ready(actor);
          arena.spawnBurst(
            actor.group.position.clone().add(new THREE.Vector3(0, 0.15, 0)),
            actor.participant.colorHex,
            5,
          );
          if (actor.participant.controlType === 'human') audioManager.play('tap');
        }
      }
      if (dashActive[pid] > 0) dashActive[pid] -= dt;

      if (actor.eliminated) {
        feedback.update(actor, dt, 1);
        actor.vy -= 19 * dt;
        actor.yOffset += actor.vy * dt;
        actor.group.position.x += actor.vx * dt;
        actor.group.position.z += actor.vz * dt;
        actor.group.position.y = Math.max(-2.6, 0.09 + actor.yOffset);
        actor.ringMesh.visible = false;
        continue;
      }

      survivalSeconds[pid] = (survivalSeconds[pid] ?? 0) + dt;
      const distNow = Math.hypot(actor.group.position.x, actor.group.position.z);
      const nearEdge = distNow > PLATFORM_RADIUS - 1.25;
      if (nearEdge && !edgeWarned[pid]) {
        edgeWarned[pid] = true;
        if (actor.participant.controlType === 'human') {
          statusTag = `${actor.participant.name} 快掉下去了！`;
          statusTagTimer = 0.9;
        }
        arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.25, 0)), '#FF2E54', 5);
      } else if (!nearEdge) {
        edgeWarned[pid] = false;
      }

      const isHuman = actor.participant.controlType === 'human';
      let mx = 0;
      let mz = 0;
      let wantDash = false;

      if (isHuman) {
        const input = humanInputs.get(pid) ?? { moveX: 0, moveY: 0, actionTriggerCount: 0 };
        const prevAct = lastActionCounts.get(pid) ?? 0;
        wantDash = input.actionTriggerCount > prevAct;
        lastActionCounts.set(pid, input.actionTriggerCount);
        mx = input.moveX;
        mz = input.moveY;
      } else {
        const px = actor.group.position.x;
        const pz = actor.group.position.z;
        const distCenter = Math.hypot(px, pz) || 1;
        const diff = actor.participant.aiDifficulty;
        const aggro = diff === 'hard' ? 0.96 : diff === 'normal' ? 0.8 : 0.62;
        // Predictive edge recovery: react to where momentum is taking the
        // AI, earlier on higher difficulties, instead of a fixed radius.
        const outwardVel = (actor.vx * px + actor.vz * pz) / distCenter;
        const dangerR = PLATFORM_RADIUS - (diff === 'hard' ? 2.0 : diff === 'normal' ? 1.75 : 1.45);
        if (distCenter > dangerR || (distCenter > PLATFORM_RADIUS - 2.6 && outwardVel > 2.6)) {
          mx = -px / distCenter;
          mz = -pz / distCenter;
          // Brake outward momentum tangentially too, don't just run centre.
          mx -= (actor.vx / 6) * 0.45;
          mz -= (actor.vz / 6) * 0.45;
        } else {
          const mem = aiMemory.get(pid)!;
          mem.timer -= dt;
          let target = actors.find(
            (o) =>
              o.participant.playerId === mem.targetId &&
              !o.eliminated &&
              o !== actor &&
              (!isTeam || isOpponent(actor.participant, o.participant)),
          );
          if (!target || mem.timer <= 0) {
            mem.timer = diff === 'hard' ? 0.5 : diff === 'normal' ? 0.8 : 1.2;
            let bestVal = -Infinity;
            for (const other of actors) {
              if (other === actor || other.eliminated) continue;
              // Team mode: only ever hunt the enemy team.
              if (isTeam && !isOpponent(actor.participant, other.participant)) continue;
              const d = actor.group.position.distanceTo(other.group.position);
              const otherR = Math.hypot(other.group.position.x, other.group.position.z);
              // Prefer opponents near the edge (finishable) but not so much
              // that every AI gangs up on the same victim. The solo 王者
              // weighs edge position much more: nearest / near-edge first.
              const val = isSoloActor(actor)
                ? -d * 0.8 + otherR * 1.15 + Math.random() * 0.5
                : -d + (diff === 'easy' ? 0 : otherR * 0.55) + Math.random() * 0.9;
              if (val > bestVal) {
                bestVal = val;
                target = other;
              }
            }
            mem.targetId = target?.participant.playerId ?? null;
          }
          if (target) {
            const dx = target.group.position.x - px;
            const dz = target.group.position.z - pz;
            const d = Math.hypot(dx, dz) || 1;
            // 1v3 challengers: fan out to surround slots around the 王者
            // (120° apart, slowly rotating) and only charge straight in
            // once roughly in position or when the 王者 is near the edge.
            let steerX = dx / d;
            let steerZ = dz / d;
            let charging = true;
            if (teamMode === '1v3' && !isSoloActor(actor) && isSoloActor(target)) {
              const slot = challengerSlot.get(pid) ?? 0;
              const slotAngle = (slot / 3) * Math.PI * 2 + matchElapsed * 0.18;
              const wantX = target.group.position.x + Math.cos(slotAngle) * 2.15;
              const wantZ = target.group.position.z + Math.sin(slotAngle) * 2.15;
              const toSlot = Math.hypot(wantX - px, wantZ - pz);
              const soloR = Math.hypot(target.group.position.x, target.group.position.z);
              if (toSlot > 0.85 && d > 1.7 && soloR < PLATFORM_RADIUS - 1.9) {
                steerX = (wantX - px) / (toSlot || 1);
                steerZ = (wantZ - pz) / (toSlot || 1);
                charging = false;
              }
            }
            mx = steerX * aggro;
            mz = steerZ * aggro;
            // Keep clear of teammates so a charge doesn't bowl them over
            // (also spreads the three challengers apart).
            if (isTeam) {
              for (const mate of actors) {
                if (mate === actor || mate.eliminated) continue;
                if (!isTeammate(actor.participant, mate.participant)) continue;
                const mdx = px - mate.group.position.x;
                const mdz = pz - mate.group.position.z;
                const md = Math.hypot(mdx, mdz);
                if (md > 0.001 && md < 1.7) {
                  const push = ((1.7 - md) / 1.7) * 0.85;
                  mx += (mdx / md) * push;
                  mz += (mdz / md) * push;
                }
              }
            }
            // Dash only when the target is roughly between the AI and the
            // edge (a dash that can actually ring them out), with a
            // difficulty-scaled decision rate instead of per-frame RNG.
            const targetR = Math.hypot(target.group.position.x, target.group.position.z) || 1;
            const align =
              (dx / d) * (target.group.position.x / targetR) +
              (dz / d) * (target.group.position.z / targetR);
            const soloAi = isSoloActor(actor);
            const dashChancePerSec =
              (diff === 'hard' ? 1.5 : diff === 'normal' ? 0.85 : 0.4) * (soloAi ? 1.7 : 1);
            // Don't dash through a teammate standing in the charge lane.
            let teammateInLane = false;
            if (isTeam) {
              for (const mate of actors) {
                if (mate === actor || mate.eliminated) continue;
                if (!isTeammate(actor.participant, mate.participant)) continue;
                const mdx = mate.group.position.x - px;
                const mdz = mate.group.position.z - pz;
                const md = Math.hypot(mdx, mdz);
                if (md > 0.001 && md < 1.5 && (mdx / md) * steerX + (mdz / md) * steerZ > 0.45) {
                  teammateInLane = true;
                }
              }
            }
            if (
              charging && !teammateInLane &&
              d > 1.1 && d < (soloAi ? 3.0 : 2.6) &&
              align > (soloAi ? 0.2 : 0.35) && dashCooldowns[pid] <= 0 &&
              Math.random() < dashChancePerSec * dt
            ) {
              wantDash = true;
            }
          }
        }
      }

      if (isHuman && wantDash && (dashCooldowns[pid] > 0.16 || actor.stunTimer > 0.16)) {
        if (feedback.denied(actor)) audioManager.play('back');
        statusTag =
          actor.stunTimer > 0.16
            ? `${actor.participant.name} 被撞暈了，稍等一下！`
            : `衝刺還沒好（${dashCooldowns[pid].toFixed(1)} 秒）！`;
        statusTagTimer = 0.75;
      }
      // Input buffer: a press just before cooldown/stun ends still dashes.
      if (wantDash) dashBuffers[pid] = 0.14;
      else if (dashBuffers[pid] > 0) dashBuffers[pid] -= dt;

      if (actor.stunTimer > 0) {
        actor.stunTimer -= dt;
      } else {
        const len = Math.hypot(mx, mz);
        if (len > 0.08) {
          const nx = mx / Math.max(1, len);
          const nz = mz / Math.max(1, len);
          // Counter-steering (input against momentum) bites harder, so
          // recovering from a knockback feels responsive, not icy.
          const against = actor.vx * nx + actor.vz * nz < 0 ? 1.65 : 1;
          const accel = 24 * (isSoloActor(actor) ? SOLO_SPEED_MULT : 1);
          actor.vx += nx * accel * against * dt;
          actor.vz += nz * accel * against * dt;
          actor.headingYaw = Math.atan2(nx, nz);
        }
        const friction = dashActive[pid] > 0 ? 1.6 : 4.6;
        actor.vx *= Math.exp(-friction * dt);
        actor.vz *= Math.exp(-friction * dt);

        if (dashBuffers[pid] > 0 && dashCooldowns[pid] <= 0) {
          dashBuffers[pid] = 0;
          dashCooldowns[pid] = dashCooldownMax(actor);
          dashActive[pid] = 0.28;
          dashTrailTimers[pid] = 0;
          // Dash toward the stick if it's held, not the lagging model yaw.
          const dashYaw = len > 0.25 ? Math.atan2(mx, mz) : actor.headingYaw;
          actor.headingYaw = dashYaw;
          const dashSpeed = 10.2 * (isSoloActor(actor) ? SOLO_DASH_SPEED_MULT : 1);
          actor.vx = Math.sin(dashYaw) * dashSpeed;
          actor.vz = Math.cos(dashYaw) * dashSpeed;
          feedback.success(actor);
          arena.spawnBurst(
            actor.group.position.clone().add(new THREE.Vector3(0, 0.45, 0)),
            actor.participant.colorHex,
            12,
          );
          arena.spawnBurst(
            actor.group.position.clone().add(new THREE.Vector3(0, 0.25, 0)),
            '#FFE135',
            8,
          );
          if (isHuman) audioManager.play('boost');
        }
      }

      const soloNow = isSoloActor(actor);
      const maxSpd = dashActive[pid] > 0
        ? 10.8 * (soloNow ? SOLO_DASH_SPEED_MULT : 1)
        : 6.0 * (soloNow ? SOLO_SPEED_MULT : 1);
      const spd = Math.hypot(actor.vx, actor.vz);
      if (spd > maxSpd && actor.stunTimer <= 0) {
        actor.vx = (actor.vx / spd) * maxSpd;
        actor.vz = (actor.vz / spd) * maxSpd;
      }

      actor.group.position.x += actor.vx * dt;
      actor.group.position.z += actor.vz * dt;

      if (actor.stunTimer <= 0) {
        arena.setActorAnimation(actor, spd > 3.6 ? 'run' : spd > 0.45 ? 'walk' : 'idle');
      }

      // Speed trail while the dash is active.
      if (dashActive[pid] > 0) {
        dashTrailTimers[pid] -= dt;
        if (dashTrailTimers[pid] <= 0) {
          dashTrailTimers[pid] = 0.04;
          arena.spawnBurst(
            actor.group.position.clone().add(new THREE.Vector3(0, 0.35, 0)),
            actor.participant.colorHex,
            3,
          );
        }
      }
      // Foot ring = dash cooldown meter: shrinks/dims/greys while cooling,
      // refills to full (edge-warning size kept as base scale).
      feedback.update(
        actor,
        dt,
        1 - Math.max(0, dashCooldowns[pid]) / dashCooldownMax(actor),
        nearEdge ? 1.3 : 1,
      );
    }

    // 2. Character-to-character bumps: impulse from closing speed along the
    // contact normal (glancing / separating contact barely nudges), dash
    // advantage, and a per-pair cooldown so one collision = one hit.
    for (const [key, t] of pairCooldowns) {
      if (t - dt <= 0) pairCooldowns.delete(key);
      else pairCooldowns.set(key, t - dt);
    }
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (a.eliminated) continue;
      for (let j = i + 1; j < actors.length; j++) {
        const b = actors[j];
        if (b.eliminated) continue;
        const dx = b.group.position.x - a.group.position.x;
        const dz = b.group.position.z - a.group.position.z;
        const d = Math.hypot(dx, dz);
        // Body radius follows the visual scale (王者 is 1.35x); mass makes
        // the heavier body give up less ground in positional separation.
        const radiusOf = (o: MinigameActor) => 0.46 * (isSoloActor(o) ? SOLO_SCALE : 1);
        const massOf = (o: MinigameActor) => (isSoloActor(o) ? 1.8 : 1);
        const minDist = radiusOf(a) + radiusOf(b);
        if (d <= 0.001 || d >= minDist) continue;
        const nx = dx / d;
        const nz = dz / d;
        const overlap = minDist - d;
        const aShare = massOf(b) / (massOf(a) + massOf(b));
        a.group.position.x -= nx * overlap * aShare;
        a.group.position.z -= nz * overlap * aShare;
        b.group.position.x += nx * overlap * (1 - aShare);
        b.group.position.z += nz * overlap * (1 - aShare);

        const pairKey = `${a.participant.playerId}|${b.participant.playerId}`;
        if (pairCooldowns.has(pairKey)) continue;
        const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (closing < 0.6) continue;
        pairCooldowns.set(pairKey, 0.32);

        const aDash = dashActive[a.participant.playerId] > 0;
        const bDash = dashActive[b.participant.playerId] > 0;
        // Each side's push scales with its own speed toward the other;
        // a dashing player shrugs off most of the return push. Physics is
        // identical for teammates and enemies — only KO credit differs.
        // 王者 hits ~1.6x harder on a dash (1.25x body-check otherwise)
        // and takes half knockback.
        const pushMult = (o: MinigameActor, dashing: boolean) =>
          isSoloActor(o) ? (dashing ? SOLO_DASH_PUSH_MULT : SOLO_BODY_PUSH_MULT) : 1;
        const takenMult = (o: MinigameActor, dashing: boolean) =>
          (dashing ? 0.35 : 1) * (isSoloActor(o) ? SOLO_KNOCKBACK_TAKEN : 1);
        const aPush =
          (Math.max(0, a.vx * nx + a.vz * nz) * (aDash ? 1.55 : 1) + (aDash ? 3.2 : 0.9)) *
          pushMult(a, aDash);
        const bPush =
          (Math.max(0, -(b.vx * nx + b.vz * nz)) * (bDash ? 1.55 : 1) + (bDash ? 3.2 : 0.9)) *
          pushMult(b, bDash);
        b.vx += nx * aPush * takenMult(b, bDash);
        b.vz += nz * aPush * takenMult(b, bDash);
        a.vx -= nx * bPush * takenMult(a, aDash);
        a.vz -= nz * bPush * takenMult(a, aDash);

        const teammates = isTeam && isTeammate(a.participant, b.participant);
        const strong = closing > 4.2 || aDash || bDash;
        if (strong) {
          if (!aDash) a.stunTimer = Math.max(a.stunTimer, isSoloActor(a) ? 0.1 : 0.2);
          if (!bDash) b.stunTimer = Math.max(b.stunTimer, isSoloActor(b) ? 0.1 : 0.2);
          if (
            teammates &&
            matchElapsed - lastTeammateWarnAt > 1.6 &&
            (a.participant.controlType === 'human' || b.participant.controlType === 'human')
          ) {
            lastTeammateWarnAt = matchElapsed;
            statusTag = '⚠️ 撞到隊友！撞飛隊友不給 KO 分';
            statusTagTimer = 1.1;
          }
          shakeTime = 0.12;
          audioManager.play('confirm');
          const mid = a.group.position.clone().lerp(b.group.position, 0.5).add(new THREE.Vector3(0, 0.65, 0));
          arena.emitEffect('mg-score', mid, '#FFFFFF');
          arena.spawnBurst(mid, '#FFFFFF', 9);
        }
        // KO credit only for a meaningful hit on an opponent, and it
        // expires (below). Bowling over a teammate never earns credit.
        if (!teammates && aPush > 2.2) {
          lastAttacker[b.participant.playerId] = a.participant.playerId;
          lastHitAt[b.participant.playerId] = matchElapsed;
        }
        if (!teammates && bPush > 2.2) {
          lastAttacker[a.participant.playerId] = b.participant.playerId;
          lastHitAt[a.participant.playerId] = matchElapsed;
        }
      }
    }

    // 3. Ring-Out Detection & Score Updates
    let aliveCount = 0;
    const teamAlive = [0, 0];

    for (const actor of actors) {
      const pid = actor.participant.playerId;
      if (actor.eliminated) {
        scores[pid] = (koCounts[pid] ?? 0) * 5 + Math.floor(survivalSeconds[pid] ?? 0);
        continue;
      }

      const dist = Math.hypot(actor.group.position.x, actor.group.position.z);
      if (dist > PLATFORM_RADIUS - 0.1) {
        actor.eliminated = true;
        actor.vy = -1.5;
        arena.setActorAnimation(actor, 'fall');
        arena.spawnBurst(actor.group.position.clone(), '#38BDF8', 14);
        audioManager.play('fall');

        // Credit expires: walking off seconds after a light bump is a
        // self-elimination, not someone's KO.
        const koBy =
          matchElapsed - (lastHitAt[pid] ?? -99) <= 2.6 ? lastAttacker[pid] : null;
        arena.emitEffect('mg-eliminate', actor.group.position.clone(), actor.participant.colorHex);
        const attacker = koBy ? participants.find((p) => p.playerId === koBy) : undefined;
        if (koBy && koBy !== pid && attacker && !(isTeam && isTeammate(attacker, actor.participant))) {
          koCounts[koBy] = (koCounts[koBy] ?? 0) + 1;
          statusTag =
            teamMode === '1v3' && attacker.isSolo
              ? `👑 王者 ${attacker.name} 撞飛挑戰者 +5！`
              : teamMode === '1v3' && actor.participant.isSolo
                ? `${attacker.name} 撞飛王者 +5！`
                : isTeam
                  ? `${attacker.name} 撞飛敵隊 +5！`
                  : `${attacker.name} 撞飛對手 +5！`;
          statusTagTimer = 1.4;
          audioManager.play('star');
        } else if (isTeam && attacker && isTeammate(attacker, actor.participant)) {
          statusTag = `😱 ${actor.participant.name} 被隊友撞飛了！不給 KO 分`;
          statusTagTimer = 1.4;
        }
      } else {
        aliveCount += 1;
        if (actor.participant.teamIndex !== undefined) {
          teamAlive[actor.participant.teamIndex] += 1;
        }
        scores[pid] = (koCounts[pid] ?? 0) * 5 + Math.floor(survivalSeconds[pid] ?? 0);
      }
    }

    if (elapsed - lastHudEmit > 0.1 || timeLeft <= 0) {
      lastHudEmit = elapsed;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        eliminatedIds: actors.filter((a) => a.eliminated).map((a) => a.participant.playerId),
        statusTag: statusTag ?? defaultTag,
      });
    }

    // Solo play runs the full clock (aliveCount<=1 would end it instantly).
    // Team mode ends early once a whole team is ringed out (covers 1v3:
    // 王者 out, or all three challengers out).
    const teamWiped = isTeam && actors.length > 1 && (teamAlive[0] === 0 || teamAlive[1] === 0);
    if (timeLeft <= 0 || teamWiped || (!isTeam && actors.length > 1 && aliveCount <= 1)) {
      finishMatch();
    }
  });

  return {
    startPlay: () => {
      if (running || finished) return;
      running = true;
      for (const [pid, inp] of humanInputs) lastActionCounts.set(pid, inp.actionTriggerCount);
      actors.forEach((a) => {
        a.vx = 0;
        a.vz = 0;
      });
      callbacks.onHudUpdate({
        timeRemainingSec: MATCH_DURATION,
        scores: { ...scores },
        eliminatedIds: [],
        statusTag: defaultTag,
      });
    },
    resumeAfterHandoff: () => {},
    setHumanInput: (playerId: string, input: MinigameControlInput) => {
      humanInputs.set(playerId, input);
    },
    dispose: () => {
      finished = true;
      arena.dispose();
    },
  };
}
