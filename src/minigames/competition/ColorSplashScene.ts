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
import { detectTeamMode, isTeammate, teamColorHex } from '../core/teamMode';
import { MinigameArenaBase } from '../scenes/MinigameArenaBase';
import {
  box,
  cloud,
  cone,
  cyl,
  sphere,
  star,
  torus,
} from '../scenes/DecorKit';

interface PaintTile {
  gx: number;
  gz: number;
  x: number;
  z: number;
  /** Last painter; in team mode this is who gets personal credit for the tile. */
  ownerId: string | null;
  /** Team that currently owns the tile (team mode only; null in free-for-all). */
  ownerTeam: 0 | 1 | null;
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

  // --- Paint-studio set dressing (visual only; tile grid, spawn corners and
  // the ±(HALF_SPAN+0.3) movement clamp are unchanged. Everything sits outside
  // the base slab; front props stay low.) ---
  const add = (...objs: THREE.Object3D[]) => objs.forEach((o) => arena.scene.add(o));
  const GROUND_Y = -0.62;

  // Dark studio floor speckled with paint dots (canvas texture, one mesh).
  const studioCanvas = document.createElement('canvas');
  studioCanvas.width = 512;
  studioCanvas.height = 512;
  const sctx = studioCanvas.getContext('2d');
  if (sctx) {
    sctx.fillStyle = '#312E4A';
    sctx.fillRect(0, 0, 512, 512);
    const dotColors = ['#FF4D8D', '#22D3EE', '#FFD21F', '#A3E635', '#A78BFA', '#FB923C'];
    for (let i = 0; i < 160; i++) {
      sctx.fillStyle = dotColors[i % dotColors.length];
      sctx.beginPath();
      sctx.arc((i * 211) % 512, (i * 337) % 512, 3 + (i % 4) * 2.5, 0, Math.PI * 2);
      sctx.fill();
    }
  }
  const studioTex = arena.trackTexture(new THREE.CanvasTexture(studioCanvas));
  studioTex.colorSpace = THREE.SRGBColorSpace;
  studioTex.wrapS = THREE.RepeatWrapping;
  studioTex.wrapT = THREE.RepeatWrapping;
  studioTex.repeat.set(3, 3);
  studioTex.anisotropy = 4;
  const studioFloor = new THREE.Mesh(
    arena.trackGeometry(new THREE.BoxGeometry(38, 0.4, 38)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ map: studioTex, roughness: 0.8 })),
  );
  studioFloor.position.set(0, GROUND_Y - 0.2, -3);
  studioFloor.receiveShadow = true;
  arena.scene.add(studioFloor);

  // Rainbow arcs + clouds + a star as the backdrop (lower arc hides in floor).
  const rainbow: [number, string][] = [
    [4.6, '#FF4D6D'],
    [3.95, '#FFD21F'],
    [3.3, '#38BDF8'],
  ];
  for (const [radius, color] of rainbow) {
    const arc = torus(arena, radius, 0.3, color, 0, 0.4, -10.5);
    arc.castShadow = false;
    add(arc);
  }
  add(cloud(arena, -9.5, 6.8, -11, 1.6), cloud(arena, 9.5, 7.6, -12, 1.35));
  add(star(arena, 6.8, 4.6, -9.5, 0.9, '#FFD21F'));

  // Colourful trim strips around the top edge of the base slab.
  const trimSpan = GRID_N * TILE_STEP + 0.9;
  const trimDefs: [number, number, number, number, string][] = [
    [trimSpan, 0.34, 0, -trimSpan / 2 + 0.17, '#FF4D8D'],
    [trimSpan, 0.34, 0, trimSpan / 2 - 0.17, '#22D3EE'],
    [0.34, trimSpan, -trimSpan / 2 + 0.17, 0, '#FFD21F'],
    [0.34, trimSpan, trimSpan / 2 - 0.17, 0, '#A3E635'],
  ];
  for (const [w, d, tx, tz, color] of trimDefs) {
    const trim = box(arena, w, 0.1, d, color, tx, -0.02, tz, 0.5);
    trim.castShadow = false;
    add(trim);
  }

  // Giant paint buckets at the four outside corners (front pair kept short).
  function paintBucket(x: number, z: number, paint: string, s: number): void {
    const g = new THREE.Group();
    g.add(cyl(arena, 0.62, 0.5, 1.05, '#E5E7EB', 0, 0.52, 0, 16, 0.45));
    g.add(cyl(arena, 0.56, 0.56, 0.1, paint, 0, 1.06, 0, 16, 0.3)); // paint surface
    const rim = torus(arena, 0.62, 0.06, '#9CA3AF', 0, 1.05, 0);
    rim.rotation.x = Math.PI / 2;
    g.add(rim);
    const drip = sphere(arena, 0.16, paint, 0.42, 0.82, 0.42, 0.3);
    drip.scale.set(0.7, 1.7, 0.7);
    g.add(drip);
    g.add(box(arena, 0.85, 0.34, 0.05, paint, 0, 0.45, 0.56, 0.5)); // label
    g.position.set(x, GROUND_Y, z);
    g.scale.setScalar(s);
    add(g);
  }
  paintBucket(-7.7, -5.6, '#FF4D8D', 1.25);
  paintBucket(7.7, -5.6, '#22D3EE', 1.25);
  paintBucket(-7.7, 4.6, '#FFD21F', 0.9);
  paintBucket(7.7, 4.6, '#A3E635', 0.9);

  // Easels with splattered canvases behind the board, facing the camera.
  function easel(x: number, blobs: [string, number, number][]): void {
    const g = new THREE.Group();
    for (const lx of [-0.62, 0.62]) {
      const leg = box(arena, 0.13, 2.7, 0.13, '#8A5A33', lx, 1.3, 0, 0.8);
      leg.rotation.z = lx > 0 ? 0.1 : -0.1;
      g.add(leg);
    }
    g.add(box(arena, 1.7, 0.14, 0.2, '#A9713D', 0, 0.72, 0.12, 0.8)); // canvas ledge
    const canvas = box(arena, 1.65, 1.5, 0.09, '#FFFFFF', 0, 1.62, 0.1, 0.7);
    canvas.rotation.x = -0.07;
    g.add(canvas);
    for (const [color, bx, by] of blobs) {
      const blob = sphere(arena, 0.3, color, bx, by, 0.18, 0.35);
      blob.scale.set(1, 0.85, 0.3);
      blob.castShadow = false;
      g.add(blob);
    }
    g.position.set(x, GROUND_Y, -7.6);
    add(g);
  }
  easel(-4.4, [['#FF4D8D', -0.35, 1.85], ['#FFD21F', 0.38, 1.45], ['#22D3EE', 0.05, 1.95]]);
  easel(4.4, [['#A3E635', 0.35, 1.85], ['#A78BFA', -0.38, 1.45], ['#FB923C', -0.05, 1.95]]);

  // Oversized brushes leaning between the easels.
  function bigBrush(x: number, paint: string, tilt: number): void {
    const g = new THREE.Group();
    g.add(cyl(arena, 0.09, 0.11, 1.9, '#E7C08A', 0, 1.45, 0, 10, 0.6)); // handle
    g.add(cyl(arena, 0.15, 0.13, 0.42, '#9CA3AF', 0, 0.42, 0, 10, 0.3)); // ferrule
    const bristle = cone(arena, 0.17, 0.55, paint, 0, 0.05, 0, 10);
    bristle.rotation.x = Math.PI;
    g.add(bristle);
    g.position.set(x, GROUND_Y + 0.25, -7.3);
    g.rotation.z = tilt;
    add(g);
  }
  bigBrush(-1.5, '#FF4D8D', 0.22);
  bigBrush(1.5, '#22D3EE', -0.22);

  // Squeezed paint tubes lying on their sides beside the board.
  function paintTube(x: number, z: number, paint: string, ry: number): void {
    const g = new THREE.Group();
    const body = cyl(arena, 0.3, 0.42, 1.5, '#F8FAFC', 0, 0.34, 0, 12, 0.5);
    body.rotation.z = Math.PI / 2;
    g.add(body);
    g.add(box(arena, 0.7, 0.5, 0.66, paint, -0.1, 0.34, 0, 0.5)); // label band
    const cap = cyl(arena, 0.17, 0.17, 0.3, paint, 0.9, 0.34, 0, 10, 0.4);
    cap.rotation.z = Math.PI / 2;
    g.add(cap);
    g.position.set(x, GROUND_Y, z);
    g.rotation.y = ry;
    add(g);
  }
  paintTube(-7.5, 1.9, '#A78BFA', 0.5);
  paintTube(7.5, 1.7, '#FB923C', -0.6);

  // Flat paint splats + droplets spilled on the studio floor around the base.
  const splats: [number, number, number, string][] = [
    [-7.2, 0.5, 0.85, '#FF4D8D'],
    [7.3, -0.8, 0.95, '#22D3EE'],
    [-5.2, 7.0, 0.8, '#FFD21F'],
    [5.4, 7.1, 0.75, '#A78BFA'],
    [0.4, 7.4, 0.65, '#A3E635'],
    [-7.4, -3.2, 0.6, '#FB923C'],
  ];
  for (const [sx, sz, sr, color] of splats) {
    const splat = sphere(arena, sr, color, sx, GROUND_Y + 0.05, sz, 0.35);
    splat.scale.y = 0.12;
    splat.castShadow = false;
    add(splat);
    const drop = sphere(arena, sr * 0.32, color, sx + sr * 1.15, GROUND_Y + 0.04, sz + 0.35, 0.35);
    drop.scale.y = 0.15;
    drop.castShadow = false;
    add(drop);
  }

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
      tiles.push({ gx, gz, x, z, ownerId: null, ownerTeam: null, mesh, mat });
    }
  }

  const participantById = new Map(participants.map((p) => [p.playerId, p]));
  const teamMode = detectTeamMode(participants);
  // Paint colour: team colour in team mode, personal colour otherwise.
  const paintColorMap = new Map<string, string>();
  participants.forEach((p) =>
    paintColorMap.set(p.playerId, teamMode ? (teamColorHex(p) ?? p.colorHex) : p.colorHex),
  );
  const paintColorOf = (playerId: string): string => paintColorMap.get(playerId) ?? '#FFFFFF';
  /** True when the tile is already this player's (or, in team mode, their team's). */
  function isOwnTile(tile: PaintTile, playerId: string): boolean {
    if (!teamMode) return tile.ownerId === playerId;
    const team = participantById.get(playerId)?.teamIndex;
    return team !== undefined && tile.ownerTeam === team;
  }

  function paintTile(tile: PaintTile, playerId: string): boolean {
    // Teammate stepping/splashing on own-team tile: no repaint, and the
    // original painter keeps the personal credit (no double counting).
    if (isOwnTile(tile, playerId)) return false;
    tile.ownerId = playerId;
    tile.ownerTeam = teamMode ? (participantById.get(playerId)?.teamIndex ?? null) : null;
    tile.mat.color.set(paintColorOf(playerId));
    tile.mat.emissive.set(paintColorOf(playerId));
    tile.mat.emissiveIntensity = 0.18;
    tile.mesh.position.y = 0.09;
    tile.mesh.scale.set(1.12, 1.7, 1.12);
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
  const SPLASH_COOLDOWN = 1.8;
  // 3x3 splash area (was a 5-tile cross: the centre tile is already yours
  // from standing on it and neighbours often are too, so a press frequently
  // flipped 0-2 tiles and felt like nothing happened).
  const SPLASH_OFFSETS: [number, number][] = [
    [0, 0],
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];
  // Ripple waves: outer tiles flip a beat after the centre so the splash
  // reads as paint spreading outward instead of an instant silent recolour.
  interface SplashWave { tile: PaintTile; playerId: string; delay: number; dist: number }
  let pendingWaves: SplashWave[] = [];
  // Expanding ring shockwaves for splash feedback.
  const waveRingGeo = arena.trackGeometry(new THREE.RingGeometry(0.85, 1, 40));
  interface WaveRing { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; age: number }
  const waveRings: WaveRing[] = [];
  // Translucent 3x3 preview under each actor while the splash is ready, so
  // players can see exactly what a press will paint before pressing.
  const previewGeo = arena.trackGeometry(
    new THREE.PlaneGeometry(TILE_STEP * 3 - 0.15, TILE_STEP * 3 - 0.15),
  );
  const splashPreviews = new Map<string, { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }>();
  for (const p of participants) {
    const mat = arena.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: paintColorOf(p.playerId),
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const mesh = new THREE.Mesh(previewGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.13;
    mesh.visible = false;
    arena.scene.add(mesh);
    splashPreviews.set(p.playerId, { mesh, mat });
  }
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

  function triggerBigSplash(cx: number, cz: number, playerId: string): void {
    const cgx = Math.round((cx + HALF_SPAN) / TILE_STEP);
    const cgz = Math.round((cz + HALF_SPAN) / TILE_STEP);
    for (const [ox, oz] of SPLASH_OFFSETS) {
      const t = tiles.find((tile) => tile.gx === cgx + ox && tile.gz === cgz + oz);
      if (!t) continue;
      const dist = Math.hypot(cx - t.x, cz - t.z);
      if (ox === 0 && oz === 0) {
        claimTile(t, playerId, dist, true);
      } else {
        pendingWaves.push({
          tile: t,
          playerId,
          delay: ox !== 0 && oz !== 0 ? 0.16 : 0.09,
          dist,
        });
      }
    }
    audioManager.play('color');
    audioManager.play('boost');
    const color = paintColorOf(playerId);
    arena.emitEffect('item-use', new THREE.Vector3(cx, 0.55, cz), color);
    arena.spawnBurst(new THREE.Vector3(cx, 0.5, cz), color, 30);
    // Expanding paint shockwave ring on the ground.
    const ringMat = arena.trackMaterial(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const ring = new THREE.Mesh(waveRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx, 0.16, cz);
    ring.scale.setScalar(0.6);
    arena.scene.add(ring);
    waveRings.push({ mesh: ring, mat: ringMat, age: 0 });
  }

  // How many tiles a 3x3 splash centred on (cx,cz) would flip for playerId.
  function splashGain(cx: number, cz: number, playerId: string): number {
    const cgx = Math.round((cx + HALF_SPAN) / TILE_STEP);
    const cgz = Math.round((cz + HALF_SPAN) / TILE_STEP);
    let gain = 0;
    for (const [ox, oz] of SPLASH_OFFSETS) {
      const t = tiles.find((tile) => tile.gx === cgx + ox && tile.gz === cgz + oz);
      if (t && !isOwnTile(t, playerId)) gain++;
    }
    return gain;
  }

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;
  let statusTag: string | null = null;
  let statusTagTimer = 0;
  const ringPulses: Record<string, number> = {};
  // AI memory: sticky destination tile + retarget clock.
  const aiMemory = new Map<string, { tile: PaintTile | null; timer: number }>();
  participants.forEach((p) => {
    ringPulses[p.playerId] = 0;
    aiMemory.set(p.playerId, { tile: null, timer: Math.random() * 0.4 });
  });
  // Simultaneous paint claims for this frame: tile -> closest claimant.
  // Resolving after everyone moves means list order never decides a tile
  // two players step on / splash on the same frame.
  interface PaintClaim { playerId: string; dist: number; viaSplash: boolean }
  let frameClaims = new Map<PaintTile, PaintClaim>();
  function claimTile(tile: PaintTile, playerId: string, dist: number, viaSplash: boolean): void {
    const prev = frameClaims.get(tile);
    // A splash claim beats someone merely standing on the tile (previously
    // distance alone decided, so splashing a tile an enemy stood on lost).
    if (
      !prev ||
      (viaSplash && !prev.viaSplash) ||
      (viaSplash === prev.viaSplash && dist < prev.dist)
    ) {
      frameClaims.set(tile, { playerId, dist, viaSplash });
    }
  }

  arena.camera.position.set(0, 12.2, 11.4);
  arena.camera.lookAt(0, 0.2, 0);

  function recomputeTileScores(): void {
    const counts: Record<string, number> = {};
    participants.forEach((p) => (counts[p.playerId] = 0));
    for (const t of tiles) {
      if (!t.ownerId) continue;
      // Team mode: a tile credits its last painter only while it still
      // belongs to that painter's team, so teammates' personal scores
      // always sum to exactly the team's current tile count (a tile lost
      // to the enemy stops counting immediately, no stale totals).
      if (teamMode && t.ownerTeam !== participantById.get(t.ownerId)?.teamIndex) continue;
      counts[t.ownerId] = (counts[t.ownerId] ?? 0) + 1;
    }
    participants.forEach((p) => {
      scores[p.playerId] = counts[p.playerId] ?? 0;
    });
  }

  function teamObjectiveLabel(): string {
    const totals: [number, number] = [0, 0];
    for (const t of tiles) if (t.ownerTeam !== null) totals[t.ownerTeam]++;
    return teamMode === '1v3'
      ? `👑 王者 ${totals[0]} 格 vs 挑戰者 ${totals[1]} 格`
      : `🔴 紅隊 ${totals[0]} 格 vs 🔵 藍隊 ${totals[1]} 格`;
  }

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    recomputeTileScores();
    callbacks.onHudUpdate({
      timeRemainingSec: 0,
      scores: { ...scores },
      statusTag: '時間到！',
      ...(teamMode ? { objectiveLabel: teamObjectiveLabel() } : {}),
    });
    callbacks.onFinish(
      participants.map((p) => ({
        playerId: p.playerId,
        score: scores[p.playerId] ?? 0,
        // Tie-break on tiles actually flipped by splashes, not splash count.
        tieBreaker: splashBonus[p.playerId] ?? 0,
      })),
    );
  }

  arena.startLoop((_, dt) => {
    if (finished) return;
    for (const t of tiles) {
      t.mesh.position.y = THREE.MathUtils.damp(t.mesh.position.y, 0, 8, dt);
      const sc = THREE.MathUtils.damp(t.mesh.scale.x, 1, 10, dt);
      t.mesh.scale.set(sc, THREE.MathUtils.damp(t.mesh.scale.y, 1, 10, dt), sc);
      t.mat.emissiveIntensity = THREE.MathUtils.damp(t.mat.emissiveIntensity, 0.18, 6, dt);
    }
    // Animate splash shockwave rings even while paused/finishing.
    for (let i = waveRings.length - 1; i >= 0; i--) {
      const w = waveRings[i];
      w.age += dt;
      const k = w.age / 0.45;
      if (k >= 1) {
        arena.scene.remove(w.mesh);
        waveRings.splice(i, 1);
      } else {
        w.mesh.scale.setScalar(0.6 + k * 3.1);
        w.mat.opacity = 0.85 * (1 - k);
      }
    }

    if (!running) return;
    dt = Math.min(dt, timeLeft);
    timeLeft = Math.max(0, timeLeft - dt);
    frameClaims = new Map();
    if (statusTagTimer > 0) {
      statusTagTimer -= dt;
      if (statusTagTimer <= 0) statusTag = null;
    }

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
        const spdMul = diff === 'hard' ? 0.97 : diff === 'normal' ? 0.85 : 0.67;
        const mem = aiMemory.get(pid)!;
        mem.timer -= dt;
        if (!mem.tile || isOwnTile(mem.tile, pid) || mem.timer <= 0) {
          mem.timer = diff === 'hard' ? 0.55 : diff === 'normal' ? 0.85 : 1.3;
          // Pick a destination by value: enemy tiles and splash-rich spots
          // are worth a detour; easy AIs mostly take what's nearby. A claim
          // penalty spreads AIs over the board instead of one contested tile.
          let bestTile: PaintTile | null = null;
          let bestVal = -Infinity;
          for (const t of tiles) {
            // Team mode: never target own-team tiles; enemy tiles (worth a
            // swing of two in the team totals) beat blank ones.
            if (isOwnTile(t, pid)) continue;
            const d = Math.hypot(t.x - actor.group.position.x, t.z - actor.group.position.z);
            const enemyBonus = t.ownerId ? (diff === 'easy' ? 0.4 : 1.5) : 0;
            const claimedByTeammate =
              !!teamMode &&
              actors.some(
                (o) =>
                  isTeammate(actor.participant, o.participant) &&
                  aiMemory.get(o.participant.playerId)?.tile === t,
              );
            const claimed = claimedByTeammate
              ? 3.6
              : actors.some(
                    (o) => o !== actor && aiMemory.get(o.participant.playerId)?.tile === t,
                  )
                ? 2.2
                : 0;
            const val = enemyBonus - d * (diff === 'hard' ? 0.55 : 0.85) - claimed + Math.random() * 0.8;
            if (val > bestVal) {
              bestVal = val;
              bestTile = t;
            }
          }
          mem.tile = bestTile;
        }
        if (mem.tile) {
          const dx = mem.tile.x - actor.group.position.x;
          const dz = mem.tile.z - actor.group.position.z;
          const d = Math.hypot(dx, dz) || 1;
          mx = (dx / d) * spdMul;
          mz = (dz / d) * spdMul;
        }
        // Splash only when it actually flips enough tiles (easy AIs splash
        // too now, just greedily/late) instead of firing on cooldown.
        if (splashCooldowns[pid] <= 0) {
          const gain = splashGain(actor.group.position.x, actor.group.position.z, pid);
          const threshold = (diff === 'hard' ? 4 : diff === 'normal' ? 5 : 6) - (teamMode ? 1 : 0);
          if (gain >= threshold) wantSplash = true;
        }
      }

      if (wantSplash && splashCooldowns[pid] > 0) {
        // Pressed during cooldown: give feedback instead of silence.
        if (actor.participant.controlType === 'human') {
          statusTag = '🎨 大噴漆冷卻中…';
          statusTagTimer = 0.7;
          audioManager.play('tap');
        }
        ringPulses[pid] = -0.18; // shrink-shake the readiness ring
      }
      if (
        wantSplash &&
        splashCooldowns[pid] <= 0 &&
        teamMode &&
        splashGain(actor.group.position.x, actor.group.position.z, pid) === 0
      ) {
        // Whole 3x3 is already the team's colour: keep the splash ready.
        if (actor.participant.controlType === 'human') {
          statusTag = '🎨 這裡已經是隊伍的顏色了！';
          statusTagTimer = 0.7;
          audioManager.play('tap');
        }
        ringPulses[pid] = -0.18;
        wantSplash = false;
      }
      if (wantSplash && splashCooldowns[pid] <= 0) {
        splashCooldowns[pid] = SPLASH_COOLDOWN;
        triggerBigSplash(actor.group.position.x, actor.group.position.z, pid);
        ringPulses[pid] = 0.35;
        if (actor.grounded) {
          actor.vy = 5.4;
          actor.grounded = false;
        }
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
      const targetVx = len > 0.05 ? (mx / Math.max(1, len)) * spd * Math.min(1, len) : 0;
      const targetVz = len > 0.05 ? (mz / Math.max(1, len)) * spd * Math.min(1, len) : 0;
      actor.vx = THREE.MathUtils.damp(actor.vx, targetVx, 15, dt);
      actor.vz = THREE.MathUtils.damp(actor.vz, targetVz, 15, dt);
      if (len > 0.12) actor.headingYaw = Math.atan2(targetVx, targetVz);
      // Ring shows splash readiness: grows back as cooldown recovers, full
      // size + pulse when ready, shrink-shake when pressed too early.
      if (ringPulses[pid] > 0) ringPulses[pid] -= dt;
      else if (ringPulses[pid] < 0) ringPulses[pid] = Math.min(0, ringPulses[pid] + dt);
      const ready = splashCooldowns[pid] <= 0;
      const cooldownFrac = ready
        ? 1
        : 1 - Math.max(0, splashCooldowns[pid]) / SPLASH_COOLDOWN;
      actor.ringMesh.scale.setScalar(
        0.55 + cooldownFrac * 0.45 + ringPulses[pid] * 1.5,
      );
      // 3x3 splash preview snapped to the tile underfoot, only when ready.
      const preview = splashPreviews.get(pid);
      if (preview) {
        preview.mesh.visible = ready;
        if (ready) {
          const pgx = Math.round((actor.group.position.x + HALF_SPAN) / TILE_STEP);
          const pgz = Math.round((actor.group.position.z + HALF_SPAN) / TILE_STEP);
          preview.mesh.position.x = pgx * TILE_STEP - HALF_SPAN;
          preview.mesh.position.z = pgz * TILE_STEP - HALF_SPAN;
          preview.mat.opacity = 0.13 + 0.07 * Math.sin(performance.now() / 180);
        }
      }

      actor.group.position.x = THREE.MathUtils.clamp(actor.group.position.x + actor.vx * dt, -HALF_SPAN - 0.3, HALF_SPAN + 0.3);
      actor.group.position.z = THREE.MathUtils.clamp(actor.group.position.z + actor.vz * dt, -HALF_SPAN - 0.3, HALF_SPAN + 0.3);
      actor.group.position.y = 0.08 + actor.yOffset;
      arena.setActorAnimation(actor, !actor.grounded ? 'jump' : len > 0.1 ? 'run' : 'idle');

      // Claim the tile underfoot; resolution happens after everyone moves.
      const gx = Math.round((actor.group.position.x + HALF_SPAN) / TILE_STEP);
      const gz = Math.round((actor.group.position.z + HALF_SPAN) / TILE_STEP);
      const under = tiles.find((t) => t.gx === gx && t.gz === gz);
      if (under) {
        claimTile(
          under,
          pid,
          Math.hypot(actor.group.position.x - under.x, actor.group.position.z - under.z),
          false,
        );
      }
    }

    // Advance ripple waves: due tiles claim this frame (splash priority).
    if (pendingWaves.length > 0) {
      const stillPending: SplashWave[] = [];
      for (const w of pendingWaves) {
        w.delay -= dt;
        if (w.delay <= 0) claimTile(w.tile, w.playerId, w.dist, true);
        else stillPending.push(w);
      }
      pendingWaves = stillPending;
    }

    // Resolve simultaneous claims: splash first, then closest claimant.
    const splashFlips: Record<string, number> = {};
    for (const [tile, claim] of frameClaims) {
      const wasEnemy =
        tile.ownerId !== null &&
        (teamMode
          ? tile.ownerTeam !== participantById.get(claim.playerId)?.teamIndex
          : tile.ownerId !== claim.playerId);
      if (!paintTile(tile, claim.playerId)) continue;
      if (claim.viaSplash) {
        splashFlips[claim.playerId] = (splashFlips[claim.playerId] ?? 0) + 1;
        splashBonus[claim.playerId] = (splashBonus[claim.playerId] ?? 0) + 1;
        // Bigger pop + glow than a walked-over tile so the splash reads.
        tile.mesh.position.y = 0.2;
        tile.mesh.scale.set(1.28, 2.1, 1.28);
        tile.mat.emissiveIntensity = 0.55;
        arena.spawnBurst(
          new THREE.Vector3(tile.x, 0.4, tile.z),
          paintColorOf(claim.playerId),
          9,
        );
      } else if (wasEnemy) {
        arena.spawnBurst(
          new THREE.Vector3(tile.x, 0.3, tile.z),
          paintColorOf(claim.playerId),
          4,
        );
        audioManager.play('tap');
      }
    }
    for (const [pid, flips] of Object.entries(splashFlips)) {
      if (flips >= 3) {
        const who = participants.find((p) => p.playerId === pid);
        const teamPrefix = !teamMode
          ? ''
          : teamMode === '1v3'
            ? who?.isSolo
              ? '👑王者 '
              : '挑戰者 '
            : who?.teamIndex === 0
              ? '🔴紅隊 '
              : '🔵藍隊 ';
        statusTag = `🎨 ${teamPrefix}${who?.name ?? ''} 大噴漆 +${flips} 格！`;
        statusTagTimer = 1.2;
        ringPulses[pid] = 0.35;
        if (flips >= 6) audioManager.play('combo');
      }
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.12) {
      lastHudEmit = 0;
      recomputeTileScores();
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        statusTag:
          statusTag ??
          (teamMode
            ? '和隊友合力染色，按大噴漆一次塗九格！'
            : '踩地染色，按大噴漆一次塗九格！'),
        ...(teamMode ? { objectiveLabel: teamObjectiveLabel() } : {}),
      });
    }

    if (timeLeft <= 0) finishMatch();
  });

  return {
    startPlay: () => {
      if (running || finished) return;
      running = true;
      for (const [pid, inp] of humanInputs) lastActionCounts.set(pid, inp.actionTriggerCount);
      actors.forEach((a) => {
        a.vx = 0;
        a.vz = 0;
      });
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
