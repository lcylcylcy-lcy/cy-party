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
import { box, cloud, cone, cyl, flag, hills, lollipop, mat, mushroom, ringTrim, sphere, torus } from '../scenes/DecorKit';

interface SlimeInvader {
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  speed: number;
  points: number;
  active: boolean;
  mesh: THREE.Mesh;
}

interface CandyTurret {
  x: number;
  z: number;
  ownerId: string | null;
  level: number;
  fireCooldown: number;
  padMat: THREE.MeshStandardMaterial;
  barrel: THREE.Mesh;
}

export function createCandyTowerDefenseScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#1E1B4B',
    skyBottom: '#FDE68A',
    fogColor: '#C4B5FD',
    fov: 46,
  });

  const ARENA_R = 7.8;
  const MATCH_DURATION = 24;

  // Courtyard & Central Candy Cake Citadel
  const floorGeo = arena.trackGeometry(new THREE.CylinderGeometry(ARENA_R, ARENA_R + 0.5, 0.5, 40));
  const floorMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FEF3C7', roughness: 0.6 }));
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.26;
  floor.receiveShadow = true;
  arena.scene.add(floor);

  const cakeBase = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(1.15, 1.3, 1.1, 20)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#F472B6', roughness: 0.35 })),
  );
  cakeBase.position.y = 0.55;
  cakeBase.castShadow = true;
  arena.scene.add(cakeBase);

  const cakeCrown = new THREE.Mesh(
    arena.trackGeometry(new THREE.SphereGeometry(0.45, 14, 10)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FF2E54', roughness: 0.25 })),
  );
  cakeCrown.position.y = 1.32;
  arena.scene.add(cakeCrown);


  // --- Decor: candy kingdom (inside arena only flat paths; props outside r=8) ---
  const outer = cyl(arena, 17, 17.6, 0.55, '#4ADE80', 0, -0.79, 0, 44, 0.9);
  outer.castShadow = false;
  arena.scene.add(outer, ringTrim(arena, ARENA_R + 0.25, '#FF4D8D', -0.02, 0.14));
  arena.scene.add(hills(arena, 25, '#86EFAC', 6));
  arena.scene.add(cloud(arena, -12, 8.6, -10, 1.5), cloud(arena, 12, 9.6, -9, 1.7));
  // flat candy paths from the four gates to the citadel + plaza rings
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const path = box(arena, 1.15, 0.04, 6.1, i % 2 ? '#FBCFE8' : '#FDE68A',
      Math.sin(a) * 4.65, 0.005, Math.cos(a) * 4.65, 0.7);
    path.rotation.y = a;
    path.castShadow = false;
    arena.scene.add(path);
  }
  arena.scene.add(ringTrim(arena, 5.9, '#F9A8D4', 0.01, 0.07));
  // citadel icing: rim ring, drip blobs, door, lit windows, mini flag
  const icing = torus(arena, 1.22, 0.14, '#FFFFFF', 0, 1.08, 0);
  icing.rotation.x = Math.PI / 2;
  arena.scene.add(icing);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    arena.scene.add(sphere(arena, 0.17, '#FFFFFF', Math.cos(a) * 1.24, 0.92, Math.sin(a) * 1.24, 0.4));
  }
  arena.scene.add(box(arena, 0.52, 0.78, 0.12, '#92400E', 0, 0.4, 1.27, 0.7));
  for (const sx of [-1, 1]) {
    const win = box(arena, 0.26, 0.34, 0.1, '#FDE68A', sx * 0.72, 0.72, 1.08, 0.3);
    win.material = mat(arena, '#FDE68A', 0.3, { emissive: '#FACC15', emissiveIntensity: 0.8 });
    win.rotation.y = sx * 0.6;
    arena.scene.add(win);
  }
  const citadelFlag = flag(arena, 0.62, -0.35, '#FF2E54', 0.62);
  citadelFlag.position.y = 1.05;
  arena.scene.add(citadelFlag);
  // castle gate at the back (-Z): twin towers + arch + flag
  for (const sx of [-1, 1]) {
    arena.scene.add(cyl(arena, 0.62, 0.75, 3.1, '#FFF3E0', sx * 1.7, 1.05, -8.9, 14));
    arena.scene.add(cone(arena, 0.92, 1.25, '#FF4D8D', sx * 1.7, 3.2, -8.9, 14));
    arena.scene.add(sphere(arena, 0.17, '#FFD21F', sx * 1.7, 3.95, -8.9, 0.3));
  }
  arena.scene.add(box(arena, 4.1, 0.75, 0.8, '#F9A8D4', 0, 2.85, -8.9, 0.6));
  const gateFlag = flag(arena, 0, -8.9, '#38BDF8', 0.8);
  gateFlag.position.y = 3.2;
  arena.scene.add(gateFlag);
  // lollipop trees + low mushrooms around the outside (front pair stays low)
  arena.scene.add(
    lollipop(arena, -9.2, -3.6, '#FF4D8D', 1.15),
    lollipop(arena, 9.2, -3.6, '#38BDF8', 1.15),
    lollipop(arena, -9.4, 2.6, '#A78BFA', 1.0),
    lollipop(arena, 9.4, 2.6, '#FFB800', 1.0),
  );
  arena.scene.add(mushroom(arena, -6.9, 7.4, '#FF4D6D', 0.85), mushroom(arena, 6.9, 7.4, '#38BDF8', 0.85));

  // 4 Defense Turret Pads around Citadel
  const turretCoords: [number, number][] = [
    [-2.6, -2.6],
    [2.6, -2.6],
    [-2.6, 2.6],
    [2.6, 2.6],
  ];
  const padGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.65, 0.72, 0.14, 16));
  const barrelGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.22, 0.28, 0.7, 12));
  const barrelMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#64748B', metalness: 0.4, roughness: 0.3 }));

  const turrets: CandyTurret[] = turretCoords.map(([tx, tz]) => {
    const padMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.4 }));
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(tx, 0.06, tz);
    arena.scene.add(pad);

    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.position.set(tx, 0.42, tz);
    barrel.visible = false;
    // candy-castle tower dressing as barrel children: hidden until built,
    // and it grows automatically with the existing level scale-up.
    const towerBody = cyl(arena, 0.48, 0.56, 0.85, '#FFF3E0', 0, -0.08, 0, 14);
    const towerRoof = cone(arena, 0.68, 0.8, '#FF4D8D', 0, 0.78, 0, 14);
    const towerTip = sphere(arena, 0.15, '#FFD21F', 0, 1.28, 0, 0.3);
    const towerTrim = torus(arena, 0.5, 0.07, '#F472B6', 0, 0.36, 0);
    towerTrim.rotation.x = Math.PI / 2;
    barrel.add(towerBody, towerRoof, towerTip, towerTrim);
    const padRing = ringTrim(arena, 0.78, '#F9A8D4', 0.02, 0.06);
    padRing.position.set(tx, 0.02, tz);
    arena.scene.add(padRing);
    arena.scene.add(barrel);
    return { x: tx, z: tz, ownerId: null, level: 0, fireCooldown: 0, padMat, barrel };
  });

    // Spawn corners match joystick corners (camera looks from +Z, so
  // screen bottom = +Z): P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right.
