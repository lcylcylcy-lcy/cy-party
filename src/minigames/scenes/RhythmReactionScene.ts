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
  const laneMissTimers: Record<RhythmLane, number> = {
    left: 0,
    up: 0,
    down: 0,
    right: 0,
  };
  // Judgement windows in track units (note speed 4.55/s):
  // PERFECT ~±0.12s, GREAT ~±0.21s, GOOD ~±0.30s.
  const PERFECT_DIST = 0.55;
  const GREAT_DIST = 0.95;
  const GOOD_DIST = 1.35;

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
  const missLockTimers: Record<string, number> = {};
  participants.forEach((p) => {
    missLockTimers[p.playerId] = 0;
  });
  // Per-player ring pulse after a pad tap: player colour on hit, grey on
  // a tap that did nothing, so the press is always answered on screen.
  const ringPulseTimers: Record<string, number> = {};
  const ringPulseColors: Record<string, string> = {};
  participants.forEach((p) => {
    ringPulseTimers[p.playerId] = 0;
    ringPulseColors[p.playerId] = p.colorHex;
  });
  let statusTagTimer = 0;
  let lastHudEmit = 0;

  arena.camera.position.set(0, 7.6, 10.6);
  arena.camera.lookAt(0, 0.85, 0.2);

  // Balanced chart: lanes are drawn from a shuffled bag (each lane twice
  // per bag) and never repeat more than twice in a row, so no lane starves
  // and no long same-lane streak decides the match by luck.
  let laneBag: RhythmLane[] = [];
  let lastLane: RhythmLane | null = null;
  let sameLaneStreak = 0;
  function nextLane(): RhythmLane {
    if (laneBag.length === 0) {
      laneBag = [...LANES, ...LANES];
      for (let i = laneBag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [laneBag[i], laneBag[j]] = [laneBag[j], laneBag[i]];
      }
    }
    let idx = 0;
    if (lastLane && sameLaneStreak >= 2) {
      const alt = laneBag.findIndex((l) => l !== lastLane);
      if (alt > 0) idx = alt;
    }
    const [lane] = laneBag.splice(idx, 1);
    sameLaneStreak = lane === lastLane ? sameLaneStreak + 1 : 1;
    lastLane = lane;
    return lane;
  }

  function spawnBeatNote(): void {
    const lane = nextLane();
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
    laneFlashTimers[lane] = 0.3;
    const targetActor = actors.find((a) => a.participant.playerId === playerId);
    if (!targetActor) return;
    // Mashing every pad cannot farm hits: a wrong tap locks this player
    // out briefly, so timing still matters. Taps during the lock still
    // get a dull sound + grey ring so they don't feel swallowed.
    if ((missLockTimers[playerId] ?? 0) > 0) {
      ringPulseTimers[playerId] = 0.3;
      ringPulseColors[playerId] = '#94A3B8';
      audioManager.play('back');
      arena.spawnBurst(new THREE.Vector3(LANE_META[lane].x, 0.3, HIT_Z), '#94A3B8', 3);
      return;
    }

    // Re-tapping a note this player already hit is ignored, not punished,
    // but still acknowledged with a soft tap sound.
    const alreadyHit = notes.some(
      (n) => n.lane === lane && n.hitByPlayer[playerId] && Math.abs(n.z - HIT_Z) <= GOOD_DIST,
    );
    if (alreadyHit) {
      audioManager.play('tap');
      return;
    }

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

    if (bestNote && bestDist <= GOOD_DIST) {
      bestNote.hitByPlayer[playerId] = true;
      comboByPlayer[playerId] = (comboByPlayer[playerId] ?? 0) + 1;
      const combo = comboByPlayer[playerId];
      const judgement =
        bestDist <= PERFECT_DIST ? 'PERFECT' : bestDist <= GREAT_DIST ? 'GREAT' : 'GOOD';
      const basePts = judgement === 'PERFECT' ? 3 : judgement === 'GREAT' ? 2 : 1;
      const pts = basePts + (combo >= 4 ? 1 : 0);
      scores[playerId] = (scores[playerId] ?? 0) + pts;

      const allHumansHit = humanParticipants.every((hp) => bestNote!.hitByPlayer[hp.playerId]);
      if (allHumansHit) bestNote.mesh.visible = false;

      const comboText = combo >= 4 ? ` 連擊x${combo}` : '';
      setStatus(
        multiHumanMode
          ? `${targetActor.participant.name} ${judgement} +${pts}${comboText}`
          : `${judgement} +${pts}${comboText}`,
      );
      audioManager.play(judgement === 'PERFECT' ? 'star' : 'confirm');
      if (combo >= 4 && combo % 4 === 0) audioManager.play('combo');
      ringPulseTimers[playerId] = 0.35;
      ringPulseColors[playerId] = LANE_META[lane].color;
      arena.setActorAnimation(targetActor, combo % 2 === 0 ? 'celebrate' : 'jump');
      arena.spawnBurst(
        new THREE.Vector3(LANE_META[lane].x, 0.45, HIT_Z),
        multiHumanMode ? targetActor.participant.colorHex : LANE_META[lane].color,
        judgement === 'PERFECT' ? 16 : judgement === 'GREAT' ? 11 : 7,
      );
      if (judgement === 'PERFECT') {
        arena.emitEffect('sparkle', new THREE.Vector3(LANE_META[lane].x, 0.5, HIT_Z), LANE_META[lane].color);
      }
    } else {
      comboByPlayer[playerId] = 0;
      missLockTimers[playerId] = 0.28;
      laneMissTimers[lane] = 0.28;
      ringPulseTimers[playerId] = 0.35;
      ringPulseColors[playerId] = '#EF4444';
      setStatus(multiHumanMode ? `${targetActor.participant.name} MISS` : 'MISS');
      audioManager.play('fall');
      arena.spawnBurst(new THREE.Vector3(LANE_META[lane].x, 0.3, HIT_Z), '#EF4444', 5);
      arena.setActorAnimation(targetActor, 'fall');
    }
  }

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    callbacks.onHudUpdate({
      timeRemainingSec: 0,
      scores: { ...scores },
      comboByPlayer: { ...comboByPlayer },
      statusTag: '時間到！',
    });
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
      if (laneMissTimers[lane] > 0) laneMissTimers[lane] -= dt;
      const flash = laneFlashTimers[lane] > 0 ? 1.0 : 0.0;
      const pulse = 0.72 + Math.sin(elapsed * 6 + LANE_META[lane].x) * 0.16 + flash * 0.45;
      laneTowerMeshes[lane].scale.y = pulse;
      // Pad squash-pop on tap: wider + flatter, decays with the flash timer.
      const pop = laneFlashTimers[lane] > 0 ? laneFlashTimers[lane] / 0.3 : 0;
      lanePadMeshes[lane].scale.set(1 + pop * 0.3, 1 - pop * 0.35, 1 + pop * 0.3);
      const padMat = lanePadMeshes[lane].material as THREE.MeshStandardMaterial;
      padMat.emissive.set(laneMissTimers[lane] > 0 ? '#EF4444' : LANE_META[lane].color);
      padMat.emissiveIntensity = laneMissTimers[lane] > 0 ? 0.95 : 0.28 + flash * 0.75;
    }
    for (const pid of Object.keys(missLockTimers)) {
      if (missLockTimers[pid] > 0) missLockTimers[pid] -= dt;
    }
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const ringMat = actor.ringMesh.material as THREE.MeshBasicMaterial;
      if (ringPulseTimers[pid] > 0) {
        ringPulseTimers[pid] -= dt;
        const k = Math.max(0, ringPulseTimers[pid] / 0.35);
        ringMat.color.set(ringPulseColors[pid]);
        ringMat.opacity = 0.55 + 0.45 * k;
        actor.ringMesh.scale.setScalar(1 + k * 0.85);
      } else {
        ringMat.color.set(actor.participant.colorHex);
        ringMat.opacity = 0.92;
        actor.ringMesh.scale.setScalar(1);
      }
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
    if (spawnTimer <= 0 && timeLeft > 2.15) {
      spawnBeatNote();
      const progress = 1 - timeLeft / MATCH_DURATION;
      spawnTimer = 0.74 - progress * 0.18;
    }

    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i];
      const prevZ = n.z;
      n.z += NOTE_SPEED * dt;
      n.mesh.position.z = n.z;
      // Notes swell as they enter the judgement zone.
      const distToHit = Math.abs(n.z - HIT_Z);
      n.mesh.scale.setScalar(1 + Math.max(0, 1 - distToHit / 2.2) * 0.2);

      // AI judges exactly when the note crosses the hit line, with the
      // same combo bonus rule as humans.
      if (prevZ < HIT_Z && n.z >= HIT_Z) {
        for (const actor of actors) {
          if (actor.participant.controlType !== 'ai') continue;
          const pid = actor.participant.playerId;
          if (n.aiScored[pid]) continue;
          n.aiScored[pid] = true;
          const diff = actor.participant.aiDifficulty;
          const acc = diff === 'hard' ? 0.88 : diff === 'normal' ? 0.74 : 0.56;
          if (Math.random() < acc) {
            comboByPlayer[pid] = (comboByPlayer[pid] ?? 0) + 1;
            const perfectChance = diff === 'hard' ? 0.55 : diff === 'normal' ? 0.42 : 0.3;
            const roll = Math.random();
            const basePts = roll < perfectChance ? 3 : roll < perfectChance + 0.35 ? 2 : 1;
            scores[pid] =
              (scores[pid] ?? 0) + basePts + (comboByPlayer[pid] >= 4 ? 1 : 0);
            arena.setActorAnimation(actor, basePts === 3 ? 'celebrate' : 'jump');
            if (basePts === 3) {
              arena.spawnBurst(
                new THREE.Vector3(LANE_META[n.lane].x, 0.45, HIT_Z),
                actor.participant.colorHex,
                6,
              );
            }
          } else {
            comboByPlayer[pid] = 0;
            arena.setActorAnimation(actor, 'wave');
          }
        }
      }

      if (n.z > HIT_Z + GOOD_DIST) {
        let anyHumanMissed = false;
        for (const hp of humanParticipants) {
          if (!n.hitByPlayer[hp.playerId] && !n.missedByPlayer[hp.playerId]) {
            n.missedByPlayer[hp.playerId] = true;
            anyHumanMissed = true;
            comboByPlayer[hp.playerId] = 0;
            laneMissTimers[n.lane] = 0.3;
            ringPulseTimers[hp.playerId] = 0.35;
            ringPulseColors[hp.playerId] = '#EF4444';
            const missedActor = actors.find((a) => a.participant.playerId === hp.playerId);
            if (missedActor) arena.setActorAnimation(missedActor, 'fall');
            if (!multiHumanMode || statusTagTimer <= 0) {
              setStatus(multiHumanMode ? `${hp.name} MISS` : 'MISS');
            }
          }
        }
        if (anyHumanMissed) {
          // A note slipping past unhit used to be silent.
          audioManager.play('fall');
          arena.spawnBurst(new THREE.Vector3(LANE_META[n.lane].x, 0.3, HIT_Z), '#EF4444', 5);
        }
      }

      const allHumansDone = humanParticipants.every(
        (hp) => n.hitByPlayer[hp.playerId] || n.missedByPlayer[hp.playerId],
      );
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
