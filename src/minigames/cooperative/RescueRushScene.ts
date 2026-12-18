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
import { TEAM_COLORS, detectTeamMode, isTeammate } from '../core/teamMode';
import {
  box,
  bush,
  cloud,
  cone,
  cyl,
  flag,
  hills,
  ringTrim,
  sphere,
  torus,
  tree,
} from '../scenes/DecorKit';

interface StrayPet {
  id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  carrierId: string | null;
  golden: boolean;
  wanderTimer: number;
  pickupCooldown: number; // after a drop, brief no-grab so it can be passed
  popTimer: number;
  mesh: THREE.Group;
}

export function createRescueRushScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#22C55E',
    skyBottom: '#FEF9C3',
    fogColor: '#BBF7D0',
    fov: 46,
  });

  const ARENA_R = 7.8;
  const MATCH_DURATION = 24;
  // 2v2: red tent on the left, blue tent on the right (mirror-symmetric, so
  // whichever corners a team's members spawn in, both teams face the same
  // total trip distance). Non-team play keeps the single central tent.
  const teamMode = detectTeamMode(participants) === '2v2';
  const teamName = (t: 0 | 1) => (t === 0 ? '紅隊' : '藍隊');
  const tents: [{ x: number; z: number }, { x: number; z: number }] = teamMode
    ? [{ x: -4.6, z: 0 }, { x: 4.6, z: 0 }]
    : [{ x: 0, z: 0 }, { x: 0, z: 0 }];
  const DELIVERY_R = teamMode ? 1.6 : 1.8;

  // --- Rescue-camp set dressing (visual only; delivery radius 1.8 at the
  // centre and the ARENA_R movement clamp are unchanged) ---
  const add = (...objs: THREE.Object3D[]) => objs.forEach((o) => arena.scene.add(o));

  // Outer meadow the camp sits on, distant hills and two back clouds.
  const outer = cyl(arena, 19, 19, 0.5, '#86EFAC', 0, -0.29, -2, 36, 0.9);
  outer.castShadow = false;
  add(outer, hills(arena, 25, '#6EE7A0', 5));
  add(cloud(arena, -10, 7.5, -13, 1.7), cloud(arena, 10.5, 8.5, -14, 1.4));

  // Mown-stripe lawn (canvas texture) + white boundary ring.
  const lawnCanvas = document.createElement('canvas');
  lawnCanvas.width = 512;
  lawnCanvas.height = 512;
  const lctx = lawnCanvas.getContext('2d');
  if (lctx) {
    for (let i = 0; i < 8; i++) {
      lctx.fillStyle = i % 2 === 0 ? '#4ADE80' : '#3ECF72';
      lctx.fillRect(i * 64, 0, 64, 512);
    }
    lctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 90; i++) {
      lctx.beginPath();
      lctx.arc((i * 173) % 512, (i * 271) % 512, 3, 0, Math.PI * 2);
      lctx.fill();
    }
  }
  const lawnTex = arena.trackTexture(new THREE.CanvasTexture(lawnCanvas));
  lawnTex.colorSpace = THREE.SRGBColorSpace;
  lawnTex.anisotropy = 4;
  const lawn = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(ARENA_R, ARENA_R + 0.5, 0.5, 40)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ map: lawnTex, roughness: 0.65 })),
  );
  lawn.position.y = -0.25;
  lawn.receiveShadow = true;
  arena.scene.add(lawn);
  add(ringTrim(arena, ARENA_R - 0.15, '#FFFFFF', 0.04, 0.09));

  // Flat stepping-stone path from the front edge to the rescue tent
  // (2v2: paths run left/right from the centre to each team's tent).
  const stoneSpots: [number, number][] = teamMode
    ? [[-2.3, 0], [-3.4, 0], [2.3, 0], [3.4, 0]]
    : [[0, 2.7], [0, 4.3], [0, 5.9]];
  for (const [px, pz] of stoneSpots) {
    const stone = cyl(arena, 0.62, 0.68, 0.07, '#FDE68A', px, 0.035, pz, 14, 0.85);
    stone.castShadow = false;
    stone.scale.z = 0.78;
    add(stone);
  }

  // Rescue tent: glowing pad, four corner poles and a striped pyramid roof
  // held high so carriers can walk straight in under it to deliver.
  // Non-team: one central tent (original look). 2v2: a smaller red tent on
  // the left and blue tent on the right, roof/pad-ring/cross in team colour.
  function makeTent(color: string, x: number, scale: number): THREE.Group {
    const g = new THREE.Group();
    const barnPad = new THREE.Mesh(
      arena.trackGeometry(new THREE.CylinderGeometry(1.75, 1.85, 0.14, 24)),
      arena.trackMaterial(
        new THREE.MeshStandardMaterial({ color: '#FEF08A', emissive: '#CA8A04', emissiveIntensity: 0.2 }),
      ),
    );
    barnPad.position.y = 0.06;
    barnPad.receiveShadow = true;
    g.add(barnPad, ringTrim(arena, 1.82, color, 0.1, 0.07));

    const tent = new THREE.Group();
    for (const [px, pz] of [[-1.35, -1.35], [1.35, -1.35], [-1.35, 1.35], [1.35, 1.35]] as const) {
      tent.add(cyl(arena, 0.07, 0.09, 2.3, '#E8E8F0', px, 1.15, pz, 8, 0.4));
    }
    const tentRoof = cone(arena, 2.35, 1.15, color, 0, 2.85, 0, 4);
    tentRoof.rotation.y = Math.PI / 4;
    tent.add(tentRoof);
    const tentCap = cone(arena, 1.25, 0.62, '#FFFFFF', 0, 3.28, 0, 4);
    tentCap.rotation.y = Math.PI / 4;
    tent.add(tentCap);
    tent.add(sphere(arena, 0.16, '#FFD21F', 0, 3.72, 0));
    // Cross sign hanging on the back edge, facing the camera.
    tent.add(box(arena, 0.95, 0.95, 0.09, '#FFFFFF', 0, 1.95, -1.42, 0.5));
    tent.add(box(arena, 0.62, 0.2, 0.06, color, 0, 1.95, -1.35, 0.5));
    tent.add(box(arena, 0.2, 0.62, 0.06, color, 0, 1.95, -1.35, 0.5));
    g.add(tent);

    // Life rings hung on the two front tent poles (at the pad corners, clear
    // of the walk-in path). White ring + coloured straps left, plain right.
    const lifeRing = new THREE.Group();
    lifeRing.add(torus(arena, 0.42, 0.15, '#FFFFFF', 0, 0, 0));
    for (const [sx, sy] of [[0, 0.42], [0, -0.42], [-0.42, 0], [0.42, 0]] as const) {
      lifeRing.add(box(arena, 0.24, 0.24, 0.34, color, sx, sy, 0, 0.5));
    }
    lifeRing.position.set(-1.35, 1.25, 1.5);
    g.add(lifeRing, torus(arena, 0.42, 0.15, color, 1.35, 1.25, 1.5));

    g.position.set(x, 0, 0);
    g.scale.setScalar(scale);
    return g;
  }
  if (teamMode) {
    add(makeTent(TEAM_COLORS[0], tents[0].x, 0.82), makeTent(TEAM_COLORS[1], tents[1].x, 0.82));
  } else {
    add(makeTent('#EF4444', 0, 1));
  }

  // Medical supply crates (white box + red cross) outside the back-left rim.
  function medCrate(x: number, z: number, y: number, ry: number): THREE.Group {
    const g = new THREE.Group();
    g.add(box(arena, 0.95, 0.7, 0.95, '#F8FAFC', 0, 0.35, 0, 0.6));
    g.add(box(arena, 0.55, 0.18, 0.06, '#EF4444', 0, 0.38, 0.49, 0.5));
    g.add(box(arena, 0.18, 0.55, 0.06, '#EF4444', 0, 0.38, 0.49, 0.5));
    g.position.set(x, y, z);
    g.rotation.y = ry;
    return g;
  }
  add(medCrate(-8.7, -3.4, -0.04, 0.35), medCrate(-8.55, -3.3, 0.66, -0.15));

  // Stretcher resting outside the right rim: orange bed, pillow, carry poles.
  const stretcher = new THREE.Group();
  stretcher.add(box(arena, 2.1, 0.14, 0.85, '#F97316', 0, 0.52, 0, 0.7));
  stretcher.add(box(arena, 0.5, 0.18, 0.62, '#FFFFFF', -0.68, 0.66, 0, 0.8));
  for (const pz of [-0.48, 0.48]) {
    const pole = cyl(arena, 0.045, 0.045, 2.6, '#9CA3AF', 0, 0.46, pz, 8, 0.35);
    pole.rotation.z = Math.PI / 2;
    stretcher.add(pole);
  }
  for (const px of [-0.8, 0.8]) {
    stretcher.add(box(arena, 0.12, 0.46, 0.8, '#6B7280', px, 0.23, 0, 0.5));
  }
  stretcher.position.set(8.9, -0.04, -0.6);
  stretcher.rotation.y = -0.5;
  add(stretcher);

  // Camp flags, trees and bushes around the outside; front bushes stay low.
  const flagL = flag(arena, -7.6, -6.2, teamMode ? TEAM_COLORS[0] : '#EF4444', 1.15);
  const flagR = flag(arena, 7.6, -6.2, teamMode ? TEAM_COLORS[1] : '#38BDF8', 1.15);
  flagL.position.y = -0.04;
  flagR.position.y = -0.04;
  add(flagL, flagR);
  const treeL = tree(arena, -10.2, -5.5, '#2FA85C', 1.35);
  const treeR = tree(arena, 10.4, -4.6, '#3DBE6C', 1.2, true);
  treeL.position.y = -0.04;
  treeR.position.y = -0.04;
  add(treeL, treeR);
  const bushL = bush(arena, -8.6, 4.9, '#2FA85C', 1.05);
  const bushR = bush(arena, 8.6, 4.9, '#2FA85C', 1.05);
  bushL.position.y = -0.04;
  bushR.position.y = -0.04;
  add(bushL, bushR);

  // Flower dots sprinkled just inside the rim (flat, walk-over).
  const flowerColors = ['#FF8FAB', '#FFD21F', '#FFFFFF', '#C4B5FD'];
  flowerColors.forEach((color, i) => {
    const a = 0.7 + i * 1.65;
    const flower = sphere(arena, 0.14, color, Math.cos(a) * 6.9, 0.1, Math.sin(a) * 6.9, 0.7);
    flower.scale.y = 0.55;
    flower.castShadow = false;
    add(flower);
  });

    // Spawn corners match joystick corners (camera looks from +Z, so
  // screen bottom = +Z): P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right.
