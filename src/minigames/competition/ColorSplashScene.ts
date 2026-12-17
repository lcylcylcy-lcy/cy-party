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

interface PaintTile {
  gx: number;
  gz: number;
  x: number;
  z: number;
  ownerId: string | null;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
}

export function createColorSplashScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#7C3AED',
    skyBottom: '#FDE68A',
    fogColor: '#DDD6FE',
    fov: 46,
  });

  const GRID_N = 7;
  const TILE_STEP = 1.65;
  const HALF_SPAN = ((GRID_N - 1) * TILE_STEP) * 0.5;
  const MATCH_DURATION = 22;

  const baseGeo = arena.trackGeometry(new THREE.BoxGeometry(GRID_N * TILE_STEP + 0.9, 0.6, GRID_N * TILE_STEP + 0.9));
  const baseMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.6 }));
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.y = -0.35;
  baseMesh.receiveShadow = true;
  arena.scene.add(baseMesh);

  const tileGeo = arena.trackGeometry(new THREE.BoxGeometry(TILE_STEP - 0.12, 0.16, TILE_STEP - 0.12));
  const tiles: PaintTile[] = [];

  for (let gx = 0; gx < GRID_N; gx++) {
    for (let gz = 0; gz < GRID_N; gz++) {
      const x = gx * TILE_STEP - HALF_SPAN;
      const z = gz * TILE_STEP - HALF_SPAN;
      const mat = arena.trackMaterial(
        new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.45 }),
      );
      const mesh = new THREE.Mesh(tileGeo, mat);
      mesh.position.set(x, 0, z);
      mesh.receiveShadow = true;
      arena.scene.add(mesh);
      tiles.push({ gx, gz, x, z, ownerId: null, mesh, mat });
    }
  }

  const colorMap = new Map<string, string>();
  participants.forEach((p) => colorMap.set(p.playerId, p.colorHex));

  function paintTile(tile: PaintTile, playerId: string): boolean {
    if (tile.ownerId === playerId) return false;
    tile.ownerId = playerId;
    tile.mat.color.set(colorMap.get(playerId) ?? '#FFFFFF');
    tile.mat.emissive.set(colorMap.get(playerId) ?? '#000000');
    tile.mat.emissiveIntensity = 0.18;
    tile.mesh.position.y = 0.05;
    return true;
  }

    // Spawn corners match joystick corners (camera looks from +Z, so
  // screen bottom = +Z): P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right.
