import * as THREE from 'three';
import { audioManager } from '../../audio/AudioManager';
import type { GameSettings } from '../../core/types';
import type {
  MinigameParticipant,
  MinigameSceneCallbacks,
  MinigameSceneHandle,
  MinigameScoreEntry,
  RhythmLane,
} from '../core/types';
import { MinigameArenaBase } from './MinigameArenaBase';
import { box, cloud, cone, cyl, hills, mat, ringTrim, sphere, star, torus } from './DecorKit';

interface BeatNote {
  lane: RhythmLane;
  z: number;
  mesh: THREE.Mesh;
  hitByPlayer: Record<string, boolean>;
  missedByPlayer: Record<string, boolean>;
  aiScored: Record<string, boolean>;
}

const LANES: RhythmLane[] = ['left', 'up', 'down', 'right'];
const LANE_META: Record<
  RhythmLane,
  { x: number; color: string; arrowDeg: number }
> = {
  left: { x: -2.4, color: '#1689FF', arrowDeg: -90 },
  up: { x: -0.8, color: '#FF2E54', arrowDeg: 0 },
  down: { x: 0.8, color: '#0AC470', arrowDeg: 180 },
  right: { x: 2.4, color: '#FFB800', arrowDeg: 90 },
};

function createArrowDiscTexture(colorHex: string, rotateDeg: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = colorHex;
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  ctx.save();
  ctx.translate(64, 64);
  ctx.rotate((rotateDeg * Math.PI) / 180);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(28, 2);
  ctx.lineTo(12, 2);
  ctx.lineTo(12, 32);
  ctx.lineTo(-12, 32);
  ctx.lineTo(-12, 2);
  ctx.lineTo(-28, 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createRhythmReactionScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#4C1D95',
    skyBottom: '#F472B6',
    fogColor: '#8B5CF6',
    fov: 46,
  });

  const MATCH_DURATION = 22;
  const HIT_Z = 4.25;
  const SPAWN_Z = -3.6;
  const NOTE_SPEED = 4.55;
  const humanParticipants = participants.filter((p) => p.controlType === 'human');
  const multiHumanMode = humanParticipants.length > 1;

  // Lit Concert Stage Platform
  const stageGeo = arena.trackGeometry(new THREE.BoxGeometry(10.6, 0.7, 5.4));
  const stageMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#1E1B4B', roughness: 0.35, metalness: 0.2 }),
  );
  const stage = new THREE.Mesh(stageGeo, stageMat);
  stage.position.set(0, -0.35, -1.6);
  stage.receiveShadow = true;
  arena.scene.add(stage);

  const trackGeo = arena.trackGeometry(new THREE.BoxGeometry(7.6, 0.16, 9.2));
  const trackMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#312E81', roughness: 0.32 }),
  );
  const track = new THREE.Mesh(trackGeo, trackMat);
  track.position.set(0, -0.08, 0.8);
  track.receiveShadow = true;
  arena.scene.add(track);

  const hitBarGeo = arena.trackGeometry(new THREE.BoxGeometry(7.2, 0.08, 0.32));
  const hitBarMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: '#FEF08A',
      emissive: '#FACC15',
      emissiveIntensity: 0.55,
      roughness: 0.2,
    }),
  );
  const hitBar = new THREE.Mesh(hitBarGeo, hitBarMat);
  hitBar.position.set(0, 0.04, HIT_Z);
  arena.scene.add(hitBar);


  // --- Decor: concert stage (lanes x=-2.4..2.4 / hit bar stay clear) ---
  const ground = cyl(arena, 16, 16.6, 0.55, '#2E1065', 0, -0.44, 0, 40, 0.85);
  ground.castShadow = false;
  arena.scene.add(ground, ringTrim(arena, 14.4, '#EC4899', -0.14, 0.12));
  arena.scene.add(hills(arena, 24, '#4C1D95', 6));
  arena.scene.add(
    cloud(arena, -11.5, 8.2, -9, 1.4),
    cloud(arena, 11.5, 9.2, -8, 1.6),
    cloud(arena, 0, 10.4, -13.5, 1.8),
  );
  // glowing dance-floor tiles on both stage wings
  const tileCols = ['#EC4899', '#22D3EE', '#FACC15', '#A78BFA'];
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const c = tileCols[(i + (sx > 0 ? 2 : 0)) % 4];
      const tile = box(arena, 1.25, 0.06, 1.05, c, sx * 4.55, 0.03, -3.55 + i * 1.22, 0.3);
      tile.material = mat(arena, c, 0.3, { emissive: c, emissiveIntensity: 0.55 });
      tile.castShadow = false;
      arena.scene.add(tile);
    }
  }
  // neon lane guide strips (flat, under the notes)
  for (const lx of [-3.55, -1.6, 0, 1.6, 3.55]) {
    const strip = box(arena, 0.09, 0.03, 8.7, '#67E8F9', lx, 0.015, 0.8, 0.3);
    strip.material = mat(arena, '#67E8F9', 0.3, { emissive: '#22D3EE', emissiveIntensity: 0.7 });
    strip.castShadow = false;
    arena.scene.add(strip);
  }
  // speaker stacks: cabinet + woofer cones facing the camera (+Z)
  const speaker = (x: number, z: number, s: number) => {
    const g = new THREE.Group();
    g.add(box(arena, 1.35, 2.0, 1.05, '#17122B', 0, 1.0, 0, 0.5));
    const woofer = cone(arena, 0.46, 0.42, '#3B2E63', 0, 0.68, 0.55, 18);
    woofer.rotation.x = Math.PI / 2;
    const tweeter = cone(arena, 0.26, 0.32, '#EC4899', 0, 1.55, 0.55, 16);
    tweeter.rotation.x = Math.PI / 2;
    const rim = torus(arena, 0.47, 0.06, '#FACC15', 0, 0.68, 0.56);
    g.add(woofer, tweeter, rim);
    g.position.set(x, -0.16, z);
    g.scale.setScalar(s);
    return g;
  };
  arena.scene.add(speaker(-6.1, -3.3, 1.25), speaker(6.1, -3.3, 1.25));
  arena.scene.add(speaker(-5.4, 4.7, 0.72), speaker(5.4, 4.7, 0.72));
  // lighting truss across the back + coloured spot heads + centre star
  for (const sx of [-1, 1]) arena.scene.add(cyl(arena, 0.09, 0.11, 5.2, '#94A3B8', sx * 5.05, 2.44, -4.7, 8, 0.35));
  arena.scene.add(box(arena, 10.5, 0.22, 0.22, '#475569', 0, 5.05, -4.7, 0.4));
  LANES.forEach((lane, i) => {
    const c = LANE_META[lane].color;
    const head = cone(arena, 0.34, 0.62, c, (i - 1.5) * 2.5, 4.55, -4.7, 14);
    head.rotation.x = Math.PI;
    head.material = mat(arena, c, 0.3, { emissive: c, emissiveIntensity: 0.6 });
    arena.scene.add(head);
  });
  arena.scene.add(star(arena, 0, 5.85, -4.7, 1.05));
  arena.scene.add(star(arena, -6.8, 4.4, -5.5, 0.8, '#F9A8D4'), star(arena, 6.8, 4.4, -5.5, 0.8, '#67E8F9'));
  // floating music notes (note head + stem + flag) at the sides
  const musicNote = (x: number, y: number, z: number, c: string, s: number) => {
    const g = new THREE.Group();
    const head = sphere(arena, 0.34, c, 0, 0, 0, 0.35);
    head.scale.set(1.15, 0.82, 0.6);
    head.rotation.z = -0.35;
    const flagN = box(arena, 0.42, 0.3, 0.08, c, 0.52, 0.82, 0, 0.35);
    flagN.rotation.z = -0.45;
    g.add(head, cyl(arena, 0.055, 0.055, 0.95, c, 0.34, 0.45, 0, 8), flagN);
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    return g;
  };
  arena.scene.add(
    musicNote(-5.2, 3.1, -1.2, '#FACC15', 1),
    musicNote(5.2, 3.6, -1.6, '#22D3EE', 1.1),
    musicNote(-6.3, 2.5, 1.6, '#EC4899', 0.85),
    musicNote(6.3, 2.8, 1.2, '#A78BFA', 0.9),
  );

  const lanePadMeshes: Record<RhythmLane, THREE.Mesh> = {} as Record<RhythmLane, THREE.Mesh>;
  const laneTowerMeshes: Record<RhythmLane, THREE.Mesh> = {} as Record<RhythmLane, THREE.Mesh>;
  const noteMaterials: Record<RhythmLane, THREE.MeshStandardMaterial> = {} as Record<
    RhythmLane,
    THREE.MeshStandardMaterial
  >;
  const laneFlashTimers: Record<RhythmLane, number> = {
    left: 0,
    up: 0,
    down: 0,
    right: 0,
  };

  const padGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.56, 0.62, 0.12, 24));
  const towerGeo = arena.trackGeometry(new THREE.BoxGeometry(0.85, 2.8, 0.55));
  const noteGeo = arena.trackGeometry(new THREE.CylinderGeometry(0.52, 0.52, 0.18, 24));

  for (const lane of LANES) {
    const meta = LANE_META[lane];
    const tex = arena.trackTexture(createArrowDiscTexture(meta.color, meta.arrowDeg));

    const padMat = arena.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissive: meta.color,
        emissiveIntensity: 0.28,
        roughness: 0.25,
      }),
    );
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(meta.x, 0.08, HIT_Z);
    arena.scene.add(pad);
    lanePadMeshes[lane] = pad;

    const towerMat = arena.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: meta.color,
        emissive: meta.color,
        emissiveIntensity: 0.3,
        roughness: 0.3,
      }),
    );
    const tower = new THREE.Mesh(towerGeo, towerMat);
    tower.position.set(meta.x * 1.45, 1.4, -3.7);
    arena.scene.add(tower);
    laneTowerMeshes[lane] = tower;

    noteMaterials[lane] = arena.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissive: meta.color,
        emissiveIntensity: 0.35,
        roughness: 0.2,
      }),
    );
  }

  const actorSpacing = participants.length <= 2 ? 2.4 : 1.95;
  const spawnCoords: [number, number, number][] = participants.map((_, idx) => {
    const x = (idx - (participants.length - 1) / 2) * actorSpacing;
    return [x, 0.02, -2.1];
  });
  const actors = arena.spawnActors(participants, spawnCoords, 0.96);
  actors.forEach((a) => {
    a.headingYaw = 0;
  });

  const notes: BeatNote[] = [];
  const scores: Record<string, number> = {};
  const comboByPlayer: Record<string, number> = {};
  participants.forEach((p) => {
    scores[p.playerId] = 0;
    comboByPlayer[p.playerId] = 0;
  });

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let spawnTimer = 0.25;
  let statusTag: string | null = null;
  let statusTagTimer = 0;
  let lastHudEmit = 0;

  arena.camera.position.set(0, 7.6, 10.6);
  arena.camera.lookAt(0, 0.85, 0.2);

  function spawnBeatNote(): void {
    const lane = LANES[Math.floor(Math.random() * LANES.length)];
    const mesh = new THREE.Mesh(noteGeo, noteMaterials[lane]);
    mesh.position.set(LANE_META[lane].x, 0.18, SPAWN_Z);
    mesh.castShadow = true;
    arena.scene.add(mesh);
    notes.push({
      lane,
      z: SPAWN_Z,
      mesh,
      hitByPlayer: {},
      missedByPlayer: {},
      aiScored: {},
    });
  }

  function setStatus(tag: string): void {
    statusTag = tag;
    statusTagTimer = 0.85;
  }

  function handleHumanPadTap(playerId: string, lane: RhythmLane): void {
    if (!running || finished) return;
    laneFlashTimers[lane] = 0.22;

    const targetActor = actors.find((a) => a.participant.playerId === playerId);
    if (!targetActor) return;

    // Find closest note on this lane not yet hit by THIS player
    let bestNote: BeatNote | null = null;
    let bestDist = 999;
    for (const n of notes) {
      if (n.hitByPlayer[playerId] || n.missedByPlayer[playerId] || n.lane !== lane) continue;
      const dist = Math.abs(n.z - HIT_Z);
      if (dist < bestDist) {
        bestDist = dist;
        bestNote = n;
      }
    }

    if (bestNote && bestDist <= 1.42) {
      bestNote.hitByPlayer[playerId] = true;
      comboByPlayer[playerId] = (comboByPlayer[playerId] ?? 0) + 1;
      const combo = comboByPlayer[playerId];
      const isPerfect = bestDist <= 0.75;
      const comboBonus = combo >= 4 ? 1 : 0;
      const pts = (isPerfect ? 3 : 1) + comboBonus;
      scores[playerId] = (scores[playerId] ?? 0) + pts;

      // Remove note immediately only if all human players have hit it
      const allHumansHit = humanParticipants.every((hp) => bestNote!.hitByPlayer[hp.playerId]);
      if (allHumansHit) {
        bestNote.mesh.visible = false;
      }

      setStatus(
        multiHumanMode
          ? `${targetActor.participant.name} ${isPerfect ? 'PERFECT' : 'GOOD'} +${pts}`
          : isPerfect
            ? `PERFECT +${pts}`
            : `GOOD +${pts}`,
      );
      audioManager.play(isPerfect ? 'star' : 'confirm');
      arena.setActorAnimation(targetActor, combo % 2 === 0 ? 'celebrate' : 'jump');
      arena.spawnBurst(
        new THREE.Vector3(LANE_META[lane].x, 0.45, HIT_Z),
        multiHumanMode ? targetActor.participant.colorHex : LANE_META[lane].color,
        isPerfect ? 10 : 6,
      );
    } else {
      comboByPlayer[playerId] = 0;
      setStatus(multiHumanMode ? `${targetActor.participant.name} MISS` : 'MISS');
      audioManager.play('fall');
      arena.setActorAnimation(targetActor, 'fall');
    }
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

    for (const lane of LANES) {
      if (laneFlashTimers[lane] > 0) laneFlashTimers[lane] -= dt;
      const flash = laneFlashTimers[lane] > 0 ? 1.0 : 0.0;
      const pulse = 0.72 + Math.sin(elapsed * 6 + LANE_META[lane].x) * 0.16 + flash * 0.45;
      laneTowerMeshes[lane].scale.y = pulse;
      lanePadMeshes[lane].scale.setScalar(1 + flash * 0.18);
    }

    if (!running) {
      actors.forEach((a, i) => {
        a.group.position.y = 0.02 + Math.abs(Math.sin(elapsed * 4 + i)) * 0.08;
      });
      return;
    }

    timeLeft = Math.max(0, timeLeft - dt);
    if (statusTagTimer > 0) {
      statusTagTimer -= dt;
      if (statusTagTimer <= 0) statusTag = null;
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0 && timeLeft > 1.3) {
      spawnBeatNote();
      const progress = 1 - timeLeft / MATCH_DURATION;
      spawnTimer = 0.72 - progress * 0.18;
    }

    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i];
      n.z += NOTE_SPEED * dt;
      n.mesh.position.z = n.z;

      if (Math.abs(n.z - HIT_Z) < 0.35) {
        for (const actor of actors) {
          if (actor.participant.controlType !== 'ai') continue;
          const pid = actor.participant.playerId;
          if (n.aiScored[pid]) continue;
          n.aiScored[pid] = true;

          const acc =
            actor.participant.aiDifficulty === 'hard'
              ? 0.92
              : actor.participant.aiDifficulty === 'normal'
                ? 0.78
                : 0.6;
          if (Math.random() < acc) {
            const perfect = Math.random() < acc * 0.65;
            scores[pid] = (scores[pid] ?? 0) + (perfect ? 3 : 1);
            arena.setActorAnimation(actor, perfect ? 'celebrate' : 'jump');
          } else {
            arena.setActorAnimation(actor, 'wave');
          }
        }
      }

      if (n.z > HIT_Z + 1.4) {
        for (const hp of humanParticipants) {
          if (!n.hitByPlayer[hp.playerId] && !n.missedByPlayer[hp.playerId]) {
            n.missedByPlayer[hp.playerId] = true;
            comboByPlayer[hp.playerId] = 0;
          }
        }
      }

      const allHumansDone = humanParticipants.every((hp) => n.hitByPlayer[hp.playerId]);
      if (n.z > HIT_Z + 2.4 || allHumansDone) {
        arena.scene.remove(n.mesh);
        notes.splice(i, 1);
      }
    }

    const topCombo = Math.max(0, ...Object.values(comboByPlayer));

    if (elapsed - lastHudEmit > 0.1 || timeLeft <= 0) {
      lastHudEmit = elapsed;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        comboCount: multiHumanMode ? undefined : topCombo,
        comboByPlayer: { ...comboByPlayer },
        statusTag: statusTag ?? (multiHumanMode ? '全員同步節拍對決！' : null),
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
        comboCount: 0,
        comboByPlayer: { ...comboByPlayer },
        statusTag: multiHumanMode ? '全員同步節拍對決！' : '抓準節拍按下方向！',
      });
    },
    resumeAfterHandoff: () => {},
    setHumanInput: () => {},
    triggerRhythmPad: (playerId: string, lane: RhythmLane) => {
      handleHumanPadTap(playerId, lane);
    },
    dispose: () => {
      finished = true;
      arena.dispose();
    },
  };
}
