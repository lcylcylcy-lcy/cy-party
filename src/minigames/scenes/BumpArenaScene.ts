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
import { MinigameArenaBase, type MinigameActor } from './MinigameArenaBase';
import { balloon, box, cloudRing, cyl, flag, ringTrim, sphere } from './DecorKit';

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

  const scores: Record<string, number> = {};
  const koCounts: Record<string, number> = {};
  const dashCooldowns: Record<string, number> = {};
  const dashActive: Record<string, number> = {};
  const lastAttacker: Record<string, string | null> = {};
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    koCounts[p.playerId] = 0;
    dashCooldowns[p.playerId] = 0;
    dashActive[p.playerId] = 0;
    lastAttacker[p.playerId] = null;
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
  });

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let matchElapsed = 0;
  let shakeTime = 0;
  let lastHudEmit = 0;
  let statusTag: string | null = null;
  let statusTagTimer = 0;

  arena.camera.position.set(0, 11.2, 12.2);
  arena.camera.lookAt(0, 0.3, 0);

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    actors.forEach((actor) => {
      if (!actor.eliminated) {
        const pid = actor.participant.playerId;
        scores[pid] = (scores[pid] ?? 0) + 5;
      }
    });
    const results: MinigameScoreEntry[] = participants.map((p) => ({
      playerId: p.playerId,
      score: scores[p.playerId] ?? 0,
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

    timeLeft = Math.max(0, timeLeft - dt);
    matchElapsed += dt;
    if (statusTagTimer > 0) {
      statusTagTimer -= dt;
      if (statusTagTimer <= 0) statusTag = null;
    }

    // 1. Movement & Dash Input (simultaneous per-player)
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      if (dashCooldowns[pid] > 0) dashCooldowns[pid] -= dt;
      if (dashActive[pid] > 0) dashActive[pid] -= dt;

      if (actor.eliminated) {
        actor.vy -= 19 * dt;
        actor.yOffset += actor.vy * dt;
        actor.group.position.x += actor.vx * dt;
        actor.group.position.z += actor.vz * dt;
        actor.group.position.y = Math.max(-2.6, 0.09 + actor.yOffset);
        actor.ringMesh.visible = false;
        continue;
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
        const distCenter = Math.hypot(px, pz);
        if (distCenter > PLATFORM_RADIUS - 1.55) {
          mx = -px / Math.max(0.2, distCenter);
          mz = -pz / Math.max(0.2, distCenter);
        } else {
          let target: MinigameActor | null = null;
          let bestDist = 999;
          for (const other of actors) {
            if (other === actor || other.eliminated) continue;
            const d = actor.group.position.distanceTo(other.group.position);
            if (d < bestDist) {
              bestDist = d;
              target = other;
            }
          }
          if (target) {
            const dx = target.group.position.x - px;
            const dz = target.group.position.z - pz;
            const d = Math.hypot(dx, dz) || 1;
            const aggro =
              actor.participant.aiDifficulty === 'hard'
                ? 0.96
                : actor.participant.aiDifficulty === 'normal'
                  ? 0.8
                  : 0.62;
            mx = (dx / d) * aggro;
            mz = (dz / d) * aggro;
            if (d < 2.2 && dashCooldowns[pid] <= 0 && Math.random() < aggro * 0.08) {
              wantDash = true;
            }
          }
        }
      }

      if (actor.stunTimer > 0) {
        actor.stunTimer -= dt;
      } else {
        const len = Math.hypot(mx, mz);
        if (len > 0.08) {
          const nx = mx / Math.max(1, len);
          const nz = mz / Math.max(1, len);
          actor.vx += nx * 22 * dt;
          actor.vz += nz * 22 * dt;
          actor.headingYaw = Math.atan2(nx, nz);
        }
        actor.vx *= Math.exp(-4.6 * dt);
        actor.vz *= Math.exp(-4.6 * dt);

        if (wantDash && dashCooldowns[pid] <= 0) {
          dashCooldowns[pid] = 1.05;
          dashActive[pid] = 0.28;
          actor.vx = Math.sin(actor.headingYaw) * 10.2;
          actor.vz = Math.cos(actor.headingYaw) * 10.2;
          arena.spawnBurst(
            actor.group.position.clone().add(new THREE.Vector3(0, 0.45, 0)),
            '#FFE135',
            6,
          );
          if (isHuman) audioManager.play('jump');
        }
      }

      const maxSpd = dashActive[pid] > 0 ? 10.8 : 6.0;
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
    }

    // 2. Elastic Character-to-Character Bump Collisions
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (a.eliminated) continue;
      for (let j = i + 1; j < actors.length; j++) {
        const b = actors[j];
        if (b.eliminated) continue;

        const dx = b.group.position.x - a.group.position.x;
        const dz = b.group.position.z - a.group.position.z;
        const d = Math.hypot(dx, dz);
        const minDist = 0.92;
        if (d > 0.001 && d < minDist) {
          const nx = dx / d;
          const nz = dz / d;
          const overlap = (minDist - d) * 0.5;
          a.group.position.x -= nx * overlap;
          a.group.position.z -= nz * overlap;
          b.group.position.x += nx * overlap;
          b.group.position.z += nz * overlap;

          const aDash = dashActive[a.participant.playerId] > 0 ? 1.75 : 1.0;
          const bDash = dashActive[b.participant.playerId] > 0 ? 1.75 : 1.0;
          const aPower = (Math.hypot(a.vx, a.vz) + 2.4) * aDash;
          const bPower = (Math.hypot(b.vx, b.vz) + 2.4) * bDash;

          b.vx += nx * aPower * 0.95;
          b.vz += nz * aPower * 0.95;
          a.vx -= nx * bPower * 0.95;
          a.vz -= nz * bPower * 0.95;

          b.stunTimer = 0.22;
          a.stunTimer = 0.22;
          lastAttacker[b.participant.playerId] = a.participant.playerId;
          lastAttacker[a.participant.playerId] = b.participant.playerId;

          shakeTime = 0.12;
          audioManager.play('confirm');
          const mid = a.group.position
            .clone()
            .lerp(b.group.position, 0.5)
            .add(new THREE.Vector3(0, 0.65, 0));
          arena.spawnBurst(mid, '#FFFFFF', 8);
        }
      }
    }

    // 3. Ring-Out Detection & Score Updates
    let aliveCount = 0;

    for (const actor of actors) {
      const pid = actor.participant.playerId;
      if (actor.eliminated) continue;

      const dist = Math.hypot(actor.group.position.x, actor.group.position.z);
      if (dist > PLATFORM_RADIUS - 0.1) {
        actor.eliminated = true;
        actor.vy = -1.5;
        arena.setActorAnimation(actor, 'fall');
        arena.spawnBurst(actor.group.position.clone(), '#38BDF8', 14);
        audioManager.play('fall');

        const koBy = lastAttacker[pid];
        if (koBy && koBy !== pid) {
          koCounts[koBy] = (koCounts[koBy] ?? 0) + 1;
          const attacker = participants.find((p) => p.playerId === koBy);
          if (attacker) {
            statusTag = `${attacker.name} 撞飛對手 +5！`;
            statusTagTimer = 1.4;
            audioManager.play('star');
          }
        }
      } else {
        aliveCount += 1;
        scores[pid] = (koCounts[pid] ?? 0) * 5 + Math.floor(matchElapsed);
      }
    }

    if (elapsed - lastHudEmit > 0.1 || timeLeft <= 0) {
      lastHudEmit = elapsed;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        eliminatedIds: actors.filter((a) => a.eliminated).map((a) => a.participant.playerId),
        statusTag: statusTag ?? (multiHumanMode ? '全員即時亂鬥對撞！' : '衝刺撞飛對手！'),
      });
    }

    if (timeLeft <= 0 || aliveCount <= 1) {
      finishMatch();
    }
  });

  return {
    startPlay: () => {
      running = true;
      callbacks.onHudUpdate({
        timeRemainingSec: MATCH_DURATION,
        scores: { ...scores },
        eliminatedIds: [],
        statusTag: multiHumanMode ? '全員即時亂鬥對撞！' : '衝刺撞飛對手！',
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
