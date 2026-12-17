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
import { MinigameArenaBase } from '../scenes/MinigameArenaBase';

export function createSpinPlatformScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#0284C7',
    skyBottom: '#FEF08A',
    fogColor: '#7DD3FC',
    fov: 46,
  });

  const DISC_R = 6.4;
  const MATCH_DURATION = 24;

  const sea = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(26, 26, 0.4, 36)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#0EA5E9', roughness: 0.2 })),
  );
  sea.position.y = -1.4;
  arena.scene.add(sea);

  // Rotating striped disc
  const discGroup = new THREE.Group();
  const discMesh = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(DISC_R, DISC_R - 0.3, 0.45, 36)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.45 })),
  );
  discMesh.position.y = -0.22;
  discMesh.receiveShadow = true;
  discGroup.add(discMesh);

  const stripeMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FB7185', roughness: 0.4 }));
  const stripeGeo = arena.trackGeometry(new THREE.BoxGeometry(DISC_R * 1.9, 0.04, 0.55));
  const stripeA = new THREE.Mesh(stripeGeo, stripeMat);
  stripeA.position.y = 0.02;
  const stripeB = new THREE.Mesh(stripeGeo, stripeMat);
  stripeB.position.y = 0.02;
  stripeB.rotation.y = Math.PI / 2;
  discGroup.add(stripeA, stripeB);
  arena.scene.add(discGroup);

  // Central sweeper pillar & low bar
  const hub = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(0.65, 0.78, 1.35, 16)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#7C3AED', roughness: 0.35 })),
  );
  hub.position.y = 0.65;
  hub.castShadow = true;
  arena.scene.add(hub);

  const sweeperGroup = new THREE.Group();
  const beamGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.2, 0.2, DISC_R * 1.9, 12));
  beamGeo.rotateZ(Math.PI / 2);
  const beam = new THREE.Mesh(
    beamGeo,
    arena.trackMaterial(
      new THREE.MeshStandardMaterial({ color: '#FF2E54', emissive: '#E11D48', emissiveIntensity: 0.28 }),
    ),
  );
  beam.position.y = 0.42;
  beam.castShadow = true;
  sweeperGroup.add(beam);
  arena.scene.add(sweeperGroup);

    // Spawn corners match joystick corners (camera looks from +Z, so
  // screen bottom = +Z): P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right.