const spawnCoords: [number, number, number][] = [
    [-2.0, 0.05, 2.0],
    [2.0, 0.05, 2.0],
    [-2.0, 0.05, -2.0],
    [2.0, 0.05, -2.0],
  ];
  const actors = arena.spawnActors(participants, spawnCoords, 0.9);

  // Cute 3D Little Chicks / Bunnies to rescue
  const pets: StrayPet[] = [];
  const bodyGeo = arena.trackGeometry(new THREE.SphereGeometry(0.32, 12, 10));
  const headGeo = arena.trackGeometry(new THREE.SphereGeometry(0.22, 10, 8));
  const whiteMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.3 }));
  const goldMat = arena.trackMaterial(
    new THREE.MeshStandardMaterial({ color: '#FACC15', emissive: '#D97706', emissiveIntensity: 0.35 }),
  );

  function respawnPet(pet: StrayPet, sector?: number): void {
    // Fair placement: never right next to a player (free pickup) or stacked
    // on another pet; sqrt radius keeps density even across the lawn.
    let bestX = 0;
    let bestZ = 0;
    let bestScore = -1;
    for (let attempt = 0; attempt < 24; attempt++) {
      const a =
        sector !== undefined
          ? (sector / 8) * Math.PI * 2 + (Math.random() - 0.5) * 0.55
          : Math.random() * Math.PI * 2;
      const r = 3.1 + Math.sqrt(Math.random()) * (ARENA_R - 4.1);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      let minActorD = 99;
      for (const actor of actors) {
        minActorD = Math.min(
          minActorD,
          Math.hypot(x - actor.group.position.x, z - actor.group.position.z),
        );
      }
      let minPetD = 99;
      for (const other of pets) {
        if (other === pet || other.carrierId) continue;
        minPetD = Math.min(minPetD, Math.hypot(x - other.x, z - other.z));
      }
      // 2v2: never respawn inside/next to a tent (free delivery for that team).
      const minTentD = teamMode
        ? Math.min(...tents.map((t) => Math.hypot(x - t.x, z - t.z)))
        : 99;
      const score =
        Math.min(minActorD, 2.6) +
        Math.min(minPetD, 1.6) +
        (teamMode ? Math.min(minTentD, 2.2) * 0.8 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestX = x;
        bestZ = z;
      }
      if (minActorD >= 2.4 && minPetD >= 1.5 && minTentD >= 2.2) break;
    }
    pet.x = bestX;
    pet.z = bestZ;
    const heading = Math.random() * Math.PI * 2;
    const speed = pet.golden ? 0.85 : 0.62;
    pet.vx = Math.cos(heading) * speed;
    pet.vz = Math.sin(heading) * speed;
    pet.carrierId = null;
    pet.pickupCooldown = 0;
    pet.popTimer = 0.3;
    pet.mesh.position.set(pet.x, 0.3, pet.z);
    pet.mesh.scale.setScalar(0.4);
  }

  const pinkMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#F9A8D4', roughness: 0.4 }));
  const darkMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#1F2937', roughness: 0.4 }));
  const beakMat = arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#F97316', roughness: 0.4 }));
  for (let i = 0; i < 8; i++) {
    const golden = i < 2;
    const g = new THREE.Group();
    const b = new THREE.Mesh(bodyGeo, golden ? goldMat : whiteMat);
    b.castShadow = true;
    b.scale.set(1, 0.92, 1.08);
    const h = new THREE.Mesh(headGeo, golden ? goldMat : whiteMat);
    h.position.set(0, 0.34, 0.16);
    h.castShadow = true;
    g.add(b, h);
    // ears, eyes and beak: direction and identity read from any angle
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(headGeo, golden ? goldMat : pinkMat);
      ear.scale.set(0.38, 1.15, 0.38);
      ear.position.set(side * 0.13, 0.62, 0.1);
      ear.rotation.z = side * -0.18;
      const eye = new THREE.Mesh(headGeo, darkMat);
      eye.scale.setScalar(0.22);
      eye.position.set(side * 0.1, 0.4, 0.35);
      g.add(ear, eye);
    }
    const beak = new THREE.Mesh(headGeo, beakMat);
    beak.scale.set(0.5, 0.32, 0.55);
    beak.position.set(0, 0.3, 0.38);
    const tail = new THREE.Mesh(headGeo, golden ? goldMat : pinkMat);
    tail.scale.set(0.55, 0.55, 0.8);
    tail.position.set(0, 0.12, -0.34);
    g.add(beak, tail);
    arena.scene.add(g);
    const pet: StrayPet = {
      id: i, x: 0, z: 0, vx: 0, vz: 0, carrierId: null, golden,
      wanderTimer: Math.random() * 2, pickupCooldown: 0, popTimer: 0, mesh: g,
    };
    pets.push(pet);
    // Initial pets are spread one per sector (golden pair opposite each
    // other) so no spawn corner starts with a cluster advantage.
    respawnPet(pet, golden ? i * 4 : i);
  }

  const scores: Record<string, number> = {};
  let teamRescued = 0;
  const rescuedByTeam: [number, number] = [0, 0];
  const participantById = new Map(participants.map((p) => [p.playerId, p]));
  const teamOf = (pid: string): 0 | 1 =>
    teamMode ? (participantById.get(pid)?.teamIndex ?? 0) : 0;
  const tentFor = (pid: string) => tents[teamOf(pid)];
  // Carriers currently inside the wrong team's tent (prompt once per entry).
  const wrongTentInside = new Set<string>();
  function objectiveLabel(): string {
    return teamMode
      ? `紅隊 ${rescuedByTeam[0]} 隻 · 藍隊 ${rescuedByTeam[1]} 隻`
      : `協力救援 ${teamRescued} 隻`;
  }
  const defaultStatus = teamMode
    ? '抱起小動物送回自己隊帳篷（金色 +4）'
    : '抱起小動物送回中央帳篷（金色 +4）';
  let statusMsg: string | null = null;
  let statusTimer = 0;
  function setStatus(msg: string, secs = 1.25): void {
    statusMsg = msg;
    statusTimer = secs;
  }
  // Which pet each AI is heading for, so teammates split up instead of
  // all chasing the same animal.
  const aiTargets = new Map<string, number>();
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    }
  });


  // --- Action-button feedback: ring pulse / squash on success, grey-red
  // ring shake on a failed press (human only), proximity & cooldown ring ---
  interface ActionFx { pulse: number; squash: number; deny: number; denySoundCd: number; baseColor: THREE.Color }
  const actionFx = new Map<string, ActionFx>();
  actors.forEach((a) => actionFx.set(a.participant.playerId, {
    pulse: 0, squash: 0, deny: 0, denySoundCd: 0,
    baseColor: new THREE.Color(a.participant.colorHex),
  }));
  const FX_GREY = new THREE.Color('#94A3B8');
  const FX_WHITE = new THREE.Color('#FFFFFF');
  const FX_RED = new THREE.Color('#EF4444');
  type ActorT = (typeof actors)[number];
  function fxSuccess(actor: ActorT, color: string, count = 12, height = 0.9): void {
    const fx = actionFx.get(actor.participant.playerId);
    if (fx) { fx.pulse = 0.38; fx.squash = 0.34; fx.deny = 0; }
    arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, height, 0)), color, count);
    arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.18, 0)), '#FFFFFF', 5);
  }
  function fxShake(actor: ActorT): void {
    const fx = actionFx.get(actor.participant.playerId);
    if (fx) fx.deny = 0.42;
  }
  function fxDeny(actor: ActorT): void {
    // Callers gate this to human players: AI never gets deny prompts/sounds.
    const fx = actionFx.get(actor.participant.playerId);
    if (!fx) return;
    fx.deny = 0.42;
    if (fx.denySoundCd <= 0) { fx.denySoundCd = 0.28; audioManager.play('back'); }
    arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.35, 0)), '#94A3B8', 5);
  }
  function fxUpdate(
    actor: ActorT, dt: number, elapsed: number,
    opts: { baseScale?: number; readyFrac?: number; near?: boolean } = {},
  ): void {
    const fx = actionFx.get(actor.participant.playerId);
    if (!fx) return;
    fx.pulse = Math.max(0, fx.pulse - dt);
    fx.squash = Math.max(0, fx.squash - dt);
    fx.deny = Math.max(0, fx.deny - dt);
    fx.denySoundCd = Math.max(0, fx.denySoundCd - dt);
    const base = opts.baseScale ?? 1;
    const ringMat = actor.ringMesh.material as THREE.MeshBasicMaterial;
    let scale = base;
    let opacity = 0.92;
    ringMat.color.copy(fx.baseColor);
    if (opts.readyFrac !== undefined && opts.readyFrac < 1) {
      const f = THREE.MathUtils.clamp(opts.readyFrac, 0, 1);
      scale = base * (0.55 + 0.45 * f);
      opacity = 0.3 + 0.62 * f;
      ringMat.color.copy(FX_GREY).lerp(fx.baseColor, f);
    } else if (opts.near) {
      const p = 0.5 + 0.5 * Math.sin(elapsed * 7);
      scale = base * (1.22 + p * 0.14);
      opacity = 1;
      ringMat.color.copy(fx.baseColor).lerp(FX_WHITE, 0.35 + p * 0.3);
    }
    if (fx.pulse > 0) {
      const k = fx.pulse / 0.38;
      scale = base * (1 + k * 0.95);
      opacity = 1;
      ringMat.color.copy(fx.baseColor).lerp(FX_WHITE, k * 0.55);
    }
    actor.ringMesh.position.x = 0;
    if (fx.deny > 0) {
      const k = fx.deny / 0.42;
      scale = base * (0.92 + Math.sin(elapsed * 55) * 0.08 * k);
      opacity = 0.45 + 0.5 * Math.abs(Math.sin(elapsed * 28));
      ringMat.color.copy(Math.sin(elapsed * 28) > 0 ? FX_RED : FX_GREY);
      actor.ringMesh.position.x = Math.sin(elapsed * 70) * 0.09 * k;
    }
    actor.ringMesh.scale.setScalar(scale);
    ringMat.opacity = opacity;
    const root = actor.model.joints.root;
    if (fx.squash > 0) {
      const s = Math.sin((1 - fx.squash / 0.34) * Math.PI);
      root.scale.set(1 - 0.13 * s, 1 + 0.24 * s, 1 - 0.13 * s);
    } else {
      root.scale.set(1, 1, 1);
    }
    root.position.x = fx.deny > 0 ? Math.sin(elapsed * 70) * 0.05 * (fx.deny / 0.42) : 0;
  }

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
    callbacks.onHudUpdate({
      timeRemainingSec: 0,
      scores: { ...scores },
      // Team mode: no combined teamScore (objective shows red vs blue;
      // per-team score totals are the outer HUD's job).
      teamScore: teamMode ? undefined : Object.values(scores).reduce((a, b) => a + b, 0),
      objectiveLabel: objectiveLabel(),
      statusTag: teamMode
        ? `時間到！紅隊 ${rescuedByTeam[0]} 隻 · 藍隊 ${rescuedByTeam[1]} 隻`
        : `時間到！共救援 ${teamRescued} 隻`,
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
    if (!running) return;
    timeLeft = Math.max(0, timeLeft - dt);
    if (statusTimer > 0) {
      statusTimer -= dt;
      if (statusTimer <= 0) statusMsg = null;
    }

    // Uncarried pets wander with steering: turn away from the tent and the
    // rim smoothly instead of bouncing through them, and face their heading.
    for (const pet of pets) {
      if (pet.pickupCooldown > 0) pet.pickupCooldown -= dt;
      if (pet.popTimer > 0) {
        pet.popTimer = Math.max(0, pet.popTimer - dt);
        const pop = 1 - pet.popTimer / 0.3;
        pet.mesh.scale.setScalar(Math.max(0.4, 0.4 + 0.6 * pop));
      } else if (!pet.carrierId && running) {
        // Highlight a pet a human can grab right now (within reach).
        const nearHuman = pet.pickupCooldown <= 0 && actors.some(
          (a) => a.participant.controlType === 'human' &&
            Math.hypot(pet.x - a.group.position.x, pet.z - a.group.position.z) < 1.35,
        );
        pet.mesh.scale.setScalar(nearHuman ? 1.2 + Math.sin(elapsed * 8 + pet.id) * 0.08 : 1);
      }
      if (pet.carrierId) continue;
      pet.wanderTimer -= dt;
      if (pet.wanderTimer <= 0) {
        pet.wanderTimer = 1.4 + Math.random() * 1.8;
        const turn = (Math.random() - 0.5) * 1.7;
        const cos = Math.cos(turn);
        const sin = Math.sin(turn);
        const nvx = pet.vx * cos - pet.vz * sin;
        pet.vz = pet.vx * sin + pet.vz * cos;
        pet.vx = nvx;
      }
      const rad = Math.hypot(pet.x, pet.z) || 0.001;
      if (rad > ARENA_R - 1.15) {
        pet.vx += (-pet.x / rad) * 2.4 * dt;
        pet.vz += (-pet.z / rad) * 2.4 * dt;
      } else if (teamMode) {
        // Steer clear of both tents so pets don't camp in a delivery zone.
        for (const t of tents) {
          const tdx = pet.x - t.x;
          const tdz = pet.z - t.z;
          const td = Math.hypot(tdx, tdz);
          if (td < 2.3 && td > 0.001) {
            pet.vx += (tdx / td) * 2.4 * dt;
            pet.vz += (tdz / td) * 2.4 * dt;
          }
        }
      } else if (rad < 2.45) {
        pet.vx += (pet.x / rad) * 2.4 * dt;
        pet.vz += (pet.z / rad) * 2.4 * dt;
      }
      const spd = pet.golden ? 0.85 : 0.62;
      const vLen = Math.hypot(pet.vx, pet.vz) || 1;
      pet.vx = (pet.vx / vLen) * spd;
      pet.vz = (pet.vz / vLen) * spd;
      pet.x += pet.vx * dt;
      pet.z += pet.vz * dt;
      const clampedRad = Math.hypot(pet.x, pet.z);
      if (clampedRad > ARENA_R - 0.65) {
        pet.x *= (ARENA_R - 0.65) / clampedRad;
        pet.z *= (ARENA_R - 0.65) / clampedRad;
      }
      pet.mesh.position.set(pet.x, 0.3 + Math.abs(Math.sin(elapsed * 5 + pet.id)) * 0.1, pet.z);
      pet.mesh.rotation.y = Math.atan2(pet.vx, pet.vz);
    }

    // Pass 1: read inputs / AI goals and move everyone. Pickups and
    // deliveries are resolved afterwards so simultaneous touches go to the
    // nearest player, not to whoever is first in the participant list.
    interface Intent { wantGrab: boolean; wantDrop: boolean }
    const intents = new Map<string, Intent>();

    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const carrying = pets.find((pt) => pt.carrierId === pid) ?? null;
      let mx = 0;
      let mz = 0;
      let wantGrab = false;
      let wantDrop = false;

      if (actor.participant.controlType === 'human') {
        const inp = humanInputs.get(pid);
        if (inp) {
          mx = inp.moveX;
          mz = inp.moveY;
          const prev = lastActionCounts.get(pid) ?? 0;
          if (inp.actionTriggerCount > prev) {
            lastActionCounts.set(pid, inp.actionTriggerCount);
            if (carrying) wantDrop = true;
            else wantGrab = true;
          }
        }
      } else {
        const diff = actor.participant.aiDifficulty;
        const spdMul = diff === 'hard' ? 1.0 : diff === 'normal' ? 0.86 : 0.7;
        if (carrying) {
          aiTargets.delete(pid);
          const home = tentFor(pid); // own team's tent in 2v2, centre otherwise
          const dx = home.x - actor.group.position.x;
          const dz = home.z - actor.group.position.z;
          const d = Math.hypot(dx, dz) || 1;
          mx = (dx / d) * spdMul;
          mz = (dz / d) * spdMul;
        } else {
          // Value-aware targeting that avoids pets a teammate AI claimed.
          // In 2v2 only the actual teammate's claim counts — racing an
          // opponent for the same animal is normal play.
          const claimed = new Set(
            [...aiTargets.entries()]
              .filter(([id]) => {
                if (id === pid) return false;
                if (!teamMode) return true;
                const other = participantById.get(id);
                return !!other && isTeammate(actor.participant, other);
              })
              .map(([, petId]) => petId),
          );
          let bestPet: StrayPet | null = null;
          let bestVal = -999;
          for (const pt of pets) {
            if (pt.carrierId || pt.pickupCooldown > 0) continue;
            const d = Math.hypot(pt.x - actor.group.position.x, pt.z - actor.group.position.z);
            const v = (pt.golden ? 4 : 2) - d * 0.42 - (claimed.has(pt.id) ? 2.2 : 0);
            if (v > bestVal) {
              bestVal = v;
              bestPet = pt;
            }
          }
          if (bestPet) {
            aiTargets.set(pid, bestPet.id);
            // Lead the moving pet slightly instead of chasing its tail.
            const tx = bestPet.x + bestPet.vx * 0.35;
            const tz = bestPet.z + bestPet.vz * 0.35;
            const dx = tx - actor.group.position.x;
            const dz = tz - actor.group.position.z;
            const d = Math.hypot(dx, dz) || 1;
            mx = (dx / d) * spdMul;
            mz = (dz / d) * spdMul;
            if (Math.hypot(bestPet.x - actor.group.position.x, bestPet.z - actor.group.position.z) < 1.05) {
              wantGrab = true;
            }
          }
        }
      }
      intents.set(pid, { wantGrab, wantDrop });

      const spd = carrying ? 4.6 : 5.55;
      const rawLen = Math.hypot(mx, mz);
      const len = rawLen <= 0.12 ? 0 : Math.min(1, (rawLen - 0.12) / 0.88);
      let targetVx = 0;
      let targetVz = 0;
      if (len > 0) {
        targetVx = (mx / rawLen) * spd * len;
        targetVz = (mz / rawLen) * spd * len;
        actor.headingYaw = Math.atan2(targetVx, targetVz);
      }
      const blend = 1 - Math.exp(-11 * dt);
      actor.vx += (targetVx - actor.vx) * blend;
      actor.vz += (targetVz - actor.vz) * blend;
      actor.group.position.x += actor.vx * dt;
      actor.group.position.z += actor.vz * dt;
      const rad = Math.hypot(actor.group.position.x, actor.group.position.z);
      if (rad > ARENA_R - 0.55) {
        actor.group.position.x *= (ARENA_R - 0.55) / rad;
        actor.group.position.z *= (ARENA_R - 0.55) / rad;
      }
      const speedNow = Math.hypot(actor.vx, actor.vz);
      arena.setActorAnimation(actor, speedNow > 0.55 ? 'run' : 'idle');
    }

    // Pass 2: drops, then nearest-wins pickups, then deliveries.
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const carrying = pets.find((pt) => pt.carrierId === pid) ?? null;
      if (carrying && intents.get(pid)?.wantDrop) {
        wrongTentInside.delete(pid);
        carrying.carrierId = null;
        carrying.pickupCooldown = 0.7;
        carrying.x = actor.group.position.x + Math.sin(actor.headingYaw) * 0.85;
        carrying.z = actor.group.position.z + Math.cos(actor.headingYaw) * 0.85;
        const dropRad = Math.hypot(carrying.x, carrying.z);
        if (dropRad > ARENA_R - 0.65) {
          carrying.x *= (ARENA_R - 0.65) / dropRad;
          carrying.z *= (ARENA_R - 0.65) / dropRad;
        }
        carrying.mesh.position.set(carrying.x, 0.3, carrying.z);
        carrying.mesh.scale.setScalar(1);
        fxSuccess(actor, '#F9A8D4', 10, 0.7);
        arena.spawnBurst(new THREE.Vector3(carrying.x, 0.6, carrying.z), '#F9A8D4', 8);
        audioManager.play(actor.participant.controlType === 'human' ? 'switch' : 'tap');
        setStatus(`${actor.participant.name} 放下小動物`);
      }
    }
    for (const pet of pets) {
      if (pet.carrierId || pet.pickupCooldown > 0) continue;
      let winner: (typeof actors)[number] | null = null;
      let winnerD = 99;
      for (const actor of actors) {
        const pid = actor.participant.playerId;
        if (pets.some((pt) => pt.carrierId === pid)) continue;
        // Grabbing requires the action button (抱起/放下): walking into a
        // pet no longer auto-picks it up, so the button is the interaction.
        if (!intents.get(pid)?.wantGrab) continue;
        const reach = 1.35;
        const d = Math.hypot(pet.x - actor.group.position.x, pet.z - actor.group.position.z);
        if (d < reach && d < winnerD) {
          winnerD = d;
          winner = actor;
        }
      }
      if (winner) {
        pet.carrierId = winner.participant.playerId;
        pet.popTimer = 0.3;
        audioManager.play(winner.participant.controlType === 'human' ? 'item' : 'tap');
        fxSuccess(winner, pet.golden ? '#FFD21F' : '#F9A8D4', 15, 1.05);
        arena.emitEffect('sparkle', winner.group.position.clone().add(new THREE.Vector3(0, 1.1, 0)), pet.golden ? '#FFD21F' : '#F9A8D4');
        setStatus(
          teamMode
            ? `${winner.participant.name} 抱起${pet.golden ? '金色小動物' : '小動物'}，送回${teamName(teamOf(winner.participant.playerId))}帳篷！`
            : `${winner.participant.name} 抱起${pet.golden ? '金色小動物' : '小動物'}，送回帳篷！`,
        );
      }
    }
    // Failed grab (human only): ring shake + reason, never silence.
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      if (actor.participant.controlType !== 'human') continue;
      if (!intents.get(pid)?.wantGrab) continue;
      if (pets.some((pt) => pt.carrierId === pid)) continue;
      let nearestD = 99;
      let nearestCooling = false;
      for (const pet of pets) {
        if (pet.carrierId) continue;
        const d = Math.hypot(pet.x - actor.group.position.x, pet.z - actor.group.position.z);
        if (d < nearestD) { nearestD = d; nearestCooling = pet.pickupCooldown > 0; }
      }
      fxDeny(actor);
      setStatus(
        nearestD < 1.35 && nearestCooling
          ? '剛放下小動物，等一下再抱'
          : nearestD < 2.4
            ? '再靠近一點再按抱起'
            : '附近沒有小動物，靠近再按抱起',
        0.9,
      );
    }
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const carrying = pets.find((pt) => pt.carrierId === pid) ?? null;
      if (!carrying) continue;
      // Carried in front of the chest, facing the carrier's heading.
      const fx = Math.sin(actor.headingYaw);
      const fz = Math.cos(actor.headingYaw);
      carrying.x = actor.group.position.x + fx * 0.58;
      carrying.z = actor.group.position.z + fz * 0.58;
      carrying.mesh.position.set(
        carrying.x,
        1.02 + Math.abs(Math.sin(elapsed * 8 + carrying.id)) * 0.05,
        carrying.z,
      );
      carrying.mesh.rotation.y = actor.headingYaw;
      const home = tentFor(pid);
      const inOwnTent =
        Math.hypot(actor.group.position.x - home.x, actor.group.position.z - home.z) < DELIVERY_R;
      if (teamMode && !inOwnTent) {
        // Wrong tent: no points for anyone (and the pet stays carried) —
        // just a one-time prompt per entry so it never reads as a score.
        const enemy = tents[teamOf(pid) === 0 ? 1 : 0];
        const inEnemyTent =
          Math.hypot(actor.group.position.x - enemy.x, actor.group.position.z - enemy.z) < DELIVERY_R;
        if (inEnemyTent && !wrongTentInside.has(pid)) {
          wrongTentInside.add(pid);
          if (actor.participant.controlType === 'human') {
            fxDeny(actor);
            setStatus(
              `這是${teamName(teamOf(pid) === 0 ? 1 : 0)}帳篷，送回${teamName(teamOf(pid))}帳篷才得分！`,
              1.2,
            );
          }
        } else if (!inEnemyTent) {
          wrongTentInside.delete(pid);
        }
      }
      if (inOwnTent) {
        wrongTentInside.delete(pid);
        const pts = carrying.golden ? 4 : 2;
        scores[pid] = (scores[pid] ?? 0) + pts;
        teamRescued += 1;
        rescuedByTeam[teamOf(pid)] += 1;
        audioManager.play('celebrate');
        fxSuccess(actor, carrying.golden ? '#FFD21F' : '#4ADE80', 15, 1.0);
        arena.spawnBurst(
          new THREE.Vector3(home.x, 1.0, home.z),
          carrying.golden ? '#FFD21F' : '#4ADE80',
          carrying.golden ? 18 : 12,
        );
        arena.emitEffect('mg-score', new THREE.Vector3(home.x, 1.2, home.z), carrying.golden ? '#FFD21F' : '#4ADE80');
        setStatus(
          teamMode
            ? `${actor.participant.name} 救援成功 +${pts}（${teamName(teamOf(pid))}共 ${rescuedByTeam[teamOf(pid)]} 隻）`
            : `${actor.participant.name} 救援成功 +${pts}（共 ${teamRescued} 隻）`,
          1.5,
        );
        respawnPet(carrying);
      }
    }

    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const isHuman = actor.participant.controlType === 'human';
      const carrying = pets.some((pt) => pt.carrierId === pid);
      const home = tentFor(pid);
      const near = isHuman && (carrying
        ? Math.hypot(actor.group.position.x - home.x, actor.group.position.z - home.z) < 2.7
        : pets.some((pt) => !pt.carrierId && pt.pickupCooldown <= 0 &&
            Math.hypot(pt.x - actor.group.position.x, pt.z - actor.group.position.z) < 1.35));
      fxUpdate(actor, dt, elapsed, { near });
    }

    lastHudEmit += dt;
    if (lastHudEmit >= 0.12) {
      lastHudEmit = 0;
      const teamTotal = Object.values(scores).reduce((a, b) => a + b, 0);
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        teamScore: teamMode ? undefined : teamTotal,
        objectiveLabel: objectiveLabel(),
        statusTag: statusMsg ?? defaultStatus,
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
        teamScore: teamMode ? undefined : 0,
        objectiveLabel: objectiveLabel(),
        statusTag: defaultStatus,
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
