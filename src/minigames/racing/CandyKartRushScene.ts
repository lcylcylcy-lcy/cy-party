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
  bodyMat: THREE.MeshStandardMaterial;
  flames: THREE.Mesh[]; // exhaust cones: pilot flame while charged, big while boosting
  denyTimer: number;
  trailTimer: number;
  chargeFxTimer: number;
  aiTargetLane: number;
  aiLaneTimer: number;
  startProgress: number;
  steerSmooth: number;
  laneVel: number;
  stripCooldown: number;
  lap: number;
  candies: number;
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

    // Exhaust flames at the rear (-Z): small pilot flame once enough drift
    // charge is banked, full blaze while boosting.
    const flames: THREE.Mesh[] = [];
    const flameSpecs: [number, number, string, number][] = [
      [0.3, 1.05, '#FF7A1A', 0.75],
      [0.19, 0.8, '#FFD21F', 0.9],
    ];
    for (const [radius, length, color, opacity] of flameSpecs) {
      const flameGeo = arena.trackGeometry(new THREE.ConeGeometry(radius, length, 12));
      flameGeo.rotateX(-Math.PI / 2); // tip points rearward (-Z)
      const flame = new THREE.Mesh(
        flameGeo,
        arena.trackMaterial(
          new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
        ),
      );
      flame.position.set(0, -0.12, -0.6 - length / 2);
      flame.userData.length = length;
      flame.visible = false;
      kartGroup.add(flame);
      flames.push(flame);
    }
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
      bodyMat,
      flames,
      denyTimer: 0,
      trailTimer: 0,
      chargeFxTimer: 0,
      aiTargetLane: lane,
      aiLaneTimer: 0.4 + idx * 0.13,
      startProgress: startAngle,
      steerSmooth: 0,
      laneVel: 0,
      stripCooldown: 0,
      lap: 0,
      candies: 0,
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
  let statusTag: string | null = null;
  let statusTagTimer = 0;
  // Human-only press feedback (denied boost / charge full). Kept separate
  // from statusTag so AI lap/candy messages can't overwrite the answer to
  // the player's own button press.
  let hintTag: string | null = null;
  let hintTagTimer = 0;
  function showHint(tag: string, secs = 0.95): void {
    hintTag = tag;
    hintTagTimer = secs;
  }

  arena.camera.position.set(0, 14.5, 13.8);
  arena.camera.lookAt(0, 0.3, 0);

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    callbacks.onHudUpdate({ timeRemainingSec: 0, scores: { ...scores }, statusTag: '時間到！' });
    const entries: MinigameScoreEntry[] = participants.map((p) => {
      const ks = kartStates.get(p.playerId);
      return {
        playerId: p.playerId,
        score: scores[p.playerId] ?? 0,
        // Exact distance travelled breaks rounded-score ties.
        tieBreaker: ks ? Math.round((ks.progress - ks.startProgress) * 100) + ks.candies : 0,
      };
    });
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
      } else if (running) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.active = true;
          p.mesh.visible = true;
        }
      }
    }

    if (!running) return;
    dt = Math.min(dt, timeLeft);
    timeLeft = Math.max(0, timeLeft - dt);
    if (statusTagTimer > 0) {
      statusTagTimer -= dt;
      if (statusTagTimer <= 0) statusTag = null;
    }
    if (hintTagTimer > 0) {
      hintTagTimer -= dt;
      if (hintTagTimer <= 0) hintTag = null;
    }
    // Race spread for mild rubber-banding (trailing karts get a small
    // catch-up, the leader a small drag) so one early cone doesn't end
    // anyone's race.
    const travelled = actors.map((a) => {
      const k = kartStates.get(a.participant.playerId)!;
      return k.progress - k.startProgress;
    });
    const leadTravel = Math.max(...travelled);
    const tailTravel = Math.min(...travelled);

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
          steer = Math.abs(input.moveX) < 0.08 ? 0 : input.moveX;
          // Analog throttle: push up to tuck (faster, twitchier steering),
          // pull down to brake for cones.
          throttle = THREE.MathUtils.clamp(1 - input.moveY * 0.28, 0.62, 1.16);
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
        throttle = diff === 'hard' ? 1.06 : diff === 'normal' ? 0.97 : 0.87;
        if (ks.driftCharge >= (diff === 'hard' ? 0.9 : 1.2) && diff !== 'easy') {
          triggerBoost = true;
        }
      }

      // Steering smoothing + lane inertia: the kart leans into lane
      // changes instead of teleporting sideways at stick speed.
      ks.steerSmooth = THREE.MathUtils.damp(ks.steerSmooth, steer, 9, dt);
      const steerEff = ks.steerSmooth;

      // Drift charge builds while steering hard, decays when straight.
      // Boost must be earned: no charge, no free boost on button spam.
      const wasFull = ks.driftCharge >= 1.2;
      const charging = Math.abs(steerEff) > 0.34 && ks.stunTimer <= 0 && ks.boostTimer <= 0;
      if (charging) {
        ks.driftCharge = Math.min(1.8, ks.driftCharge + dt * 0.95);
      } else {
        ks.driftCharge = Math.max(0, ks.driftCharge - dt * 0.55);
      }
      const chargeRatio = Math.min(1, ks.driftCharge / 1.2);
      const chargeFull = ks.driftCharge >= 1.2;
      if (!wasFull && chargeFull && actor.participant.controlType === 'human') {
        showHint('漂移蓄滿了，按噴射！', 1.1);
        audioManager.play('combo');
        arena.emitEffect('sparkle', actor.group.position.clone(), '#FFD21F');
        arena.spawnBurst(
          actor.group.position.clone().add(new THREE.Vector3(0, 0.35, 0)),
          '#FFD21F',
          10,
        );
      }
      // Charge visualisation: ring grows grey->cyan->gold, body glows,
      // sparks gather at the rear wheels while actively drifting.
      if (ks.denyTimer > 0) ks.denyTimer -= dt;
      const ringMat = actor.ringMesh.material as THREE.MeshBasicMaterial;
      if (ks.denyTimer > 0) {
        ringMat.color.set('#94A3B8');
        ringMat.opacity = 0.35 + 0.55 * Math.abs(Math.sin(elapsed * 28));
        actor.ringMesh.scale.setScalar(0.85 + 0.12 * Math.sin(elapsed * 42));
        actor.ringMesh.position.x = Math.sin(elapsed * 48) * 0.09;
      } else {
        ringMat.color.set(
          ks.boostTimer > 0 ? '#FF7A1A' : chargeFull ? '#FFD21F' : ks.driftCharge >= 0.35 ? '#22D3EE' : actor.participant.colorHex,
        );
        ringMat.opacity = 0.45 + chargeRatio * 0.55;
        actor.ringMesh.scale.setScalar(
          0.8 + chargeRatio * 0.55 + (chargeFull ? 0.12 * Math.sin(elapsed * 10) : 0) +
            (ks.boostTimer > 0 ? 0.25 : 0),
        );
        actor.ringMesh.position.x = 0;
      }
      ks.bodyMat.emissive.set(chargeFull ? '#F59E0B' : '#06B6D4');
      ks.bodyMat.emissiveIntensity =
        ks.boostTimer > 0 ? 0.55 : chargeRatio * (chargeFull ? 0.75 + 0.3 * Math.sin(elapsed * 12) : 0.45);
      if (charging && ks.driftCharge > 0.1) {
        ks.chargeFxTimer -= dt;
        if (ks.chargeFxTimer <= 0) {
          ks.chargeFxTimer = 0.07;
          arena.spawnBurst(
            actor.group.position.clone().add(new THREE.Vector3(0, 0.12, 0)),
            chargeFull ? '#FFD21F' : '#67E8F9',
            2,
          );
        }
      }
      ks.kartGroup.rotation.z = -steerEff * 0.22;
      ks.kartGroup.rotation.y = steerEff * 0.3;
      // Kart stretches while boosting; flames flicker with boost/charge.
      ks.kartGroup.scale.set(1, 1, ks.boostTimer > 0 ? 1.14 : 1);
      const flameScale =
        ks.boostTimer > 0
          ? 1.15 + 0.35 * Math.sin(elapsed * 46 + ks.progress * 8)
          : ks.driftCharge >= 0.35
            ? 0.32 + chargeRatio * 0.4 + 0.08 * Math.sin(elapsed * 30)
            : 0;
      for (const flame of ks.flames) {
        flame.visible = flameScale > 0;
        const s = Math.max(0.05, flameScale);
        flame.scale.set(1, 1, s);
        // Anchor the flame base to the exhaust as it grows/shrinks.
        flame.position.z = -0.6 - ((flame.userData.length as number) * s) / 2;
      }

      if (triggerBoost) {
        const isHuman = actor.participant.controlType === 'human';
        if (ks.stunTimer > 0) {
          if (isHuman && ks.denyTimer <= 0) {
            ks.denyTimer = 0.38;
            showHint('暈眩中，噴射不了！');
            audioManager.play('back');
          }
        } else if (ks.boostTimer > 0) {
          if (isHuman) {
            showHint('已經在噴射中！', 0.7);
            audioManager.play('tap');
            arena.spawnBurst(
              actor.group.position.clone().add(new THREE.Vector3(0, 0.2, 0)),
              '#FF7A1A',
              5,
            );
          }
        } else if (ks.driftCharge >= 0.35) {
          ks.boostTimer = ks.driftCharge >= 1.2 ? 1.5 : ks.driftCharge >= 0.7 ? 1.1 : 0.75;
          ks.driftCharge = 0;
          ks.trailTimer = 0;
          statusTag = `${actor.participant.name} 噴射加速！`;
          statusTagTimer = 0.9;
          audioManager.play('boost');
          arena.emitEffect('item-use', actor.group.position.clone(), '#FF7A1A');
          arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.25, 0)), '#FF7A1A', 14);
          arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.25, 0)), '#22D3EE', 8);
        } else if (isHuman && ks.denyTimer <= 0) {
          ks.denyTimer = 0.38;
          showHint('蓄力不足！先左右漂移蓄力再噴射');
          audioManager.play('back');
          arena.spawnBurst(
            actor.group.position.clone().add(new THREE.Vector3(0, 0.2, 0)),
            '#94A3B8',
            5,
          );
        }
      }
      // Fire + speed-line trail streaming behind a boosting kart.
      if (ks.boostTimer > 0) {
        ks.trailTimer -= dt;
        if (ks.trailTimer <= 0) {
          ks.trailTimer = 0.028;
          const yaw = ovalTangentYaw(ks.progress);
          const fx = Math.sin(yaw);
          const fz = Math.cos(yaw);
          const rear = new THREE.Vector3(
            actor.group.position.x - fx * 0.85,
            0.28,
            actor.group.position.z - fz * 0.85,
          );
          arena.spawnBurst(rear, Math.sin(elapsed * 40) > 0 ? '#FF7A1A' : '#FFD21F', 3);
          // Side speed lines.
          for (const side of [-1, 1]) {
            arena.spawnBurst(
              new THREE.Vector3(
                actor.group.position.x + fz * side * 0.55 - fx * 0.3,
                0.3,
                actor.group.position.z - fx * side * 0.55 - fz * 0.3,
              ),
              '#BAE6FD',
              1,
            );
          }
        }
      }

      const laneTargetVel = steerEff * 3.1 * (throttle > 1.05 ? 0.82 : 1);
      ks.laneVel = THREE.MathUtils.damp(ks.laneVel, laneTargetVel, 8, dt);
      ks.laneOffset = THREE.MathUtils.clamp(ks.laneOffset + ks.laneVel * dt, -1.25, 1.25);
      if (Math.abs(ks.laneOffset) >= 1.25) ks.laneVel *= 0.4;

      // Inner lane = shorter lap (angular bonus), sharp steering scrubs
      // speed, rubber-banding keeps the pack together.
      const myTravel = ks.progress - ks.startProgress;
      const rubber =
        actors.length > 1
          ? THREE.MathUtils.clamp((leadTravel - myTravel) * 0.035, 0, 0.09) -
            THREE.MathUtils.clamp((myTravel - tailTravel - 1.4) * 0.02, 0, 0.05)
          : 0;
      const laneFactor = 1 / (1 + ks.laneOffset * 0.055);
      const scrub = 1 - Math.max(0, Math.abs(steerEff) - 0.55) * 0.14;
      const baseAngSpeed =
        ks.stunTimer > 0
          ? 0.42
          : ks.boostTimer > 0
            ? 1.28
            : 0.86 * throttle * laneFactor * scrub * (1 + rubber);
      ks.speed = THREE.MathUtils.damp(ks.speed, baseAngSpeed, 6, dt);
      ks.progress += ks.speed * dt;
      if (ks.stripCooldown > 0) ks.stripCooldown -= dt;

      // Lap feedback when crossing the start arch again.
      const lapNow = Math.floor((ks.progress - ks.startProgress) / (Math.PI * 2));
      if (lapNow > ks.lap) {
        ks.lap = lapNow;
        statusTag = `${actor.participant.name} 第 ${lapNow + 1} 圈！`;
        statusTagTimer = 1.2;
        arena.emitEffect('confetti', actor.group.position.clone(), actor.participant.colorHex);
        if (actor.participant.controlType === 'human') audioManager.play('confirm');
      }

      // Boost strip trigger
      const normAng = ((ks.progress % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      for (const ba of boostStripAngles) {
        if (
          Math.abs(normAng - ba) < 0.14 && Math.abs(ks.laneOffset) < 0.95 &&
          ks.boostTimer <= 0.1 && ks.stripCooldown <= 0 && ks.stunTimer <= 0
        ) {
          ks.boostTimer = 1.15;
          ks.stripCooldown = 2.5;
          statusTag = `${actor.participant.name} 踩到加速帶！`;
          statusTagTimer = 0.9;
          audioManager.play('confirm');
          arena.emitEffect('item-use', actor.group.position.clone(), '#22D3EE');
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
            ks.candies += 1;
            ks.boostTimer = Math.max(ks.boostTimer, 0.55);
            statusTag = `${actor.participant.name} 糖果 +4！`;
            statusTagTimer = 0.9;
            audioManager.play('coin');
            arena.emitEffect('coin-gain', p.mesh.position.clone(), actor.participant.colorHex);
            arena.spawnBurst(p.mesh.position, '#FFD21F', 10);
          } else {
            ks.stunTimer = 0.9;
            ks.boostTimer = 0;
            ks.driftCharge *= 0.4;
            ks.speed *= 0.45;
            statusTag = `${actor.participant.name} 撞到甜筒！`;
            statusTagTimer = 0.9;
            audioManager.play('fall');
            arena.emitEffect('coin-loss', p.mesh.position.clone(), '#FB7185');
            arena.spawnBurst(p.mesh.position, '#FB7185', 10);
          }
        }
      }

      actor.group.position.set(wx, 0.36 + (ks.boostTimer > 0 ? 0.06 : 0), wz);
      actor.headingYaw = ovalTangentYaw(ks.progress);
      arena.setActorAnimation(actor, ks.stunTimer > 0 ? 'fall' : 'idle');

      scores[pid] = Math.max(
        0,
        Math.round((ks.progress - ks.startProgress) * 10) + ks.bonusScore,
      );
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.1) {
      lastHudEmit = 0;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        statusTag: hintTag ?? statusTag ?? '左右漂移蓄力，按鍵噴射！',
      });
    }

    if (timeLeft <= 0) {
      finishMatch();
    }
  });

  return {
    startPlay: () => {
      if (running || finished) return;
      running = true;
      for (const [pid, inp] of humanInputs) lastActionCounts.set(pid, inp.actionTriggerCount);
    },
    resumeAfterHandoff: () => {},
    setHumanInput: (playerId, input) => {
      humanInputs.set(playerId, input);
    },
    dispose: () => {
      finished = true;
      running = false;
      arena.dispose();
    },
  };
}
