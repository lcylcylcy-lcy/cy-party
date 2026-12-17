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
import { box, cloudRing, cone, cyl, ringTrim, sphere, torus } from './DecorKit';

interface RollingLog {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  active: boolean;
}

interface MeteorHazard {
  ring: THREE.Mesh;
  ball: THREE.Mesh;
  x: number;
  z: number;
  timer: number;
  phase: 'telegraph' | 'impact' | 'done';
}

export function createObstacleDodgeScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#2498FF',
    skyBottom: '#DFF6FF',
    fogColor: '#9EDBFF',
    fov: 46,
  });

  const DISC_RADIUS = 6.9;
  const MATCH_DURATION = 24;
  const multiHumanMode = participants.filter((p) => p.controlType === 'human').length > 1;

  // Water & Floating Candy Disc Platform
  const waterGeo = arena.trackGeometry(new THREE.CylinderGeometry(28, 28, 0.4, 40));
  const waterMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#0FB2FF', roughness: 0.22, metalness: 0.12 }),
  );
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = -1.35;
  arena.scene.add(water);

  const rimGeo = arena.trackGeometry(
    new THREE.CylinderGeometry(DISC_RADIUS + 0.3, DISC_RADIUS + 0.1, 0.72, 44),
  );
  const rimMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FF5277', roughness: 0.36 }),
  );
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.y = -0.35;
  rim.receiveShadow = true;
  arena.scene.add(rim);

  const deckGeo = arena.trackGeometry(
    new THREE.CylinderGeometry(DISC_RADIUS - 0.12, DISC_RADIUS - 0.12, 0.16, 44),
  );
  const deckMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FFF7E6', roughness: 0.42 }),
  );
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.y = -0.02;
  deck.receiveShadow = true;
  arena.scene.add(deck);

  const hubGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.62, 0.72, 0.9, 24));
  const hubMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FF3864', roughness: 0.3 }),
  );
  const hub = new THREE.Mesh(hubGeo, hubMat);
  hub.position.y = 0.46;
  hub.castShadow = true;
  arena.scene.add(hub);

  const sweeperPivot = new THREE.Group();
  sweeperPivot.position.y = 0.42;
  const beamGeo = arena.trackGeometry(
    new THREE.CylinderGeometry(0.18, 0.18, DISC_RADIUS * 1.92, 16),
  );
  beamGeo.rotateZ(Math.PI / 2);
  const beamMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: '#FFE135',
      emissive: '#D97706',
      emissiveIntensity: 0.25,
      roughness: 0.28,
    }),
  );
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.castShadow = true;
  sweeperPivot.add(beamMesh);

  const tipGeo = arena.trackGeometry(new THREE.SphereGeometry(0.36, 16, 12));
  const tipMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FF2E54', roughness: 0.25 }),
  );
  const tipA = new THREE.Mesh(tipGeo, tipMat);
  tipA.position.x = DISC_RADIUS * 0.94;
  const tipB = new THREE.Mesh(tipGeo, tipMat);
  tipB.position.x = -DISC_RADIUS * 0.94;
  sweeperPivot.add(tipA, tipB);
  arena.scene.add(sweeperPivot);

  // --- Decor: obstacle-course track (props on an outer apron, off the disc) ---
  // Asphalt apron ring around the disc so cones/fences/tires have ground.
  arena.scene.add(cyl(arena, 8.6, 8.85, 0.55, '#3E5C8A', 0, -0.58, 0, 44, 0.85));
  arena.scene.add(ringTrim(arena, 8.35, '#FFFFFF', -0.28, 0.06));
  // Painted track markings: edge ring, inner ring, dashed lane line.
  arena.scene.add(ringTrim(arena, 6.35, '#FFFFFF', 0.075, 0.05));
  arena.scene.add(ringTrim(arena, 3.6, '#FF8A3D', 0.075, 0.045));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const dash = box(
      arena, 0.9, 0.03, 0.28, i % 2 ? '#FFD21F' : '#FFFFFF',
      Math.cos(a) * 5.15, 0.075, Math.sin(a) * 5.15, 0.7,
    );
    dash.rotation.y = -a - Math.PI / 2;
    dash.castShadow = false;
    arena.scene.add(dash);
  }
  // Traffic cones on the apron (front pair scaled down to stay out of view).
  const coneAt = (x: number, z: number, s: number) => {
    const g = new THREE.Group();
    g.add(box(arena, 0.62, 0.08, 0.62, '#D95D0F', 0, 0.04, 0, 0.7));
    g.add(cone(arena, 0.34, 0.88, '#FF7A1A', 0, 0.52, 0, 14));
    g.add(cyl(arena, 0.2, 0.26, 0.22, '#FFFFFF', 0, 0.54, 0, 14, 0.6));
    g.position.set(x, -0.3, z);
    g.scale.setScalar(s);
    arena.scene.add(g);
  };
  coneAt(-5.6, -5.6, 1);
  coneAt(5.6, -5.6, 1);
  coneAt(-7.95, 0.6, 0.95);
  coneAt(-5.35, 5.85, 0.78);
  coneAt(5.35, 5.85, 0.78);
  // Safety fence along the back arc of the apron (front left open).
  const fencePts: [number, number][] = [];
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (1.08 + i * 0.21); // back arc, z < 0
    const px = Math.cos(a) * 8.05;
    const pz = Math.sin(a) * 8.05;
    fencePts.push([px, pz]);
    arena.scene.add(cyl(arena, 0.07, 0.07, 0.95, '#E8E8F0', px, 0.18, pz, 8, 0.4));
  }
  for (let i = 0; i < fencePts.length - 1; i++) {
    const [x1, z1] = fencePts[i];
    const [x2, z2] = fencePts[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    for (const ry of [0.08, 0.48]) {
      const rail = box(
        arena, len, 0.09, 0.09, ry > 0.3 ? '#FF7A1A' : '#FFFFFF',
        (x1 + x2) / 2, ry, (z1 + z2) / 2, 0.6,
      );
      rail.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
      arena.scene.add(rail);
    }
  }
  // Stacked tires at the sides/back of the apron.
  const tireStack = (x: number, z: number, n: number) => {
    const colors = ['#2B3245', '#E63946', '#2563EB'];
    for (let i = 0; i < n; i++) {
      const tire = torus(arena, 0.42, 0.17, colors[i % colors.length], x, -0.13 + i * 0.33, z);
      tire.rotation.x = Math.PI / 2;
      arena.scene.add(tire);
    }
  };
  tireStack(-7.7, -3.1, 3);
  tireStack(7.7, -3.1, 2);
  tireStack(7.9, 2.2, 3);
  // Checkered flag gate on a small islet behind the course.
  const islet = cyl(arena, 3.9, 4.2, 0.5, '#4AD968', 0, -0.85, -10.6, 24, 0.8);
  islet.scale.z = 0.42;
  arena.scene.add(islet);
  arena.scene.add(cyl(arena, 0.1, 0.12, 3.7, '#3A4356', -3.1, 1.25, -10.6, 10, 0.4));
  arena.scene.add(cyl(arena, 0.1, 0.12, 3.7, '#3A4356', 3.1, 1.25, -10.6, 10, 0.4));
  arena.scene.add(sphere(arena, 0.2, '#FFD21F', -3.1, 3.22, -10.6, 0.35));
  arena.scene.add(sphere(arena, 0.2, '#FFD21F', 3.1, 3.22, -10.6, 0.35));
  arena.scene.add(box(arena, 6.5, 0.85, 0.16, '#FF5277', 0, 2.62, -10.6, 0.6));
  for (let i = 0; i < 6; i++) {
    arena.scene.add(box(
      arena, 0.52, 0.4, 0.06, i % 2 ? '#FFFFFF' : '#1F2430',
      -2.6 + i * 1.04, 2.62 + (i % 2 ? 0.2 : -0.2), -10.48, 0.6,
    ));
  }
  arena.scene.add(cloudRing(arena, 18, 4, 9.5));

  const spawnCoords: [number, number, number][] = [
    [-2.8, 0.06, 2.8],
    [2.8, 0.06, 2.8],
    [-2.8, 0.06, -2.8],
    [2.8, 0.06, -2.8],
  ];
  const actors = arena.spawnActors(participants, spawnCoords, 0.92);

  const logGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.35, 0.35, 2.1, 16));
  logGeo.rotateZ(Math.PI / 2);
  const logMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#F97316', roughness: 0.36 }),
  );
  const rollingLogs: RollingLog[] = [];

  const ringWarnGeo = arena.trackGeometry(new THREE.RingGeometry(0.6, 1.05, 24));
  ringWarnGeo.rotateX(-Math.PI / 2);
  const ringWarnMat = arena.trackMaterial(
    new THREE.MeshBasicMaterial({
      color: '#FF1E42',
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
    }),
  );
  const ballGeo = arena.trackGeometry(new THREE.SphereGeometry(0.65, 16, 14));
  const ballMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: '#A855F7',
      emissive: '#6B21A8',
      emissiveIntensity: 0.22,
      roughness: 0.28,
    }),
  );
  const meteors: MeteorHazard[] = [];

  const scores: Record<string, number> = {};
  const hearts: Record<string, number> = {};
  const invulnTimers: Record<string, number> = {};
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    hearts[p.playerId] = 3;
    invulnTimers[p.playerId] = 0;
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    }
  });

  actors.forEach((actor, idx) => {
    const sp = spawnCoords[idx] ?? [0, 0.06, 0];
    actor.group.position.set(sp[0], sp[1], sp[2]);
    actor.ringMesh.visible = true;
    arena.setActorAnimation(actor, 'idle');
  });

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let matchElapsed = 0;
  let sweeperAngle = 0;
  let logSpawnTimer = 1.4;
  let meteorSpawnTimer = 2.1;
  let lastHudEmit = 0;
  let statusTag: string | null = null;
  let statusTagTimer = 0;

  arena.camera.position.set(0, 12.2, 13.4);
  arena.camera.lookAt(0, 0.35, 0);

  function spawnRollingLog(): void {
    const angle = Math.random() * Math.PI * 2;
    const speed = 4.1 + Math.min(2.6, matchElapsed * 0.14);
    const perpOffset = (Math.random() - 0.5) * 4.5;
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);
    const sx = -dirX * (DISC_RADIUS + 0.6) - dirZ * perpOffset;
    const sz = -dirZ * (DISC_RADIUS + 0.6) + dirX * perpOffset;

    const mesh = new THREE.Mesh(logGeo, logMat);
    mesh.position.set(sx, 0.38, sz);
    mesh.rotation.y = Math.atan2(dirX, dirZ);
    mesh.castShadow = true;
    arena.scene.add(mesh);

    rollingLogs.push({
      mesh,
      x: sx,
      z: sz,
      vx: dirX * speed,
      vz: dirZ * speed,
      active: true,
    });
  }

  function spawnMeteor(): void {
    const r = 1.2 + Math.random() * (DISC_RADIUS - 2.0);
    const a = Math.random() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;

    const ring = new THREE.Mesh(ringWarnGeo, ringWarnMat);
    ring.position.set(x, 0.08, z);
    arena.scene.add(ring);

    const ball = new THREE.Mesh(ballGeo, ballMat);
    ball.position.set(x, 8.2, z);
    ball.castShadow = true;
    arena.scene.add(ball);

    meteors.push({ ring, ball, x, z, timer: 1.15, phase: 'telegraph' });
  }

  function hitActor(actor: MinigameActor, knockX: number, knockZ: number): void {
    const pid = actor.participant.playerId;
    if (invulnTimers[pid] > 0 || actor.eliminated) return;
    invulnTimers[pid] = 1.05;
    hearts[pid] = Math.max(0, (hearts[pid] ?? 3) - 1);
    actor.vx += knockX;
    actor.vz += knockZ;
    actor.vy = 4.2;
    actor.grounded = false;
    actor.stunTimer = 0.35;
    arena.setActorAnimation(actor, 'fall');
    arena.spawnBurst(
      actor.group.position.clone().add(new THREE.Vector3(0, 0.6, 0)),
      '#FF3B6B',
      9,
    );
    if (actor.participant.controlType === 'human') {
      audioManager.play('fall');
      statusTag =
        hearts[pid] > 0
          ? `${actor.participant.name} 剩 ${hearts[pid]} 心`
          : `${actor.participant.name} 出局！`;
      statusTagTimer = 1.2;
    }

    if (hearts[pid] <= 0) {
      actor.eliminated = true;
    }
  }

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    // Give living survivors a clear bonus
    actors.forEach((a) => {
      if (!a.eliminated) {
        scores[a.participant.playerId] = (scores[a.participant.playerId] ?? 0) + 40;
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

    const livingHumans = actors.filter(
      (a) => a.participant.controlType === 'human' && !a.eliminated,
    );
    let cx = 0;
    let cz = 0;
    if (livingHumans.length === 1) {
      cx = livingHumans[0].group.position.x * 0.22;
      cz = livingHumans[0].group.position.z * 0.18;
    }
    arena.camera.position.lerp(
      new THREE.Vector3(cx, multiHumanMode ? 12.2 : 11.4, (multiHumanMode ? 13.8 : 12.6) + cz * 0.3),
      1 - Math.exp(-5 * dt),
    );
    arena.camera.lookAt(cx, 0.35, cz);

    if (!running) return;

    timeLeft = Math.max(0, timeLeft - dt);
    matchElapsed += dt;
    if (statusTagTimer > 0) {
      statusTagTimer -= dt;
      if (statusTagTimer <= 0) statusTag = null;
    }

    const sweeperSpeed = 1.45 + Math.min(1.65, matchElapsed * 0.085);
    sweeperAngle = (sweeperAngle + sweeperSpeed * dt) % (Math.PI * 2);
    sweeperPivot.rotation.y = sweeperAngle;

    logSpawnTimer -= dt;
    if (logSpawnTimer <= 0) {
      spawnRollingLog();
      logSpawnTimer = Math.max(1.05, 2.3 - matchElapsed * 0.06);
    }

    meteorSpawnTimer -= dt;
    if (meteorSpawnTimer <= 0) {
      spawnMeteor();
      meteorSpawnTimer = Math.max(1.15, 2.5 - matchElapsed * 0.07);
    }

    for (let i = rollingLogs.length - 1; i >= 0; i--) {
      const log = rollingLogs[i];
      log.x += log.vx * dt;
      log.z += log.vz * dt;
      log.mesh.position.set(log.x, 0.38, log.z);
      if (Math.hypot(log.x, log.z) > DISC_RADIUS + 2.2) {
        arena.scene.remove(log.mesh);
        rollingLogs.splice(i, 1);
      }
    }

    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      if (m.phase === 'telegraph') {
        m.timer -= dt;
        const pulse = 0.85 + Math.sin(elapsed * 18) * 0.16;
        m.ring.scale.setScalar(pulse);
        m.ball.position.y = Math.max(0.65, (m.timer / 1.15) * 8.2);
        if (m.timer <= 0) {
          m.phase = 'impact';
          m.timer = 0.28;
          arena.spawnBurst(new THREE.Vector3(m.x, 0.3, m.z), '#A855F7', 10);
          for (const actor of actors) {
            if (actor.eliminated) continue;
            const d = Math.hypot(actor.group.position.x - m.x, actor.group.position.z - m.z);
            if (d < 1.28) {
              const nx = (actor.group.position.x - m.x) / Math.max(0.2, d);
              const nz = (actor.group.position.z - m.z) / Math.max(0.2, d);
              hitActor(actor, nx * 5.2, nz * 5.2);
            }
          }
        }
      } else {
        m.timer -= dt;
        if (m.timer <= 0) {
          arena.scene.remove(m.ring);
          arena.scene.remove(m.ball);
          meteors.splice(i, 1);
        }
      }
    }

    let aliveCount = 0;

    for (const actor of actors) {
      const pid = actor.participant.playerId;
      if (invulnTimers[pid] > 0) invulnTimers[pid] -= dt;

      if (actor.eliminated) {
        actor.yOffset -= 13 * dt;
        actor.group.position.y = Math.max(-2.6, 0.06 + actor.yOffset);
        actor.ringMesh.visible = false;
        continue;
      }

      aliveCount += 1;
      scores[pid] = Math.round(matchElapsed * 10);

      const isHuman = actor.participant.controlType === 'human';
      let mx = 0;
      let mz = 0;
      let wantJump = false;

      if (isHuman) {
        const input = humanInputs.get(pid) ?? { moveX: 0, moveY: 0, actionTriggerCount: 0 };
        const prevAct = lastActionCounts.get(pid) ?? 0;
        wantJump = input.actionTriggerCount > prevAct;
        lastActionCounts.set(pid, input.actionTriggerCount);
        mx = input.moveX;
        mz = input.moveY;
      } else {
        const px = actor.group.position.x;
        const pz = actor.group.position.z;
        const radial = Math.hypot(px, pz) || 1;
        mx =
          (-pz / radial) * 0.45 +
          (radial > 4.2 ? (-px / radial) * 0.65 : radial < 2.0 ? (px / radial) * 0.65 : 0);
        mz =
          (px / radial) * 0.45 +
          (radial > 4.2 ? (-pz / radial) * 0.65 : radial < 2.0 ? (pz / radial) * 0.65 : 0);

        for (const m of meteors) {
          const md = Math.hypot(px - m.x, pz - m.z);
          if (md < 2.0) {
            mx += ((px - m.x) / Math.max(0.2, md)) * 1.1;
            mz += ((pz - m.z) / Math.max(0.2, md)) * 1.1;
          }
        }

        const dirX = Math.cos(-sweeperAngle);
        const dirZ = Math.sin(-sweeperAngle);
        const perpDist = Math.abs(px * -dirZ + pz * dirX);
        const jumpReaction =
          actor.participant.aiDifficulty === 'hard'
            ? 0.94
            : actor.participant.aiDifficulty === 'normal'
              ? 0.78
              : 0.56;
        if (perpDist < 0.85 && radial > 0.9 && actor.grounded && Math.random() < jumpReaction * 0.45) {
          wantJump = true;
        }
      }

      if (actor.stunTimer > 0) {
        actor.stunTimer -= dt;
      } else {
        const len = Math.hypot(mx, mz);
        if (len > 0.08) {
          const nx = mx / Math.max(1, len);
          const nz = mz / Math.max(1, len);
          actor.vx = nx * 5.6 * Math.min(1, len);
          actor.vz = nz * 5.6 * Math.min(1, len);
          actor.headingYaw = Math.atan2(actor.vx, actor.vz);
        } else {
          actor.vx *= Math.exp(-10 * dt);
          actor.vz *= Math.exp(-10 * dt);
        }
      }

      if (wantJump && actor.grounded && actor.stunTimer <= 0) {
        actor.vy = 7.6;
        actor.grounded = false;
        if (isHuman) audioManager.play('jump');
        arena.setActorAnimation(actor, 'jump');
      }

      actor.group.position.x += actor.vx * dt;
      actor.group.position.z += actor.vz * dt;

      if (!actor.grounded) {
        actor.vy -= 18.8 * dt;
        actor.yOffset += actor.vy * dt;
        if (actor.yOffset <= 0) {
          actor.yOffset = 0;
          actor.vy = 0;
          actor.grounded = true;
        }
      }
      actor.group.position.y = 0.06 + actor.yOffset;

      const distCenter = Math.hypot(actor.group.position.x, actor.group.position.z);
      if (distCenter < 1.05 && distCenter > 0.001) {
        actor.group.position.x = (actor.group.position.x / distCenter) * 1.05;
        actor.group.position.z = (actor.group.position.z / distCenter) * 1.05;
      }

      if (distCenter > DISC_RADIUS + 0.15) {
        actor.eliminated = true;
        actor.vy = -2;
        arena.setActorAnimation(actor, 'fall');
        arena.spawnBurst(actor.group.position.clone(), '#38BDF8', 12);
        if (isHuman) audioManager.play('fall');
        continue;
      }

      const dirX = Math.cos(-sweeperAngle);
      const dirZ = Math.sin(-sweeperAngle);
      const perpDist = Math.abs(actor.group.position.x * -dirZ + actor.group.position.z * dirX);
      if (perpDist < 0.42 && distCenter > 0.7 && actor.yOffset < 0.62) {
        hitActor(actor, -dirZ * 4.8, dirX * 4.8);
      }

      for (const log of rollingLogs) {
        const dLog = Math.hypot(actor.group.position.x - log.x, actor.group.position.z - log.z);
        if (dLog < 0.86 && actor.yOffset < 0.56) {
          hitActor(actor, log.vx * 1.1, log.vz * 1.1);
        }
      }

      if (actor.grounded && actor.stunTimer <= 0) {
        const spd = Math.hypot(actor.vx, actor.vz);
        arena.setActorAnimation(actor, spd > 3.2 ? 'run' : spd > 0.4 ? 'walk' : 'idle');
      }
    }

    if (elapsed - lastHudEmit > 0.1 || timeLeft <= 0) {
      lastHudEmit = elapsed;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        eliminatedIds: actors.filter((a) => a.eliminated).map((a) => a.participant.playerId),
        statusTag: statusTag ?? (multiHumanMode ? '全員即時生存對決！' : '跳躍閃避障礙！'),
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
        statusTag: multiHumanMode ? '全員即時生存對決！' : '跳躍閃避障礙！',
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
