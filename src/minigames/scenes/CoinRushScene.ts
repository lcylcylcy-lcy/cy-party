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
import { box, cloud, cone, cyl, hills, mushroom, ringTrim, sphere, star, tree } from './DecorKit';

interface ArenaPickup {
  id: number;
  kind: 'coin' | 'star-coin' | 'speed-candy';
  value: number;
  mesh: THREE.Group;
  ring: THREE.Mesh;
  x: number;
  z: number;
  active: boolean;
  respawnTimer: number;
}

export function createCoinRushScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#319DFF',
    skyBottom: '#FFF1CA',
    fogColor: '#98DFFF',
    fov: 46,
  });

  const ARENA_RADIUS = 7.9;
  const MATCH_DURATION = 22;

  // Build Sunny Candy Meadow Arena
  const oceanGeo = arena.trackGeometry(new THREE.CylinderGeometry(28, 28, 0.4, 40));
  const oceanMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#14A3FF', roughness: 0.25, metalness: 0.08 }),
  );
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.y = -0.85;
  arena.scene.add(ocean);

  const sandGeo = arena.trackGeometry(
    new THREE.CylinderGeometry(ARENA_RADIUS + 0.75, ARENA_RADIUS + 1.05, 0.7, 48),
  );
  const sandMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FFE09B', roughness: 0.68 }),
  );
  const sand = new THREE.Mesh(sandGeo, sandMat);
  sand.position.y = -0.35;
  sand.receiveShadow = true;
  arena.scene.add(sand);

  const grassGeo = arena.trackGeometry(
    new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 0.15, 0.16, 48),
  );
  const grassMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#4AD968', roughness: 0.56 }),
  );
  const grass = new THREE.Mesh(grassGeo, grassMat);
  grass.position.y = -0.02;
  grass.receiveShadow = true;
  arena.scene.add(grass);

  const centerDiscGeo = arena.trackGeometry(new THREE.CylinderGeometry(1.7, 1.7, 0.05, 32));
  const centerDiscMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FFF5CC', roughness: 0.4 }),
  );
  const centerDisc = new THREE.Mesh(centerDiscGeo, centerDiscMat);
  centerDisc.position.y = 0.07;
  centerDisc.receiveShadow = true;
  arena.scene.add(centerDisc);

  const postGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.18, 0.22, 1.15, 14));
  const capGeo = arena.trackGeometry(new THREE.SphereGeometry(0.32, 14, 10));
  const postColors = ['#FF3B6B', '#FFD21F', '#00C2FF', '#A855F7'];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const px = Math.cos(ang) * (ARENA_RADIUS + 0.25);
    const pz = Math.sin(ang) * (ARENA_RADIUS + 0.25);
    const postMat = arena.trackMaterial(
      new THREE.MeshStandardMaterial({ color: postColors[i % postColors.length], roughness: 0.35 }),
    );
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(px, 0.55, pz);
    post.castShadow = true;
    arena.scene.add(post);

    const cap = new THREE.Mesh(capGeo, postMat);
    cap.position.set(px, 1.18, pz);
    cap.castShadow = true;
    arena.scene.add(cap);
  }

  // --- Decor: treasure meadow (props sit on the sand rim, outside play) ---
  // Painted radial spokes + gold rings on the grass.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const spoke = box(
      arena, 5.4, 0.025, 0.3, i % 2 ? '#FFF5CC' : '#7FE38B',
      Math.cos(a) * 4.35, 0.07, Math.sin(a) * 4.35, 0.7,
    );
    spoke.rotation.y = -a;
    spoke.castShadow = false;
    arena.scene.add(spoke);
  }
  arena.scene.add(ringTrim(arena, 6.9, '#FFC21F', 0.075, 0.045));
  arena.scene.add(ringTrim(arena, 2.6, '#FFFFFF', 0.075, 0.04));
  // Treasure chest between the back posts, lid spilling gold.
  const chest = new THREE.Group();
  chest.add(box(arena, 1.3, 0.7, 0.9, '#8A5A33', 0, 0.35, 0, 0.75));
  chest.add(box(arena, 1.36, 0.36, 0.96, '#6E4525', 0, 0.88, 0, 0.75));
  chest.add(box(arena, 0.24, 1.12, 0.98, '#FFC21F', 0, 0.56, 0, 0.3));
  chest.add(box(arena, 0.32, 0.38, 0.14, '#FFD21F', 0, 0.66, 0.5, 0.3));
  chest.add(sphere(arena, 0.2, '#FFD21F', -0.38, 1.08, 0.1, 0.3));
  chest.add(sphere(arena, 0.24, '#FFC21F', 0.05, 1.12, -0.08, 0.3));
  chest.add(sphere(arena, 0.18, '#FFE066', 0.42, 1.06, 0.14, 0.3));
  chest.position.set(3.23, 0, -7.81);
  chest.rotation.y = Math.atan2(-3.23, 7.81);
  arena.scene.add(chest);
  // Gems spilled beside the chest.
  const gemColors = ['#22D3EE', '#F472B6', '#A78BFA'];
  gemColors.forEach((c, i) => {
    const gem = cone(arena, 0.2, 0.5, c, 2.15 + i * 0.45, 0.26, -7.15 + (i % 2) * 0.3, 6);
    gem.rotation.x = Math.PI;
    arena.scene.add(gem);
  });
  // Money bags: squashed sphere + tied knot.
  const bagAt = (x: number, z: number, s: number, color: string) => {
    const bag = new THREE.Group();
    const body = sphere(arena, 0.48, color, 0, 0.42, 0, 0.8);
    body.scale.y = 0.92;
    bag.add(body);
    bag.add(cone(arena, 0.2, 0.34, color, 0, 0.95, 0, 8));
    bag.position.set(x, 0, z);
    bag.scale.setScalar(s);
    arena.scene.add(bag);
  };
  bagAt(4.55, -7.05, 1, '#2FA85C');
  bagAt(-7.95, -2.6, 0.95, '#C9A227');
  bagAt(-6.15, 5.75, 0.72, '#2FA85C'); // front corner: kept low/small
  // Stacked coin piles on the rim (front ones are low stacks).
  const coinPile = (x: number, z: number) => {
    for (let i = 0; i < 3; i++) {
      arena.scene.add(cyl(arena, 0.42 - i * 0.05, 0.42 - i * 0.05, 0.11, '#FFC21F', x, 0.06 + i * 0.12, z, 18, 0.3));
    }
  };
  coinPile(-7.81, -3.23);
  coinPile(7.81, 3.23);
  coinPile(-7.0, 4.6);
  // Trees at the back/side, low mushrooms at the front corners.
  arena.scene.add(tree(arena, -3.29, -7.94, '#2FA85C', 1.05));
  arena.scene.add(tree(arena, 7.94, -3.29, '#3DBE6C', 0.95));
  arena.scene.add(mushroom(arena, -3.23, 7.81, '#FF4D6D', 0.7));
  arena.scene.add(mushroom(arena, 6.4, 5.55, '#A855F7', 0.65));
  // Floating stars over the back rim + distant hills and clouds.
  arena.scene.add(star(arena, -5.2, 3.6, -7.2, 0.85));
  arena.scene.add(star(arena, 6.1, 4.1, -6.4, 0.7, '#FFE066'));
  arena.scene.add(hills(arena, 25, '#5FCB7A', 6));
  arena.scene.add(cloud(arena, -11, 9.5, -13, 1.5));
  arena.scene.add(cloud(arena, 12, 10.5, -11, 1.3));

    // Spawn corners match joystick corners (camera looks from +Z, so
  // screen bottom = +Z): P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right.
