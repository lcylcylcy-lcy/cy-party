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
import { barrel, box, bush, cloud, cone, crate, cyl, flag, ringTrim, sphere, star } from '../scenes/DecorKit';

interface DigMound {
  x: number;
  z: number;
  kind: 'chest' | 'gem' | 'coin' | 'crab';
  points: number;
  active: boolean;
  respawnTimer: number;
  mesh: THREE.Mesh;
  beaconRing: THREE.Mesh;
}

export function createTreasureHuntScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#0369A1',
    skyBottom: '#FDE68A',
    fogColor: '#BAE6FD',
    fov: 46,
  });

  const ISLAND_R = 7.8;
  const MATCH_DURATION = 24;

  // Tropical sea & golden sand ruin cove
  const sea = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(26, 26, 0.4, 36)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#0EA5E9', roughness: 0.22 })),
  );
  sea.position.y = -0.9;
  arena.scene.add(sea);

  const sand = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(ISLAND_R, ISLAND_R + 0.7, 0.6, 40)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.65 })),
  );
  sand.position.y = -0.25;
  sand.receiveShadow = true;
  arena.scene.add(sand);

  // Ancient stone ruin pillars around cove
  const pillarGeo = arena.trackGeometry(new THREE.BoxGeometry(0.75, 1.8, 0.75));
  const pillarMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.7 }));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const p = new THREE.Mesh(pillarGeo, pillarMat);
    p.position.set(Math.cos(a) * (ISLAND_R - 0.8), 0.9, Math.sin(a) * (ISLAND_R - 0.8));
    p.castShadow = true;
    arena.scene.add(p);
  }

  // Dig mounds
  const mounds: DigMound[] = [];
  const moundGeo = arena.trackGeometry(new THREE.SphereGeometry(0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5));
  const moundMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#D97706', roughness: 0.75 }));
  const ringGeo = arena.trackGeometry(new THREE.RingGeometry(0.58, 0.78, 24));
  ringGeo.rotateX(-Math.PI / 2);

  function placeMound(m: DigMound): void {
    const r = 1.2 + Math.random() * (ISLAND_R - 2.3);
    const a = Math.random() * Math.PI * 2;
    m.x = Math.cos(a) * r;
    m.z = Math.sin(a) * r;
    m.active = true;
    m.mesh.visible = true;
    m.mesh.position.set(m.x, 0.04, m.z);
    m.beaconRing.visible = m.kind === 'chest' || m.kind === 'gem';
    m.beaconRing.position.set(m.x, 0.07, m.z);
  }

  for (let i = 0; i < 14; i++) {
    const kind: DigMound['kind'] =
      i < 2 ? 'chest' : i < 6 ? 'gem' : i < 9 ? 'crab' : 'coin';
    const points = kind === 'chest' ? 6 : kind === 'gem' ? 4 : kind === 'coin' ? 2 : -1;
    const mesh = new THREE.Mesh(moundGeo, moundMat);
    mesh.castShadow = true;
    arena.scene.add(mesh);
    const ringMat = arena.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: kind === 'chest' ? '#FFD21F' : '#38BDF8',
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
      }),
    );
    const beaconRing = new THREE.Mesh(ringGeo, ringMat);
    arena.scene.add(beaconRing);
    const mound: DigMound = { x: 0, z: 0, kind, points, active: true, respawnTimer: 0, mesh, beaconRing };
    placeMound(mound);
    mounds.push(mound);
  }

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
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    }
  });

  // --- Pirate cove decor: palms, treasure chest, crates/barrels, flags, rocks ---
  // Props hug the island rim or sit in the shallows; foreground (+Z) items stay low.
  arena.scene.add(
    ringTrim(arena, ISLAND_R + 0.6, '#FFFFFF', -0.6, 0.13),
    ringTrim(arena, 9.7, '#7DD3FC', -0.65, 0.08),
  );
  // Distant green islets on the horizon
  const isletL = sphere(arena, 4.5, '#34D399', -16, -0.9, -15, 0.9);
  isletL.scale.y = 0.32;
  const isletR = sphere(arena, 3.8, '#34D399', 15.5, -0.9, -17, 0.9);
  isletR.scale.y = 0.32;
  arena.scene.add(isletL, isletR, cone(arena, 1.6, 2.2, '#1E7A46', -16, 0.6, -15, 9));
  arena.scene.add(cloud(arena, -11, 8.5, -13, 1.25), cloud(arena, 11, 9.5, -14, 1.25));
  // Palm trees: tilted trunk, flattened-sphere fronds, coconuts (back rim only)
  function palm(x: number, z: number, tilt: number): THREE.Group {
    const g = new THREE.Group();
    const trunk = cyl(arena, 0.15, 0.23, 2.7, '#A9713D', 0, 1.35, 0, 9, 0.85);
    trunk.rotation.z = tilt;
    g.add(trunk);
    const topX = -Math.sin(tilt) * 1.35;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const frond = sphere(arena, 0.55, '#2FA85C', topX + Math.cos(a) * 0.78, 2.78, Math.sin(a) * 0.78, 0.7);
      frond.scale.set(1.9, 0.18, 0.45);
      frond.rotation.y = -a;
      g.add(frond);
    }
    g.add(
      sphere(arena, 0.16, '#6B3F1D', topX - 0.18, 2.55, 0.12),
      sphere(arena, 0.16, '#6B3F1D', topX + 0.2, 2.52, -0.1),
    );
    g.position.set(x, -0.25, z);
    return g;
  }
  arena.scene.add(palm(-6.7, -4.3, 0.16), palm(6.8, -3.9, -0.14));
  // Open treasure chest with gold coins on the back rim
  const chest = new THREE.Group();
  const chestLid = box(arena, 1.15, 0.34, 0.8, '#6B3F1D', 0, 0.82, -0.1, 0.75);
  chestLid.rotation.x = -0.2;
  chest.add(
    box(arena, 1.1, 0.65, 0.75, '#8A5A33', 0, 0.33, 0, 0.75),
    chestLid,
    box(arena, 0.22, 0.72, 0.82, '#FFD21F', 0, 0.36, 0, 0.35),
    sphere(arena, 0.14, '#FFD21F', 0, 0.62, 0.45, 0.3),
    sphere(arena, 0.16, '#FFD21F', -0.3, 0.72, 0.08, 0.3),
    sphere(arena, 0.16, '#FFB800', 0.05, 0.78, 0.14, 0.3),
    sphere(arena, 0.16, '#FFD21F', 0.38, 0.7, 0.05, 0.3),
  );
  chest.position.set(-2.9, 0.05, -6.55);
  chest.rotation.y = 0.45;
  arena.scene.add(chest, star(arena, -2.9, 2.1, -6.55, 0.7));
  // Pirate flags on the back rim (black flag gets a white skull dot)
  const pirateFlag = flag(arena, 5.3, -5.1, '#1E293B');
  pirateFlag.add(sphere(arena, 0.15, '#FFFFFF', 0.45, 2.35, 0.1));
  const redFlag = flag(arena, -5.5, -4.9, '#FF2E54');
  redFlag.add(sphere(arena, 0.13, '#FFD21F', 0.45, 2.35, 0.1));
  arena.scene.add(pirateFlag, redFlag);
  arena.scene.add(bush(arena, 3.9, -6.3, '#2FA85C', 0.9));
  // Crates & barrels: low stacks at the front-side rim
  const rimProps: THREE.Group[] = [
    crate(arena, 6.6, 4.4, 0.75, 0.4),
    barrel(arena, 7.5, 2.9, '#A9713D', 0.9),
    barrel(arena, -7.5, 3.1, '#A9713D', 0.9),
    crate(arena, -6.5, 4.5, 0.65, -0.3),
  ];
  for (const prop of rimProps) {
    prop.position.y = -0.18;
    arena.scene.add(prop);
  }
  // Rocks in the shallows around the island (foreground ones low)
  const rockSpots: [number, number, number][] = [
    [-8.8, 1.5, 0.8], [8.9, 0.8, 0.7], [-5.5, 7.2, 0.55], [5.8, 7.0, 0.6],
    [-3.0, -8.7, 0.85], [3.4, -8.5, 0.75], [9.2, -4.5, 0.8],
  ];
  rockSpots.forEach(([rx, rz, rr], i) => {
    const rock = sphere(arena, rr, i % 2 === 0 ? '#94A3B8' : '#CBD5E1', rx, -0.55, rz, 0.9);
    rock.scale.y = 0.55;
    arena.scene.add(rock);
  });
  // Shells scattered on the sand near the rim
  const shellColors = ['#FF8FAB', '#FFFFFF', '#FF8A3D', '#FF8FAB', '#FFFFFF', '#FFD21F'];
  [[-4.8, 5.6], [4.9, 5.4], [-6.2, 1.8], [6.3, 1.2], [-1.8, 6.9], [2.2, 6.8]].forEach(([sx, sz], i) => {
    const shell = sphere(arena, 0.16, shellColors[i], sx, 0.1, sz, 0.5);
    shell.scale.y = 0.4;
    arena.scene.add(shell);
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

    for (const m of mounds) {
      if (m.active && m.beaconRing.visible) {
        m.beaconRing.scale.setScalar(1 + Math.sin(elapsed * 5 + m.x) * 0.14);
      } else if (!m.active) {
        m.respawnTimer -= dt;
        if (m.respawnTimer <= 0) placeMound(m);
      }
    }

    if (!running) return;
    timeLeft = Math.max(0, timeLeft - dt);

    for (const actor of actors) {
      const pid = actor.participant.playerId;
      if (actor.stunTimer > 0) actor.stunTimer -= dt;

      let mx = 0;
      let mz = 0;
      let wantDig = false;

      if (actor.participant.controlType === 'human') {
        const inp = humanInputs.get(pid);
        if (inp) {
          mx = inp.moveX;
          mz = inp.moveY;
          const prev = lastActionCounts.get(pid) ?? 0;
          if (inp.actionTriggerCount > prev) {
            lastActionCounts.set(pid, inp.actionTriggerCount);
            wantDig = true;
          }
        }
      } else {
        const diff = actor.participant.aiDifficulty;
        const spdMul = diff === 'hard' ? 1.0 : diff === 'normal' ? 0.85 : 0.68;
        let bestM: DigMound | null = null;
        let bestVal = -999;
        for (const m of mounds) {
          if (!m.active) continue;
          if (diff === 'hard' && m.kind === 'crab') continue;
          const d = Math.hypot(m.x - actor.group.position.x, m.z - actor.group.position.z);
          const v = (m.kind === 'chest' ? 6 : m.kind === 'gem' ? 4 : 2) - d * 0.45;
          if (v > bestVal) {
            bestVal = v;
            bestM = m;
          }
        }
        if (bestM) {
          const dx = bestM.x - actor.group.position.x;
          const dz = bestM.z - actor.group.position.z;
          const d = Math.hypot(dx, dz) || 1;
          mx = (dx / d) * spdMul;
          mz = (dz / d) * spdMul;
          if (d < 0.95) wantDig = true;
        }
      }

      const spd = actor.stunTimer > 0 ? 1.8 : 5.3;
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
      if (rad > ISLAND_R - 0.55) {
        actor.group.position.x *= (ISLAND_R - 0.55) / rad;
        actor.group.position.z *= (ISLAND_R - 0.55) / rad;
      }

      if (wantDig && actor.stunTimer <= 0) {
        let dug = false;
        for (const m of mounds) {
          if (!m.active) continue;
          if (Math.hypot(m.x - actor.group.position.x, m.z - actor.group.position.z) < 1.15) {
            dug = true;
            m.active = false;
            m.mesh.visible = false;
            m.beaconRing.visible = false;
            m.respawnTimer = 3.2;
            if (m.kind === 'crab') {
              scores[pid] = Math.max(0, (scores[pid] ?? 0) - 1);
              actor.stunTimer = 0.75;
              audioManager.play('fall');
              arena.spawnBurst(m.mesh.position, '#EF4444', 8);
            } else {
              scores[pid] = (scores[pid] ?? 0) + m.points;
              audioManager.play(m.kind === 'chest' ? 'celebrate' : 'coin');
              arena.spawnBurst(m.mesh.position, m.kind === 'chest' ? '#FFD21F' : '#38BDF8', 12);
            }
            break;
          }
        }
        if (dug) {
          actor.vy = 4.4;
          actor.grounded = false;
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
      actor.group.position.y = 0.05 + actor.yOffset;
      arena.setActorAnimation(actor, actor.stunTimer > 0 ? 'fall' : !actor.grounded ? 'jump' : len > 0.1 ? 'run' : 'idle');
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.12) {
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
