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
import { box, cloudRing, cyl, mat, ringTrim, sphere, star, torus } from '../scenes/DecorKit';

export function createSpinPlatformScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#0284C7',
    skyBottom: '#FEF08A',
    fogColor: '#7DD3FC',
    fov: 46,
  });

  const DISC_R = 6.4;
  const MATCH_DURATION = 24;

  const sea = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(26, 26, 0.4, 36)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#0EA5E9', roughness: 0.2 })),
  );
  sea.position.y = -1.4;
  arena.scene.add(sea);

  // Rotating striped disc
  const discGroup = new THREE.Group();
  const discMesh = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(DISC_R, DISC_R - 0.3, 0.45, 36)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.45 })),
  );
  discMesh.position.y = -0.22;
  discMesh.receiveShadow = true;
  discGroup.add(discMesh);

  const stripeMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FB7185', roughness: 0.4 }));
  const stripeGeo = arena.trackGeometry(new THREE.BoxGeometry(DISC_R * 1.9, 0.04, 0.55));
  const stripeA = new THREE.Mesh(stripeGeo, stripeMat);
  stripeA.position.y = 0.02;
  const stripeB = new THREE.Mesh(stripeGeo, stripeMat);
  stripeB.position.y = 0.02;
  stripeB.rotation.y = Math.PI / 2;
  discGroup.add(stripeA, stripeB);
  arena.scene.add(discGroup);

  // Central sweeper pillar & low bar
  const hub = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(0.65, 0.78, 1.35, 16)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#7C3AED', roughness: 0.35 })),
  );
  hub.position.y = 0.65;
  hub.castShadow = true;
  arena.scene.add(hub);

  const sweeperGroup = new THREE.Group();
  const beamGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.2, 0.2, DISC_R * 1.9, 12));
  beamGeo.rotateZ(Math.PI / 2);
  const beam = new THREE.Mesh(
    beamGeo,
    arena.trackMaterial(
      new THREE.MeshStandardMaterial({ color: '#FF2E54', emissive: '#E11D48', emissiveIntensity: 0.28 }),
    ),
  );
  beam.position.y = 0.42;
  beam.castShadow = true;
  sweeperGroup.add(beam);
  arena.scene.add(sweeperGroup);

  // --- Decor: spinning stage ---
  const glow = (m: THREE.Mesh, color: string): THREE.Mesh => {
    m.material = mat(arena, color, 0.3, { emissive: color, emissiveIntensity: 0.9 });
    m.castShadow = false;
    return m;
  };
  // Stage apron ring under the disc (front edge stays low).
  arena.scene.add(cyl(arena, 8.9, 9.15, 0.55, '#312E81', 0, -0.83, 0, 40, 0.7));
  arena.scene.add(glow(ringTrim(arena, 8.6, '#22D3EE', -0.52, 0.07), '#22D3EE'));
  // Radial rainbow spokes + glowing rings ride ON the rotating discGroup
  // so the pattern spins with the platform under the players' feet.
  const spokeColors = ['#FB7185', '#FBBF24', '#4ADE80', '#38BDF8'];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const spoke = box(
      arena, 4.6, 0.03, 0.62, spokeColors[i % spokeColors.length],
      Math.cos(a) * 3.55, 0.045, Math.sin(a) * 3.55, 0.5,
    );
    spoke.rotation.y = -a;
    spoke.castShadow = false;
    discGroup.add(spoke);
  }
  discGroup.add(glow(ringTrim(arena, 5.95, '#22D3EE', 0.06, 0.07), '#22D3EE'));
  discGroup.add(glow(ringTrim(arena, 2.0, '#F472B6', 0.06, 0.05), '#F472B6'));
  // Glowing edge bulbs around the rim, also spinning with the disc.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const c = i % 2 ? '#FDE047' : '#F472B6';
    discGroup.add(glow(
      sphere(arena, 0.12, c, Math.cos(a) * 6.18, 0.14, Math.sin(a) * 6.18, 0.3), c,
    ));
  }
  // Disco ball on a rod above the hub (clear of the sweeper bar below).
  arena.scene.add(cyl(arena, 0.05, 0.05, 0.85, '#E8E8F0', 0, 1.72, 0, 8, 0.4));
  arena.scene.add(glow(sphere(arena, 0.48, '#C4B5FD', 0, 2.5, 0, 0.25), '#A78BFA'));
  const discoRing = torus(arena, 0.64, 0.05, '#FDE047', 0, 2.5, 0);
  discoRing.rotation.x = 1.15;
  arena.scene.add(glow(discoRing, '#FDE047'));
  // Stage light pillars on the apron: tall at the back, shorter at sides,
  // none at the front so the view stays clear. Heads face the disc.
  const pillar = (x: number, z: number, s: number, lens: string) => {
    const g = new THREE.Group();
    g.add(box(arena, 0.7, 0.35, 0.7, '#1F2430', 0, 0.18, 0, 0.6));
    g.add(cyl(arena, 0.09, 0.11, 2.6, '#3A4356', 0, 1.65, 0, 10, 0.4));
    g.add(box(arena, 0.85, 0.55, 0.45, '#1F2430', 0, 3.15, 0.08, 0.6));
    g.add(glow(sphere(arena, 0.24, lens, 0, 3.15, 0.36, 0.3), lens));
    g.position.set(x, -0.55, z);
    g.rotation.y = Math.atan2(-x, -z);
    g.scale.setScalar(s);
    arena.scene.add(g);
  };
  pillar(-6.4, -5.6, 1, '#F472B6');
  pillar(6.4, -5.6, 1, '#22D3EE');
  pillar(-8.35, 0.4, 0.82, '#FDE047');
  pillar(8.35, 0.4, 0.82, '#4ADE80');
  // Backdrop panels behind the stage with a bulb on top of each.
  const panelColors = ['#7C3AED', '#2563EB', '#DB2777'];
  [-0.62, 0, 0.62].forEach((off, i) => {
    const a = -Math.PI / 2 + off;
    const px = Math.cos(a) * 11.6;
    const pz = Math.sin(a) * 11.6;
    const panel = box(arena, 3.4, 4.8, 0.35, panelColors[i], px, 1.25, pz, 0.65);
    panel.rotation.y = Math.atan2(-px, -pz);
    arena.scene.add(panel);
    arena.scene.add(glow(sphere(arena, 0.22, '#FDE047', px, 3.85, pz, 0.3), '#FDE047'));
  });
  // Confetti balls with ribbon rings, floating over the back/sides.
  const confetti: [number, number, number, string][] = [
    [-7.6, 4.2, -3.8, '#FB7185'], [7.6, 4.5, -3.8, '#38BDF8'],
    [-4.8, 5.1, -7.4, '#FBBF24'], [4.8, 4.8, -7.4, '#4ADE80'],
  ];
  for (const [x, y, z, c] of confetti) {
    arena.scene.add(sphere(arena, 0.42, c, x, y, z, 0.4));
    const ribbon = torus(arena, 0.56, 0.06, '#FFFFFF', x, y, z);
    ribbon.rotation.x = 1.1;
    ribbon.rotation.y = x * 0.2;
    arena.scene.add(ribbon);
  }
  arena.scene.add(star(arena, -4.4, 5.6, -8.6, 0.8));
  arena.scene.add(star(arena, 4.4, 6.0, -8.6, 0.65, '#F9A8D4'));
  arena.scene.add(cloudRing(arena, 18, 4, 9.5));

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
  const survivalSeconds: Record<string, number> = {};
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    survivalSeconds[p.playerId] = 0;
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    }
  });

  let discAngle = 0;
  let sweeperAngle = 0;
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
    actors.forEach((a) => {
      if (!a.eliminated) {
        scores[a.participant.playerId] = Math.round(survivalSeconds[a.participant.playerId] * 2) + 8;
      } else {
        scores[a.participant.playerId] = Math.round(survivalSeconds[a.participant.playerId] * 2);
      }
    });
    callbacks.onFinish(
      participants.map((p) => ({
        playerId: p.playerId,
        score: scores[p.playerId] ?? 0,
        tieBreaker: Math.round(survivalSeconds[p.playerId] * 10),
      })),
    );
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;
    if (!running) return;

    timeLeft = Math.max(0, timeLeft - dt);
    const discOmega = 0.65 + (MATCH_DURATION - timeLeft) * 0.028;
    const sweepOmega = -1.65 - (MATCH_DURATION - timeLeft) * 0.055;
    discAngle += discOmega * dt;
    sweeperAngle += sweepOmega * dt;
    discGroup.rotation.y = discAngle;
    sweeperGroup.rotation.y = sweeperAngle;

    let aliveCount = 0;
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      if (actor.eliminated) {
        actor.vy -= 19 * dt;
        actor.yOffset += actor.vy * dt;
        actor.group.position.x += actor.vx * dt;
        actor.group.position.z += actor.vz * dt;
        actor.group.position.y = actor.yOffset;
        continue;
      }

      aliveCount += 1;
      survivalSeconds[pid] += dt;
      if (actor.stunTimer > 0) actor.stunTimer -= dt;

      // Platform drag rotation on actor position
      const px = actor.group.position.x;
      const pz = actor.group.position.z;
      const dragVx = -pz * discOmega * 0.65;
      const dragVz = px * discOmega * 0.65;

      let mx = 0;
      let mz = 0;
      let wantJump = false;

      if (actor.participant.controlType === 'human') {
        const inp = humanInputs.get(pid);
        if (inp) {
          mx = inp.moveX;
          mz = inp.moveY;
          const prev = lastActionCounts.get(pid) ?? 0;
          if (inp.actionTriggerCount > prev) {
            lastActionCounts.set(pid, inp.actionTriggerCount);
            wantJump = true;
          }
        }
      } else {
        const diff = actor.participant.aiDifficulty;
        const spdMul = diff === 'hard' ? 1.0 : diff === 'normal' ? 0.85 : 0.68;
        // AI stays near safe mid-ring radius ~2.9 and jumps when beam approaches
        const rad = Math.hypot(px, pz) || 1;
        const desiredR = 2.9;
        const radialErr = desiredR - rad;
        mx = ((px / rad) * radialErr * 0.55 - (pz / rad) * 0.45) * spdMul;
        mz = ((pz / rad) * radialErr * 0.55 + (px / rad) * 0.45) * spdMul;
        const pAng = Math.atan2(pz, px);
        const beamRel = Math.abs(Math.atan2(Math.sin(pAng + sweeperAngle), Math.cos(pAng + sweeperAngle)));
        if ((beamRel < 0.48 || Math.abs(beamRel - Math.PI) < 0.48) && actor.grounded && diff !== 'easy') {
          wantJump = true;
        }
      }

      if (wantJump && actor.grounded && actor.stunTimer <= 0) {
        actor.vy = 7.4;
        actor.grounded = false;
        audioManager.play('jump');
      }

      if (!actor.grounded || actor.yOffset > 0) {
        actor.vy -= 19 * dt;
        actor.yOffset += actor.vy * dt;
        if (actor.yOffset <= 0) {
          actor.yOffset = 0;
          actor.vy = 0;
          actor.grounded = true;
        }
      }

      const len = Math.hypot(mx, mz);
      const runSpd = actor.stunTimer > 0 ? 1.8 : 4.9;
      if (len > 0.05) {
        actor.vx = (mx / len) * runSpd * Math.min(1, len);
        actor.vz = (mz / len) * runSpd * Math.min(1, len);
        actor.headingYaw = Math.atan2(actor.vx, actor.vz);
      } else {
        actor.vx *= 0.8;
        actor.vz *= 0.8;
      }

      actor.group.position.x += (actor.vx + dragVx) * dt;
      actor.group.position.z += (actor.vz + dragVz) * dt;
      actor.group.position.y = 0.05 + actor.yOffset;

      // Hub push-out
      const rad = Math.hypot(actor.group.position.x, actor.group.position.z);
      if (rad < 1.1) {
        actor.group.position.x *= 1.1 / Math.max(0.1, rad);
        actor.group.position.z *= 1.1 / Math.max(0.1, rad);
      }

      // Sweeper beam line-distance hit check if low
      if (actor.yOffset < 0.55) {
        const bx = Math.cos(-sweeperAngle);
        const bz = Math.sin(-sweeperAngle);
        const proj = actor.group.position.x * bx + actor.group.position.z * bz;
        const perp = Math.abs(-actor.group.position.x * bz + actor.group.position.z * bx);
        if (Math.abs(proj) < DISC_R && perp < 0.45 && actor.stunTimer <= 0) {
          actor.stunTimer = 0.5;
          const knockDir = proj >= 0 ? 1 : -1;
          actor.vx = -bz * knockDir * 8.5;
          actor.vz = bx * knockDir * 8.5;
          actor.vy = 4.2;
          actor.grounded = false;
          audioManager.play('fall');
          arena.spawnBurst(actor.group.position, '#FF2E54', 8);
        }
      }

      // Edge fall-off elimination
      if (Math.hypot(actor.group.position.x, actor.group.position.z) > DISC_R + 0.15) {
        actor.eliminated = true;
        actor.vy = 2.0;
        actor.ringMesh.visible = false;
        audioManager.play('fall');
        arena.setActorAnimation(actor, 'fall');
      } else {
        arena.setActorAnimation(
          actor,
          actor.stunTimer > 0 ? 'fall' : !actor.grounded ? 'jump' : len > 0.1 ? 'run' : 'idle',
        );
      }

      scores[pid] = Math.round(survivalSeconds[pid] * 2);
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.12) {
      lastHudEmit = 0;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        eliminatedIds: actors.filter((a) => a.eliminated).map((a) => a.participant.playerId),
        statusTag: elapsed > 12 ? '雙倍轉速加速！' : '跳躍閃避旋轉橫桿',
      });
    }

    if (timeLeft <= 0 || (actors.length > 1 && aliveCount <= 1)) {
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
