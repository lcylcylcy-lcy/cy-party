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
import { SOLO_COLOR, TEAM_COLORS } from '../core/teamMode';
import { ActionFeedback, jumpReadiness, timeToLand } from '../scenes/ActionFeedback';
import { MinigameArenaBase, type MinigameActor } from '../scenes/MinigameArenaBase';
import {
  box,
  cloudRing,
  cone,
  cyl,
  flag,
  hills,
  lamp,
  ringTrim,
  sphere,
  star,
  tree,
} from '../scenes/DecorKit';
import {
  KING_SCALE,
  applyKingRegalia,
  cornerSpawn,
  dirTo,
  kingIntroTag,
  kingScoreLabel,
  resolveKing,
} from './KingShared';

/**
 * 巨人踩踏 (dedicated 1v3): the giant crowned 王者 leaps and lands with a
 * ground shockwave that stuns grounded challengers; challengers jump the
 * ring, collect stars, charge the glowing pressure pad to drop an anvil
 * on the 王者, and can even bounce off his crown for points.
 *
 * Balance (40s, settlement = 王者 personal ×2 vs challenger sum),
 * tuned by headless simulation (2026-12-18): the first tuning let
 * challengers outscore the 王者 ~108:60 (stars spawned too fast), so
 * star/pad income was slowed and the 王者 got a shorter recovery,
 * bigger/faster shockwave and less-perfect AI dodging. All-AI normal
 * now averages 王者 ~84 vs challengers ~79 over 30 matches; an
 * imperfect human 王者 (reaction delay, early jumps) lands ~74–98
 * team vs ~70–84, so either side can win.
 * 王者 advantages: 1.35× body, higher jump, huge shockwave radius,
 * slightly faster feet, crown/cape; challengers get the pads + stars.
 */

const MATCH_DURATION = 40;
const PLAZA_RADIUS = 6.4;
const BASE_SCALE = 0.92;

const KING_SPEED = 6.35;
const CHALLENGER_SPEED = 5.8;
const KING_JUMP_VY = 9.4;
const KING_GRAVITY = 21.5;
const KING_RECOVERY = 0.62; // grounded pause before the next stomp jump
const CHALLENGER_JUMP_VY = 8.4;
const CHALLENGER_GRAVITY = 19;

const SQUASH_RADIUS = 1.55;
const SQUASH_POINTS = 4;
const WAVE_MAX_RADIUS = 4.2;
const WAVE_SPEED = 8.4;
const WAVE_POINTS = 3;
const WAVE_STUN = 1.15;
const WAVE_SAFE_HEIGHT = 0.5; // feet above this = jumped the ring

const STAR_POINTS = 2;
const GOLDEN_STAR_POINTS = 4;
const STAR_SPAWN_INTERVAL = 2.0;
const STAR_MAX_ACTIVE = 5;
const GOLDEN_STAR_INTERVAL = 16;
const GOLDEN_STAR_LIFE = 8;

const PAD_CHARGE_TIME = 1.9;
const PAD_RADIUS = 1.05;
const PAD_NEXT_DELAY = 2.2;
const ANVIL_FALL_TIME = 0.55;
const ANVIL_RADIUS = 1.75;
const ANVIL_HIT_POINTS = 6;
const ANVIL_MISS_POINTS = 2;
const ANVIL_STUN = 1.6;

const CROWN_BOUNCE_POINTS = 3;
const CROWN_BOUNCE_STUN = 0.7;

const PAD_POSITIONS: [number, number][] = [
  [-4.5, -2.4],
  [4.5, -2.4],
  [0, 5.0],
];

interface StarPickup {
  id: number;
  golden: boolean;
  group: THREE.Group;
  x: number;
  z: number;
  active: boolean;
  lifeTimer: number;
  popTimer: number;
}

interface Shockwave {
  id: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  x: number;
  z: number;
  radius: number;
  prevRadius: number;
  active: boolean;
  hitIds: Set<string>;
}

interface Pad {
  index: number;
  x: number;
  z: number;
  group: THREE.Group;
  plateMat: THREE.MeshStandardMaterial;
  ringMesh: THREE.Mesh;
  pillar: THREE.Mesh;
  pillarMat: THREE.MeshBasicMaterial;
  barGroup: THREE.Group;
  barFill: THREE.Mesh;
}