const spawnCoords: [number, number, number][] = [
    [-2.4, 0.05, 2.4],
    [2.4, 0.05, 2.4],
    [-2.4, 0.05, -2.4],
    [2.4, 0.05, -2.4],
  ];
  const actors = arena.spawnActors(participants, spawnCoords, 0.9);

  const scores: Record<string, number> = {};
  const survivalSeconds: Record<string, number> = {};
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    survivalSeconds[p.playerId] = 0;
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    }
  });

  let discAngle = 0;
  let sweeperAngle = 0;
  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;

  arena.camera.position.set(0, 11.4, 12.2);
  arena.camera.lookAt(0, 0.4, 0);

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    actors.forEach((a) => {
      if (!a.eliminated) {
        scores[a.participant.playerId] = Math.round(survivalSeconds[a.participant.playerId] * 2) + 8;
      } else {
        scores[a.participant.playerId] = Math.round(survivalSeconds[a.participant.playerId] * 2);
      }
    });
    callbacks.onFinish(
      participants.map((p) => ({
        playerId: p.playerId,
        score: scores[p.playerId] ?? 0,
        tieBreaker: Math.round(survivalSeconds[p.playerId] * 10),
      })),
    );
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;
    if (!running) return;

    timeLeft = Math.max(0, timeLeft - dt);
    const discOmega = 0.65 + (MATCH_DURATION - timeLeft) * 0.028;
    const sweepOmega = -1.65 - (MATCH_DURATION - timeLeft) * 0.055;
    discAngle += discOmega * dt;
    sweeperAngle += sweepOmega * dt;
    discGroup.rotation.y = discAngle;
    sweeperGroup.rotation.y = sweeperAngle;

    let aliveCount = 0;
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      if (actor.eliminated) {
        actor.vy -= 19 * dt;
        actor.yOffset += actor.vy * dt;
        actor.group.position.x += actor.vx * dt;
        actor.group.position.z += actor.vz * dt;
        actor.group.position.y = actor.yOffset;
        continue;
      }

      aliveCount += 1;
      survivalSeconds[pid] += dt;
      if (actor.stunTimer > 0) actor.stunTimer -= dt;

      // Platform drag rotation on actor position
      const px = actor.group.position.x;
      const pz = actor.group.position.z;
      const dragVx = -pz * discOmega * 0.65;
      const dragVz = px * discOmega * 0.65;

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
          }
        }
      } else {
        const diff = actor.participant.aiDifficulty;
        const spdMul = diff === 'hard' ? 1.0 : diff === 'normal' ? 0.85 : 0.68;
        // AI stays near safe mid-ring radius ~2.9 and jumps when beam approaches
        const rad = Math.hypot(px, pz) || 1;
        const desiredR = 2.9;
        const radialErr = desiredR - rad;
        mx = ((px / rad) * radialErr * 0.55 - (pz / rad) * 0.45) * spdMul;
        mz = ((pz / rad) * radialErr * 0.55 + (px / rad) * 0.45) * spdMul;
        const pAng = Math.atan2(pz, px);
        const beamRel = Math.abs(Math.atan2(Math.sin(pAng + sweeperAngle), Math.cos(pAng + sweeperAngle)));
        if ((beamRel < 0.48 || Math.abs(beamRel - Math.PI) < 0.48) && actor.grounded && diff !== 'easy') {
          wantJump = true;
        }
      }

      if (wantJump && actor.grounded && actor.stunTimer <= 0) {
        actor.vy = 7.4;
        actor.grounded = false;
        audioManager.play('jump');
      }

      if (!actor.grounded || actor.yOffset > 0) {
        actor.vy -= 19 * dt;
        actor.yOffset += actor.vy * dt;
        if (actor.yOffset <= 0) {
          actor.yOffset = 0;
          actor.vy = 0;
          actor.grounded = true;
        }
      }

      const len = Math.hypot(mx, mz);
      const runSpd = actor.stunTimer > 0 ? 1.8 : 4.9;
      if (len > 0.05) {
        actor.vx = (mx / len) * runSpd * Math.min(1, len);
        actor.vz = (mz / len) * runSpd * Math.min(1, len);
        actor.headingYaw = Math.atan2(actor.vx, actor.vz);
      } else {
        actor.vx *= 0.8;
        actor.vz *= 0.8;
      }

      actor.group.position.x += (actor.vx + dragVx) * dt;
      actor.group.position.z += (actor.vz + dragVz) * dt;
      actor.group.position.y = 0.05 + actor.yOffset;

      // Hub push-out
      const rad = Math.hypot(actor.group.position.x, actor.group.position.z);
      if (rad < 1.1) {
        actor.group.position.x *= 1.1 / Math.max(0.1, rad);
        actor.group.position.z *= 1.1 / Math.max(0.1, rad);
      }

      // Sweeper beam line-distance hit check if low
      if (actor.yOffset < 0.55) {
        const bx = Math.cos(-sweeperAngle);
        const bz = Math.sin(-sweeperAngle);
        const proj = actor.group.position.x * bx + actor.group.position.z * bz;
        const perp = Math.abs(-actor.group.position.x * bz + actor.group.position.z * bx);
        if (Math.abs(proj) < DISC_R && perp < 0.45 && actor.stunTimer <= 0) {
          actor.stunTimer = 0.5;
          const knockDir = proj >= 0 ? 1 : -1;
          actor.vx = -bz * knockDir * 8.5;
          actor.vz = bx * knockDir * 8.5;
          actor.vy = 4.2;
          actor.grounded = false;
          audioManager.play('fall');
          arena.spawnBurst(actor.group.position, '#FF2E54', 8);
        }
      }

      // Edge fall-off elimination
      if (Math.hypot(actor.group.position.x, actor.group.position.z) > DISC_R + 0.15) {
        actor.eliminated = true;
        actor.vy = 2.0;
        actor.ringMesh.visible = false;
        audioManager.play('fall');
        arena.setActorAnimation(actor, 'fall');
      } else {
        arena.setActorAnimation(
          actor,
          actor.stunTimer > 0 ? 'fall' : !actor.grounded ? 'jump' : len > 0.1 ? 'run' : 'idle',
        );
      }

      scores[pid] = Math.round(survivalSeconds[pid] * 2);
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.12) {
      lastHudEmit = 0;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        eliminatedIds: actors.filter((a) => a.eliminated).map((a) => a.participant.playerId),
        statusTag: elapsed > 12 ? '雙倍轉速加速！' : '跳躍閃避旋轉橫桿',
      });
    }

    if (timeLeft <= 0 || (actors.length > 1 && aliveCount <= 1)) {
      finishMatch();
    }
  });

  return {
    startPlay: () => {
      running = true;
    },
    resumeAfterHandoff: () => {},
    setHumanInput: (playerId, input) => {
      humanInputs.set(playerId, input);
    },
    dispose: () => {
      arena.dispose();
    },
  };
}
