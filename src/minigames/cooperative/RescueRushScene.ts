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

interface StrayPet {
  id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  carrierId: string | null;
  golden: boolean;
  mesh: THREE.Group;
}

export function createRescueRushScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#22C55E',
    skyBottom: '#FEF9C3',
    fogColor: '#BBF7D0',
    fov: 46,
  });

  const ARENA_R = 7.8;
  const MATCH_DURATION = 24;

  // Lush meadow + central safe corral
  const lawn = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(ARENA_R, ARENA_R + 0.5, 0.5, 40)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#4ADE80', roughness: 0.65 })),
  );
  lawn.position.y = -0.25;
  lawn.receiveShadow = true;
  arena.scene.add(lawn);

  const barnPad = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(1.75, 1.85, 0.14, 24)),
    arena.trackMaterial(
      new THREE.MeshStandardMaterial({ color: '#FEF08A', emissive: '#CA8A04', emissiveIntensity: 0.2 }),
    ),
  );
  barnPad.position.y = 0.06;
  arena.scene.add(barnPad);

  const barnRoof = new THREE.Mesh(
    arena.trackGeometry(new THREE.ConeGeometry(1.1, 0.8, 4)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.45 })),
  );
  barnRoof.position.y = 2.05;
  barnRoof.rotation.y = Math.PI / 4;
  arena.scene.add(barnRoof);

    // Spawn corners match joystick corners (camera looks from +Z, so
  // screen bottom = +Z): P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right.
const spawnCoords: [number, number, number][] = [
    [-2.0, 0.05, 2.0],
    [2.0, 0.05, 2.0],
    [-2.0, 0.05, -2.0],
    [2.0, 0.05, -2.0],
  ];
  const actors = arena.spawnActors(participants, spawnCoords, 0.9);

  // Cute 3D Little Chicks / Bunnies to rescue
  const pets: StrayPet[] = [];
  const bodyGeo = arena.trackGeometry(new THREE.SphereGeometry(0.32, 12, 10));
  const headGeo = arena.trackGeometry(new THREE.SphereGeometry(0.22, 10, 8));
  const whiteMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.3 }));
  const goldMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FACC15', emissive: '#D97706', emissiveIntensity: 0.35 }),
  );

  function respawnPet(pet: StrayPet): void {
    const a = Math.random() * Math.PI * 2;
    const r = 3.2 + Math.random() * (ARENA_R - 4.0);
    pet.x = Math.cos(a) * r;
    pet.z = Math.sin(a) * r;
    pet.vx = (Math.random() - 0.5) * 1.4;
    pet.vz = (Math.random() - 0.5) * 1.4;
    pet.carrierId = null;
    pet.mesh.position.set(pet.x, 0.3, pet.z);
  }

  for (let i = 0; i < 8; i++) {
    const golden = i < 2;
    const g = new THREE.Group();
    const b = new THREE.Mesh(bodyGeo, golden ? goldMat : whiteMat);
    b.castShadow = true;
    const h = new THREE.Mesh(headGeo, golden ? goldMat : whiteMat);
    h.position.set(0, 0.34, 0.14);
    g.add(b, h);
    arena.scene.add(g);
    const pet: StrayPet = { id: i, x: 0, z: 0, vx: 0, vz: 0, carrierId: null, golden, mesh: g };
    respawnPet(pet);
    pets.push(pet);
  }

  const scores: Record<string, number> = {};
  let teamRescued = 0;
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
  arena.camera.lookAt(0, 0.4, 0);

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
    if (!running) return;
    timeLeft = Math.max(0, timeLeft - dt);

    // Move uncarried pets gently
    for (const pet of pets) {
      if (pet.carrierId) continue;
      pet.x += pet.vx * dt;
      pet.z += pet.vz * dt;
      const rad = Math.hypot(pet.x, pet.z);
      if (rad > ARENA_R - 0.8 || rad < 2.2) {
        pet.vx *= -1;
        pet.vz *= -1;
      }
      pet.mesh.position.set(pet.x, 0.3 + Math.abs(Math.sin(elapsed * 5 + pet.id)) * 0.12, pet.z);
    }

    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const carrying = pets.find((pt) => pt.carrierId === pid) ?? null;

      let mx = 0;
      let mz = 0;
      let wantGrab = false;

      if (actor.participant.controlType === 'human') {
        const inp = humanInputs.get(pid);
        if (inp) {
          mx = inp.moveX;
          mz = inp.moveY;
          const prev = lastActionCounts.get(pid) ?? 0;
          if (inp.actionTriggerCount > prev) {
            lastActionCounts.set(pid, inp.actionTriggerCount);
            wantGrab = true;
          }
        }
      } else {
        const diff = actor.participant.aiDifficulty;
        const spdMul = diff === 'hard' ? 1.0 : diff === 'normal' ? 0.85 : 0.68;
        if (carrying) {
          // Return pet to center barn
          const dx = -actor.group.position.x;
          const dz = -actor.group.position.z;
          const d = Math.hypot(dx, dz) || 1;
          mx = (dx / d) * spdMul;
          mz = (dz / d) * spdMul;
        } else {
          let bestPet: StrayPet | null = null;
          let minD = 99;
          for (const pt of pets) {
            if (pt.carrierId) continue;
            const d = Math.hypot(pt.x - actor.group.position.x, pt.z - actor.group.position.z);
            if (d < minD) {
              minD = d;
              bestPet = pt;
            }
          }
          if (bestPet) {
            const dx = bestPet.x - actor.group.position.x;
            const dz = bestPet.z - actor.group.position.z;
            const d = Math.hypot(dx, dz) || 1;
            mx = (dx / d) * spdMul;
            mz = (dz / d) * spdMul;
            if (minD < 1.0) wantGrab = true;
          }
        }
      }

      const spd = carrying ? 4.55 : 5.5;
      const len = Math.hypot(mx, mz);
      if (len > 0.05) {
        actor.vx = (mx / len) * spd * Math.min(1, len);
        actor.vz = (mz / len) * spd * Math.min(1, len);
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
      arena.setActorAnimation(actor, len > 0.1 ? 'run' : 'idle');

      // Pick up stray pet on touch or action button
      if (!carrying) {
        for (const pt of pets) {
          if (pt.carrierId) continue;
          const d = Math.hypot(pt.x - actor.group.position.x, pt.z - actor.group.position.z);
          if (d < (wantGrab ? 1.25 : 0.78)) {
            pt.carrierId = pid;
            audioManager.play('tap');
            break;
          }
        }
      } else {
        carrying.mesh.position.set(actor.group.position.x, 1.32, actor.group.position.z);
        // Deliver into central barn corral
        if (Math.hypot(actor.group.position.x, actor.group.position.z) < 1.8) {
          const pts = carrying.golden ? 4 : 2;
          scores[pid] = (scores[pid] ?? 0) + pts;
          teamRescued += 1;
          audioManager.play('celebrate');
          arena.spawnBurst(new THREE.Vector3(0, 1.0, 0), carrying.golden ? '#FFD21F' : '#4ADE80', 10);
          respawnPet(carrying);
        }
      }
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.12) {
      lastHudEmit = 0;
      const teamTotal = Object.values(scores).reduce((a, b) => a + b, 0);
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        teamScore: teamTotal,
        objectiveLabel: `協力救援 ${teamRescued} 隻`,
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
