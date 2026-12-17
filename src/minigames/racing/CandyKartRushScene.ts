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
import { balloon, box, bush, cloud, cone, cyl, flag, hills, lollipop, sphere, torus } from '../scenes/DecorKit';

interface KartState {
  progress: number; // continuous angle radians around oval
  speed: number;
  laneOffset: number; // radial offset from centerline [-1.3, 1.3]
  boostTimer: number;
  driftCharge: number;
  stunTimer: number;
  bonusScore: number;
  kartGroup: THREE.Group;
  aiTargetLane: number;
  aiLaneTimer: number;
}

interface TrackPickup {
  angle: number;
  laneOffset: number;
  active: boolean;
  respawnTimer: number;
  kind: 'candy' | 'obstacle';
  mesh: THREE.Mesh;
}

export function createCandyKartRushScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#2D9CDB',
    skyBottom: '#FFEAC2',
    fogColor: '#BEE9FF',
    fov: 46,
  });

  const MAJOR_R = 8.4;
  const MINOR_R = 5.4;
  const TRACK_HALF_W = 1.75;
  const MATCH_DURATION = 24;

  function ovalPoint(angle: number, laneOffset: number): [number, number] {
    const rx = MAJOR_R + laneOffset;
    const rz = MINOR_R + laneOffset;
    return [Math.cos(angle) * rx, Math.sin(angle) * rz];
  }

  function ovalTangentYaw(angle: number): number {
    const dx = -Math.sin(angle) * MAJOR_R;
    const dz = Math.cos(angle) * MINOR_R;
    return Math.atan2(dx, dz);
  }

  // Stadium grass base & racing surface
  const meadowGeo = arena.trackGeometry(new THREE.CylinderGeometry(16, 16, 0.5, 48));
  const meadowMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#56D364', roughness: 0.72 }),
  );
  const meadow = new THREE.Mesh(meadowGeo, meadowMat);
  meadow.position.y = -0.28;
  meadow.receiveShadow = true;
  arena.scene.add(meadow);

  // Build segmented oval asphalt & candy curbs
  const SEGMENTS = 48;
  const segMatA = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 }));
  const segMatB = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6 }));
  const curbRedMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FF3B6B', roughness: 0.4 }));
  const curbWhiteMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FFFDF7', roughness: 0.4 }));
  const segGeo = arena.trackGeometry(new THREE.BoxGeometry(TRACK_HALF_W * 2.1, 0.14, 1.35));
  const curbGeo = arena.trackGeometry(new THREE.BoxGeometry(0.32, 0.2, 1.32));

  for (let i = 0; i < SEGMENTS; i++) {
    const a = (i / SEGMENTS) * Math.PI * 2;
    const [cx, cz] = ovalPoint(a, 0);
    const yaw = ovalTangentYaw(a);

    const road = new THREE.Mesh(segGeo, i % 2 === 0 ? segMatA : segMatB);
    road.position.set(cx, 0.02, cz);
    road.rotation.y = yaw;
    road.receiveShadow = true;
    arena.scene.add(road);

    const [ix, iz] = ovalPoint(a, -TRACK_HALF_W - 0.14);
    const [ox, oz] = ovalPoint(a, TRACK_HALF_W + 0.14);
    const cMat = i % 2 === 0 ? curbRedMat : curbWhiteMat;
    const innerCurb = new THREE.Mesh(curbGeo, cMat);
    innerCurb.position.set(ix, 0.08, iz);
    innerCurb.rotation.y = yaw;
    arena.scene.add(innerCurb);

    const outerCurb = new THREE.Mesh(curbGeo, cMat);
    outerCurb.position.set(ox, 0.08, oz);
    outerCurb.rotation.y = yaw;
    arena.scene.add(outerCurb);
  }

  // Chequered start arch at angle = 0
  const archMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FFB800', roughness: 0.35 }));
  const pillarGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.18, 0.2, 2.5, 12));
  const bannerGeo = arena.trackGeometry(new THREE.BoxGeometry(TRACK_HALF_W * 2.5, 0.55, 0.36));
  const [sx1, sz1] = ovalPoint(0, -TRACK_HALF_W - 0.2);
  const [sx2, sz2] = ovalPoint(0, TRACK_HALF_W + 0.2);
  const p1 = new THREE.Mesh(pillarGeo, archMat);
  p1.position.set(sx1, 1.25, sz1);
  const p2 = new THREE.Mesh(pillarGeo, archMat);
  p2.position.set(sx2, 1.25, sz2);
  const banner = new THREE.Mesh(
    bannerGeo,
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FF2E54', roughness: 0.3 })),
  );
  banner.position.set((sx1 + sx2) * 0.5, 2.5, (sz1 + sz2) * 0.5);
  banner.rotation.y = ovalTangentYaw(0);
  arena.scene.add(p1, p2, banner);

  // Boost strips on track
  const boostStripAngles = [Math.PI * 0.5, Math.PI * 1.5];
  const boostMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: '#22D3EE',
      emissive: '#06B6D4',
      emissiveIntensity: 0.7,
      roughness: 0.2,
    }),
  );
  const boostGeo = arena.trackGeometry(new THREE.BoxGeometry(1.5, 0.06, 1.8));
  for (const ba of boostStripAngles) {
    const [bx, bz] = ovalPoint(ba, 0);
    const pad = new THREE.Mesh(boostGeo, boostMat);
    pad.position.set(bx, 0.11, bz);
    pad.rotation.y = ovalTangentYaw(ba);
    arena.scene.add(pad);
  }

  // Track pickups & gummy cones
  const pickups: TrackPickup[] = [];
  const starCandyGeo = arena.trackGeometry(new THREE.OctahedronGeometry(0.32, 0));
  const coneGeo = arena.trackGeometry(new THREE.ConeGeometry(0.34, 0.72, 12));
  const candyMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: '#FFD21F',
      emissive: '#F59E0B',
      emissiveIntensity: 0.4,
      roughness: 0.2,
    }),
  );
  const coneMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FB7185', roughness: 0.4 }),
  );

  for (let i = 0; i < 14; i++) {
    const ang = ((i + 0.5) / 14) * Math.PI * 2;
    const isObstacle = i % 3 === 1;
    const lane = ((i % 3) - 1) * 0.88;
    const mesh = new THREE.Mesh(isObstacle ? coneGeo : starCandyGeo, isObstacle ? coneMat : candyMat);
    const [px, pz] = ovalPoint(ang, lane);
    mesh.position.set(px, isObstacle ? 0.42 : 0.6, pz);
    mesh.castShadow = true;
    arena.scene.add(mesh);
    pickups.push({
      angle: ang,
      laneOffset: lane,
      active: true,
      respawnTimer: 0,
      kind: isObstacle ? 'obstacle' : 'candy',
      mesh,
    });
  }

  // --- Candy decor: infield gingerbread house, lollipop trees, tire-candy stacks ---
  // All props sit inside the infield ellipse or beyond the outer curb, never on the track.
  arena.scene.add(hills(arena, 26, '#8FE388', 7));
  arena.scene.add(cloud(arena, -11, 8.5, -11, 1.3), cloud(arena, 0, 10, -14, 1.5), cloud(arena, 11, 8.5, -11, 1.3));
  // Gingerbread house in the infield centre
  const houseRoof = cone(arena, 1.85, 1.1, '#FF4D8D', 0, 2.05, -0.4, 4);
  houseRoof.rotation.y = Math.PI / 4;
  arena.scene.add(
    box(arena, 2.2, 1.5, 1.8, '#B06A32', 0, 0.75, -0.4, 0.75),
    houseRoof,
    box(arena, 0.55, 0.9, 0.08, '#6B3F1D', 0, 0.45, 0.54),
    box(arena, 0.4, 0.4, 0.08, '#FFF3B0', -0.68, 0.98, 0.54),
    box(arena, 0.4, 0.4, 0.08, '#FFF3B0', 0.68, 0.98, 0.54),
    box(arena, 0.35, 0.7, 0.35, '#8A5A33', 0.65, 2.2, -0.75),
    sphere(arena, 0.16, '#FFD21F', -0.7, 1.6, 0.55),
    sphere(arena, 0.16, '#22D3EE', 0, 1.68, 0.55),
    sphere(arena, 0.16, '#A3E635', 0.7, 1.6, 0.55),
  );
  // Lollipop trees: two infield, two beyond the back straight
  arena.scene.add(
    lollipop(arena, -3.4, 0.6, '#FF4D8D', 0.85),
    lollipop(arena, 3.5, -0.9, '#22D3EE', 0.85),
    lollipop(arena, -6.5, -8.6, '#A855F7', 1.1),
    lollipop(arena, 6.5, -8.6, '#FFB800', 1.1),
  );
  // Stacked candy-ring tires outside the four corners (flat, foreground stays low)
  const tireColors = ['#FF4D8D', '#FFFDF7', '#22D3EE', '#FFD21F'];
  [[-7.9, -5.7], [7.9, -5.7], [-7.9, 5.7], [7.9, 5.7]].forEach(([tx, tz], i) => {
    for (let lvl = 0; lvl < 2; lvl++) {
      const tire = torus(arena, 0.42, 0.17, tireColors[(i + lvl) % 4], tx, 0.18 + lvl * 0.34, tz);
      tire.rotation.x = Math.PI / 2;
      arena.scene.add(tire);
    }
  });
  // Start-line pennant flags beside the arch (right side, clear of the racing line)
  arena.scene.add(flag(arena, 11.3, 1.7, '#FF4D8D'), flag(arena, 11.3, -1.7, '#22D3EE'));
  // Low candy bushes in the infield front + sprinkles scattered on the infield grass
  arena.scene.add(bush(arena, -2.0, 1.5, '#2FA85C', 0.8), bush(arena, 2.1, 1.3, '#2FA85C', 0.8));
  const sprinkleColors = ['#FF4D8D', '#FFD21F', '#22D3EE', '#A855F7', '#FF8A3D', '#FFFDF7'];
  [[-4.6, -0.8], [-2.6, -1.8], [4.7, 0.6], [2.8, 1.9], [-0.8, 2.2], [0.9, -2.3]].forEach(([px, pz], i) => {
    arena.scene.add(cyl(arena, 0.14, 0.14, 0.07, sprinkleColors[i], px, 0.06, pz, 10));
  });
  arena.scene.add(balloon(arena, -10.8, 4.4, -6.5, '#FF4D8D', 1.1));

  // Spawn characters seated in candy karts
  const spawnCoords: [number, number, number][] = participants.map((_, idx) => {
    const lane = (idx - (participants.length - 1) / 2) * 0.75;
    const [x, z] = ovalPoint(-0.18 - idx * 0.06, lane);
    return [x, 0.38, z];
  });
  const actors = arena.spawnActors(participants, spawnCoords, 0.72);

  const chassisGeo = arena.trackGeometry(new THREE.BoxGeometry(0.86, 0.28, 1.25));
  const wheelGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 12));
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.6 }));

  const kartStates = new Map<string, KartState>();
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();
  const scores: Record<string, number> = {};

  actors.forEach((actor, idx) => {
    const pid = actor.participant.playerId;
    const lane = (idx - (participants.length - 1) / 2) * 0.75;
    const startAngle = -0.18 - idx * 0.06;

    const kartGroup = new THREE.Group();
    const bodyMat = arena.trackMaterial(
      new THREE.MeshStandardMaterial({ color: actor.participant.colorHex, roughness: 0.3 }),
    );
    const body = new THREE.Mesh(chassisGeo, bodyMat);
    body.position.y = -0.15;
    body.castShadow = true;
    kartGroup.add(body);

    [
      [-0.44, -0.22, 0.36],
      [0.44, -0.22, 0.36],
      [-0.44, -0.22, -0.36],
      [0.44, -0.22, -0.36],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, wy, wz);
      kartGroup.add(w);
    });
    actor.group.add(kartGroup);

    kartStates.set(pid, {
      progress: startAngle,
      speed: 0,
      laneOffset: lane,
      boostTimer: 0,
      driftCharge: 0,
      stunTimer: 0,
      bonusScore: 0,
      kartGroup,
      aiTargetLane: lane,
      aiLaneTimer: 0.4,
    });
    scores[pid] = 0;

    if (actor.participant.controlType === 'human') {
      humanInputs.set(pid, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(pid, 0);
    }
  });

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;

  arena.camera.position.set(0, 14.5, 13.8);
  arena.camera.lookAt(0, 0.3, 0);

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    const entries: MinigameScoreEntry[] = participants.map((p) => ({
      playerId: p.playerId,
      score: scores[p.playerId] ?? 0,
    }));
    callbacks.onFinish(entries);
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;

    arena.camera.position.lerp(new THREE.Vector3(0, 14.2, 13.5), 1 - Math.exp(-6 * dt));
    arena.camera.lookAt(0, 0.3, 0);

    // Animate pickups
    for (const p of pickups) {
      if (p.active) {
        if (p.kind === 'candy') {
          p.mesh.rotation.y = elapsed * 2.6 + p.angle;
          p.mesh.position.y = 0.56 + Math.sin(elapsed * 4 + p.angle) * 0.1;
        }
      } else {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.active = true;
          p.mesh.visible = true;
        }
      }
    }

    if (!running) return;
    timeLeft = Math.max(0, timeLeft - dt);

    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const ks = kartStates.get(pid)!;
      if (ks.boostTimer > 0) ks.boostTimer -= dt;
      if (ks.stunTimer > 0) ks.stunTimer -= dt;

      let steer = 0;
      let throttle = 1;
      let triggerBoost = false;

      if (actor.participant.controlType === 'human') {
        const input = humanInputs.get(pid);
        if (input) {
          steer = input.moveX;
          throttle = input.moveY < -0.45 ? 0.55 : input.moveY > 0.35 ? 1.15 : 1.0;
          const prev = lastActionCounts.get(pid) ?? 0;
          if (input.actionTriggerCount > prev) {
            lastActionCounts.set(pid, input.actionTriggerCount);
            triggerBoost = true;
          }
        }
      } else {
        // AI steers away from cones and toward candies
        const diff = actor.participant.aiDifficulty;
        const reactRate = diff === 'hard' ? 1.0 : diff === 'normal' ? 0.72 : 0.45;
        ks.aiLaneTimer -= dt;
        if (ks.aiLaneTimer <= 0) {
          ks.aiLaneTimer = 0.35;
          const lookAhead = (((ks.progress + 0.45) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          let bestLane = 0;
          let bestVal = -99;
          for (const testLane of [-0.95, 0, 0.95]) {
            let val = 0;
            for (const p of pickups) {
              if (!p.active) continue;
              const dAng = Math.abs(Math.atan2(Math.sin(p.angle - lookAhead), Math.cos(p.angle - lookAhead)));
              if (dAng < 0.55 && Math.abs(p.laneOffset - testLane) < 0.6) {
                val += p.kind === 'candy' ? 2.5 : -3.5 * reactRate;
              }
            }
            if (val > bestVal) {
              bestVal = val;
              bestLane = testLane;
            }
          }
          ks.aiTargetLane = bestLane + (Math.random() - 0.5) * (diff === 'easy' ? 0.6 : 0.15);
        }
        steer = THREE.MathUtils.clamp((ks.aiTargetLane - ks.laneOffset) * 1.4, -1, 1);
        throttle = diff === 'hard' ? 1.1 : diff === 'normal' ? 0.98 : 0.86;
        if (ks.driftCharge >= 1.15 && diff !== 'easy') {
          triggerBoost = true;
        }
      }

      // Accumulate drift charge while steering
      if (Math.abs(steer) > 0.32 && ks.stunTimer <= 0) {
        ks.driftCharge = Math.min(1.8, ks.driftCharge + dt * 0.95);
      }

      if (triggerBoost && ks.boostTimer <= 0 && ks.stunTimer <= 0) {
        ks.boostTimer = ks.driftCharge >= 0.9 ? 1.45 : 0.85;
        ks.driftCharge = 0;
        audioManager.play('jump');
        arena.spawnBurst(actor.group.position, '#22D3EE', 7);
      }

      ks.laneOffset = THREE.MathUtils.clamp(ks.laneOffset + steer * 3.1 * dt, -1.25, 1.25);

      const baseAngSpeed =
        ks.stunTimer > 0 ? 0.42 : ks.boostTimer > 0 ? 1.28 : 0.86 * throttle;
      ks.speed = THREE.MathUtils.damp(ks.speed, baseAngSpeed, 6, dt);
      ks.progress += ks.speed * dt;

      // Boost strip trigger
      const normAng = ((ks.progress % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      for (const ba of boostStripAngles) {
        if (Math.abs(normAng - ba) < 0.14 && Math.abs(ks.laneOffset) < 0.95 && ks.boostTimer <= 0.1) {
          ks.boostTimer = 1.15;
          audioManager.play('confirm');
        }
      }

      // Pickup / Obstacle check
      const [wx, wz] = ovalPoint(ks.progress, ks.laneOffset);
      for (const p of pickups) {
        if (!p.active) continue;
        const dx = wx - p.mesh.position.x;
        const dz = wz - p.mesh.position.z;
        if (dx * dx + dz * dz < 0.82 * 0.82) {
          p.active = false;
          p.mesh.visible = false;
          p.respawnTimer = 4.2;
          if (p.kind === 'candy') {
            ks.bonusScore += 4;
            ks.boostTimer = Math.max(ks.boostTimer, 0.55);
            audioManager.play('coin');
            arena.spawnBurst(p.mesh.position, '#FFD21F', 8);
          } else {
            ks.stunTimer = 0.9;
            ks.speed *= 0.45;
            audioManager.play('fall');
            arena.spawnBurst(p.mesh.position, '#FB7185', 8);
          }
        }
      }

      actor.group.position.set(wx, 0.36 + (ks.boostTimer > 0 ? 0.06 : 0), wz);
      actor.headingYaw = ovalTangentYaw(ks.progress);
      arena.setActorAnimation(actor, ks.stunTimer > 0 ? 'fall' : 'idle');

      scores[pid] = Math.max(0, Math.round(ks.progress * 10) + ks.bonusScore);
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.1) {
      lastHudEmit = 0;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
      });
    }

    if (timeLeft <= 0) {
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
