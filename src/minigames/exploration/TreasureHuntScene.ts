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