const spawnCoords: [number, number, number][] = [
    [-HALF_SPAN + 0.8, 0.08, HALF_SPAN - 0.8],
    [HALF_SPAN - 0.8, 0.08, HALF_SPAN - 0.8],
    [-HALF_SPAN + 0.8, 0.08, -HALF_SPAN + 0.8],
    [HALF_SPAN - 0.8, 0.08, -HALF_SPAN + 0.8],
  ];
  const actors = arena.spawnActors(participants, spawnCoords, 0.88);

  const splashCooldowns: Record<string, number> = {};
  const scores: Record<string, number> = {};
  const splashBonus: Record<string, number> = {};
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();

  participants.forEach((p) => {
    splashCooldowns[p.playerId] = 0;
    scores[p.playerId] = 0;
    splashBonus[p.playerId] = 0;
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    }
  });

  function triggerCrossSplash(cx: number, cz: number, playerId: string): void {
    const cgx = Math.round((cx + HALF_SPAN) / TILE_STEP);
    const cgz = Math.round((cz + HALF_SPAN) / TILE_STEP);
    const offsets = [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    let flipped = 0;
    for (const [ox, oz] of offsets) {
      const t = tiles.find((tile) => tile.gx === cgx + ox && tile.gz === cgz + oz);
      if (t && paintTile(t, playerId)) flipped++;
    }
    if (flipped > 0) splashBonus[playerId] = (splashBonus[playerId] ?? 0) + 1;
    audioManager.play('color');
    arena.spawnBurst(new THREE.Vector3(cx, 0.5, cz), colorMap.get(playerId) ?? '#FFFFFF', 12);
  }

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;

  arena.camera.position.set(0, 12.2, 11.4);
  arena.camera.lookAt(0, 0.2, 0);

  function recomputeTileScores(): void {
    const counts: Record<string, number> = {};
    participants.forEach((p) => (counts[p.playerId] = 0));
    for (const t of tiles) {
      if (t.ownerId) counts[t.ownerId] = (counts[t.ownerId] ?? 0) + 1;
    }
    participants.forEach((p) => {
      scores[p.playerId] = counts[p.playerId] ?? 0;
    });
  }

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    recomputeTileScores();
    callbacks.onFinish(
      participants.map((p) => ({
        playerId: p.playerId,
        score: scores[p.playerId] ?? 0,
        tieBreaker: splashBonus[p.playerId] ?? 0,
      })),
    );
  }

  arena.startLoop((_, dt) => {
    if (finished) return;
    for (const t of tiles) {
      t.mesh.position.y = THREE.MathUtils.damp(t.mesh.position.y, 0, 8, dt);
    }

    if (!running) return;
    timeLeft = Math.max(0, timeLeft - dt);

    for (const actor of actors) {
      const pid = actor.participant.playerId;
      if (splashCooldowns[pid] > 0) splashCooldowns[pid] -= dt;

      let mx = 0;
      let mz = 0;
      let wantSplash = false;

      if (actor.participant.controlType === 'human') {
        const inp = humanInputs.get(pid);
        if (inp) {
          mx = inp.moveX;
          mz = inp.moveY;
          const prev = lastActionCounts.get(pid) ?? 0;
          if (inp.actionTriggerCount > prev) {
            lastActionCounts.set(pid, inp.actionTriggerCount);
            wantSplash = true;
          }
        }
      } else {
        const diff = actor.participant.aiDifficulty;
        const spdMul = diff === 'hard' ? 1.0 : diff === 'normal' ? 0.86 : 0.65;
        let bestTile: PaintTile | null = null;
        let bestDist = 999;
        for (const t of tiles) {
          if (t.ownerId === pid) continue;
          const d = Math.hypot(t.x - actor.group.position.x, t.z - actor.group.position.z);
          if (d < bestDist) {
            bestDist = d;
            bestTile = t;
          }
        }
        if (bestTile) {
          const dx = bestTile.x - actor.group.position.x;
          const dz = bestTile.z - actor.group.position.z;
          const d = Math.hypot(dx, dz) || 1;
          mx = (dx / d) * spdMul;
          mz = (dz / d) * spdMul;
        }
        if (splashCooldowns[pid] <= 0 && diff !== 'easy') {
          wantSplash = true;
        }
      }

      if (wantSplash && splashCooldowns[pid] <= 0) {
        splashCooldowns[pid] = 2.4;
        triggerCrossSplash(actor.group.position.x, actor.group.position.z, pid);
        actor.vy = 4.6;
        actor.grounded = false;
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

      const len = Math.hypot(mx, mz);
      const spd = 5.4;
      if (len > 0.05) {
        actor.vx = (mx / len) * spd * Math.min(1, len);
        actor.vz = (mz / len) * spd * Math.min(1, len);
        actor.headingYaw = Math.atan2(actor.vx, actor.vz);
      } else {
        actor.vx *= 0.78;
        actor.vz *= 0.78;
      }

      actor.group.position.x = THREE.MathUtils.clamp(actor.group.position.x + actor.vx * dt, -HALF_SPAN - 0.3, HALF_SPAN + 0.3);
      actor.group.position.z = THREE.MathUtils.clamp(actor.group.position.z + actor.vz * dt, -HALF_SPAN - 0.3, HALF_SPAN + 0.3);
      actor.group.position.y = 0.08 + actor.yOffset;
      arena.setActorAnimation(actor, !actor.grounded ? 'jump' : len > 0.1 ? 'run' : 'idle');

      // Paint tile directly underfoot
      const gx = Math.round((actor.group.position.x + HALF_SPAN) / TILE_STEP);
      const gz = Math.round((actor.group.position.z + HALF_SPAN) / TILE_STEP);
      const under = tiles.find((t) => t.gx === gx && t.gz === gz);
      if (under && paintTile(under, pid)) {
        audioManager.play('tap');
      }
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.12) {
      lastHudEmit = 0;
      recomputeTileScores();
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
