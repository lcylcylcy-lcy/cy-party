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
import {
  box,
  bush,
  cloud,
  cone,
  cyl,
  flag,
  hills,
  ringTrim,
  sphere,
  torus,
  tree,
} from '../scenes/DecorKit';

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

  // --- Rescue-camp set dressing (visual only; delivery radius 1.8 at the
  // centre and the ARENA_R movement clamp are unchanged) ---
  const add = (...objs: THREE.Object3D[]) => objs.forEach((o) => arena.scene.add(o));

  // Outer meadow the camp sits on, distant hills and two back clouds.
  const outer = cyl(arena, 19, 19, 0.5, '#86EFAC', 0, -0.29, -2, 36, 0.9);
  outer.castShadow = false;
  add(outer, hills(arena, 25, '#6EE7A0', 5));
  add(cloud(arena, -10, 7.5, -13, 1.7), cloud(arena, 10.5, 8.5, -14, 1.4));

  // Mown-stripe lawn (canvas texture) + white boundary ring.
  const lawnCanvas = document.createElement('canvas');
  lawnCanvas.width = 512;
  lawnCanvas.height = 512;
  const lctx = lawnCanvas.getContext('2d');
  if (lctx) {
    for (let i = 0; i < 8; i++) {
      lctx.fillStyle = i % 2 === 0 ? '#4ADE80' : '#3ECF72';
      lctx.fillRect(i * 64, 0, 64, 512);
    }
    lctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 90; i++) {
      lctx.beginPath();
      lctx.arc((i * 173) % 512, (i * 271) % 512, 3, 0, Math.PI * 2);
      lctx.fill();
    }
  }
  const lawnTex = arena.trackTexture(new THREE.CanvasTexture(lawnCanvas));
  lawnTex.colorSpace = THREE.SRGBColorSpace;
  lawnTex.anisotropy = 4;
  const lawn = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(ARENA_R, ARENA_R + 0.5, 0.5, 40)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ map: lawnTex, roughness: 0.65 })),
  );
  lawn.position.y = -0.25;
  lawn.receiveShadow = true;
  arena.scene.add(lawn);
  add(ringTrim(arena, ARENA_R - 0.15, '#FFFFFF', 0.04, 0.09));

  // Flat stepping-stone path from the front edge to the rescue tent.
  for (const pz of [2.7, 4.3, 5.9]) {
    const stone = cyl(arena, 0.62, 0.68, 0.07, '#FDE68A', 0, 0.035, pz, 14, 0.85);
    stone.castShadow = false;
    stone.scale.z = 0.78;
    add(stone);
  }

  // Central rescue tent: glowing pad, four corner poles and a striped pyramid
  // roof held high so carriers can walk straight in under it to deliver.
  const barnPad = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(1.75, 1.85, 0.14, 24)),
    arena.trackMaterial(
      new THREE.MeshStandardMaterial({ color: '#FEF08A', emissive: '#CA8A04', emissiveIntensity: 0.2 }),
    ),
  );
  barnPad.position.y = 0.06;
  barnPad.receiveShadow = true;
  arena.scene.add(barnPad);
  add(ringTrim(arena, 1.82, '#EF4444', 0.1, 0.07));

  const tent = new THREE.Group();
  for (const [px, pz] of [[-1.35, -1.35], [1.35, -1.35], [-1.35, 1.35], [1.35, 1.35]] as const) {
    tent.add(cyl(arena, 0.07, 0.09, 2.3, '#E8E8F0', px, 1.15, pz, 8, 0.4));
  }
  const tentRoof = cone(arena, 2.35, 1.15, '#EF4444', 0, 2.85, 0, 4);
  tentRoof.rotation.y = Math.PI / 4;
  tent.add(tentRoof);
  const tentCap = cone(arena, 1.25, 0.62, '#FFFFFF', 0, 3.28, 0, 4);
  tentCap.rotation.y = Math.PI / 4;
  tent.add(tentCap);
  tent.add(sphere(arena, 0.16, '#FFD21F', 0, 3.72, 0));
  // Red-cross sign hanging on the back edge, facing the camera.
  tent.add(box(arena, 0.95, 0.95, 0.09, '#FFFFFF', 0, 1.95, -1.42, 0.5));
  tent.add(box(arena, 0.62, 0.2, 0.06, '#EF4444', 0, 1.95, -1.35, 0.5));
  tent.add(box(arena, 0.2, 0.62, 0.06, '#EF4444', 0, 1.95, -1.35, 0.5));
  add(tent);

  // Life rings hung on the two front tent poles (at the pad corners, clear of
  // the walk-in path). White ring + red straps on the left, plain red on right.
  const lifeRing = new THREE.Group();
  lifeRing.add(torus(arena, 0.42, 0.15, '#FFFFFF', 0, 0, 0));
  for (const [sx, sy] of [[0, 0.42], [0, -0.42], [-0.42, 0], [0.42, 0]] as const) {
    lifeRing.add(box(arena, 0.24, 0.24, 0.34, '#EF4444', sx, sy, 0, 0.5));
  }
  lifeRing.position.set(-1.35, 1.25, 1.5);
  add(lifeRing);
  add(torus(arena, 0.42, 0.15, '#EF4444', 1.35, 1.25, 1.5));

  // Medical supply crates (white box + red cross) outside the back-left rim.
  function medCrate(x: number, z: number, y: number, ry: number): THREE.Group {
    const g = new THREE.Group();
    g.add(box(arena, 0.95, 0.7, 0.95, '#F8FAFC', 0, 0.35, 0, 0.6));
    g.add(box(arena, 0.55, 0.18, 0.06, '#EF4444', 0, 0.38, 0.49, 0.5));
    g.add(box(arena, 0.18, 0.55, 0.06, '#EF4444', 0, 0.38, 0.49, 0.5));
    g.position.set(x, y, z);
    g.rotation.y = ry;
    return g;
  }
  add(medCrate(-8.7, -3.4, -0.04, 0.35), medCrate(-8.55, -3.3, 0.66, -0.15));

  // Stretcher resting outside the right rim: orange bed, pillow, carry poles.
  const stretcher = new THREE.Group();
  stretcher.add(box(arena, 2.1, 0.14, 0.85, '#F97316', 0, 0.52, 0, 0.7));
  stretcher.add(box(arena, 0.5, 0.18, 0.62, '#FFFFFF', -0.68, 0.66, 0, 0.8));
  for (const pz of [-0.48, 0.48]) {
    const pole = cyl(arena, 0.045, 0.045, 2.6, '#9CA3AF', 0, 0.46, pz, 8, 0.35);
    pole.rotation.z = Math.PI / 2;
    stretcher.add(pole);
  }
  for (const px of [-0.8, 0.8]) {
    stretcher.add(box(arena, 0.12, 0.46, 0.8, '#6B7280', px, 0.23, 0, 0.5));
  }
  stretcher.position.set(8.9, -0.04, -0.6);
  stretcher.rotation.y = -0.5;
  add(stretcher);

  // Camp flags, trees and bushes around the outside; front bushes stay low.
  const flagL = flag(arena, -7.6, -6.2, '#EF4444', 1.15);
  const flagR = flag(arena, 7.6, -6.2, '#38BDF8', 1.15);
  flagL.position.y = -0.04;
  flagR.position.y = -0.04;
  add(flagL, flagR);
  const treeL = tree(arena, -10.2, -5.5, '#2FA85C', 1.35);
  const treeR = tree(arena, 10.4, -4.6, '#3DBE6C', 1.2, true);
  treeL.position.y = -0.04;
  treeR.position.y = -0.04;
  add(treeL, treeR);
  const bushL = bush(arena, -8.6, 4.9, '#2FA85C', 1.05);
  const bushR = bush(arena, 8.6, 4.9, '#2FA85C', 1.05);
  bushL.position.y = -0.04;
  bushR.position.y = -0.04;
  add(bushL, bushR);

  // Flower dots sprinkled just inside the rim (flat, walk-over).
  const flowerColors = ['#FF8FAB', '#FFD21F', '#FFFFFF', '#C4B5FD'];
  flowerColors.forEach((color, i) => {
    const a = 0.7 + i * 1.65;
    const flower = sphere(arena, 0.14, color, Math.cos(a) * 6.9, 0.1, Math.sin(a) * 6.9, 0.7);
    flower.scale.y = 0.55;
    flower.castShadow = false;
    add(flower);
  });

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
