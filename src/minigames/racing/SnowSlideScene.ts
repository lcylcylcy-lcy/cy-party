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
import { ActionFeedback, jumpReadiness, timeToLand } from '../scenes/ActionFeedback';
import { MinigameArenaBase } from '../scenes/MinigameArenaBase';
import { box, cloud, cone, flag, sphere, torus, tree } from '../scenes/DecorKit';

interface SkierState {
  x: number;
  vx: number;
  speed: number;
  distance: number;
  bonus: number;
  jumpY: number;
  jumpVy: number;
  stunTimer: number;
  boostTimer: number;
  aiTargetX: number;
  aiTimer: number;
  jumpBuffer: number;
  gateCombo: number;
  comboTimer: number;
  gates: number;
}

interface SlopeEntity {
  kind: 'gate' | 'bell' | 'snowball' | 'tree';
  x: number;
  z: number;
  active: boolean;
  mesh: THREE.Object3D;
  // Per-skier claim: a gate/bell/obstacle resolves once per player, so the
  // first actor in list order can't consume it for everyone else.
  claimedBy: Set<string>;
}

export function createSnowSlideScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#38BDF8',
    skyBottom: '#F0F9FF',
    fogColor: '#BAE6FD',
    fov: 48,
  });

  const MATCH_DURATION = 22;
  const SLOPE_HALF_W = 6.6;

  // Snowy downhill slope plane + side pine banks
  const snowGeo = arena.trackGeometry(new THREE.BoxGeometry(SLOPE_HALF_W * 2 + 2.4, 0.5, 42));
  const snowMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.7 }),
  );
  const slopeMesh = new THREE.Mesh(snowGeo, snowMat);
  slopeMesh.position.set(0, -0.25, -8);
  slopeMesh.receiveShadow = true;
  arena.scene.add(slopeMesh);

  const railGeo = arena.trackGeometry(new THREE.BoxGeometry(0.6, 0.65, 42));
  const railMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#7DD3FC', roughness: 0.5 }));
  const leftRail = new THREE.Mesh(railGeo, railMat);
  leftRail.position.set(-SLOPE_HALF_W - 0.5, 0.25, -8);
  const rightRail = new THREE.Mesh(railGeo, railMat);
  rightRail.position.set(SLOPE_HALF_W + 0.5, 0.25, -8);
  arena.scene.add(leftRail, rightRail);

  const spawnCoords: [number, number, number][] = participants.map((_, i) => [
    (i - (participants.length - 1) / 2) * 2.2,
    0.1,
    3.5,
  ]);
  const actors = arena.spawnActors(participants, spawnCoords, 0.85);
  const feedback = new ActionFeedback(actors);

  // Add twin skis under each character
  const skiGeo = arena.trackGeometry(new THREE.BoxGeometry(0.14, 0.05, 1.15));
  const skiMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.35 }));
  actors.forEach((actor) => {
    const sL = new THREE.Mesh(skiGeo, skiMat);
    sL.position.set(-0.18, 0.03, 0);
    const sR = new THREE.Mesh(skiGeo, skiMat);
    sR.position.set(0.18, 0.03, 0);
    actor.group.add(sL, sR);
    actor.headingYaw = Math.PI; // face forward (-Z)
  });

  const skiers = new Map<string, SkierState>();
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();
  const scores: Record<string, number> = {};

  actors.forEach((actor, i) => {
    const pid = actor.participant.playerId;
    skiers.set(pid, {
      x: spawnCoords[i][0],
      vx: 0,
      speed: 7.5,
      distance: 0,
      bonus: 0,
      jumpY: 0,
      jumpVy: 0,
      stunTimer: 0,
      boostTimer: 0,
      aiTargetX: spawnCoords[i][0],
      aiTimer: Math.random() * 0.3,
      jumpBuffer: 0,
      gateCombo: 0,
      comboTimer: 0,
      gates: 0,
    });
    scores[pid] = 0;
    if (actor.participant.controlType === 'human') {
      humanInputs.set(pid, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(pid, 0);
    }
  });

  // Scrolling slope obstacles, slalom gates & gold bells
  const entities: SlopeEntity[] = [];
  const poleGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.08, 0.08, 1.35, 10));
  const flagRedMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FF2E54', roughness: 0.35 }));
  const bellGeo = arena.trackGeometry(new THREE.OctahedronGeometry(0.34, 0));
  const bellMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FFD21F', emissive: '#F59E0B', emissiveIntensity: 0.45, roughness: 0.2 }),
  );
  const ballGeo = arena.trackGeometry(new THREE.SphereGeometry(0.45, 14, 10));
  const ballMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.8 }));
  const treeConeGeo = arena.trackGeometry(new THREE.ConeGeometry(0.55, 1.4, 10));
  const treeMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.65 }));

  function resetSlopeEntity(ent: SlopeEntity, zPos: number): void {
    // Keep entities from stacking at the same depth (an unavoidable
    // gate+tree wall): sample x/z and prefer clearance from neighbours.
    let bestX = (Math.random() - 0.5) * (SLOPE_HALF_W * 1.75);
    let bestZ = zPos;
    let bestClearance = -Infinity;
    for (let attempt = 0; attempt < 8; attempt++) {
      const cx = (Math.random() - 0.5) * (SLOPE_HALF_W * 1.75);
      const cz = zPos - Math.random() * 2.4;
      let clearance = Infinity;
      for (const other of entities) {
        if (other === ent) continue;
        clearance = Math.min(clearance, Math.hypot(cx - other.x, (cz - other.z) * 0.7));
      }
      if (clearance > bestClearance) {
        bestClearance = clearance;
        bestX = cx;
        bestZ = cz;
      }
      if (clearance > 2.6) break;
    }
    ent.x = bestX;
    ent.z = bestZ;
    ent.active = true;
    ent.claimedBy.clear();
    ent.mesh.visible = true;
    ent.mesh.position.set(ent.x, ent.kind === 'bell' ? 0.55 : ent.kind === 'snowball' ? 0.45 : 0, ent.z);
  }

  for (let i = 0; i < 16; i++) {
    const kind: SlopeEntity['kind'] =
      i % 4 === 0 ? 'gate' : i % 4 === 1 ? 'bell' : i % 4 === 2 ? 'snowball' : 'tree';
    let mesh: THREE.Object3D;
    if (kind === 'gate') {
      const g = new THREE.Group();
      const pL = new THREE.Mesh(poleGeo, flagRedMat);
      pL.position.set(-0.95, 0.68, 0);
      const pR = new THREE.Mesh(poleGeo, flagRedMat);
      pR.position.set(0.95, 0.68, 0);
      g.add(pL, pR);
      mesh = g;
    } else if (kind === 'bell') {
      mesh = new THREE.Mesh(bellGeo, bellMat);
    } else if (kind === 'snowball') {
      mesh = new THREE.Mesh(ballGeo, ballMat);
    } else {
      const t = new THREE.Mesh(treeConeGeo, treeMat);
      t.position.y = 0.7;
      mesh = t;
    }
    arena.scene.add(mesh);
    const ent: SlopeEntity = { kind, x: 0, z: -20, active: true, mesh, claimedBy: new Set() };
    resetSlopeEntity(ent, -6 - i * 2.1);
    entities.push(ent);
  }

  // --- Snow decor: side snow banks, pines, snowmen, cabin, distant peaks ---
  // Everything sits outside the rails (|x| > 7.4) so the slope stays clear;
  // foreground (+Z) props are low or pushed to the sides.
  arena.scene.add(
    box(arena, 5.6, 0.5, 42, '#E0F2FE', -10.4, -0.3, -8, 0.85),
    box(arena, 5.6, 0.5, 42, '#E0F2FE', 10.4, -0.3, -8, 0.85),
    // Icy lane lines flat on the slope edges (visual only)
    box(arena, 0.18, 0.03, 34, '#BAE6FD', -5.9, 0.02, -10, 0.35),
    box(arena, 0.18, 0.03, 34, '#BAE6FD', 5.9, 0.02, -10, 0.35),
  );
  // Distant snow-capped peaks behind the slope end
  [[-12, -27, 5, 8], [0, -31, 6, 9.5], [12, -27, 5, 8]].forEach(([mx, mz, mr, mh]) => {
    arena.scene.add(cone(arena, mr, mh, '#93C5FD', mx, mh / 2 - 0.5, mz, 7));
    arena.scene.add(cone(arena, mr * 0.42, mh * 0.42, '#FFFFFF', mx, mh - mh * 0.21 - 0.5, mz, 7));
  });
  arena.scene.add(cloud(arena, -10, 8, -20, 1.3), cloud(arena, 10, 9, -22, 1.3));
  // Pine trees lining both banks
  const pines: [number, number, number][] = [
    [-8.7, -18, 1.3], [8.8, -15, 1.2], [-9.2, -10, 1.1],
    [8.7, -5, 1.25], [-8.8, 0.5, 0.95], [9.0, 3.8, 0.8],
  ];
  for (const [px, pz, ps] of pines) {
    const pine = tree(arena, px, pz, '#1E7A46', ps, true);
    pine.position.y = -0.05;
    arena.scene.add(pine);
  }
  // Wooden cabin on the left bank
  const cabin = new THREE.Group();
  const cabinRoof = cone(arena, 2.15, 1.25, '#F8FAFC', 0, 2.3, 0, 4);
  cabinRoof.rotation.y = Math.PI / 4;
  cabin.add(
    box(arena, 2.7, 1.7, 2.3, '#A9713D', 0, 0.85, 0, 0.8),
    cabinRoof,
    box(arena, 0.6, 1.05, 0.08, '#6B3F1D', -0.55, 0.52, 1.19),
    box(arena, 0.55, 0.55, 0.08, '#FFE9A8', 0.7, 1.05, 1.19),
    box(arena, 0.4, 0.8, 0.4, '#94A3B8', -0.8, 2.5, -0.4),
  );
  cabin.position.set(-10.6, -0.05, -14);
  cabin.rotation.y = 0.35;
  arena.scene.add(cabin);
  // Snowmen: three stacked spheres, carrot nose, scarf
  function snowman(x: number, z: number, s: number): THREE.Group {
    const g = new THREE.Group();
    const nose = cone(arena, 0.09, 0.42, '#FF8A3D', 0, 1.82, 0.45, 8);
    nose.rotation.x = Math.PI / 2;
    const scarf = torus(arena, 0.34, 0.09, '#FF2E54', 0, 1.55, 0);
    scarf.rotation.x = Math.PI / 2;
    g.add(
      sphere(arena, 0.55, '#FFFFFF', 0, 0.5, 0, 0.85),
      sphere(arena, 0.42, '#FFFFFF', 0, 1.22, 0, 0.85),
      sphere(arena, 0.32, '#FFFFFF', 0, 1.82, 0, 0.85),
      nose,
      sphere(arena, 0.045, '#1E293B', -0.11, 1.92, 0.29),
      sphere(arena, 0.045, '#1E293B', 0.11, 1.92, 0.29),
      scarf,
    );
    g.position.set(x, -0.05, z);
    g.scale.setScalar(s);
    return g;
  }
  arena.scene.add(snowman(-8.8, 3.4, 0.8), snowman(8.9, -9.5, 1));
  // Ice crystal spikes just outside the rails
  [[-7.75, -2], [7.75, -7], [-7.75, -12], [7.75, -17], [-7.75, 2.5], [7.75, 1]].forEach(([ix, iz], i) => {
    const spike = cone(arena, 0.27, 1.05, '#67E8F9', ix, 0.48, iz, 7);
    spike.rotation.z = i % 2 === 0 ? 0.12 : -0.12;
    arena.scene.add(spike);
  });
  // Low snow piles (foreground ones stay flat and to the sides)
  const pileSpots: [number, number, number][] = [
    [-8.0, 5.6, 0.8], [8.0, 5.8, 0.7], [-8.1, -6.5, 0.9], [8.1, -12, 0.8], [-8.0, -15.5, 0.7],
  ];
  pileSpots.forEach(([px, pz, pr], i) => {
    const pile = sphere(arena, pr, i % 2 === 0 ? '#FFFFFF' : '#E0F2FE', px, 0.02, pz, 0.9);
    pile.scale.y = 0.32;
    arena.scene.add(pile);
  });
  arena.scene.add(flag(arena, -7.9, -20, '#FF2E54'), flag(arena, 7.9, -20, '#22D3EE'));

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;
  let statusTag: string | null = null;
  let statusTagTimer = 0;

  arena.camera.position.set(0, 5.8, 10.6);
  arena.camera.lookAt(0, 0.4, -2.5);

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    callbacks.onHudUpdate({ timeRemainingSec: 0, scores: { ...scores }, statusTag: '時間到！' });
    callbacks.onFinish(
      participants.map((p) => {
        const sk = skiers.get(p.playerId);
        return {
          playerId: p.playerId,
          score: scores[p.playerId] ?? 0,
          tieBreaker: sk ? Math.round(sk.distance * 10) + sk.gates * 20 + sk.bonus : 0,
        };
      }),
    );
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;

    arena.camera.position.lerp(new THREE.Vector3(0, 5.8, 10.6), 1 - Math.exp(-6 * dt));
    arena.camera.lookAt(0, 0.4, -2.5);

    if (!running) return;
    dt = Math.min(dt, timeLeft);
    timeLeft = Math.max(0, timeLeft - dt);
    if (statusTagTimer > 0) {
      statusTagTimer -= dt;
      if (statusTagTimer <= 0) statusTag = null;
    }

    // Shared slope scroll follows the pack's median speed (boosts/stuns
    // visibly change encounter rate) with a gentle difficulty ramp.
    const speeds = actors
      .map((a) => skiers.get(a.participant.playerId)!.speed)
      .sort((a, b) => a - b);
    const medianSpeed = speeds[Math.floor(speeds.length / 2)] ?? 8.4;
    const scrollSpeed = THREE.MathUtils.clamp(
      medianSpeed * 0.92 + (MATCH_DURATION - timeLeft) * 0.045,
      6.4,
      11.6,
    );
    for (const ent of entities) {
      ent.z += scrollSpeed * dt;
      if (ent.kind === 'bell' && ent.active) {
        ent.mesh.rotation.y = elapsed * 3.0;
      }
      if (ent.z > 6.5) {
        resetSlopeEntity(ent, -26 - Math.random() * 6);
      } else {
        ent.mesh.position.z = ent.z;
      }
    }

    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const sk = skiers.get(pid)!;
      if (sk.stunTimer > 0) sk.stunTimer -= dt;
      if (sk.boostTimer > 0) sk.boostTimer -= dt;

      let moveX = 0;
      let tuck = 0;
      let wantJump = false;

      if (actor.participant.controlType === 'human') {
        const input = humanInputs.get(pid);
        if (input) {
          moveX = Math.abs(input.moveX) < 0.07 ? 0 : input.moveX;
          // Analog: push up = tuck (fast, less steering), pull down = brake
          // (slower, sharper carving) for tight obstacle lines.
          tuck = THREE.MathUtils.clamp(-input.moveY, -1, 1);
          const prev = lastActionCounts.get(pid) ?? 0;
          if (input.actionTriggerCount > prev) {
            lastActionCounts.set(pid, input.actionTriggerCount);
            wantJump = true;
            // Too early for the jump buffer to save it: respond, don't eat it.
            const tooEarly =
              (sk.jumpY > 0.02 && timeToLand(sk.jumpY, sk.jumpVy, 18) > 0.16) ||
              sk.stunTimer > 0.16;
            if (tooEarly) {
              if (feedback.denied(actor)) audioManager.play('back');
              statusTag =
                sk.stunTimer > 0.16
                  ? `${actor.participant.name} 被撞暈了，稍等一下！`
                  : '還在空中，落地才能再跳！';
              statusTagTimer = 0.75;
            }
          }
        }
      } else {
        const diff = actor.participant.aiDifficulty;
        const skill = diff === 'hard' ? 1.0 : diff === 'normal' ? 0.72 : 0.45;
        sk.aiTimer -= dt;
        if (sk.aiTimer <= 0) {
          sk.aiTimer = diff === 'hard' ? 0.22 : diff === 'normal' ? 0.38 : 0.6;
          let targetX = sk.x;
          let bestScore = -Infinity;
          for (const ent of entities) {
            if (ent.claimedBy.has(pid) || ent.z > 3.3 || ent.z < -11) continue;
            if (ent.kind === 'gate' || ent.kind === 'bell') {
              const val =
                (ent.kind === 'gate' ? 5 : 4) * (0.45 + skill * 0.55) -
                Math.abs(ent.x - sk.x) * 0.45 -
                Math.abs(ent.z - 3.5) * 0.08 +
                Math.random() * (diff === 'easy' ? 2.2 : 0.7);
              if (val > bestScore) {
                bestScore = val;
                targetX = ent.x;
              }
            }
          }
          // Obstacle avoidance overrides greed when a hit is imminent:
          // steer to the open side, or jump a snowball if lined up.
          for (const ent of entities) {
            if (ent.claimedBy.has(pid)) continue;
            if (ent.kind !== 'snowball' && ent.kind !== 'tree') continue;
            const dz = 3.5 - ent.z;
            if (dz > 0 && dz < 3.4 && Math.abs(ent.x - sk.x) < 1.05) {
              if (ent.kind === 'snowball' && dz < 1.5 && sk.jumpY <= 0.02 && Math.random() < skill) {
                wantJump = true;
              } else if (Math.random() < 0.35 + skill * 0.65) {
                targetX = THREE.MathUtils.clamp(
                  ent.x + (sk.x >= ent.x ? 1.7 : -1.7),
                  -SLOPE_HALF_W + 0.8,
                  SLOPE_HALF_W - 0.8,
                );
              }
            }
          }
          sk.aiTargetX = targetX;
        }
        moveX = THREE.MathUtils.clamp((sk.aiTargetX - sk.x) * 0.85, -1, 1) * (0.7 + skill * 0.3);
        tuck = diff === 'hard' ? 0.75 : diff === 'normal' ? 0.4 : 0.1;
      }

      if (wantJump) sk.jumpBuffer = 0.14;
      else if (sk.jumpBuffer > 0) sk.jumpBuffer -= dt;
      if (sk.jumpBuffer > 0 && sk.jumpY <= 0.02 && sk.stunTimer <= 0) {
        sk.jumpBuffer = 0;
        sk.jumpVy = 6.6;
        feedback.success(actor);
        if (actor.participant.controlType === 'human') audioManager.play('jump');
        arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.1, 0)), '#FFFFFF', 12);
        arena.spawnBurst(
          actor.group.position.clone().add(new THREE.Vector3(0, 0.35, 0)),
          actor.participant.colorHex,
          8,
        );
      }

      if (sk.jumpY > 0 || sk.jumpVy !== 0) {
        sk.jumpVy -= 18 * dt;
        sk.jumpY += sk.jumpVy * dt;
        // Snow sparkle trail while airborne.
        if (sk.jumpY > 0.15 && Math.random() < dt * 22) {
          arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.05, 0.35)), '#FFFFFF', 2);
        }
        if (sk.jumpY <= 0) {
          sk.jumpY = 0;
          sk.jumpVy = 0;
          feedback.land(actor);
          arena.spawnBurst(actor.group.position.clone(), '#E0F2FE', 10);
        }
      }
      if (sk.comboTimer > 0) {
        sk.comboTimer -= dt;
        if (sk.comboTimer <= 0) sk.gateCombo = 0;
      }

      // Carving: lateral velocity builds and releases like edges on snow;
      // tucking trades steering authority for speed, braking gains it.
      const steerAuthority = tuck > 0.3 ? 0.78 : tuck < -0.3 ? 1.18 : 1;
      const targetVx = sk.stunTimer > 0 ? 0 : moveX * 6.4 * steerAuthority;
      sk.vx = THREE.MathUtils.damp(sk.vx, targetVx, sk.jumpY > 0.05 ? 3.2 : 9, dt);
      sk.x = THREE.MathUtils.clamp(sk.x + sk.vx * dt, -SLOPE_HALF_W + 0.55, SLOPE_HALF_W - 0.55);
      if (Math.abs(sk.x) >= SLOPE_HALF_W - 0.56) sk.vx *= 0.35;
      const targetSpd =
        sk.stunTimer > 0 ? 3.5 : sk.boostTimer > 0 ? 12.2 : 8.2 + tuck * 2.1 - Math.abs(sk.vx) * 0.12;
      sk.speed = THREE.MathUtils.damp(sk.speed, targetSpd, 6, dt);
      sk.distance += sk.speed * dt;
      // Snow spray while carving hard or boosting.
      if ((Math.abs(sk.vx) > 3.4 || sk.boostTimer > 0) && sk.jumpY <= 0.02 && Math.random() < dt * 18) {
        arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.08, 0.4)), '#FFFFFF', 2);
      }
      feedback.update(
        actor,
        dt,
        jumpReadiness(sk.jumpY <= 0.02, sk.jumpY, sk.jumpVy, 18),
        sk.boostTimer > 0 ? 1.35 : 1,
      );

      // Collisions at player plane z = 3.5, resolved once per skier.
      for (const ent of entities) {
        if (ent.claimedBy.has(pid)) continue;
        if (Math.abs(ent.z - 3.5) >= 0.72) continue;
        const dx = Math.abs(sk.x - ent.x);
        if (ent.kind === 'gate' && dx < 0.8) {
          ent.claimedBy.add(pid);
          sk.gates += 1;
          sk.gateCombo += 1;
          sk.comboTimer = 4;
          sk.bonus += 5;
          sk.boostTimer = Math.max(sk.boostTimer, 1.0);
          statusTag =
            sk.gateCombo >= 3
              ? `${actor.participant.name} 連過 ${sk.gateCombo} 旗門！`
              : `${actor.participant.name} 過旗門 +5！`;
          statusTagTimer = 1.0;
          audioManager.play('confirm');
          arena.emitEffect(sk.gateCombo >= 3 ? 'mg-combo' : 'mg-score', actor.group.position.clone(), '#22D3EE');
          arena.spawnBurst(actor.group.position, '#22D3EE', 9);
        } else if (ent.kind === 'bell' && dx < 0.85) {
          ent.claimedBy.add(pid);
          sk.bonus += 4;
          statusTag = `${actor.participant.name} 金鈴 +4！`;
          statusTagTimer = 0.9;
          audioManager.play('coin');
          arena.emitEffect('coin-gain', actor.group.position.clone(), actor.participant.colorHex);
          arena.spawnBurst(actor.group.position, '#FFD21F', 9);
        } else if ((ent.kind === 'snowball' || ent.kind === 'tree') && dx < 0.72) {
          ent.claimedBy.add(pid);
          if (ent.kind === 'snowball' && sk.jumpY > 0.5) {
            sk.bonus += 2;
            statusTag = `${actor.participant.name} 跳過雪球 +2！`;
            statusTagTimer = 0.9;
            audioManager.play('tap');
            arena.emitEffect('mg-score', actor.group.position.clone(), '#FFFFFF');
          } else {
            sk.stunTimer = 0.85;
            sk.boostTimer = 0;
            sk.gateCombo = 0;
            sk.vx *= 0.25;
            statusTag = `${actor.participant.name} 撞到了！`;
            statusTagTimer = 0.9;
            audioManager.play('fall');
            arena.emitEffect('coin-loss', actor.group.position.clone(), '#FFFFFF');
            arena.spawnBurst(actor.group.position, '#FFFFFF', 11);
          }
        }
      }

      actor.group.position.set(sk.x, 0.1 + sk.jumpY, 3.5);
      actor.headingYaw = Math.PI - THREE.MathUtils.clamp(sk.vx * 0.09, -0.5, 0.5);
      arena.setActorAnimation(actor, sk.stunTimer > 0 ? 'fall' : sk.jumpY > 0.1 ? 'jump' : 'run');
      scores[pid] = Math.max(0, Math.round(sk.distance * 0.45) + sk.bonus);
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.1) {
      lastHudEmit = 0;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        statusTag: statusTag ?? '過旗門加速，跳躍閃雪球！',
      });
    }

    if (timeLeft <= 0) finishMatch();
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