export function createKingStompScene(options: {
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
    skyBottom: '#FFD9A0',
    fogColor: '#D8B4FE',
    fov: 46,
  });

  const kingParticipant = resolveKing(participants);
  const isKing = (actor: MinigameActor) =>
    actor.participant.playerId === kingParticipant.playerId;
  const humanParticipants = participants.filter((p) => p.controlType === 'human');
  const defaultTag = kingIntroTag(
    participants,
    kingParticipant,
    '👑 你是巨人王者！跳躍落地放震波震暈挑戰者，別讓他們踩機關！',
    '👑 巨人王者來了！跳過震波、撿星星、踩亮起的機關掉鐵砧砸王者！',
    '1v3 巨人踩踏！王者震波 vs 挑戰者機關反擊！',
  );

  // ---------- Royal plaza ----------
  const surround = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(30, 30, 0.4, 40)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#2563EB', roughness: 0.3 })),
  );
  surround.position.y = -1.3;
  arena.scene.add(surround);
  arena.scene.add(cyl(arena, PLAZA_RADIUS + 0.85, PLAZA_RADIUS + 0.45, 0.85, '#6D28D9', 0, -0.48, 0, 40, 0.7));
  const plaza = cyl(arena, PLAZA_RADIUS + 0.35, PLAZA_RADIUS + 0.35, 0.18, '#EDE9FE', 0, -0.05, 0, 40, 0.75);
  plaza.castShadow = false;
  arena.scene.add(plaza);
  // Concentric plaza rings + centre emblem.
  arena.scene.add(ringTrim(arena, PLAZA_RADIUS - 0.25, '#F59E0B', 0.06, 0.09));
  arena.scene.add(ringTrim(arena, 4.7, '#C4B5FD', 0.05, 0.06));
  arena.scene.add(ringTrim(arena, 3.1, '#F59E0B', 0.05, 0.06));
  arena.scene.add(ringTrim(arena, 1.55, '#7C3AED', 0.05, 0.07));
  const emblem = star(arena, 0, 0.07, 0, 1.15, '#FFD21F');
  emblem.rotation.x = -Math.PI / 2;
  arena.scene.add(emblem);
  // Radial paving spokes.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spoke = box(arena, 0.32, 0.04, PLAZA_RADIUS - 1.2, '#DDD6FE', Math.sin(a) * 3.6, 0.04, Math.cos(a) * 3.6, 0.8);
    spoke.rotation.y = a;
    spoke.castShadow = false;
    arena.scene.add(spoke);
  }

  // Rope posts around the back/side rim; front stays open for the camera.
  const postPts: [number, number][] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const px = Math.cos(a) * (PLAZA_RADIUS + 0.55);
    const pz = Math.sin(a) * (PLAZA_RADIUS + 0.55);
    postPts.push([px, pz]);
    arena.scene.add(cyl(arena, 0.08, 0.1, 1.15, '#3A4356', px, 0.45, pz, 8, 0.5));
    arena.scene.add(sphere(arena, 0.14, '#FFD21F', px, 1.1, pz, 0.35));
  }
  for (let i = 0; i < 12; i++) {
    const [x1, z1] = postPts[i];
    const [x2, z2] = postPts[(i + 1) % 12];
    if ((z1 + z2) / 2 > 3.6) continue;
    const len = Math.hypot(x2 - x1, z2 - z1);
    const rope = box(arena, len, 0.07, 0.07, i % 2 ? '#F59E0B' : '#7C3AED', (x1 + x2) / 2, 0.92, (z1 + z2) / 2, 0.6);
    rope.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
    arena.scene.add(rope);
  }

  // Castle towers backdrop + banners + lamps + trees.
  const castle = new THREE.Group();
  castle.add(box(arena, 17, 2.6, 1.0, '#A78BFA', 0, 1.3, 0, 0.85));
  for (const tx of [-7.4, -2.6, 2.6, 7.4]) {
    const towerH = Math.abs(tx) < 4 ? 5.6 : 4.4;
    castle.add(cyl(arena, 1.05, 1.25, towerH, '#C4B5FD', tx, towerH / 2, -0.3, 14, 0.85));
    castle.add(cone(arena, 1.45, 1.7, '#5B21B6', tx, towerH + 0.85, -0.3, 14));
    castle.add(sphere(arena, 0.16, '#FFD21F', tx, towerH + 1.8, -0.3, 0.35));
    castle.add(box(arena, 0.45, 0.7, 0.12, '#FFE9A8', tx, towerH - 1.0, 0.68, 0.3));
  }
  for (const bx of [-5, 0, 5]) {
    castle.add(box(arena, 1.0, 2.0, 0.12, bx === 0 ? SOLO_COLOR : TEAM_COLORS[1], bx, 1.9, 0.56, 0.8));
    castle.add(star(arena, bx, 2.0, 0.66, 0.5, '#FFFFFF'));
  }
  castle.position.set(0, 0, -PLAZA_RADIUS - 3.6);
  arena.scene.add(castle);
  arena.scene.add(lamp(arena, -PLAZA_RADIUS - 0.9, 2.6, '#FFE9A8'));
  arena.scene.add(lamp(arena, PLAZA_RADIUS + 0.9, 2.6, '#FFE9A8'));
  arena.scene.add(flag(arena, -PLAZA_RADIUS - 1.5, -2.2, TEAM_COLORS[1], 1.15));
  arena.scene.add(flag(arena, PLAZA_RADIUS + 1.5, -2.2, TEAM_COLORS[1], 1.15));
  arena.scene.add(tree(arena, -PLAZA_RADIUS - 2.1, 0.4, '#2FA85C', 1.0));
  arena.scene.add(tree(arena, PLAZA_RADIUS + 2.1, -0.6, '#3DBE6C', 0.95));
  arena.scene.add(hills(arena, 27, '#8B7BD8', 7));
  arena.scene.add(cloudRing(arena, 18, 7, 9.5));

  // Corner spawn pads.
  for (const p of participants) {
    const [px, , pz] = cornerSpawn(p.slotIndex, 3.6, 3.6);
    const padColor = p.playerId === kingParticipant.playerId ? SOLO_COLOR : TEAM_COLORS[1];
    const pad = cyl(arena, 0.85, 0.95, 0.07, padColor, px, 0.06, pz, 22, 0.55);
    pad.castShadow = false;
    arena.scene.add(pad);
    const ring = ringTrim(arena, 0.85, '#FFFFFF', 0.11, 0.05);
    ring.position.x = px;
    ring.position.z = pz;
    arena.scene.add(ring);
  }

  // ---------- Pressure pads + anvil ----------
  const pads: Pad[] = PAD_POSITIONS.map(([px, pz], index) => {
    const group = new THREE.Group();
    group.add(cyl(arena, 1.12, 1.28, 0.22, '#64748B', 0, 0.11, 0, 22, 0.7));
    const plateMat = arena.trackMaterial(
      new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.45, emissive: '#000000' }),
    );
    const plate = new THREE.Mesh(
      arena.trackGeometry(new THREE.CylinderGeometry(PAD_RADIUS, PAD_RADIUS, 0.14, 24)),
      plateMat,
    );
    plate.position.y = 0.28;
    plate.castShadow = true;
    plate.receiveShadow = true;
    group.add(plate);
    const ringMesh = ringTrim(arena, PAD_RADIUS + 0.14, '#FFD21F', 0.12, 0.06);
    group.add(ringMesh);
    group.add(star(arena, 0, 0.42, 0, 0.62, '#FFFFFF'));
    // Light pillar marking the active pad.
    const pillarMat = arena.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: '#FFD21F', transparent: true, opacity: 0, depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const pillar = new THREE.Mesh(
      arena.trackGeometry(new THREE.CylinderGeometry(0.85, 1.05, 4.6, 18, 1, true)),
      pillarMat,
    );
    pillar.position.y = 2.5;
    group.add(pillar);
    // Charge bar (billboarded in the loop).
    const barGroup = new THREE.Group();
    const barBg = new THREE.Mesh(
      arena.trackGeometry(new THREE.BoxGeometry(1.3, 0.22, 0.04)),
      arena.trackMaterial(new THREE.MeshBasicMaterial({ color: '#172554', transparent: true, opacity: 0.75 })),
    );
    barGroup.add(barBg);
    const barFill = new THREE.Mesh(
      arena.trackGeometry(new THREE.BoxGeometry(1.2, 0.15, 0.05)),
      arena.trackMaterial(new THREE.MeshBasicMaterial({ color: '#FFD21F' })),
    );
    barFill.position.z = 0.01;
    barFill.scale.x = 0.001;
    barGroup.add(barFill);
    barGroup.position.y = 1.65;
    barGroup.visible = false;
    group.add(barGroup);
    // Decorative cannon beside the pad, aimed at plaza centre.
    const cannon = new THREE.Group();
    cannon.add(box(arena, 0.7, 0.4, 0.9, '#8A5A33', 0, 0.2, 0, 0.8));
    const barrel = cyl(arena, 0.2, 0.26, 1.05, '#3A4356', 0, 0.55, 0.3, 12, 0.4);
    barrel.rotation.x = Math.PI / 2 - 0.5;
    cannon.add(barrel);
    for (const wx of [-0.42, 0.42]) {
      const wheel = cyl(arena, 0.3, 0.3, 0.12, '#232A36', wx, 0.3, -0.1, 14, 0.6);
      wheel.rotation.z = Math.PI / 2;
      cannon.add(wheel);
    }
    const toCenter = dirTo(px, pz, 0, 0);
    cannon.position.set(px + toCenter.z * 1.55, 0, pz - toCenter.x * 1.55);
    cannon.rotation.y = Math.atan2(toCenter.x, toCenter.z);
    arena.scene.add(cannon);

    group.position.set(px, 0.02, pz);
    arena.scene.add(group);
    return { index, x: px, z: pz, group, plateMat, ringMesh, pillar, pillarMat, barGroup, barFill };
  });

  // Anvil + its landing shadow telegraph.
  const anvil = new THREE.Group();
  anvil.add(box(arena, 1.15, 0.5, 0.7, '#3A4356', 0, 0.25, 0, 0.35));
  anvil.add(box(arena, 0.7, 0.35, 0.55, '#5B6472', 0, 0.65, 0, 0.35));
  const anvilTip = cone(arena, 0.34, 0.85, '#3A4356', 0.75, 0.3, 0, 10);
  anvilTip.rotation.z = -Math.PI / 2;
  anvil.add(anvilTip);
  anvil.add(box(arena, 1.3, 0.16, 0.85, '#232A36', 0, -0.05, 0, 0.4));
  anvil.visible = false;
  arena.scene.add(anvil);
  const anvilShadow = new THREE.Mesh(
    arena.trackGeometry(new THREE.CircleGeometry(ANVIL_RADIUS, 26)),
    arena.trackMaterial(new THREE.MeshBasicMaterial({ color: '#FF2E54', transparent: true, opacity: 0.4, depthWrite: false })),
  );
  anvilShadow.rotation.x = -Math.PI / 2;
  anvilShadow.position.y = 0.09;
  anvilShadow.visible = false;
  arena.scene.add(anvilShadow);

  // King landing telegraph (squash disc + faint shockwave reach).
  const landTelegraph = new THREE.Group();
  const squashDisc = new THREE.Mesh(
    arena.trackGeometry(new THREE.CircleGeometry(SQUASH_RADIUS, 26)),
    arena.trackMaterial(new THREE.MeshBasicMaterial({ color: '#FF2E54', transparent: true, opacity: 0.42, depthWrite: false })),
  );
  squashDisc.rotation.x = -Math.PI / 2;
  landTelegraph.add(squashDisc);
  const reachRing = ringTrim(arena, WAVE_MAX_RADIUS, '#F59E0B', 0.01, 0.05);
  landTelegraph.add(reachRing);
  landTelegraph.position.y = 0.1;
  landTelegraph.visible = false;
  arena.scene.add(landTelegraph);

  // Shockwave pool.
  const waves: Shockwave[] = [];
  for (let i = 0; i < 3; i++) {
    const geo = arena.trackGeometry(new THREE.RingGeometry(0.8, 1.0, 40));
    geo.rotateX(-Math.PI / 2);
    const waveMat = arena.trackMaterial(
      new THREE.MeshBasicMaterial({ color: '#F59E0B', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
    );
    const mesh = new THREE.Mesh(geo, waveMat);
    mesh.position.y = 0.14;
    mesh.visible = false;
    arena.scene.add(mesh);
    waves.push({
      id: i, mesh, mat: waveMat, x: 0, z: 0, radius: 0, prevRadius: 0,
      active: false, hitIds: new Set(),
    });
  }
  let waveSeq = 0;

  // ---------- Actors ----------
  const spawnCoords = participants.map((p) => cornerSpawn(p.slotIndex, 3.6, 3.6));
  const actors = arena.spawnActors(participants, spawnCoords, BASE_SCALE);
  const feedback = new ActionFeedback(actors);
  const kingActor = actors.find(isKing)!;
  const challengerActors = actors.filter((a) => !isKing(a));
  const crown = applyKingRegalia(arena, kingActor, BASE_SCALE);
  actors.forEach((actor, idx) => {
    const sp = spawnCoords[idx];
    actor.group.position.set(sp[0], sp[1], sp[2]);
    actor.headingYaw = Math.atan2(-sp[0], -sp[2]);
    actor.grounded = true;
    arena.setActorAnimation(actor, 'idle');
  });

  // ---------- Star pickups ----------
  const stars: StarPickup[] = [];
  for (let i = 0; i < STAR_MAX_ACTIVE + 1; i++) {
    const group = star(arena, 0, 0, 0, 0.85, '#FFD21F');
    group.visible = false;
    arena.scene.add(group);
    stars.push({ id: i, golden: false, group, x: 0, z: 0, active: false, lifeTimer: 0, popTimer: 0 });
  }
  const goldenStarGroup = star(arena, 0, 0, 0, 1.25, '#FFC21F');
  goldenStarGroup.visible = false;
  arena.scene.add(goldenStarGroup);
  const goldenStar: StarPickup = {
    id: 99, golden: true, group: goldenStarGroup, x: 0, z: 0,
    active: false, lifeTimer: 0, popTimer: 0,
  };
  stars.push(goldenStar);

  function placeStar(pickup: StarPickup): void {
    let bestX = 0;
    let bestZ = 0;
    let bestScore = -Infinity;
    for (let attempt = 0; attempt < 16; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * (PLAZA_RADIUS - 1.1);
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      let nearest = Math.hypot(cx - kingActor.group.position.x, cz - kingActor.group.position.z) - 1.4;
      for (const pad of pads) {
        nearest = Math.min(nearest, Math.hypot(cx - pad.x, cz - pad.z) - 0.7);
      }
      for (const other of stars) {
        if (other !== pickup && other.active) {
          nearest = Math.min(nearest, Math.hypot(cx - other.x, cz - other.z) * 0.8);
        }
      }
      if (nearest > bestScore) {
        bestScore = nearest;
        bestX = cx;
        bestZ = cz;
      }
      if (nearest > 1.6) break;
    }
    pickup.x = bestX;
    pickup.z = bestZ;
    pickup.active = true;
    pickup.popTimer = 0.25;
    pickup.group.visible = true;
    pickup.group.position.set(bestX, 0.85, bestZ);
    pickup.group.scale.setScalar(0.2);
  }

  // ---------- Match state ----------
  const scores: Record<string, number> = {};
  const stompHits: Record<string, number> = {};
  const starsCollected: Record<string, number> = {};
  const padsActivated: Record<string, number> = {};
  const jumpBuffers: Record<string, number> = {};
  const waveInvuln: Record<string, number> = {};
  const crownBounceCooldowns: Record<string, number> = {};
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();
  const aiStarTarget = new Map<string, number>();
  const aiRetargetTimers = new Map<string, number>();
  const aiReactionJitter = new Map<string, number>();
  // Per-stomp AI dodge plan: rolled when the king jumps. Previously every
  // AI challenger jumped at a fixed reaction time that always cleared the
  // ring (height ~1.5 at wave arrival vs 0.38 safe height), so a human
  // king could literally never score. Now dodge success is probabilistic
  // by difficulty; failures jump too late or not at all.
  const aiDodgePlans = new Map<string, { willDodge: boolean; jumpAt: number | null }>();

  let kingRecoveryTimer = 0;
  let kingStunImmuneTimer = 0;
  let starSpawnTimer = 0.4;
  let goldenSpawnTimer = 7;

  let activePadIndex = Math.floor(Math.random() * pads.length);
  let padCharge = 0;
  let padNextTimer = 0;
  const padContributions = new Map<string, number>();
  let anvilState: { x: number; z: number; timer: number; activatorId: string } | null = null;

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    stompHits[p.playerId] = 0;
    starsCollected[p.playerId] = 0;
    padsActivated[p.playerId] = 0;
    jumpBuffers[p.playerId] = 0;
    waveInvuln[p.playerId] = 0;
    crownBounceCooldowns[p.playerId] = 0;
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    }
  });

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;
  let statusTag: string | null = null;
  let statusTagTimer = 0;
  let shakeTime = 0;

  arena.camera.position.set(0, 12.4, 12.6);
  arena.camera.lookAt(0, 0.1, 0);

  function setStatus(tag: string, seconds: number): void {
    statusTag = tag;
    statusTagTimer = seconds;
  }

  function addScore(actor: MinigameActor, points: number): void {
    scores[actor.participant.playerId] += points;
  }

  function refreshPadVisuals(elapsed: number): void {
    for (const pad of pads) {
      const active = pad.index === activePadIndex && padNextTimer <= 0;
      if (active) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 6);
        pad.plateMat.color.set('#FFC21F');
        pad.plateMat.emissive.set('#F59E0B');
        pad.plateMat.emissiveIntensity = 0.45 + pulse * 0.4;
        pad.pillarMat.opacity = 0.14 + pulse * 0.1;
        pad.ringMesh.scale.setScalar(1 + pulse * 0.07);
      } else {
        pad.plateMat.color.set('#94A3B8');
        pad.plateMat.emissive.set('#000000');
        pad.plateMat.emissiveIntensity = 0;
        pad.pillarMat.opacity = 0;
        pad.ringMesh.scale.setScalar(1);
      }
      pad.barGroup.visible = active && padCharge > 0.02;
      if (pad.barGroup.visible) {
        const frac = Math.min(1, padCharge / PAD_CHARGE_TIME);
        pad.barFill.scale.x = Math.max(0.001, frac);
        pad.barFill.position.x = -0.6 + frac * 0.6;
        pad.barGroup.quaternion.copy(arena.camera.quaternion);
      }
    }
  }

  function activateNextPad(): void {
    let next = Math.floor(Math.random() * pads.length);
    if (pads.length > 1 && next === activePadIndex) next = (next + 1) % pads.length;
    activePadIndex = next;
    padCharge = 0;
    padContributions.clear();
    const pad = pads[activePadIndex];
    arena.spawnBurst(new THREE.Vector3(pad.x, 0.8, pad.z), '#FFD21F', 14);
    setStatus('⚙️ 新的機關亮起來了！挑戰者快去踩、王者快去守！', 1.7);
    if (humanParticipants.length > 0) audioManager.play('switch');
  }

  function kingLand(): void {
    const pos = kingActor.group.position;
    feedback.land(kingActor);
    kingRecoveryTimer = KING_RECOVERY;
    // Stunned mid-air (anvil / crown): a dull thud, no shockwave.
    if (kingActor.stunTimer > 0) {
      arena.spawnBurst(pos.clone().add(new THREE.Vector3(0, 0.2, 0)), '#C4B5FD', 8);
      audioManager.play('hit');
      return;
    }
    shakeTime = 0.22;
    arena.spawnBurst(pos.clone().add(new THREE.Vector3(0, 0.25, 0)), '#F59E0B', 18);
    arena.spawnBurst(pos.clone().add(new THREE.Vector3(0, 0.15, 0)), '#FFFFFF', 10);
    audioManager.play('hammer-slam');

    const wave = waves.find((w) => !w.active) ?? waves[0];
    wave.id = ++waveSeq;
    wave.x = pos.x;
    wave.z = pos.z;
    wave.radius = 0.55;
    wave.prevRadius = 0;
    wave.active = true;
    wave.hitIds.clear();
    wave.mesh.visible = true;
    wave.mesh.position.set(pos.x, 0.14, pos.z);
    // Fresh reaction jitter per challenger AI for this wave.
    for (const a of challengerActors) {
      aiReactionJitter.set(a.participant.playerId, (Math.random() - 0.5) * 0.09);
    }

    // Direct squash: grounded challengers under the giant take the big hit.
    for (const actor of challengerActors) {
      const d = Math.hypot(actor.group.position.x - pos.x, actor.group.position.z - pos.z);
      if (d > SQUASH_RADIUS || actor.yOffset >= WAVE_SAFE_HEIGHT) continue;
      if (waveInvuln[actor.participant.playerId] > 0) continue;
      wave.hitIds.add(actor.participant.playerId);
      hitChallengerByStomp(actor, SQUASH_POINTS, pos.x, pos.z, true);
    }
  }

  function hitChallengerByStomp(
    actor: MinigameActor,
    points: number,
    fromX: number,
    fromZ: number,
    direct: boolean,
  ): void {
    const pid = actor.participant.playerId;
    actor.stunTimer = Math.max(actor.stunTimer, WAVE_STUN);
    waveInvuln[pid] = WAVE_STUN + 0.4;
    const away = dirTo(fromX, fromZ, actor.group.position.x, actor.group.position.z);
    actor.vx = away.x * (direct ? 8.5 : 7);
    actor.vz = away.z * (direct ? 8.5 : 7);
    addScore(kingActor, points);
    stompHits[kingParticipant.playerId] += 1;
    arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.8, 0)), '#F59E0B', 13);
    arena.emitEffect('mg-score', actor.group.position.clone().add(new THREE.Vector3(0, 1.0, 0)), SOLO_COLOR);
    feedback.success(kingActor);
    audioManager.play(direct ? 'celebrate' : 'coin');
    if (actor.participant.controlType === 'human') audioManager.play('fall');
    setStatus(
      direct
        ? `🦶 王者直接踩中 ${actor.participant.name} +${points}！`
        : `🌊 震波震暈 ${actor.participant.name}，王者 +${points}！`,
      1.5,
    );
  }

  // ---------- AI ----------
  const aiSpeedFactor = (actor: MinigameActor) => {
    const diff = actor.participant.aiDifficulty;
    return diff === 'hard' ? 1.02 : diff === 'normal' ? 0.97 : 0.9;
  };

  function steerKingAi(dt: number): { mx: number; mz: number; wantJump: boolean } {
    const pos = kingActor.group.position;
    const diff = kingActor.participant.aiDifficulty;

    // Dodge a falling anvil first (run out of the shadow).
    if (anvilState && kingActor.grounded) {
      const d = Math.hypot(pos.x - anvilState.x, pos.z - anvilState.z);
      if (d < ANVIL_RADIUS + 0.5 && diff !== 'easy') {
        const away = dirTo(anvilState.x, anvilState.z, pos.x, pos.z);
        return { mx: away.x, mz: away.z, wantJump: false };
      }
    }

    // Target point: the pad if it is being charged, else the densest
    // challenger cluster (aim where a stomp can catch two).
    const pad = pads[activePadIndex];
    const padCharging = padNextTimer <= 0 && padCharge > 0.22;
    let targetX: number;
    let targetZ: number;
    if (padCharging) {
      targetX = pad.x;
      targetZ = pad.z;
    } else {
      let bestVal = -Infinity;
      let best = challengerActors[0];
      for (const a of challengerActors) {
        if (a.stunTimer > 0.5) continue;
        let cluster = 0;
        for (const other of challengerActors) {
          const d = a.group.position.distanceTo(other.group.position);
          if (d < 3.2) cluster += 1 - d / 3.2;
        }
        const dKing = pos.distanceTo(a.group.position);
        const val = cluster * 2.2 - dKing * 0.55 + Math.random() * (diff === 'easy' ? 1.6 : 0.5);
        if (val > bestVal) {
          bestVal = val;
          best = a;
        }
      }
      // Aim at the cluster centroid around the chosen challenger.
      let cx = 0;
      let cz = 0;
      let n = 0;
      for (const a of challengerActors) {
        if (a.group.position.distanceTo(best.group.position) < 3.2 && a.stunTimer <= 0.5) {
          cx += a.group.position.x;
          cz += a.group.position.z;
          n += 1;
        }
      }
      targetX = n > 0 ? cx / n : best.group.position.x;
      targetZ = n > 0 ? cz / n : best.group.position.z;
      // Lead the target a little on higher difficulties.
      const lead = diff === 'hard' ? 0.22 : diff === 'normal' ? 0.12 : 0;
      targetX += best.vx * lead;
      targetZ += best.vz * lead;
    }

    const dir = dirTo(pos.x, pos.z, targetX, targetZ);
    const speedScale = aiSpeedFactor(kingActor);
    let wantJump = false;
    if (kingActor.grounded && kingRecoveryTimer <= 0 && kingActor.stunTimer <= 0) {
      const nearCount = challengerActors.filter(
        (a) =>
          a.stunTimer <= 0.4 &&
          Math.hypot(a.group.position.x - pos.x, a.group.position.z - pos.z) < WAVE_MAX_RADIUS - 0.4,
      ).length;
      const jumpRate = diff === 'hard' ? 3.4 : diff === 'normal' ? 2.4 : 1.5;
      if (
        (dir.d < 2.35 && nearCount >= 1) ||
        (padCharging && dir.d < 3.0) ||
        nearCount >= 2
      ) {
        if (Math.random() < jumpRate * dt) wantJump = true;
      }
    }
    // In the air, keep steering onto the cluster.
    const airScale = kingActor.grounded ? 1 : 0.85;
    return {
      mx: dir.x * speedScale * airScale,
      mz: dir.z * speedScale * airScale,
      wantJump,
    };
  }

  function steerChallengerAi(
    actor: MinigameActor,
    dt: number,
  ): { mx: number; mz: number; wantJump: boolean } {
    const pid = actor.participant.playerId;
    const pos = actor.group.position;
    const diff = actor.participant.aiDifficulty;
    const kingPos = kingActor.group.position;
    const kingDist = pos.distanceTo(kingPos);
    const kingStunned = kingActor.stunTimer > 0;
    const pad = pads[activePadIndex];
    const padAvailable = padNextTimer <= 0;

    // Role split: nearest challenger to the active pad is the runner;
    // a teammate already charging means everyone else earns stars.
    const mateCharging = challengerActors.some(
      (a) =>
        a !== actor && a.stunTimer <= 0 &&
        Math.hypot(a.group.position.x - pad.x, a.group.position.z - pad.z) < PAD_RADIUS,
    );
    const myPadDist = Math.hypot(pos.x - pad.x, pos.z - pad.z);
    const iAmPadRunner =
      padAvailable && !mateCharging &&
      challengerActors.every(
        (a) =>
          a === actor || a.stunTimer > 0.4 ||
          Math.hypot(a.group.position.x - pad.x, a.group.position.z - pad.z) >= myPadDist - 0.5,
      );
    const kingPadDist = Math.hypot(kingPos.x - pad.x, kingPos.z - pad.z);
    const padSafe =
      kingStunned || !kingActor.grounded || kingRecoveryTimer > 0.25 || kingPadDist > 3.1;

    let goalX: number;
    let goalZ: number;
    let goalWeight = 1;
    if (iAmPadRunner && (padSafe || myPadDist < PAD_RADIUS)) {
      goalX = pad.x;
      goalZ = pad.z;
      goalWeight = 1.3;
    } else if (iAmPadRunner) {
      // Hover near the pad on the far side from the 王者, ready to dash in.
      const away = dirTo(kingPos.x, kingPos.z, pad.x, pad.z);
      goalX = pad.x + away.x * 2.6;
      goalZ = pad.z + away.z * 2.6;
      goalWeight = 0.9;
    } else {
      let target = stars.find((s) => s.id === aiStarTarget.get(pid) && s.active) ?? null;
      const retargetTimer = (aiRetargetTimers.get(pid) ?? 0) - dt;
      if (!target || retargetTimer <= 0) {
        aiRetargetTimers.set(pid, diff === 'hard' ? 0.5 : diff === 'normal' ? 0.8 : 1.2);
        let bestScore = -Infinity;
        for (const s of stars) {
          if (!s.active) continue;
          const dist = Math.hypot(s.x - pos.x, s.z - pos.z);
          let claimed = 0;
          for (const other of challengerActors) {
            if (other === actor) continue;
            if (aiStarTarget.get(other.participant.playerId) === s.id) claimed += 2.4;
            const od = Math.hypot(s.x - other.group.position.x, s.z - other.group.position.z);
            if (od < dist - 1.2) claimed += 1.2;
          }
          const kingNearStar = Math.hypot(s.x - kingPos.x, s.z - kingPos.z);
          const danger = kingStunned ? 0 : Math.max(0, 3.2 - kingNearStar) * 1.0;
          const value = s.golden ? GOLDEN_STAR_POINTS : STAR_POINTS;
          const score = value * 2.6 - dist - claimed - danger + Math.random() * 1.1;
          if (score > bestScore) {
            bestScore = score;
            target = s;
          }
        }
        aiStarTarget.set(pid, target?.id ?? -1);
      }
      if (target) {
        goalX = target.x;
        goalZ = target.z;
      } else {
        const slot = Math.min(Math.max(actor.participant.slotIndex, 0), 3);
        const [wx, , wz] = cornerSpawn(slot, 3.4, 3.4);
        goalX = wx;
        goalZ = wz;
        goalWeight = 0.55;
      }
    }

    const toGoal = dirTo(pos.x, pos.z, goalX, goalZ);
    let mx = toGoal.x * goalWeight;
    let mz = toGoal.z * goalWeight;

    // Keep out of stomp range; flee the landing point while he is airborne.
    if (!kingStunned && kingDist < 3.9) {
      const away = dirTo(kingPos.x, kingPos.z, pos.x, pos.z);
      let fleeWeight = Math.max(0, (3.9 - kingDist) / 3.9) * (diff === 'easy' ? 1.0 : 1.35);
      if (!kingActor.grounded) fleeWeight += 0.9;
      if (iAmPadRunner && myPadDist < PAD_RADIUS && padCharge > PAD_CHARGE_TIME * 0.55) {
        fleeWeight *= 0.3; // almost charged: brave it out
      }
      mx += away.x * fleeWeight;
      mz += away.z * fleeWeight;
    }
    // Separation from teammates: one stomp shouldn't catch two.
    for (const mate of challengerActors) {
      if (mate === actor) continue;
      const d = pos.distanceTo(mate.group.position);
      if (d > 0.001 && d < 2.0) {
        const away = dirTo(mate.group.position.x, mate.group.position.z, pos.x, pos.z);
        mx += away.x * ((2.0 - d) / 2.0) * 0.85;
        mz += away.z * ((2.0 - d) / 2.0) * 0.85;
      }
    }
    const len = Math.hypot(mx, mz) || 1;
    const speedScale = aiSpeedFactor(actor);
    mx = (mx / len) * speedScale;
    mz = (mz / len) * speedScale;

    // Jump decisions: dodge the shockwave ring / squash, or crown-bounce.
    let wantJump = false;
    if (actor.grounded && actor.stunTimer <= 0) {
      const reaction = 0.3;
      const plan = aiDodgePlans.get(pid);
      for (const wave of waves) {
        if (!wave.active || wave.hitIds.has(pid)) continue;
        const d = Math.hypot(pos.x - wave.x, pos.z - wave.z);
        if (d > wave.radius && d < WAVE_MAX_RADIUS + 0.3) {
          const timeToHit = (d - wave.radius) / WAVE_SPEED;
          if (plan?.jumpAt != null && timeToHit < plan.jumpAt) wantJump = true;
        }
      }
      // King falling right on top of me: jump away from the squash disc.
      if (
        plan?.willDodge &&
        !kingActor.grounded && kingActor.vy < -2.5 &&
        kingDist < SQUASH_RADIUS + 0.55 &&
        timeToLand(kingActor.yOffset, kingActor.vy, KING_GRAVITY) < reaction + 0.08
      ) {
        wantJump = true;
        const away = dirTo(kingPos.x, kingPos.z, pos.x, pos.z);
        mx = away.x;
        mz = away.z;
      }
      // Crown bounce while he is stunned (normal/hard, cooldown-gated).
      if (
        !wantJump && kingStunned && diff !== 'easy' &&
        crownBounceCooldowns[pid] <= 0 && kingDist > 0.9 && kingDist < 2.1
      ) {
        wantJump = true;
        const toKing = dirTo(pos.x, pos.z, kingPos.x, kingPos.z);
        mx = toKing.x;
        mz = toKing.z;
      }
    }
    return { mx, mz, wantJump };
  }

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    landTelegraph.visible = false;
    callbacks.onHudUpdate({
      timeRemainingSec: 0,
      scores: { ...scores },
      statusTag: '時間到！巨人踩踏結束！',
      objectiveLabel: kingScoreLabel(participants, scores),
    });
    const results: MinigameScoreEntry[] = participants.map((p) => ({
      playerId: p.playerId,
      score: scores[p.playerId] ?? 0,
      tieBreaker:
        (stompHits[p.playerId] ?? 0) * 100 +
        (padsActivated[p.playerId] ?? 0) * 10 +
        (starsCollected[p.playerId] ?? 0),
    }));
    callbacks.onFinish(results);
  }

  // Opening stars + pad so the countdown scene already reads clearly.
  for (let i = 0; i < 4; i++) {
    const slot = stars.find((s) => !s.golden && !s.active);
    if (slot) placeStar(slot);
  }
  refreshPadVisuals(0);

  arena.startLoop((elapsed, dt) => {
    if (finished) return;

    let camX = 0;
    if (humanParticipants.length === 1) {
      const human = actors.find((a) => a.participant.controlType === 'human');
      if (human) camX = human.group.position.x * 0.14;
    }
    const shake = shakeTime > 0
      ? new THREE.Vector3((Math.random() - 0.5) * 0.26, (Math.random() - 0.5) * 0.16, 0)
      : new THREE.Vector3();
    if (shakeTime > 0) shakeTime -= dt;
    arena.camera.position.lerp(
      new THREE.Vector3(camX, 12.4, 12.6).add(shake),
      1 - Math.exp(-5 * dt),
    );
    arena.camera.lookAt(camX, 0.1, 0);

    // Ambient animation.
    crown.rotation.y = Math.sin(elapsed * 1.6) * 0.14;
    crown.position.y = 1.86 + Math.sin(elapsed * 2.4) * 0.03;
    for (const s of stars) {
      if (!s.active) continue;
      if (s.popTimer > 0) {
        s.popTimer -= dt;
        const k = 1 - Math.max(0, s.popTimer) / 0.25;
        s.group.scale.setScalar((s.golden ? 1.25 : 0.85) * (0.25 + 0.75 * k));
      }
      s.group.rotation.y = elapsed * 2.8 + s.id;
      s.group.position.y = 0.85 + Math.sin(elapsed * 3 + s.id * 1.9) * 0.12;
    }
    refreshPadVisuals(elapsed);
    // Landing telegraph follows the airborne 王者.
    landTelegraph.visible = running && !kingActor.grounded;
    if (landTelegraph.visible) {
      landTelegraph.position.x = kingActor.group.position.x;
      landTelegraph.position.z = kingActor.group.position.z;
      const pulse = 1 + Math.sin(elapsed * 14) * 0.05;
      landTelegraph.scale.set(pulse, 1, pulse);
    }

    if (!running) return;

    dt = Math.min(dt, timeLeft);
    timeLeft = Math.max(0, timeLeft - dt);
    if (statusTagTimer > 0) {
      statusTagTimer -= dt;
      if (statusTagTimer <= 0) statusTag = null;
    }
    if (kingRecoveryTimer > 0) kingRecoveryTimer -= dt;
    if (kingStunImmuneTimer > 0) kingStunImmuneTimer -= dt;

    // Star spawning.
    starSpawnTimer -= dt;
    if (starSpawnTimer <= 0) {
      starSpawnTimer = STAR_SPAWN_INTERVAL;
      const activeStars = stars.filter((s) => s.active && !s.golden).length;
      if (activeStars < STAR_MAX_ACTIVE && timeLeft > 2) {
        const slot = stars.find((s) => !s.golden && !s.active);
        if (slot) placeStar(slot);
      }
    }
    if (!goldenStar.active) {
      goldenSpawnTimer -= dt;
      if (goldenSpawnTimer <= 0 && timeLeft > 9) {
        placeStar(goldenStar);
        goldenStar.lifeTimer = GOLDEN_STAR_LIFE;
        setStatus(`✨ 金色大星星出現！挑戰者撿到 +${GOLDEN_STAR_POINTS}！`, 1.8);
        arena.spawnBurst(new THREE.Vector3(goldenStar.x, 1.0, goldenStar.z), '#FFC21F', 14);
        if (humanParticipants.length > 0) audioManager.play('star');
      }
    } else {
      goldenStar.lifeTimer -= dt;
      if (goldenStar.lifeTimer <= 0) {
        goldenStar.active = false;
        goldenStar.group.visible = false;
        goldenSpawnTimer = GOLDEN_STAR_INTERVAL + Math.random() * 3;
      }
    }

    // ----- Movement & jumping -----
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const king = isKing(actor);
      const isHuman = actor.participant.controlType === 'human';
      if (waveInvuln[pid] > 0) waveInvuln[pid] -= dt;
      if (crownBounceCooldowns[pid] > 0) crownBounceCooldowns[pid] -= dt;

      let mx = 0;
      let mz = 0;
      let wantJump = false;
      if (isHuman) {
        const input = humanInputs.get(pid) ?? { moveX: 0, moveY: 0, actionTriggerCount: 0 };
        const prevAct = lastActionCounts.get(pid) ?? 0;
        wantJump = input.actionTriggerCount > prevAct;
        lastActionCounts.set(pid, input.actionTriggerCount);
        mx = input.moveX;
        mz = input.moveY;
      } else if (king) {
        const ai = steerKingAi(dt);
        mx = ai.mx;
        mz = ai.mz;
        wantJump = ai.wantJump;
      } else {
        const ai = steerChallengerAi(actor, dt);
        mx = ai.mx;
        mz = ai.mz;
        wantJump = ai.wantJump;
      }

      const gravity = king ? KING_GRAVITY : CHALLENGER_GRAVITY;
      const jumpReady =
        actor.grounded && actor.stunTimer <= 0 && (!king || kingRecoveryTimer <= 0);
      if (isHuman && wantJump && !jumpReady) {
        const soonReady =
          actor.stunTimer <= 0 &&
          ((!actor.grounded && timeToLand(actor.yOffset, actor.vy, gravity) <= 0.18) ||
            (king && actor.grounded && kingRecoveryTimer <= 0.18));
        if (!soonReady && feedback.denied(actor)) {
          audioManager.play('back');
          setStatus(
            actor.stunTimer > 0
              ? `${actor.participant.name} 被震暈了，稍等一下！`
              : king
                ? `王者還在蓄力（${Math.max(0, kingRecoveryTimer).toFixed(1)} 秒）！`
                : '還在空中，落地才能再跳！',
            0.75,
          );
        }
      }
      if (wantJump) jumpBuffers[pid] = king ? 0.2 : 0.15;
      else if (jumpBuffers[pid] > 0) jumpBuffers[pid] -= dt;

      if (actor.stunTimer > 0) {
        actor.stunTimer -= dt;
        if (actor.stunTimer <= 0 && king) kingStunImmuneTimer = 1.2;
        actor.vx *= Math.exp(-3.0 * dt);
        actor.vz *= Math.exp(-3.0 * dt);
        if (actor.grounded) arena.setActorAnimation(actor, 'surprise');
      } else {
        const len = Math.hypot(mx, mz);
        if (len > 0.08) {
          const nx = mx / Math.max(1, len);
          const nz = mz / Math.max(1, len);
          const topSpeed = king ? KING_SPEED : CHALLENGER_SPEED;
          const targetVx = nx * topSpeed * Math.min(1, len);
          const targetVz = nz * topSpeed * Math.min(1, len);
          const accel = actor.grounded ? 13 : king ? 5.2 : 6.5;
          actor.vx = THREE.MathUtils.damp(actor.vx, targetVx, accel, dt);
          actor.vz = THREE.MathUtils.damp(actor.vz, targetVz, accel, dt);
          actor.headingYaw = Math.atan2(nx, nz);
        } else {
          const friction = actor.grounded ? 7 : 0.6;
          actor.vx *= Math.exp(-friction * dt);
          actor.vz *= Math.exp(-friction * dt);
        }

        if (jumpBuffers[pid] > 0 && jumpReady) {
          jumpBuffers[pid] = 0;
          actor.vy = king ? KING_JUMP_VY : CHALLENGER_JUMP_VY;
          if (king) {
            for (const a of challengerActors) {
              if (a.participant.controlType === 'human') continue;
              const d = a.participant.aiDifficulty;
              const dodgeChance = d === 'hard' ? 0.72 : d === 'normal' ? 0.48 : 0.28;
              const willDodge = Math.random() < dodgeChance;
              aiDodgePlans.set(a.participant.playerId, {
                willDodge,
                jumpAt: willDodge
                  ? 0.2 + Math.random() * 0.1
                  : Math.random() < 0.5
                    ? null
                    : 0.01 + Math.random() * 0.03,
              });
            }
          }
          actor.grounded = false;
          feedback.success(actor);
          arena.setActorAnimation(actor, 'jump');
          arena.spawnBurst(
            actor.group.position.clone().add(new THREE.Vector3(0, 0.15, 0)),
            king ? SOLO_COLOR : actor.participant.colorHex,
            king ? 14 : 8,
          );
          if (isHuman) audioManager.play('jump');
        }
      }

      actor.group.position.x += actor.vx * dt;
      actor.group.position.z += actor.vz * dt;
      const distCenter = Math.hypot(actor.group.position.x, actor.group.position.z);
      const maxR = PLAZA_RADIUS - 0.35;
      if (distCenter > maxR) {
        actor.group.position.x *= maxR / distCenter;
        actor.group.position.z *= maxR / distCenter;
      }

      if (!actor.grounded) {
        actor.vy -= gravity * dt;
        actor.yOffset += actor.vy * dt;
        if (actor.yOffset <= 0) {
          actor.yOffset = 0;
          actor.vy = 0;
          actor.grounded = true;
          if (king) {
            kingLand();
          } else {
            feedback.land(actor);
            arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.1, 0)), '#FFFFFF', 5);
          }
        }
      }
      actor.group.position.y = 0.06 + actor.yOffset;

      if (actor.grounded && actor.stunTimer <= 0) {
        const spd = Math.hypot(actor.vx, actor.vz);
        arena.setActorAnimation(actor, spd > 3.4 ? 'run' : spd > 0.45 ? 'walk' : 'idle');
      }
      const ready01 = king
        ? actor.grounded
          ? 1 - Math.max(0, kingRecoveryTimer) / KING_RECOVERY
          : jumpReadiness(actor.grounded, actor.yOffset, actor.vy, gravity) * 0.65
        : jumpReadiness(actor.grounded, actor.yOffset, actor.vy, gravity);
      feedback.update(actor, dt, ready01, king ? KING_SCALE : 1);
    }

    // ----- Shockwaves -----
    for (const wave of waves) {
      if (!wave.active) continue;
      wave.prevRadius = wave.radius;
      wave.radius += WAVE_SPEED * dt;
      wave.mesh.scale.set(wave.radius, 1, wave.radius);
      wave.mat.opacity = 0.85 * Math.max(0, 1 - wave.radius / WAVE_MAX_RADIUS);
      for (const actor of challengerActors) {
        const pid = actor.participant.playerId;
        if (wave.hitIds.has(pid) || waveInvuln[pid] > 0) continue;
        const d = Math.hypot(actor.group.position.x - wave.x, actor.group.position.z - wave.z);
        if (d > wave.prevRadius - 0.3 && d <= wave.radius + 0.3 && d <= WAVE_MAX_RADIUS) {
          wave.hitIds.add(pid);
          if (actor.yOffset < WAVE_SAFE_HEIGHT) {
            hitChallengerByStomp(actor, WAVE_POINTS, wave.x, wave.z, false);
          } else if (actor.participant.controlType === 'human') {
            audioManager.play('tap'); // clean jump over the ring
          }
        }
      }
      if (wave.radius >= WAVE_MAX_RADIUS) {
        wave.active = false;
        wave.mesh.visible = false;
      }
    }

    // ----- King body push + crown bounce -----
    const kingPos = kingActor.group.position;
    for (const actor of challengerActors) {
      const pid = actor.participant.playerId;
      const pos = actor.group.position;
      const dx = pos.x - kingPos.x;
      const dz = pos.z - kingPos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.001) continue;

      // Bounce off the crown: falling onto the giant's head.
      if (
        !actor.grounded && actor.vy < 0.6 && actor.yOffset > 1.18 &&
        d < 1.02 && kingActor.grounded && crownBounceCooldowns[pid] <= 0
      ) {
        crownBounceCooldowns[pid] = 2.5;
        actor.vy = 8.8;
        actor.yOffset = Math.max(actor.yOffset, 1.3);
        addScore(actor, CROWN_BOUNCE_POINTS);
        const away = dirTo(kingPos.x, kingPos.z, pos.x, pos.z);
        actor.vx = away.x * 3.4;
        actor.vz = away.z * 3.4;
        feedback.success(actor);
        arena.spawnBurst(kingPos.clone().add(new THREE.Vector3(0, 2.1, 0)), '#FFD21F', 15);
        arena.emitEffect('star-gain', kingPos.clone().add(new THREE.Vector3(0, 1.8, 0)), actor.participant.colorHex);
        audioManager.play('star');
        if (kingStunImmuneTimer <= 0) {
          kingActor.stunTimer = Math.max(kingActor.stunTimer, CROWN_BOUNCE_STUN);
          setStatus(`👑 ${actor.participant.name} 踩王者皇冠彈跳 +${CROWN_BOUNCE_POINTS}，王者被暈！`, 1.7);
        } else {
          setStatus(`👑 ${actor.participant.name} 踩皇冠彈跳 +${CROWN_BOUNCE_POINTS}！`, 1.4);
        }
        continue;
      }

      // Grounded body separation: the giant shoves challengers aside.
      if (actor.yOffset < 0.8 && kingActor.yOffset < 0.8) {
        const minDist = 0.66 + 0.46;
        if (d < minDist) {
          const overlap = minDist - d;
          pos.x += (dx / d) * overlap * 0.84;
          pos.z += (dz / d) * overlap * 0.84;
          kingPos.x -= (dx / d) * overlap * 0.16;
          kingPos.z -= (dz / d) * overlap * 0.16;
        }
      }
    }
    // Challenger soft separation.
    for (let i = 0; i < challengerActors.length; i++) {
      for (let j = i + 1; j < challengerActors.length; j++) {
        const a = challengerActors[i];
        const b = challengerActors[j];
        if (Math.abs(a.yOffset - b.yOffset) > 0.9) continue;
        const dx = b.group.position.x - a.group.position.x;
        const dz = b.group.position.z - a.group.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 0.9) {
          const push = (0.9 - d) * 0.5;
          a.group.position.x -= (dx / d) * push;
          a.group.position.z -= (dz / d) * push;
          b.group.position.x += (dx / d) * push;
          b.group.position.z += (dz / d) * push;
        }
      }
    }

    // ----- Pressure pad charging + anvil -----
    if (padNextTimer > 0) {
      padNextTimer -= dt;
      if (padNextTimer <= 0 && !anvilState) activateNextPad();
    } else if (!anvilState) {
      const pad = pads[activePadIndex];
      const chargers = challengerActors.filter(
        (a) =>
          a.stunTimer <= 0 && a.yOffset < 0.6 &&
          Math.hypot(a.group.position.x - pad.x, a.group.position.z - pad.z) < PAD_RADIUS,
      );
      const kingBlocking =
        kingActor.grounded &&
        Math.hypot(kingPos.x - pad.x, kingPos.z - pad.z) < PAD_RADIUS + 0.35;
      if (chargers.length > 0 && !kingBlocking) {
        const rate = 1 + 0.35 * (chargers.length - 1);
        padCharge += dt * rate;
        for (const c of chargers) {
          const pid = c.participant.playerId;
          padContributions.set(pid, (padContributions.get(pid) ?? 0) + dt);
        }
        if (Math.random() < dt * 6) {
          arena.spawnBurst(new THREE.Vector3(pad.x, 0.6, pad.z), '#FFD21F', 3);
        }
        if (padCharge >= PAD_CHARGE_TIME) {
          // Activator = biggest contributor still standing on the pad.
          let activator = chargers[0];
          let bestContribution = -1;
          for (const c of chargers) {
            const contribution = padContributions.get(c.participant.playerId) ?? 0;
            if (contribution > bestContribution) {
              bestContribution = contribution;
              activator = c;
            }
          }
          padsActivated[activator.participant.playerId] += 1;
          anvilState = {
            x: kingPos.x,
            z: kingPos.z,
            timer: ANVIL_FALL_TIME,
            activatorId: activator.participant.playerId,
          };
          anvil.visible = true;
          anvil.position.set(kingPos.x, 7.2, kingPos.z);
          anvil.rotation.y = Math.random() * Math.PI;
          anvilShadow.visible = true;
          anvilShadow.position.x = kingPos.x;
          anvilShadow.position.z = kingPos.z;
          padCharge = 0;
          padContributions.clear();
          padNextTimer = PAD_NEXT_DELAY;
          setStatus(`⚙️ ${activator.participant.name} 啟動機關！鐵砧砸向王者，快躲！`, 1.6);
          audioManager.play('item');
        }
      } else {
        padCharge = Math.max(0, padCharge - dt * 0.55);
        if (kingBlocking && chargers.length > 0) {
          const humanCharger = chargers.find((c) => c.participant.controlType === 'human');
          if (humanCharger && Math.random() < dt * 1.2) {
            setStatus('王者踩住機關擋住了！等他跳走再踩！', 1.1);
          }
        }
      }
    }

    if (anvilState) {
      anvilState.timer -= dt;
      const k = 1 - Math.max(0, anvilState.timer) / ANVIL_FALL_TIME;
      anvil.position.y = 7.2 - k * k * 6.55;
      const shadowScale = 0.55 + k * 0.45;
      anvilShadow.scale.set(shadowScale, shadowScale, 1);
      if (anvilState.timer <= 0) {
        const activator = challengerActors.find(
          (a) => a.participant.playerId === anvilState!.activatorId,
        )!;
        const kingDistToAnvil = Math.hypot(kingPos.x - anvilState.x, kingPos.z - anvilState.z);
        shakeTime = 0.2;
        arena.spawnBurst(
          new THREE.Vector3(anvilState.x, 0.5, anvilState.z),
          '#94A3B8',
          18,
        );
        audioManager.play('hammer-slam');
        if (kingDistToAnvil < ANVIL_RADIUS && kingActor.yOffset < 1.1) {
          kingActor.stunTimer = Math.max(kingActor.stunTimer, ANVIL_STUN);
          kingActor.vx *= 0.2;
          kingActor.vz *= 0.2;
          addScore(activator, ANVIL_HIT_POINTS);
          arena.emitEffect('mg-score', kingPos.clone().add(new THREE.Vector3(0, 1.6, 0)), activator.participant.colorHex);
          setStatus(`🔨 鐵砧砸中王者！${activator.participant.name} +${ANVIL_HIT_POINTS}，王者暈眩！`, 1.9);
        } else {
          addScore(activator, ANVIL_MISS_POINTS);
          setStatus(`🔨 王者躲開鐵砧！${activator.participant.name} 還是 +${ANVIL_MISS_POINTS}`, 1.6);
        }
        anvilState = null;
        anvil.visible = false;
        anvilShadow.visible = false;
      }
    }

    // ----- Star pickup (challengers only) -----
    for (const s of stars) {
      if (!s.active) continue;
      let winner: MinigameActor | null = null;
      let winnerD = Infinity;
      for (const actor of challengerActors) {
        if (actor.stunTimer > 0) continue;
        const d = Math.hypot(actor.group.position.x - s.x, actor.group.position.z - s.z);
        if (d < 0.92 && d < winnerD) {
          winnerD = d;
          winner = actor;
        }
      }
      if (!winner) continue;
      s.active = false;
      s.group.visible = false;
      const points = s.golden ? GOLDEN_STAR_POINTS : STAR_POINTS;
      addScore(winner, points);
      starsCollected[winner.participant.playerId] += 1;
      arena.spawnBurst(new THREE.Vector3(s.x, 0.95, s.z), '#FFD21F', s.golden ? 16 : 9);
      if (s.golden) {
        goldenSpawnTimer = GOLDEN_STAR_INTERVAL + Math.random() * 3;
        arena.emitEffect('star-gain', new THREE.Vector3(s.x, 1.1, s.z), winner.participant.colorHex);
        setStatus(`⭐ ${winner.participant.name} 撿到金色大星星 +${points}！`, 1.6);
        audioManager.play('star');
      } else if (winner.participant.controlType === 'human') {
        audioManager.play('coin');
      }
    }

    if (elapsed - lastHudEmit > 0.1 || timeLeft <= 0) {
      lastHudEmit = elapsed;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        statusTag: statusTag ?? defaultTag,
        objectiveLabel: kingScoreLabel(participants, scores),
      });
    }

    if (timeLeft <= 0) finishMatch();
  });

  return {
    startPlay: () => {
      if (running || finished) return;
      running = true;
      // Discard anything pressed during the countdown: no early starts.
      for (const [pid, inp] of humanInputs) lastActionCounts.set(pid, inp.actionTriggerCount);
      actors.forEach((a) => {
        a.vx = 0;
        a.vz = 0;
      });
      callbacks.onHudUpdate({
        timeRemainingSec: MATCH_DURATION,
        scores: { ...scores },
        statusTag: defaultTag,
        objectiveLabel: kingScoreLabel(participants, scores),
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
