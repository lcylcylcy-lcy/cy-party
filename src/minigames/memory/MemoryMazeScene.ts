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

interface MazeCell {
  gx: number;
  gz: number;
  x: number;
  z: number;
  isSafe: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
}

export function createMemoryMazeScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#1E3A8A',
    skyBottom: '#BAE6FD',
    fogColor: '#93C5FD',
    fov: 46,
  });

  const GRID = 5;
  const STEP = 2.05;
  const HALF = ((GRID - 1) * STEP) * 0.5;
  const MATCH_DURATION = 24;

  // Water abyss below maze
  const sea = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(24, 24, 0.4, 36)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.25 })),
  );
  sea.position.y = -1.5;
  arena.scene.add(sea);

  // Start & Exit Bridges
  const bridgeMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.45 }));
  const startDeck = new THREE.Mesh(arena.trackGeometry(new THREE.BoxGeometry(10.2, 0.4, 1.8)), bridgeMat);
  startDeck.position.set(0, -0.2, HALF + STEP * 0.9);
  startDeck.receiveShadow = true;
  const goalDeck = new THREE.Mesh(
    arena.trackGeometry(new THREE.BoxGeometry(10.2, 0.4, 1.8)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#34D399', roughness: 0.4 })),
  );
  goalDeck.position.set(0, -0.2, -HALF - STEP * 0.9);
  goalDeck.receiveShadow = true;
  arena.scene.add(startDeck, goalDeck);

  // Golden goal beacon
  const goalCrystal = new THREE.Mesh(
    arena.trackGeometry(new THREE.OctahedronGeometry(0.65, 0)),
    arena.trackMaterial(
      new THREE.MeshStandardMaterial({ color: '#FFD21F', emissive: '#F59E0B', emissiveIntensity: 0.6 }),
    ),
  );
  goalCrystal.position.set(0, 1.25, -HALF - STEP * 0.9);
  arena.scene.add(goalCrystal);

  const cellGeo = arena.trackGeometry(new THREE.BoxGeometry(STEP - 0.22, 0.26, STEP - 0.22));
  const cells: MazeCell[] = [];
  for (let gx = 0; gx < GRID; gx++) {
    for (let gz = 0; gz < GRID; gz++) {
      const mat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.42 }));
      const x = gx * STEP - HALF;
      const z = gz * STEP - HALF;
      const mesh = new THREE.Mesh(cellGeo, mat);
      mesh.position.set(x, -0.1, z);
      mesh.receiveShadow = true;
      arena.scene.add(mesh);
      cells.push({ gx, gz, x, z, isSafe: true, mesh, mat });
    }
  }

  let safePath: [number, number][] = [];
  let previewTimer = 0;
  let stageNum = 1;
  const stageScored = new Set<string>();

  function generateStage(): void {
    stageScored.clear();
    previewTimer = 2.0;
    const safeSet = new Set<string>();
    let curX = Math.floor(Math.random() * GRID);
    safePath = [];
    for (let gz = GRID - 1; gz >= 0; gz--) {
      safeSet.add(`${curX},${gz}`);
      safePath.push([curX, gz]);
      if (gz > 0) {
        const shift = Math.random() < 0.45 ? 0 : Math.random() < 0.5 ? -1 : 1;
        const nextX = THREE.MathUtils.clamp(curX + shift, 0, GRID - 1);
        if (nextX !== curX) {
          safeSet.add(`${nextX},${gz}`);
          safePath.push([nextX, gz]);
        }
        curX = nextX;
      }
    }
    // Add 1-2 extra safe branches on earlier stages
    for (const c of cells) {
      c.isSafe = safeSet.has(`${c.gx},${c.gz}`) || (stageNum === 1 && Math.random() < 0.22);
      c.mesh.visible = true;
      c.mesh.position.y = -0.1;
    }
  }

  const spawnCoords: [number, number, number][] = participants.map((_, i) => [
    (i - (participants.length - 1) / 2) * 1.9,
    0.04,
    HALF + STEP * 0.9,
  ]);
  const actors = arena.spawnActors(participants, spawnCoords, 0.86);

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

  generateStage();

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;

  arena.camera.position.set(0, 13.4, 13.0);
  arena.camera.lookAt(0, 0.2, 0);

  function resetActorsToStart(): void {
    actors.forEach((a, i) => {
      a.group.position.set(spawnCoords[i][0], 0.04, spawnCoords[i][2]);
      a.yOffset = 0;
      a.vy = 0;
      a.grounded = true;
      a.stunTimer = 0;
    });
  }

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
    goalCrystal.rotation.y = elapsed * 2.2;

    if (!running) return;
    timeLeft = Math.max(0, timeLeft - dt);
    if (previewTimer > 0) previewTimer = Math.max(0, previewTimer - dt);

    // Update tile colors based on previewTimer
    for (const c of cells) {
      if (previewTimer > 0) {
        c.mat.color.set(c.isSafe ? '#38BDF8' : '#FB7185');
        c.mat.emissive.set(c.isSafe ? '#0284C7' : '#E11D48');
        c.mat.emissiveIntensity = 0.35;
      } else {
        c.mat.color.set('#E2E8F0');
        c.mat.emissive.set('#000000');
        c.mat.emissiveIntensity = 0;
      }
    }

    for (let i = 0; i < actors.length; i++) {
      const actor = actors[i];
      const pid = actor.participant.playerId;
      if (actor.stunTimer > 0) actor.stunTimer -= dt;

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
        const speedMul = diff === 'hard' ? 1.0 : diff === 'normal' ? 0.84 : 0.65;
        // AI walks along remembered safePath (with small mistake rate on easy)
        const curGz = Math.round((actor.group.position.z + HALF) / STEP);
        const targetNode =
          safePath.find(([, gz]) => gz < curGz) ?? safePath[safePath.length - 1] ?? [2, 0];
        let tx = targetNode[0] * STEP - HALF;
        let tz = actor.group.position.z <= -HALF + 0.5 ? -HALF - STEP * 0.9 : targetNode[1] * STEP - HALF;
        if (diff === 'easy' && Math.sin(elapsed * 2 + i) > 0.85) {
          tx += STEP * 0.6;
        }
        const dx = tx - actor.group.position.x;
        const dz = tz - actor.group.position.z;
        const d = Math.hypot(dx, dz) || 1;
        mx = (dx / d) * speedMul;
        mz = (dz / d) * speedMul;
      }

      if (wantJump && actor.grounded && actor.stunTimer <= 0) {
        actor.vy = 6.2;
        actor.grounded = false;
        audioManager.play('jump');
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

      const spd = actor.stunTimer > 0 ? 1.2 : 4.8;
      const len = Math.hypot(mx, mz);
      if (len > 0.05) {
        actor.vx = (mx / len) * spd * Math.min(1, len);
        actor.vz = (mz / len) * spd * Math.min(1, len);
        actor.headingYaw = Math.atan2(actor.vx, actor.vz);
      } else {
        actor.vx *= 0.78;
        actor.vz *= 0.78;
      }

      actor.group.position.x = THREE.MathUtils.clamp(actor.group.position.x + actor.vx * dt, -4.6, 4.6);
      actor.group.position.z = THREE.MathUtils.clamp(actor.group.position.z + actor.vz * dt, -HALF - STEP * 1.1, HALF + STEP * 1.1);
      actor.group.position.y = 0.04 + actor.yOffset;
      arena.setActorAnimation(actor, actor.stunTimer > 0 ? 'fall' : !actor.grounded ? 'jump' : len > 0.1 ? 'run' : 'idle');

      // Check trap tile underfoot if grounded
      if (actor.grounded && previewTimer <= 0 && !stageScored.has(pid)) {
        const curCell = cells.find(
          (c) => Math.abs(actor.group.position.x - c.x) < STEP * 0.44 && Math.abs(actor.group.position.z - c.z) < STEP * 0.44,
        );
        if (curCell && !curCell.isSafe) {
          curCell.mesh.position.y = -0.7;
          actor.stunTimer = 0.55;
          actor.group.position.set(spawnCoords[i][0], 0.04, spawnCoords[i][2]);
          audioManager.play('fall');
          arena.spawnBurst(curCell.mesh.position, '#FB7185', 6);
        }
      }

      // Check exit reach
      if (actor.group.position.z <= -HALF - STEP * 0.35 && !stageScored.has(pid)) {
        stageScored.add(pid);
        scores[pid] = (scores[pid] ?? 0) + 6;
        audioManager.play('celebrate');
        arena.spawnBurst(actor.group.position, '#FFD21F', 12);
        if (stageScored.size >= actors.length) {
          stageNum += 1;
          generateStage();
          resetActorsToStart();
        }
      }
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.12) {
      lastHudEmit = 0;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        statusTag: previewTimer > 0 ? '記住藍色安全路徑！' : `第 ${stageNum} 關 · 衝向終點`,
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