const spawnCoords: [number, number, number][] = [
    [-2.0, 0.05, 2.0],
    [2.0, 0.05, 2.0],
    [-2.0, 0.05, -2.0],
    [2.0, 0.05, -2.0],
  ];
  const actors = arena.spawnActors(participants, spawnCoords, 0.88);

  const scores: Record<string, number> = {};
  const attackCooldowns: Record<string, number> = {};
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    attackCooldowns[p.playerId] = 0;
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    }
  });

  // Slime invaders
  const slimes: SlimeInvader[] = [];
  const slimeGeo = arena.trackGeometry(new THREE.SphereGeometry(0.45, 14, 10));
  const slimeNormalMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#84CC16', roughness: 0.3 }));
  const slimeBossMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#A855F7', roughness: 0.28 }));
  let spawnTimer = 0.5;
  let citadelHp = 100;

  function spawnSlime(): void {
    const ang = Math.random() * Math.PI * 2;
    const isBoss = Math.random() < 0.25;
    const mesh = new THREE.Mesh(slimeGeo, isBoss ? slimeBossMat : slimeNormalMat);
    mesh.scale.setScalar(isBoss ? 1.35 : 0.95);
    const sx = Math.cos(ang) * (ARENA_R - 0.3);
    const sz = Math.sin(ang) * (ARENA_R - 0.3);
    mesh.position.set(sx, 0.38, sz);
    mesh.castShadow = true;
    arena.scene.add(mesh);
    slimes.push({
      x: sx,
      z: sz,
      hp: isBoss ? 3 : 1,
      maxHp: isBoss ? 3 : 1,
      speed: isBoss ? 1.15 : 1.75,
      points: isBoss ? 5 : 2,
      active: true,
      mesh,
    });
  }

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;

  arena.camera.position.set(0, 11.8, 12.6);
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
    spawnTimer -= dt;
    if (spawnTimer <= 0 && slimes.filter((s) => s.active).length < 11) {
      spawnTimer = 1.05;
      spawnSlime();
    }

    // Active Turrets auto-fire at closest slime
    for (const tur of turrets) {
      if (tur.level <= 0 || !tur.ownerId) continue;
      tur.fireCooldown -= dt;
      if (tur.fireCooldown <= 0) {
        let nearest: SlimeInvader | null = null;
        let minD = 5.4;
        for (const s of slimes) {
          if (!s.active) continue;
          const d = Math.hypot(s.x - tur.x, s.z - tur.z);
          if (d < minD) {
            minD = d;
            nearest = s;
          }
        }
        if (nearest) {
          tur.fireCooldown = Math.max(0.75, 1.7 - tur.level * 0.32);
          nearest.hp -= 1;
          arena.spawnBurst(nearest.mesh.position, '#38BDF8', 6);
          if (nearest.hp <= 0) {
            nearest.active = false;
            nearest.mesh.visible = false;
            scores[tur.ownerId] = (scores[tur.ownerId] ?? 0) + nearest.points;
            audioManager.play('coin');
          }
        }
      }
    }

    // Move slimes toward center citadel
    for (const s of slimes) {
      if (!s.active) continue;
      const dist = Math.hypot(s.x, s.z) || 1;
      s.x -= (s.x / dist) * s.speed * dt;
      s.z -= (s.z / dist) * s.speed * dt;
      s.mesh.position.set(s.x, 0.38 + Math.abs(Math.sin(elapsed * 6 + s.x)) * 0.14, s.z);
      if (dist < 1.35) {
        s.active = false;
        s.mesh.visible = false;
        citadelHp = Math.max(0, citadelHp - (s.maxHp > 1 ? 15 : 8));
        audioManager.play('fall');
        arena.spawnBurst(new THREE.Vector3(0, 1.0, 0), '#FF2E54', 8);
      }
    }

    // Player movement & slam / turret activation
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      if (attackCooldowns[pid] > 0) attackCooldowns[pid] -= dt;

      let mx = 0;
      let mz = 0;
      let wantAction = false;

      if (actor.participant.controlType === 'human') {
        const inp = humanInputs.get(pid);
        if (inp) {
          mx = inp.moveX;
          mz = inp.moveY;
          const prev = lastActionCounts.get(pid) ?? 0;
          if (inp.actionTriggerCount > prev) {
            lastActionCounts.set(pid, inp.actionTriggerCount);
            wantAction = true;
          }
        }
      } else {
        const diff = actor.participant.aiDifficulty;
        const spdMul = diff === 'hard' ? 1.0 : diff === 'normal' ? 0.85 : 0.65;
        // AI claims an unclaimed turret first, then hunts closest slime
        const emptyTurret = turrets.find((t) => t.level === 0);
        let tx = 0;
        let tz = 0;
        let hasTarget = false;
        if (emptyTurret && diff !== 'easy') {
          tx = emptyTurret.x;
          tz = emptyTurret.z;
          hasTarget = true;
          if (Math.hypot(tx - actor.group.position.x, tz - actor.group.position.z) < 0.9) {
            wantAction = true;
          }
        } else {
          let bestS: SlimeInvader | null = null;
          let minD = 99;
          for (const s of slimes) {
            if (!s.active) continue;
            const d = Math.hypot(s.x - actor.group.position.x, s.z - actor.group.position.z);
            if (d < minD) {
              minD = d;
              bestS = s;
            }
          }
          if (bestS) {
            tx = bestS.x;
            tz = bestS.z;
            hasTarget = true;
            if (minD < 1.35 && attackCooldowns[pid] <= 0) wantAction = true;
          }
        }
        if (hasTarget) {
          const dx = tx - actor.group.position.x;
          const dz = tz - actor.group.position.z;
          const d = Math.hypot(dx, dz) || 1;
          mx = (dx / d) * spdMul;
          mz = (dz / d) * spdMul;
        }
      }

      if (wantAction && attackCooldowns[pid] <= 0) {
        attackCooldowns[pid] = 0.55;
        // Check if standing on turret pad
        let usedTurret = false;
        for (const tur of turrets) {
          if (Math.hypot(actor.group.position.x - tur.x, actor.group.position.z - tur.z) < 1.0) {
            tur.ownerId = pid;
            tur.level = Math.min(3, tur.level + 1);
            tur.padMat.color.set(actor.participant.colorHex);
            tur.barrel.visible = true;
            tur.barrel.scale.setScalar(0.85 + tur.level * 0.16);
            usedTurret = true;
            audioManager.play('shop');
            arena.spawnBurst(new THREE.Vector3(tur.x, 0.6, tur.z), actor.participant.colorHex, 10);
            break;
          }
        }
        if (!usedTurret) {
          // Candy slam AOE against nearby slimes
          actor.vy = 4.8;
          actor.grounded = false;
          audioManager.play('jump');
          for (const s of slimes) {
            if (!s.active) continue;
            if (Math.hypot(s.x - actor.group.position.x, s.z - actor.group.position.z) < 1.7) {
              s.hp -= 1;
              arena.spawnBurst(s.mesh.position, '#FFB800', 8);
              if (s.hp <= 0) {
                s.active = false;
                s.mesh.visible = false;
                scores[pid] = (scores[pid] ?? 0) + s.points;
                audioManager.play('coin');
              }
            }
          }
        }
      }

      if (!actor.grounded || actor.yOffset > 0) {
        actor.vy -= 18 * dt;
        actor.yOffset += actor.vy * dt;
        if (actor.yOffset <= 0) {
          actor.yOffset = 0;
          actor.vy = 0;
          actor.grounded = true;
        }
      }

      const len = Math.hypot(mx, mz);
      const spd = 5.2;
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
      } else if (rad < 1.55) {
        actor.group.position.x *= 1.55 / Math.max(0.1, rad);
        actor.group.position.z *= 1.55 / Math.max(0.1, rad);
      }
      actor.group.position.y = 0.05 + actor.yOffset;
      arena.setActorAnimation(actor, !actor.grounded ? 'jump' : len > 0.1 ? 'run' : 'idle');
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.12) {
      lastHudEmit = 0;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        statusTag: `蛋糕城牆 HP ${citadelHp}%`,
      });
    }

    if (timeLeft <= 0 || citadelHp <= 0) finishMatch();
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
