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

  // Festive floating terrace
  const floorGeo = arena.trackGeometry(new THREE.CylinderGeometry(ARENA_R, ARENA_R + 0.4, 0.6, 36));
  const floorMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FEF3C7', roughness: 0.45 }),
  );
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.3;
  floor.receiveShadow = true;
  arena.scene.add(floor);

  const ringMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FB7185', roughness: 0.35 }));
  const rimGeo = arena.trackGeometry(new THREE.TorusGeometry(ARENA_R - 0.1, 0.16, 10, 36));
  rimGeo.rotateX(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, ringMat);
  rim.position.y = 0.05;
  arena.scene.add(rim);

    // Spawn corners match joystick corners (camera looks from +Z, so
  // screen bottom = +Z): P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right.
const spawnCoords: [number, number, number][] = [
    [-2.8, 0.05, 2.8],
    [2.8, 0.05, 2.8],
    [-2.8, 0.05, -2.8],
    [2.8, 0.05, -2.8],
  ];
  const actors = arena.spawnActors(participants, spawnCoords, 0.9);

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

  function placeBalloon(b: SkyBalloon): void {
    const r = 1.1 + Math.random() * (ARENA_R - 2.0);
    const a = Math.random() * Math.PI * 2;
    b.x = Math.cos(a) * r;
    b.z = Math.sin(a) * r;
    b.y = b.kind === 'star' ? 1.55 : b.kind === 'gold' ? 1.25 : 0.88;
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
    placeBalloon(b);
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

  arena.camera.position.set(0, 11.4, 12.2);
  arena.camera.lookAt(0, 0.7, 0);

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    callbacks.onFinish(
      participants.map((p) => ({
        playerId: p.playerId,
        score: scores[p.playerId] ?? 0,
      })),
    );
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;

    for (const b of balloons) {
      if (b.active) {
        b.mesh.position.y = b.y + Math.sin(elapsed * 3.2 + b.bobPhase) * 0.16;
      } else {
        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) placeBalloon(b);
      }
    }

    if (!running) return;
    timeLeft = Math.max(0, timeLeft - dt);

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
          }
        }
      } else {
        const diff = actor.participant.aiDifficulty;
        const speedMul = diff === 'hard' ? 1.0 : diff === 'normal' ? 0.85 : 0.65;
        let bestTarget: SkyBalloon | null = null;
        let bestVal = -999;
        for (const b of balloons) {
          if (!b.active || b.kind === 'bomb') continue;
          const dist = Math.hypot(b.x - actor.group.position.x, b.z - actor.group.position.z);
          const val = b.points * (diff === 'hard' ? 1.8 : 1.0) - dist * 0.45;
          if (val > bestVal) {
            bestVal = val;
            bestTarget = b;
          }
        }
        if (bestTarget) {
          const dx = bestTarget.x - actor.group.position.x;
          const dz = bestTarget.z - actor.group.position.z;
          const d = Math.hypot(dx, dz) || 1;
          mx = (dx / d) * speedMul;
          mz = (dz / d) * speedMul;
          if (d < 1.2 && bestTarget.y > 1.1 && actor.grounded) {
            wantJump = true;
          }
        }
      }

      if (wantJump && actor.grounded && actor.stunTimer <= 0) {
        actor.vy = 7.8;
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

      const spd = actor.stunTimer > 0 ? 1.8 : 5.4;
      const len = Math.hypot(mx, mz);
      if (len > 0.05) {
        const scale = Math.min(1, len);
        actor.vx = (mx / len) * spd * scale;
        actor.vz = (mz / len) * spd * scale;
        actor.headingYaw = Math.atan2(actor.vx, actor.vz);
      } else {
        actor.vx *= 0.8;
        actor.vz *= 0.8;
      }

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

      // Balloon pop collision
      const handY = actor.group.position.y + 0.85;
      for (const b of balloons) {
        if (!b.active) continue;
        const dx = actor.group.position.x - b.x;
        const dz = actor.group.position.z - b.z;
        const dy = handY - b.mesh.position.y;
        if (dx * dx + dz * dz < 0.82 * 0.82 && Math.abs(dy) < 0.92) {
          b.active = false;
          b.mesh.visible = false;
          b.respawnTimer = 2.6;
          if (b.kind === 'bomb') {
            scores[pid] = Math.max(0, (scores[pid] ?? 0) - 2);
            actor.stunTimer = 0.85;
            audioManager.play('fall');
            arena.spawnBurst(b.mesh.position, '#475569', 8);
          } else {
            scores[pid] = (scores[pid] ?? 0) + b.points;
            audioManager.play(b.points >= 3 ? 'confirm' : 'coin');
            arena.spawnBurst(b.mesh.position, b.kind === 'star' ? '#38BDF8' : '#FFB800', 10);
          }
        }
      }
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.1) {
      lastHudEmit = 0;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
      });
    }

    if (timeLeft <= 0) finishMatch();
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