const spawnCoords: [number, number, number][] = [
    [-3.2, 0.06, 3.2],
    [3.2, 0.06, 3.2],
    [-3.2, 0.06, -3.2],
    [3.2, 0.06, -3.2],
  ];
  const actors = arena.spawnActors(participants, spawnCoords, 0.92);

  // Spawn Pickups
  const coinGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.38, 0.38, 0.12, 20));
  coinGeo.rotateX(Math.PI / 2);
  const starGeo = arena.trackGeometry(new THREE.OctahedronGeometry(0.42, 0));
  const candyGeo = arena.trackGeometry(new THREE.CapsuleGeometry(0.24, 0.26, 6, 12));
  const pickupRingGeo = arena.trackGeometry(new THREE.RingGeometry(0.34, 0.48, 20));
  pickupRingGeo.rotateX(-Math.PI / 2);

  const coinMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: '#FFD21F',
      emissive: '#D97706',
      emissiveIntensity: 0.28,
      metalness: 0.45,
      roughness: 0.22,
    }),
  );
  const starCoinMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: '#FFF04B',
      emissive: '#F59E0B',
      emissiveIntensity: 0.5,
      metalness: 0.55,
      roughness: 0.16,
    }),
  );
  const candyMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: '#FF3E78',
      emissive: '#BE185D',
      emissiveIntensity: 0.32,
      roughness: 0.24,
    }),
  );

  const pickups: ArenaPickup[] = [];
  const PICKUP_COUNT = 18;

  function placePickupRandomly(p: ArenaPickup): void {
    const r = 1.4 + Math.random() * (ARENA_RADIUS - 2.2);
    const a = Math.random() * Math.PI * 2;
    p.x = Math.cos(a) * r;
    p.z = Math.sin(a) * r;
    p.mesh.position.set(p.x, 0.65, p.z);
    p.ring.position.set(p.x, 0.08, p.z);
    p.active = true;
    p.mesh.visible = true;
    p.ring.visible = true;
  }

  for (let i = 0; i < PICKUP_COUNT; i++) {
    const kind: ArenaPickup['kind'] =
      i < 4 ? 'star-coin' : i === 4 || i === 5 ? 'speed-candy' : 'coin';
    const holder = new THREE.Group();
    const coreMesh =
      kind === 'star-coin'
        ? new THREE.Mesh(starGeo, starCoinMat)
        : kind === 'speed-candy'
          ? new THREE.Mesh(candyGeo, candyMat)
          : new THREE.Mesh(coinGeo, coinMat);
    coreMesh.castShadow = true;
    holder.add(coreMesh);
    arena.scene.add(holder);

    const ringMat = arena.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: kind === 'star-coin' ? '#FDE047' : kind === 'speed-candy' ? '#FF5288' : '#FBBF24',
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      }),
    );
    const ring = new THREE.Mesh(pickupRingGeo, ringMat);
    arena.scene.add(ring);

    const pickup: ArenaPickup = {
      id: i,
      kind,
      value: kind === 'star-coin' ? 3 : kind === 'speed-candy' ? 1 : 1,
      mesh: holder,
      ring,
      x: 0,
      z: 0,
      active: true,
      respawnTimer: 0,
    };
    placePickupRandomly(pickup);
    pickups.push(pickup);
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

  const multiHumanMode = participants.filter((p) => p.controlType === 'human').length > 1;

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;
  let hudStatusTag: string | null = null;
  let statusTagTimer = 0;

  actors.forEach((actor, idx) => {
    const sp = spawnCoords[idx] ?? [0, 0.06, 0];
    actor.group.position.set(sp[0], sp[1], sp[2]);
    actor.headingYaw = Math.atan2(-sp[0], -sp[2]);
    actor.ringMesh.scale.setScalar(actor.participant.controlType === 'human' ? 1.18 : 0.95);
    arena.setActorAnimation(actor, 'idle');
  });

  arena.camera.position.set(0, 12.6, 14.4);
  arena.camera.lookAt(0, 0.4, 0);

  function steerAiActor(actor: MinigameActor): { mx: number; mz: number; wantAction: boolean } {
    const pos = actor.group.position;
    let bestPickup: ArenaPickup | null = null;
    let bestScore = -999;

    const diffFactor =
      actor.participant.aiDifficulty === 'hard'
        ? 1.0
        : actor.participant.aiDifficulty === 'normal'
          ? 0.85
          : 0.65;

    for (const p of pickups) {
      if (!p.active) continue;
      const dist = Math.hypot(p.x - pos.x, p.z - pos.z);
      const priority = p.kind === 'star-coin' ? 2.6 : p.kind === 'speed-candy' ? 1.7 : 1.0;
      const rankScore = (priority * 8 - dist) * diffFactor;
      if (rankScore > bestScore) {
        bestScore = rankScore;
        bestPickup = p;
      }
    }

    if (!bestPickup) return { mx: 0, mz: 0, wantAction: false };
    const dx = bestPickup.x - pos.x;
    const dz = bestPickup.z - pos.z;
    const d = Math.hypot(dx, dz) || 1;
    return {
      mx: (dx / d) * (0.78 + diffFactor * 0.22),
      mz: (dz / d) * (0.78 + diffFactor * 0.22),
      wantAction: bestPickup.kind === 'star-coin' && d < 3.4 && actor.grounded && Math.random() < 0.04,
    };
  }

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    const results: MinigameScoreEntry[] = participants.map((p) => ({
      playerId: p.playerId,
      score: scores[p.playerId] ?? 0,
    }));
    callbacks.onFinish(results);
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;

    // Gentle camera tracking centered on humans' average position (stable for multiplayer)
    const humanActors = actors.filter((a) => a.participant.controlType === 'human');
    let camTargetX = 0;
    let camTargetZ = 0;
    if (humanActors.length === 1) {
      camTargetX = humanActors[0].group.position.x * 0.32;
      camTargetZ = humanActors[0].group.position.z * 0.24;
    } else if (humanActors.length > 1) {
      const avgX = humanActors.reduce((s, a) => s + a.group.position.x, 0) / humanActors.length;
      const avgZ = humanActors.reduce((s, a) => s + a.group.position.z, 0) / humanActors.length;
      camTargetX = avgX * 0.14;
      camTargetZ = avgZ * 0.12;
    }
    arena.camera.position.lerp(
      new THREE.Vector3(camTargetX, multiHumanMode ? 12.8 : 11.8, (multiHumanMode ? 14.8 : 13.6) + camTargetZ * 0.35),
      1 - Math.exp(-5 * dt),
    );
    arena.camera.lookAt(camTargetX, 0.35, camTargetZ);

    for (const p of pickups) {
      if (p.active) {
        p.mesh.rotation.y = elapsed * (p.kind === 'star-coin' ? 3.2 : 2.1) + p.id;
        p.mesh.position.y = 0.64 + Math.sin(elapsed * 3.8 + p.id) * 0.14;
      } else if (running) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          placePickupRandomly(p);
        }
      }
    }

    if (!running) return;

    timeLeft = Math.max(0, timeLeft - dt);
    if (statusTagTimer > 0) {
      statusTagTimer -= dt;
      if (statusTagTimer <= 0) hudStatusTag = null;
    }

    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const isHuman = actor.participant.controlType === 'human';

      let mx = 0;
      let mz = 0;
      let wantJumpDash = false;

      if (isHuman) {
        const input = humanInputs.get(pid) ?? { moveX: 0, moveY: 0, actionTriggerCount: 0 };
        const prevAction = lastActionCounts.get(pid) ?? 0;
        wantJumpDash = input.actionTriggerCount > prevAction;
        lastActionCounts.set(pid, input.actionTriggerCount);
        mx = input.moveX;
        mz = input.moveY;
      } else {
        const ai = steerAiActor(actor);
        mx = ai.mx;
        mz = ai.mz;
        wantJumpDash = ai.wantAction;
      }

      if (actor.boostTimer > 0) {
        actor.boostTimer -= dt;
      }

      const speed = actor.boostTimer > 0 ? 8.6 : 6.1;
      const moveLen = Math.hypot(mx, mz);
      if (moveLen > 0.08) {
        const nx = mx / Math.max(1, moveLen);
        const nz = mz / Math.max(1, moveLen);
        actor.vx = nx * speed * Math.min(1, moveLen);
        actor.vz = nz * speed * Math.min(1, moveLen);
        actor.headingYaw = Math.atan2(actor.vx, actor.vz);
      } else {
        actor.vx *= Math.exp(-12 * dt);
        actor.vz *= Math.exp(-12 * dt);
      }

      if (wantJumpDash && actor.grounded) {
        actor.vy = 6.9;
        actor.grounded = false;
        actor.vx += Math.sin(actor.headingYaw) * 3.4;
        actor.vz += Math.cos(actor.headingYaw) * 3.4;
        if (isHuman) audioManager.play('jump');
        arena.setActorAnimation(actor, 'jump');
      }

      actor.group.position.x += actor.vx * dt;
      actor.group.position.z += actor.vz * dt;

      const distFromCenter = Math.hypot(actor.group.position.x, actor.group.position.z);
      if (distFromCenter > ARENA_RADIUS - 0.55) {
        const scale = (ARENA_RADIUS - 0.55) / distFromCenter;
        actor.group.position.x *= scale;
        actor.group.position.z *= scale;
      }

      if (!actor.grounded) {
        actor.vy -= 18.5 * dt;
        actor.yOffset += actor.vy * dt;
        if (actor.yOffset <= 0) {
          actor.yOffset = 0;
          actor.vy = 0;
          actor.grounded = true;
        }
      }
      actor.group.position.y = 0.06 + actor.yOffset;

      if (actor.grounded) {
        const spd = Math.hypot(actor.vx, actor.vz);
        arena.setActorAnimation(actor, spd > 3.8 ? 'run' : spd > 0.45 ? 'walk' : 'idle');
      }

      // Pickup collision
      for (const p of pickups) {
        if (!p.active) continue;
        const dx = p.x - actor.group.position.x;
        const dz = p.z - actor.group.position.z;
        if (dx * dx + dz * dz < 0.85 * 0.85 && actor.yOffset < 1.25) {
          p.active = false;
          p.mesh.visible = false;
          p.ring.visible = false;
          p.respawnTimer = p.kind === 'star-coin' ? 3.0 : p.kind === 'speed-candy' ? 4.5 : 1.75;

          scores[pid] = (scores[pid] ?? 0) + p.value;

          if (p.kind === 'speed-candy') {
            actor.boostTimer = 2.4;
            if (isHuman) {
              hudStatusTag = `${actor.participant.name} 糖果加速！`;
              statusTagTimer = 1.6;
              audioManager.play('item');
            }
          } else if (p.kind === 'star-coin') {
            if (isHuman) {
              hudStatusTag = `${actor.participant.name} 星幣 +3！`;
              statusTagTimer = 1.1;
              audioManager.play('star');
            }
          } else if (isHuman) {
            audioManager.play('coin');
          }

          arena.spawnBurst(
            new THREE.Vector3(p.x, 0.75, p.z),
            p.kind === 'star-coin' ? '#FFF04B' : p.kind === 'speed-candy' ? '#FF3E78' : '#FFD21F',
            p.kind === 'star-coin' ? 12 : 7,
          );
        }
      }
    }

    // Soft character separation bump
    for (let i = 0; i < actors.length; i++) {
      for (let j = i + 1; j < actors.length; j++) {
        const a = actors[i].group.position;
        const b = actors[j].group.position;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 0.85) {
          const push = (0.85 - d) * 0.5;
          a.x -= (dx / d) * push;
          a.z -= (dz / d) * push;
          b.x += (dx / d) * push;
          b.z += (dz / d) * push;
        }
      }
    }

    if (elapsed - lastHudEmit > 0.1 || timeLeft <= 0) {
      lastHudEmit = elapsed;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        statusTag: hudStatusTag ?? (multiHumanMode ? '全員即時同場開搶！' : null),
      });
    }

    if (timeLeft <= 0) {
      finishMatch();
    }
  });

  return {
    startPlay: () => {
      running = true;
      callbacks.onHudUpdate({
        timeRemainingSec: MATCH_DURATION,
        scores: { ...scores },
        statusTag: multiHumanMode ? '全員即時同場開搶！' : '快衝刺搶金幣！',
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
