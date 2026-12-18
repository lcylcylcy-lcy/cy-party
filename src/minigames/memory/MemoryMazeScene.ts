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
import { box, bush, cloud, cyl, hills, lamp, mushroom, sphere, star, tree } from '../scenes/DecorKit';

interface MazeCell {
  gx: number;
  gz: number;
  x: number;
  z: number;
  isSafe: boolean;
  restoreTimer: number;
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
      cells.push({ gx, gz, x, z, isSafe: true, restoreTimer: 0, mesh, mat });
    }
  }

  let safePath: [number, number][] = [];
  let previewTimer = 0;
  let stageNum = 1;
  let graceTimer = 0; // time left for stragglers after the first finisher
  let clearTimer = 0; // brief celebrate pause before the next preview
  let finishOrder = 0;
  let statusMsg: string | null = null;
  let statusTimer = 0;
  const stageScored = new Set<string>();

  function setStatus(msg: string, secs = 1.2): void {
    statusMsg = msg;
    statusTimer = secs;
  }

  function generateStage(): void {
    stageScored.clear();
    graceTimer = 0;
    clearTimer = 0;
    finishOrder = 0;
    // Memorise phase: movement is fully locked until this hits zero.
    previewTimer = stageNum === 1 ? 2.6 : 2.2;
    const safeSet = new Set<string>();
    // Entry column biased to the middle so no spawn corner starts much
    // closer to the safe entry than the others.
    let curX = 1 + Math.floor(Math.random() * (GRID - 2));
    safePath = [];
    for (let gz = GRID - 1; gz >= 0; gz--) {
      safeSet.add(`${curX},${gz}`);
      safePath.push([curX, gz]);
      if (gz > 0) {
        const shiftChance = stageNum >= 3 ? 0.68 : 0.55;
        const shift = Math.random() >= shiftChance ? 0 : Math.random() < 0.5 ? -1 : 1;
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
      c.isSafe = safeSet.has(`${c.gx},${c.gz}`) || (stageNum === 1 && Math.random() < 0.18);
      c.restoreTimer = 0;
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
  const goalCoords: [number, number][] = participants.map((_, i) => [
    (i - (participants.length - 1) / 2) * 1.9,
    -HALF - STEP * 0.9,
  ]);
  const DASH_TIME = 0.34;
  const DASH_COOLDOWN = 1.7;
  interface MazeActorState {
    waypointIdx: number;
    visitedTopRow: boolean;
    reactionTimer: number;
    thinkTimer: number;
    dashTimer: number;
    dashCooldown: number;
    denyTimer: number; // grey ring shake after a press that did nothing
    trailTimer: number;
  }
  const actorStates = new Map<string, MazeActorState>(
    participants.map((p) => [
      p.playerId,
      {
        waypointIdx: 0,
        visitedTopRow: false,
        reactionTimer: 0,
        thinkTimer: 0,
        dashTimer: 0,
        dashCooldown: 0,
        denyTimer: 0,
        trailTimer: 0,
      },
    ]),
  );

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

  // --- Garden decor: side garden islands, hedge + lamps behind the goal ---
  // Nothing sits on the memory tiles or decks; foreground (+Z) props are low stubs.
  arena.scene.add(hills(arena, 27, '#34D399', 5));
  arena.scene.add(cloud(arena, -10, 8.5, -12, 1.3), cloud(arena, 10, 9.5, -13, 1.3));
  // Grassy side islands flanking the tile grid
  for (const side of [-1, 1]) {
    arena.scene.add(cyl(arena, 2.0, 2.3, 0.55, '#3DBE6C', side * 7.1, -0.38, -1, 20, 0.8));
    const gardenTree = tree(arena, side * 7.5, -2.3, '#2FA85C', 1.1);
    gardenTree.position.y = -0.1;
    const gardenBush = bush(arena, side * 6.5, 0.3, '#2FA85C', 0.9);
    gardenBush.position.y = -0.1;
    const gardenShroom = mushroom(arena, side * 7.7, 0.9, side < 0 ? '#FF4D6D' : '#A855F7', 0.85);
    gardenShroom.position.y = -0.1;
    arena.scene.add(gardenTree, gardenBush, gardenShroom);
  }
  // Hedge platform behind the goal deck with lamps and a star above the crystal
  arena.scene.add(box(arena, 11.4, 0.4, 1.7, '#3DBE6C', 0, -0.2, -7.8, 0.8));
  arena.scene.add(
    box(arena, 3.6, 0.7, 0.8, '#1E7A46', -2.9, 0.35, -7.8, 0.85),
    box(arena, 3.6, 0.7, 0.8, '#1E7A46', 2.9, 0.35, -7.8, 0.85),
    lamp(arena, -5.3, -7.8),
    lamp(arena, 5.3, -7.8),
    star(arena, 0, 3.4, -7.8, 0.9),
  );
  // Stone pillars on corner islets (tall at the back, low broken stubs in front)
  for (const side of [-1, 1]) {
    arena.scene.add(cyl(arena, 1.15, 1.35, 0.5, '#94A3B8', side * 6.3, -0.35, -6.3, 16, 0.85));
    arena.scene.add(
      cyl(arena, 0.42, 0.5, 2.3, '#CBD5E1', side * 6.3, 1.15, -6.3, 12, 0.8),
      box(arena, 1.05, 0.28, 1.05, '#94A3B8', side * 6.3, 2.44, -6.3, 0.8),
    );
    arena.scene.add(cyl(arena, 1.0, 1.2, 0.5, '#94A3B8', side * 6.1, -0.35, 6.4, 16, 0.85));
    arena.scene.add(cyl(arena, 0.45, 0.52, 0.75, '#CBD5E1', side * 6.1, 0.37, 6.4, 12, 0.8));
  }
  // Flower dots on the hedges and side islands
  const flowerColors = ['#FF8FAB', '#FFD21F', '#FF4D6D', '#A855F7', '#FF8A3D', '#FFFFFF'];
  [[-3.8, 0.82, -7.8], [-2.0, 0.82, -7.8], [2.0, 0.82, -7.8], [3.8, 0.82, -7.8],
   [-6.4, 0.05, -1.6], [6.4, 0.05, -1.6]].forEach(([fx, fy, fz], i) => {
    const flower = sphere(arena, 0.15, flowerColors[i], fx, fy, fz, 0.5);
    flower.scale.y = 0.7;
    arena.scene.add(flower);
  });

  // Start gate: red barrier across the deck during the memorise phase,
  // flashes green and vanishes at GO so the lock is visible, not just felt.
  const gateMat = arena.trackMaterial(
    new THREE.MeshBasicMaterial({
      color: '#EF4444',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const startGate = new THREE.Mesh(
    arena.trackGeometry(new THREE.BoxGeometry(10.2, 1.15, 0.16)),
    gateMat,
  );
  startGate.position.set(0, 0.58, HALF + STEP * 0.62);
  arena.scene.add(startGate);
  let gateFlashTimer = 0;

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;

  arena.camera.position.set(0, 13.4, 13.0);
  arena.camera.lookAt(0, 0.2, 0);

  function resetActorsToStart(): void {
    actors.forEach((a, i) => {
      a.group.position.set(spawnCoords[i][0], 0.04, spawnCoords[i][2]);
      a.group.rotation.y = Math.PI; // face the maze / goal (-Z)
      a.headingYaw = Math.PI;
      a.vx = 0;
      a.vz = 0;
      a.yOffset = 0;
      a.vy = 0;
      a.grounded = true;
      a.stunTimer = 0;
      const st = actorStates.get(a.participant.playerId);
      if (st) {
        st.waypointIdx = 0;
        st.visitedTopRow = false;
        st.reactionTimer = 0;
        st.thinkTimer = 0;
        st.dashTimer = 0;
        st.dashCooldown = 0;
        st.denyTimer = 0;
        st.trailTimer = 0;
      }
      a.group.scale.setScalar(0.86);
      a.ringMesh.position.x = 0;
      arena.setActorAnimation(a, 'idle');
    });
    gateMat.color.set('#EF4444');
    gateMat.opacity = 0.42;
    startGate.visible = true;
    gateFlashTimer = 0;
  }
  resetActorsToStart();

  // Dash feedback ring: bright pulsing = ready, small + faded = cooling
  // down (grows back as the cooldown refills), cyan flare while dashing,
  // grey jitter after a press that did nothing.
  function updateDashRing(
    actor: (typeof actors)[number],
    state: MazeActorState,
    elapsed: number,
    idx: number,
  ): void {
    const ringMat = actor.ringMesh.material as THREE.MeshBasicMaterial;
    if (state.denyTimer > 0) {
      ringMat.color.set('#94A3B8');
      ringMat.opacity = 0.35 + 0.55 * Math.abs(Math.sin(elapsed * 28));
      actor.ringMesh.scale.setScalar(0.85 + 0.12 * Math.sin(elapsed * 42));
      actor.ringMesh.position.x = Math.sin(elapsed * 48) * 0.09;
    } else if (state.dashTimer > 0) {
      ringMat.color.set('#67E8F9');
      ringMat.opacity = 1;
      actor.ringMesh.scale.setScalar(1.5);
      actor.ringMesh.position.x = 0;
    } else if (state.dashCooldown > 0) {
      const refill = 1 - state.dashCooldown / DASH_COOLDOWN;
      ringMat.color.set(actor.participant.colorHex);
      ringMat.opacity = 0.22 + 0.62 * refill;
      actor.ringMesh.scale.setScalar(0.55 + 0.5 * refill);
      actor.ringMesh.position.x = 0;
    } else {
      ringMat.color.set(actor.participant.colorHex);
      ringMat.opacity = 0.95;
      actor.ringMesh.scale.setScalar(1.14 + 0.09 * Math.sin(elapsed * 5 + idx * 1.7));
      actor.ringMesh.position.x = 0;
    }
  }

  // A human pressed dash but it cannot fire: grey ring shake + dull sound
  // (+ optional hint), so the press never feels like it was swallowed.
  function denyDash(state: MazeActorState, hint?: string): void {
    if (state.denyTimer > 0) return; // already shaking; don't spam sound/status
    state.denyTimer = 0.38;
    audioManager.play('back');
    if (hint && statusTimer <= 0) setStatus(hint, 0.8);
  }

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    callbacks.onHudUpdate({
      timeRemainingSec: 0,
      scores: { ...scores },
      objectiveLabel: `第 ${stageNum} 關`,
      statusTag: '時間到！',
    });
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
    goalCrystal.position.y = 1.25 + Math.sin(elapsed * 2.4) * 0.12;

    if (!running) return;
    timeLeft = Math.max(0, timeLeft - dt);
    if (statusTimer > 0) {
      statusTimer -= dt;
      if (statusTimer <= 0) statusMsg = null;
    }
    if (gateFlashTimer > 0) {
      gateFlashTimer -= dt;
      gateMat.opacity = Math.max(0, gateFlashTimer / 0.4) * 0.5;
      if (gateFlashTimer <= 0) startGate.visible = false;
    }

    // --- Phase machine: preview (locked) -> race -> clear pause -> preview.
    // The frame the preview ends is still locked for everyone; the next
    // frame releases all players (human and AI) at the same instant.
    const wasPreview = previewTimer > 0;
    if (wasPreview) {
      previewTimer = Math.max(0, previewTimer - dt);
      if (previewTimer <= 0) {
        gateMat.color.set('#22C55E');
        gateFlashTimer = 0.4;
        setStatus('GO！衝向終點', 0.9);
        audioManager.play('confirm');
        actors.forEach((a, i) => {
          const st = actorStates.get(a.participant.playerId);
          if (!st) return;
          // AI reaction delay is the balance knob (humans start instantly).
          const diff = a.participant.aiDifficulty;
          st.reactionTimer =
            a.participant.controlType === 'ai'
              ? (diff === 'hard' ? 0.12 : diff === 'normal' ? 0.26 : 0.42) + i * 0.03
              : 0;
        });
        // Discard action presses made while locked so nobody queues a dash.
        for (const [pid, inp] of humanInputs) lastActionCounts.set(pid, inp.actionTriggerCount);
      }
    }
    const locked = wasPreview || clearTimer > 0;

    if (clearTimer > 0) {
      clearTimer -= dt;
      if (clearTimer <= 0 && timeLeft > 0) {
        stageNum += 1;
        generateStage();
        resetActorsToStart();
      }
    } else if (graceTimer > 0 && !locked) {
      graceTimer -= dt;
      if (graceTimer <= 0) {
        setStatus('本關結束，準備下一關', 1.0);
        clearTimer = 0.8;
      }
    }

    // Tile colours: blue = safe / pink = trap while memorising, then all grey.
    for (const c of cells) {
      if (c.restoreTimer > 0) {
        c.restoreTimer -= dt;
        if (c.restoreTimer <= 0) c.mesh.position.y = -0.1;
        else c.mesh.position.y += (-0.1 - c.mesh.position.y) * Math.min(1, 6 * dt);
      }
      if (previewTimer > 0) {
        c.mat.color.set(c.isSafe ? '#38BDF8' : '#FB7185');
        c.mat.emissive.set(c.isSafe ? '#0284C7' : '#E11D48');
        c.mat.emissiveIntensity = 0.32 + 0.16 * Math.sin(elapsed * 6);
      } else {
        c.mat.color.set('#E2E8F0');
        c.mat.emissive.set('#000000');
        c.mat.emissiveIntensity = 0;
      }
    }

    const gridEdge = HALF + STEP / 2;
    const goalZ = -HALF - STEP * 0.55;

    for (let i = 0; i < actors.length; i++) {
      const actor = actors[i];
      const pid = actor.participant.playerId;
      const state = actorStates.get(pid)!;
      if (actor.stunTimer > 0) actor.stunTimer -= dt;
      if (state.denyTimer > 0) state.denyTimer -= dt;
      updateDashRing(actor, state, elapsed, i);

      // Already finished this stage: wait on the goal deck, cannot re-enter.
      if (stageScored.has(pid)) {
        actor.vx = 0;
        actor.vz = 0;
        actor.group.position.set(goalCoords[i][0], 0.04, goalCoords[i][1]);
        actor.group.scale.setScalar(0.86);
        const doneInp = humanInputs.get(pid);
        if (doneInp && doneInp.actionTriggerCount > (lastActionCounts.get(pid) ?? 0)) {
          lastActionCounts.set(pid, doneInp.actionTriggerCount);
          denyDash(state, '已過關，等下一關！');
        }
        arena.setActorAnimation(actor, 'celebrate');
        continue;
      }

      // Locked phases (memorise / clear pause): joystick and AI input are
      // ignored, velocity is zeroed and the actor is pinned to its spawn.
      if (locked) {
        actor.vx = 0;
        actor.vz = 0;
        actor.yOffset = 0;
        actor.vy = 0;
        actor.grounded = true;
        actor.group.position.set(spawnCoords[i][0], 0.04, spawnCoords[i][2]);
        actor.group.scale.setScalar(0.86);
        const inp = humanInputs.get(pid);
        if (inp) {
          // Pressing dash while locked still gets a grey-shake + sound,
          // even though the press itself is discarded (no queued dash).
          if (inp.actionTriggerCount > (lastActionCounts.get(pid) ?? 0)) denyDash(state);
          lastActionCounts.set(pid, inp.actionTriggerCount);
        }
        arena.setActorAnimation(actor, 'idle');
        continue;
      }

      let mx = 0;
      let mz = 0;
      let wantDash = false;

      if (actor.participant.controlType === 'human') {
        const inp = humanInputs.get(pid);
        if (inp) {
          mx = inp.moveX;
          mz = inp.moveY;
          const prev = lastActionCounts.get(pid) ?? 0;
          if (inp.actionTriggerCount > prev) {
            lastActionCounts.set(pid, inp.actionTriggerCount);
            wantDash = true;
          }
        }
      } else {
        if (state.reactionTimer > 0) state.reactionTimer -= dt;
        if (state.thinkTimer > 0) state.thinkTimer -= dt;
        const diff = actor.participant.aiDifficulty;
        const speedMul = diff === 'hard' ? 0.94 : diff === 'normal' ? 0.8 : 0.64;
        if (state.reactionTimer <= 0 && state.thinkTimer <= 0) {
          // Follow the safe path waypoint-by-waypoint (including sideways
          // steps) instead of cutting diagonally across trap corners.
          let tx = goalCoords[i][0];
          let tz = goalCoords[i][1];
          if (state.waypointIdx < safePath.length) {
            const [wgx, wgz] = safePath[state.waypointIdx];
            tx = wgx * STEP - HALF;
            tz = wgz * STEP - HALF;
            if (Math.hypot(tx - actor.group.position.x, tz - actor.group.position.z) < 0.2) {
              state.waypointIdx += 1;
              const next = safePath[state.waypointIdx];
              if (next && next[1] !== wgz) {
                // Hesitate at each row change: memory, not perfect recall.
                const base = diff === 'hard' ? 0.07 : diff === 'normal' ? 0.2 : 0.36;
                const wobble = 0.7 + ((stageNum * 7 + i * 3 + state.waypointIdx) % 5) * 0.15;
                state.thinkTimer = base * wobble;
              }
            }
          }
          const dx = tx - actor.group.position.x;
          const dz = tz - actor.group.position.z;
          const d = Math.hypot(dx, dz) || 1;
          mx = (dx / d) * speedMul;
          mz = (dz / d) * speedMul;
          // AI dashes on longer straight legs (same cooldown as humans);
          // harder AI commits to it more often.
          const dashRate = diff === 'hard' ? 0.9 : diff === 'normal' ? 0.55 : 0.3;
          if (d > 1.6 && state.dashCooldown <= 0 && Math.random() < dashRate * dt) {
            wantDash = true;
          }
        }
      }

      const humanPressedDash = wantDash && actor.participant.controlType === 'human';
      if (actor.stunTimer > 0) {
        mx = 0;
        mz = 0;
        wantDash = false;
      }

      // Action button = dash. (It used to be a jump, but jumping could not
      // clear traps and only slowed you in the air, so it did nothing.)
      // The swept trap check below still applies at dash speed, so dashing
      // over a trap tile still triggers it — speed, not a shortcut.
      if (state.dashTimer > 0) state.dashTimer -= dt;
      if (state.dashCooldown > 0) {
        state.dashCooldown -= dt;
        if (state.dashCooldown <= 0 && actor.participant.controlType === 'human') {
          // Cooldown refilled: tiny sparkle so "ready again" is visible.
          arena.spawnBurst(
            actor.group.position.clone().add(new THREE.Vector3(0, 0.2, 0)),
            actor.participant.colorHex,
            5,
          );
        }
      }
      const inputLen = Math.hypot(mx, mz);
      if (wantDash && actor.stunTimer <= 0 && state.dashCooldown <= 0 && inputLen > 0.12) {
        state.dashTimer = DASH_TIME;
        state.dashCooldown = DASH_COOLDOWN;
        state.trailTimer = 0;
        audioManager.play('boost');
        arena.spawnBurst(
          actor.group.position.clone().add(new THREE.Vector3(0, 0.3, 0)),
          actor.participant.colorHex,
          14,
        );
        arena.spawnBurst(
          actor.group.position.clone().add(new THREE.Vector3(0, 0.15, 0)),
          '#FFFFFF',
          6,
        );
        arena.emitEffect('sparkle', actor.group.position.clone(), actor.participant.colorHex);
      } else if (humanPressedDash) {
        // Pressed but nothing fired — always answer the press.
        if (actor.stunTimer > 0) denyDash(state, '暈眩中，衝刺不了！');
        else if (state.dashCooldown > 0)
          denyDash(state, `衝刺冷卻中（${Math.ceil(state.dashCooldown)}）`);
        else denyDash(state, '先推搖桿再按衝刺！');
      }
      // Squash-stretch along the heading while dashing.
      if (state.dashTimer > 0) actor.group.scale.set(0.86 * 0.9, 0.86 * 0.94, 0.86 * 1.16);
      else actor.group.scale.setScalar(0.86);

      const spd = state.dashTimer > 0 ? 8.6 : 4.9;
      const rawLen = Math.hypot(mx, mz);
      const len = rawLen <= 0.12 ? 0 : Math.min(1, (rawLen - 0.12) / 0.88);
      let targetVx = 0;
      let targetVz = 0;
      if (len > 0) {
        targetVx = (mx / rawLen) * spd * len;
        targetVz = (mz / rawLen) * spd * len;
        actor.headingYaw = Math.atan2(targetVx, targetVz);
      }
      const blend = 1 - Math.exp(-(state.dashTimer > 0 ? 18 : 12) * dt);
      actor.vx += (targetVx - actor.vx) * blend;
      actor.vz += (targetVz - actor.vz) * blend;

      const prevX = actor.group.position.x;
      const prevZ = actor.group.position.z;
      actor.group.position.x = THREE.MathUtils.clamp(prevX + actor.vx * dt, -4.85, 4.85);
      actor.group.position.z = THREE.MathUtils.clamp(
        prevZ + actor.vz * dt,
        -HALF - STEP * 1.15,
        HALF + STEP * 1.15,
      );
      actor.group.position.y = 0.04 + actor.yOffset;
      const speedNow = Math.hypot(actor.vx, actor.vz);
      arena.setActorAnimation(
        actor,
        actor.stunTimer > 0 ? 'fall' : speedNow > 0.55 ? 'run' : 'idle',
      );

      // Speed trail streaming behind the dasher.
      if (state.dashTimer > 0 && speedNow > 0.5) {
        state.trailTimer -= dt;
        if (state.trailTimer <= 0) {
          state.trailTimer = 0.03;
          const back = 0.38 / speedNow;
          arena.spawnBurst(
            new THREE.Vector3(
              actor.group.position.x - actor.vx * back,
              0.22,
              actor.group.position.z - actor.vz * back,
            ),
            Math.sin(elapsed * 42 + i) > 0 ? actor.participant.colorHex : '#BAE6FD',
            2,
          );
        }
      }

      // Trap check swept along this frame's movement segment, using the
      // nearest tile (full tile footprint, no safe seam between tiles) and
      // applying even while airborne, so jumping over traps does not work.
      let fell = false;
      const segLen = Math.hypot(actor.group.position.x - prevX, actor.group.position.z - prevZ);
      const samples = Math.max(1, Math.ceil(segLen / 0.14));
      for (let k = 1; k <= samples; k++) {
        const sx = prevX + ((actor.group.position.x - prevX) * k) / samples;
        const sz = prevZ + ((actor.group.position.z - prevZ) * k) / samples;
        if (Math.abs(sx) > gridEdge || Math.abs(sz) > gridEdge) continue;
        const gx = THREE.MathUtils.clamp(Math.round((sx + HALF) / STEP), 0, GRID - 1);
        const gz = THREE.MathUtils.clamp(Math.round((sz + HALF) / STEP), 0, GRID - 1);
        const cell = cells.find((c) => c.gx === gx && c.gz === gz);
        if (!cell) continue;
        if (cell.isSafe) {
          if (gz === 0) state.visitedTopRow = true;
          continue;
        }
        // Stepped (or flew) over a trap tile.
        cell.mesh.position.y = -0.7;
        cell.restoreTimer = 0.9; // tile returns: no permanent marker for others
        actor.stunTimer = 0.55;
        actor.vx = 0;
        actor.vz = 0;
        actor.yOffset = 0;
        actor.vy = 0;
        actor.grounded = true;
        actor.group.position.set(spawnCoords[i][0], 0.04, spawnCoords[i][2]);
        state.waypointIdx = 0;
        state.visitedTopRow = false;
        state.dashTimer = 0;
        audioManager.play('fall');
        arena.spawnBurst(new THREE.Vector3(cell.x, 0.35, cell.z), '#FB7185', 8);
        setStatus(`${actor.participant.name} 踩到陷阱，回到起點！`);
        fell = true;
        break;
      }
      if (fell) continue;

      // Goal: only after actually stepping on a safe top-row tile. Reaching
      // the goal deck any other way is blocked at the deck edge.
      if (actor.group.position.z <= goalZ) {
        if (!state.visitedTopRow) {
          actor.group.position.z = goalZ + 0.12;
          actor.vz = Math.max(0, actor.vz);
          if (actor.participant.controlType === 'human') {
            setStatus('要先踩到最上排的安全格才能過關', 0.9);
          }
        } else {
          stageScored.add(pid);
          finishOrder += 1;
          const pts = [6, 4, 3, 2][Math.min(finishOrder - 1, 3)];
          scores[pid] = (scores[pid] ?? 0) + pts;
          audioManager.play('celebrate');
          arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.6, 0)), '#FFD21F', 14);
          setStatus(`${actor.participant.name} 第 ${finishOrder} 名過關 +${pts}！`, 1.5);
          if (stageScored.size >= actors.length) {
            clearTimer = 0.9;
          } else if (graceTimer <= 0) {
            graceTimer = 4.5; // stragglers get a fair window, then next stage
          }
        }
      }
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.12) {
      lastHudEmit = 0;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        objectiveLabel: `第 ${stageNum} 關`,
        statusTag:
          previewTimer > 0
            ? `記住藍色安全路（${Math.ceil(previewTimer)}）· 倒數結束才起跑`
            : clearTimer > 0
              ? (statusMsg ?? '過關！準備下一關')
              : graceTimer > 0
                ? (statusMsg ?? `其餘玩家 ${Math.ceil(graceTimer)} 秒內衝線！`)
                : (statusMsg ?? `第 ${stageNum} 關 · 衝向終點`),
      });
    }

    if (timeLeft <= 0) finishMatch();
  });

  return {
    startPlay: () => {
      running = true;
      for (const [pid, inp] of humanInputs) lastActionCounts.set(pid, inp.actionTriggerCount);
      callbacks.onHudUpdate({
        timeRemainingSec: MATCH_DURATION,
        scores: { ...scores },
        objectiveLabel: `第 ${stageNum} 關`,
        statusTag: '記住藍色安全路 · 倒數結束才起跑',
      });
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
