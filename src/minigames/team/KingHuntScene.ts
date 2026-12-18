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
import { ActionFeedback } from '../scenes/ActionFeedback';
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
  torus,
  tree,
} from '../scenes/DecorKit';
import {
  KING_SCALE,
  applyKingRegalia,
  cornerSpawn,
  dirTo,
  kingIntroTag,
  kingScoreLabel,
  obstacleAvoidance,
  resolveCircleObstacle,
  resolveRectObstacles,
  resolveKing,
  type RectObstacle,
} from './KingShared';

/**
 * 王者追捕 (dedicated 1v3): the crowned 王者 hunts three challengers in a
 * castle courtyard. Only a dash-grab captures; a captured challenger is
 * caged where they fell and a teammate can touch the cage to rescue them
 * before the timer runs out. Challengers earn by collecting coins (the
 * 王者 cannot), rescuing, and dash-stunning the 王者 from the side/back.
 *
 * Balance (45s, settlement = 王者 personal ×2 vs challenger sum),
 * tuned by headless simulation (2026-12-18): the first tuning left
 * the AI 王者 scoreless in ~40% of matches (grab too small, challenger
 * roll i-frames too reliable, coins too frequent) at ~28:69. Grab
 * radius/dash uptime went up, roll reaction/i-frames and coin income
 * came down; all-AI normal now averages 王者 ~81 vs challengers ~71
 * over 30 matches (14–13 wins), with high variance from capture
 * snowballs. The slight 王者 edge offsets a human 王者 being less
 * precise than the AI.
 * 王者 advantages: 1.35× body, faster feet (6.8 vs 5.8), longer/faster
 * dash on a shorter cooldown (1.65s vs 2.6s), big grab radius, crown/cape.
 */

const MATCH_DURATION = 45;
const BOUND_X = 7.6;
const BOUND_Z = 5.2;
const BASE_SCALE = 0.92;

const KING_SPEED = 6.8;
const CHALLENGER_SPEED = 5.8;
const KING_DASH_SPEED = 11.6;
const KING_DASH_TIME = 0.34;
const KING_DASH_COOLDOWN = 1.65;
const GRAB_RADIUS = 1.34;
const GRAB_GRACE = 0.22; // grab stays live briefly after the dash ends
const CHALLENGER_DASH_SPEED = 10.2;
const CHALLENGER_DASH_TIME = 0.26;
const CHALLENGER_DASH_COOLDOWN = 2.6;
const DASH_IMMUNE_TIME = 0.19; // challenger roll i-frames vs the grab

const CAPTURE_POINTS = 5;
const CAGE_EXPIRE_POINTS = 3;
const ALL_CAGED_BONUS = 3;
const RESCUE_POINTS = 3;
const FLANK_POINTS = 2;
const CAGE_TIME = 4.5;
const RESCUE_RADIUS = 1.1;
const KING_STUN_TIME = 0.55;
const KING_STUN_IMMUNE = 1.3;

const COIN_POINTS = 2;
const GOLDEN_COIN_POINTS = 5;
const COIN_SPAWN_INTERVAL = 1.35;
const COIN_MAX_ACTIVE = 7;
const GOLDEN_COIN_INTERVAL = 15;
const GOLDEN_COIN_LIFE = 8;

// Hedge blocks (rotationally symmetric) + centre fountain.
const HEDGES: RectObstacle[] = [
  { x: -3.9, z: -2.35, halfW: 1.25, halfD: 0.42 },
  { x: 3.9, z: 2.35, halfW: 1.25, halfD: 0.42 },
  { x: 3.9, z: -2.35, halfW: 0.42, halfD: 1.15 },
  { x: -3.9, z: 2.35, halfW: 0.42, halfD: 1.15 },
];
const FOUNTAIN = { x: 0, z: 0, r: 1.3 };

interface Coin {
  id: number;
  golden: boolean;
  group: THREE.Group;
  x: number;
  z: number;
  active: boolean;
  lifeTimer: number;
  popTimer: number;
}

interface CageState {
  group: THREE.Group;
  barGroup: THREE.Group;
  barFill: THREE.Mesh;
  timer: number;
  dropTimer: number;
}

export function createKingHuntScene(options: {
  container: HTMLElement;
  participants: MinigameParticipant[];
  settings: GameSettings;
  callbacks: MinigameSceneCallbacks;
}): MinigameSceneHandle {
  const { container, participants, settings, callbacks } = options;
  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#3B82F6',
    skyBottom: '#FFE9C9',
    fogColor: '#BFE3FF',
    fov: 46,
  });

  const kingParticipant = resolveKing(participants);
  const isKing = (actor: MinigameActor) =>
    actor.participant.playerId === kingParticipant.playerId;
  const humanParticipants = participants.filter((p) => p.controlType === 'human');
  const defaultTag = kingIntroTag(
    participants,
    kingParticipant,
    '👑 你是王者！衝刺撲抓挑戰者關進籠子，別被從背後偷襲！',
    '👑 王者在追捕！撿金幣得分、救籠裡的隊友、從側背衝刺暈王者！',
    '1v3 王者追捕！王者抓人關籠，挑戰者撿幣救援！',
  );

  // ---------- Castle courtyard ----------
  const surround = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(30, 30, 0.4, 40)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#2FA8C9', roughness: 0.3 })),
  );
  surround.position.y = -1.15;
  arena.scene.add(surround);
  arena.scene.add(box(arena, BOUND_X * 2 + 2.0, 0.9, BOUND_Z * 2 + 2.0, '#7C5A3A', 0, -0.5, 0, 0.85));

  // Checker stone tiles.
  const tileCols = 10;
  const tileRows = 7;
  const tileW = (BOUND_X * 2 + 1.2) / tileCols;
  const tileD = (BOUND_Z * 2 + 1.2) / tileRows;
  for (let i = 0; i < tileCols; i++) {
    for (let j = 0; j < tileRows; j++) {
      const tile = box(
        arena, tileW - 0.04, 0.1, tileD - 0.04,
        (i + j) % 2 ? '#E8DFC8' : '#D8CBA8',
        -BOUND_X - 0.6 + tileW * (i + 0.5), -0.02, -BOUND_Z - 0.6 + tileD * (j + 0.5), 0.8,
      );
      tile.castShadow = false;
      arena.scene.add(tile);
    }
  }
  // Red carpet cross through the fountain.
  const carpetX = box(arena, BOUND_X * 2 - 0.6, 0.05, 1.5, '#B91C1C', 0, 0.05, 0, 0.9);
  carpetX.castShadow = false;
  arena.scene.add(carpetX);
  const carpetZ = box(arena, 1.5, 0.05, BOUND_Z * 2 - 0.6, '#B91C1C', 0, 0.05, 0, 0.9);
  carpetZ.castShadow = false;
  arena.scene.add(carpetZ);
  arena.scene.add(ringTrim(arena, 1.85, '#FFD21F', 0.09, 0.06));

  // Low stone curb around the play rect (front kept lowest for the camera).
  const curb = (w: number, d: number, x: number, z: number, h: number) =>
    arena.scene.add(box(arena, w, h, d, '#9AA5B5', x, h / 2, z, 0.8));
  curb(BOUND_X * 2 + 1.2, 0.35, 0, -BOUND_Z - 0.55, 0.55);
  curb(BOUND_X * 2 + 1.2, 0.35, 0, BOUND_Z + 0.55, 0.28);
  curb(0.35, BOUND_Z * 2 + 1.2, -BOUND_X - 0.55, 0, 0.45);
  curb(0.35, BOUND_Z * 2 + 1.2, BOUND_X + 0.55, 0, 0.45);

  // Hedge obstacles with flower dots.
  for (const h of HEDGES) {
    const hedge = box(arena, h.halfW * 2, 0.85, h.halfD * 2, '#2FA85C', h.x, 0.43, h.z, 0.85);
    arena.scene.add(hedge);
    const blobs = Math.max(2, Math.round(Math.max(h.halfW, h.halfD) * 2.4));
    for (let i = 0; i < blobs; i++) {
      const t = blobs === 1 ? 0 : i / (blobs - 1) - 0.5;
      const bx = h.x + (h.halfW > h.halfD ? t * h.halfW * 1.7 : 0);
      const bz = h.z + (h.halfW > h.halfD ? 0 : t * h.halfD * 1.7);
      arena.scene.add(sphere(arena, 0.42, i % 2 ? '#35B558' : '#3DBE6C', bx, 0.92, bz, 0.85));
      if (i % 2 === 0) {
        arena.scene.add(sphere(arena, 0.1, '#FF8FAB', bx + 0.2, 1.18, bz + 0.15, 0.6));
      }
    }
  }

  // Centre fountain.
  const fountain = new THREE.Group();
  fountain.add(cyl(arena, FOUNTAIN.r + 0.18, FOUNTAIN.r + 0.3, 0.55, '#CBD5E1', 0, 0.28, 0, 24, 0.6));
  const fountainWater = cyl(arena, FOUNTAIN.r - 0.05, FOUNTAIN.r - 0.05, 0.1, '#38BDF8', 0, 0.52, 0, 24, 0.2);
  fountain.add(fountainWater);
  fountain.add(cyl(arena, 0.2, 0.3, 1.0, '#E2E8F0', 0, 0.95, 0, 12, 0.6));
  fountain.add(cyl(arena, 0.62, 0.4, 0.22, '#CBD5E1', 0, 1.5, 0, 16, 0.6));
  const fountainSpout = sphere(arena, 0.24, '#7DD3FC', 0, 1.85, 0, 0.25);
  fountain.add(fountainSpout);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const jet = cone(arena, 0.09, 0.85, '#BAE6FD', Math.cos(a) * 0.72, 1.12, Math.sin(a) * 0.72, 8);
    jet.rotation.z = Math.cos(a) * 0.7;
    jet.rotation.x = -Math.sin(a) * 0.7;
    fountain.add(jet);
  }
  arena.scene.add(fountain);

  // Castle backdrop: wall, towers, gate, banners.
  const castle = new THREE.Group();
  castle.add(box(arena, 19, 3.4, 1.1, '#B8C2D4', 0, 1.7, 0, 0.85));
  castle.add(box(arena, 19.4, 0.5, 1.3, '#94A3B8', 0, 3.6, 0, 0.85));
  for (let i = 0; i < 11; i++) {
    castle.add(box(arena, 0.9, 0.7, 1.2, '#A8B4C8', -8.6 + i * 1.72, 4.15, 0, 0.85));
  }
  castle.add(box(arena, 2.6, 2.7, 0.3, '#3A4356', 0, 1.35, 0.5, 0.8)); // gate
  const gateArch = cyl(arena, 1.3, 1.3, 0.3, '#3A4356', 0, 2.7, 0.5, 20, 0.8);
  gateArch.rotation.x = Math.PI / 2;
  castle.add(gateArch);
  castle.add(box(arena, 3.1, 0.35, 0.4, '#FFD21F', 0, 3.05, 0.55, 0.5));
  for (const tx of [-8.2, 0, 8.2]) {
    const towerH = tx === 0 ? 6.4 : 5.2;
    castle.add(cyl(arena, 1.25, 1.45, towerH, '#C3CEDF', tx, towerH / 2, -0.4, 16, 0.85));
    castle.add(cone(arena, 1.65, 1.9, tx === 0 ? '#B91C1C' : '#2563EB', tx, towerH + 0.95, -0.4, 16));
    castle.add(sphere(arena, 0.18, '#FFD21F', tx, towerH + 2.0, -0.4, 0.35));
    const win = box(arena, 0.5, 0.8, 0.12, '#FFE9A8', tx, towerH - 1.1, 0.82, 0.3);
    castle.add(win);
  }
  for (const bx of [-4.6, 4.6]) {
    castle.add(box(arena, 1.1, 2.2, 0.12, bx < 0 ? SOLO_COLOR : TEAM_COLORS[1], bx, 2.2, 0.62, 0.8));
    castle.add(box(arena, 1.1, 0.35, 0.13, '#FFD21F', bx, 3.15, 0.62, 0.6));
    castle.add(star(arena, bx, 2.25, 0.72, 0.55, '#FFFFFF'));
  }
  castle.position.set(0, 0, -BOUND_Z - 3.4);
  arena.scene.add(castle);

  // Corner lamps, flags, trees, sky dressing.
  arena.scene.add(lamp(arena, -BOUND_X - 0.4, BOUND_Z + 1.1, '#FFE9A8'));
  arena.scene.add(lamp(arena, BOUND_X + 0.4, BOUND_Z + 1.1, '#FFE9A8'));
  arena.scene.add(flag(arena, -BOUND_X - 1.3, -BOUND_Z - 0.6, TEAM_COLORS[1], 1.15));
  arena.scene.add(flag(arena, BOUND_X + 1.3, -BOUND_Z - 0.6, TEAM_COLORS[1], 1.15));
  arena.scene.add(tree(arena, -BOUND_X - 2.0, 1.8, '#2FA85C', 1.05));
  arena.scene.add(tree(arena, BOUND_X + 2.0, -1.4, '#3DBE6C', 0.95));
  arena.scene.add(hills(arena, 27, '#6FD68A', 7));
  arena.scene.add(cloudRing(arena, 18, 7, 9.5));

  // Corner spawn pads (gold for the 王者 slot, blue for challengers).
  for (const p of participants) {
    const [px, , pz] = cornerSpawn(p.slotIndex, BOUND_X - 1.15, BOUND_Z - 1.0);
    const padColor = p.playerId === kingParticipant.playerId ? SOLO_COLOR : TEAM_COLORS[1];
    const pad = cyl(arena, 0.85, 0.95, 0.07, padColor, px, 0.06, pz, 22, 0.55);
    pad.castShadow = false;
    arena.scene.add(pad);
    const ring = ringTrim(arena, 0.85, '#FFFFFF', 0.11, 0.05);
    ring.position.x = px;
    ring.position.z = pz;
    arena.scene.add(ring);
  }

  // ---------- Actors ----------
  const spawnCoords = participants.map((p) =>
    cornerSpawn(p.slotIndex, BOUND_X - 1.15, BOUND_Z - 1.0),
  );
  const actors = arena.spawnActors(participants, spawnCoords, BASE_SCALE);
  const feedback = new ActionFeedback(actors);
  const kingActor = actors.find(isKing)!;
  const challengerActors = actors.filter((a) => !isKing(a));
  const crown = applyKingRegalia(arena, kingActor, BASE_SCALE);
  actors.forEach((actor, idx) => {
    const sp = spawnCoords[idx];
    actor.group.position.set(sp[0], sp[1], sp[2]);
    actor.headingYaw = Math.atan2(-sp[0], -sp[2]);
    arena.setActorAnimation(actor, 'idle');
  });

  // Cages (one per challenger, hidden until captured).
  const cages = new Map<string, CageState>();
  for (const actor of challengerActors) {
    const g = new THREE.Group();
    const base = cyl(arena, 0.78, 0.86, 0.14, '#5B6472', 0, 0.07, 0, 18, 0.5);
    g.add(base);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      g.add(cyl(arena, 0.045, 0.045, 1.75, '#F59E0B', Math.cos(a) * 0.72, 0.95, Math.sin(a) * 0.72, 6, 0.35));
    }
    for (const ry of [0.35, 1.05, 1.78]) {
      const ring = torus(arena, 0.72, 0.05, '#B45309', 0, ry, 0);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
    }
    g.add(cone(arena, 0.55, 0.5, '#F59E0B', 0, 2.05, 0, 12));
    g.add(sphere(arena, 0.13, '#FFD21F', 0, 2.38, 0, 0.3));
    // Countdown bar above the cage (billboarded in the loop).
    const barGroup = new THREE.Group();
    const barBg = new THREE.Mesh(
      arena.trackGeometry(new THREE.BoxGeometry(1.15, 0.2, 0.04)),
      arena.trackMaterial(new THREE.MeshBasicMaterial({ color: '#172554', transparent: true, opacity: 0.75 })),
    );
    barGroup.add(barBg);
    const barFill = new THREE.Mesh(
      arena.trackGeometry(new THREE.BoxGeometry(1.05, 0.13, 0.05)),
      arena.trackMaterial(new THREE.MeshBasicMaterial({ color: '#FF2E54' })),
    );
    barFill.position.z = 0.01;
    barGroup.add(barFill);
    barGroup.position.y = 2.75;
    g.add(barGroup);
    g.visible = false;
    arena.scene.add(g);
    cages.set(actor.participant.playerId, { group: g, barGroup, barFill, timer: 0, dropTimer: 0 });
  }

  // ---------- Coins ----------
  const coins: Coin[] = [];
  function buildCoin(golden: boolean): THREE.Group {
    const g = new THREE.Group();
    const r = golden ? 0.46 : 0.34;
    const disc = cyl(arena, r, r, 0.1, golden ? '#FFC21F' : '#FFD21F', 0, 0, 0, 20, 0.3);
    disc.rotation.x = Math.PI / 2;
    g.add(disc);
    const rim = torus(arena, r, 0.055, golden ? '#F59E0B' : '#E8A812', 0, 0, 0);
    g.add(rim);
    g.add(star(arena, 0, 0, 0.07, golden ? 0.5 : 0.38, '#FFF3C4'));
    if (golden) g.add(star(arena, 0, 0.72, 0, 0.5, '#FFE066'));
    return g;
  }
  for (let i = 0; i < COIN_MAX_ACTIVE + 1; i++) {
    const group = buildCoin(false);
    group.visible = false;
    arena.scene.add(group);
    coins.push({ id: i, golden: false, group, x: 0, z: 0, active: false, lifeTimer: 0, popTimer: 0 });
  }
  const goldenCoinGroup = buildCoin(true);
  goldenCoinGroup.visible = false;
  arena.scene.add(goldenCoinGroup);
  const goldenCoin: Coin = {
    id: 99, golden: true, group: goldenCoinGroup, x: 0, z: 0,
    active: false, lifeTimer: 0, popTimer: 0,
  };
  coins.push(goldenCoin);

  function placeCoin(coin: Coin): void {
    let bestX = 0;
    let bestZ = 0;
    let bestScore = -Infinity;
    for (let attempt = 0; attempt < 16; attempt++) {
      const cx = (Math.random() * 2 - 1) * (BOUND_X - 0.9);
      const cz = (Math.random() * 2 - 1) * (BOUND_Z - 0.8);
      let nearest = Math.hypot(cx - FOUNTAIN.x, cz - FOUNTAIN.z) - FOUNTAIN.r;
      for (const h of HEDGES) {
        nearest = Math.min(
          nearest,
          Math.max(Math.abs(cx - h.x) - h.halfW, Math.abs(cz - h.z) - h.halfD),
        );
      }
      // Not right under the 王者 (free denial) nor on top of a challenger.
      nearest = Math.min(nearest, Math.hypot(cx - kingActor.group.position.x, cz - kingActor.group.position.z) - 1.6);
      for (const a of challengerActors) {
        nearest = Math.min(nearest, Math.hypot(cx - a.group.position.x, cz - a.group.position.z) - 0.5);
      }
      for (const other of coins) {
        if (other !== coin && other.active) {
          nearest = Math.min(nearest, Math.hypot(cx - other.x, cz - other.z) * 0.8);
        }
      }
      if (nearest > bestScore) {
        bestScore = nearest;
        bestX = cx;
        bestZ = cz;
      }
      if (nearest > 1.5) break;
    }
    coin.x = bestX;
    coin.z = bestZ;
    coin.active = true;
    coin.popTimer = 0.25;
    coin.group.visible = true;
    coin.group.position.set(bestX, 0.62, bestZ);
    coin.group.scale.setScalar(0.2);
  }

  // ---------- Match state ----------
  const scores: Record<string, number> = {};
  const captures: Record<string, number> = {};
  const coinsCollected: Record<string, number> = {};
  const rescues: Record<string, number> = {};
  const dashCooldowns: Record<string, number> = {};
  const dashActive: Record<string, number> = {};
  const dashBuffers: Record<string, number> = {};
  const dashImmune: Record<string, number> = {};
  const invulnTimers: Record<string, number> = {};
  const trailTimers: Record<string, number> = {};
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();
  const aiCoinTarget = new Map<string, number>();
  const aiRetargetTimers = new Map<string, number>();
  const pairBounceCooldowns = new Map<string, number>();

  let kingTargetId: string | null = null;
  let kingRetargetTimer = 0;
  let kingStunImmuneTimer = 0;
  let kingGrabTimer = 0; // dash + grace window during which contact captures
  let coinSpawnTimer = 0.4;
  let goldenSpawnTimer = 6;

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    captures[p.playerId] = 0;
    coinsCollected[p.playerId] = 0;
    rescues[p.playerId] = 0;
    dashCooldowns[p.playerId] = 0;
    dashActive[p.playerId] = 0;
    dashBuffers[p.playerId] = 0;
    dashImmune[p.playerId] = 0;
    invulnTimers[p.playerId] = 0;
    trailTimers[p.playerId] = 0;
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

  arena.camera.position.set(0, 13.2, 13.0);
  arena.camera.lookAt(0, 0.1, 0);

  const dashCooldownMax = (actor: MinigameActor) =>
    isKing(actor) ? KING_DASH_COOLDOWN : CHALLENGER_DASH_COOLDOWN;
  const isCaged = (actor: MinigameActor) =>
    (cages.get(actor.participant.playerId)?.timer ?? 0) > 0;

  function setStatus(tag: string, seconds: number): void {
    statusTag = tag;
    statusTagTimer = seconds;
  }

  function addScore(actor: MinigameActor, points: number): void {
    scores[actor.participant.playerId] += points;
  }

  function releaseFromCage(actor: MinigameActor, toCorner: boolean): void {
    const cage = cages.get(actor.participant.playerId)!;
    cage.timer = 0;
    cage.group.visible = false;
    if (toCorner) {
      const [sx, sy, sz] = cornerSpawn(actor.participant.slotIndex, BOUND_X - 1.15, BOUND_Z - 1.0);
      actor.group.position.set(sx, sy, sz);
      actor.headingYaw = Math.atan2(-sx, -sz);
    }
    actor.vx = 0;
    actor.vz = 0;
    actor.stunTimer = 0;
  }

  function captureChallenger(actor: MinigameActor): void {
    const cage = cages.get(actor.participant.playerId)!;
    cage.timer = CAGE_TIME;
    cage.dropTimer = 0.32;
    cage.group.position.set(actor.group.position.x, 2.6, actor.group.position.z);
    cage.group.visible = true;
    actor.vx = 0;
    actor.vz = 0;
    dashActive[actor.participant.playerId] = 0;
    addScore(kingActor, CAPTURE_POINTS);
    captures[kingParticipant.playerId] += 1;
    shakeTime = 0.16;
    feedback.success(kingActor);
    arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.9, 0)), SOLO_COLOR, 16);
    arena.emitEffect('mg-eliminate', actor.group.position.clone().add(new THREE.Vector3(0, 0.8, 0)), actor.participant.colorHex);
    audioManager.play('hammer-slam');
    setStatus(
      `👑 王者抓到 ${actor.participant.name}！+${CAPTURE_POINTS}，隊友快去救援！`,
      1.8,
    );
    // Whole team caged: bonus + everyone back to corners, hunt restarts.
    if (challengerActors.every(isCaged)) {
      addScore(kingActor, ALL_CAGED_BONUS);
      setStatus(`👑 三位挑戰者全被關籠！王者 +${ALL_CAGED_BONUS}，全員回角落重來！`, 2.4);
      audioManager.play('celebrate');
      arena.emitEffect('confetti', kingActor.group.position.clone().add(new THREE.Vector3(0, 1.6, 0)), SOLO_COLOR);
      for (const a of challengerActors) {
        releaseFromCage(a, true);
        invulnTimers[a.participant.playerId] = 2;
      }
    }
  }

  // ---------- AI ----------
  const aiSpeedFactor = (actor: MinigameActor) => {
    const diff = actor.participant.aiDifficulty;
    return diff === 'hard' ? 1.02 : diff === 'normal' ? 0.97 : 0.9;
  };

  function steerKingAi(dt: number): { mx: number; mz: number; wantDash: boolean } {
    const pos = kingActor.group.position;
    const diff = kingActor.participant.aiDifficulty;
    kingRetargetTimer -= dt;
    let target = challengerActors.find(
      (a) => a.participant.playerId === kingTargetId && !isCaged(a) && invulnTimers[a.participant.playerId] <= 0,
    );
    if (!target || kingRetargetTimer <= 0) {
      kingRetargetTimer = diff === 'hard' ? 0.45 : diff === 'normal' ? 0.7 : 1.0;
      // Cage guard: whoever is about to rescue is the priority intercept.
      const caged = challengerActors.filter(isCaged);
      let rescuerId: string | null = null;
      if (caged.length > 0) {
        let bestD = Infinity;
        for (const a of challengerActors) {
          if (isCaged(a)) continue;
          for (const c of caged) {
            const d = a.group.position.distanceTo(c.group.position);
            if (d < bestD) {
              bestD = d;
              rescuerId = a.participant.playerId;
            }
          }
        }
        if (bestD > 3.6) rescuerId = null;
      }
      let bestVal = -Infinity;
      for (const a of challengerActors) {
        if (isCaged(a) || invulnTimers[a.participant.playerId] > 0.4) continue;
        const d = pos.distanceTo(a.group.position);
        const wallDist = Math.min(
          BOUND_X - Math.abs(a.group.position.x),
          BOUND_Z - Math.abs(a.group.position.z),
        );
        let val = -d * 1.05 + Math.random() * (diff === 'easy' ? 2.2 : 0.8);
        val += Math.max(0, 2.2 - wallDist) * 0.9; // cornered = weakest
        if (dashCooldowns[a.participant.playerId] > 0.5) val += 0.9; // no roll left
        if (a.participant.playerId === rescuerId) val += 2.6; // stop the rescue
        if (val > bestVal) {
          bestVal = val;
          target = a;
        }
      }
      kingTargetId = target?.participant.playerId ?? null;
    }
    if (!target) {
      const toCenter = dirTo(pos.x, pos.z, 0, 0);
      return { mx: toCenter.x * 0.6, mz: toCenter.z * 0.6, wantDash: false };
    }
    // Intercept where the target is heading, not where they are.
    const d = pos.distanceTo(target.group.position);
    const lead = diff === 'hard' ? 0.55 : diff === 'normal' ? 0.4 : 0.2;
    const aimX = target.group.position.x + target.vx * (d / KING_SPEED) * lead;
    const aimZ = target.group.position.z + target.vz * (d / KING_SPEED) * lead;
    const dir = dirTo(pos.x, pos.z, aimX, aimZ);
    const avoid = obstacleAvoidance(pos.x, pos.z, HEDGES, [FOUNTAIN]);
    let mx = dir.x + avoid.x;
    let mz = dir.z + avoid.z;
    const len = Math.hypot(mx, mz) || 1;
    mx = (mx / len) * aiSpeedFactor(kingActor);
    mz = (mz / len) * aiSpeedFactor(kingActor);

    // Dash-grab when in range and the target can't simply roll through it.
    let wantDash = false;
    const targetDashing = dashActive[target.participant.playerId] > 0;
    if (
      dashCooldowns[kingParticipant.playerId] <= 0 &&
      invulnTimers[target.participant.playerId] <= 0 &&
      dashImmune[target.participant.playerId] <= 0 &&
      d > 1.2 && d < (diff === 'hard' ? 3.8 : 3.5)
    ) {
      const dashRate = diff === 'hard' ? 3.4 : diff === 'normal' ? 2.3 : 1.4;
      // Easier AI wastes grabs on a target already rolling away.
      if ((!targetDashing || diff === 'easy') && Math.random() < dashRate * dt) {
        wantDash = true;
      }
    }
    return { mx, mz, wantDash };
  }

  function steerChallengerAi(
    actor: MinigameActor,
    dt: number,
  ): { mx: number; mz: number; wantDash: boolean } {
    const pid = actor.participant.playerId;
    const pos = actor.group.position;
    const diff = actor.participant.aiDifficulty;
    const kingPos = kingActor.group.position;
    const kingDist = pos.distanceTo(kingPos);
    const kingDashing = dashActive[kingParticipant.playerId] > 0;
    const kingStunned = kingActor.stunTimer > 0;
    const dashReady = dashCooldowns[pid] <= 0;

    // Rescue role: nearest free challenger to a cage goes for it; the
    // others keep earning / drawing the 王者 away (spread, don't queue).
    const cagedMates = challengerActors.filter((a) => a !== actor && isCaged(a));
    let rescueTarget: MinigameActor | null = null;
    if (cagedMates.length > 0) {
      const nearestCage = cagedMates.reduce((best, a) =>
        pos.distanceTo(a.group.position) < pos.distanceTo(best.group.position) ? a : best,
      );
      const myDist = pos.distanceTo(nearestCage.group.position);
      const iAmNearest = challengerActors.every(
        (a) =>
          a === actor || isCaged(a) ||
          a.group.position.distanceTo(nearestCage.group.position) >= myDist - 0.4,
      );
      if (iAmNearest) rescueTarget = nearestCage;
    }

    let goalX: number;
    let goalZ: number;
    let goalWeight = 1;
    if (rescueTarget) {
      goalX = rescueTarget.group.position.x;
      goalZ = rescueTarget.group.position.z;
      goalWeight = 1.25;
    } else {
      // Coin target with claim penalties so the three spread out.
      // Periodic retarget lets a fresh golden coin divert the AI.
      let target = coins.find((c) => c.id === aiCoinTarget.get(pid) && c.active) ?? null;
      const retargetTimer = (aiRetargetTimers.get(pid) ?? 0) - dt;
      if (!target || retargetTimer <= 0) {
        aiRetargetTimers.set(pid, diff === 'hard' ? 0.5 : diff === 'normal' ? 0.8 : 1.2);
        let bestScore = -Infinity;
        for (const c of coins) {
          if (!c.active) continue;
          const dist = Math.hypot(c.x - pos.x, c.z - pos.z);
          let claimed = 0;
          for (const other of challengerActors) {
            if (other === actor || isCaged(other)) continue;
            if (aiCoinTarget.get(other.participant.playerId) === c.id) claimed += 2.4;
            const od = Math.hypot(c.x - other.group.position.x, c.z - other.group.position.z);
            if (od < dist - 1.2) claimed += 1.2;
          }
          const kingNearCoin = Math.hypot(c.x - kingPos.x, c.z - kingPos.z);
          const danger = kingStunned ? 0 : Math.max(0, 3.4 - kingNearCoin) * 1.1;
          const value = c.golden ? GOLDEN_COIN_POINTS : COIN_POINTS;
          const score = value * 2.6 - dist - claimed - danger + Math.random() * 1.1;
          if (score > bestScore) {
            bestScore = score;
            target = c;
          }
        }
        aiCoinTarget.set(pid, target?.id ?? -1);
      }
      if (target) {
        goalX = target.x;
        goalZ = target.z;
      } else {
        // No coins: hold a spread-out waiting spot away from teammates.
        const slot = Math.min(Math.max(actor.participant.slotIndex, 0), 3);
        const [wx, , wz] = cornerSpawn(slot, BOUND_X - 2.4, BOUND_Z - 1.9);
        goalX = wx;
        goalZ = wz;
        goalWeight = 0.55;
      }
    }

    const toGoal = dirTo(pos.x, pos.z, goalX, goalZ);
    let mx = toGoal.x * goalWeight;
    let mz = toGoal.z * goalWeight;

    // Flee the 王者, harder when he is dashing at me; slide along walls
    // instead of pinning ourselves into a corner.
    if (!kingStunned && kingDist < 4.6) {
      const away = dirTo(kingPos.x, kingPos.z, pos.x, pos.z);
      const kingHeadingX = Math.sin(kingActor.headingYaw);
      const kingHeadingZ = Math.cos(kingActor.headingYaw);
      const aimedAtMe = kingHeadingX * away.x + kingHeadingZ * away.z;
      let fleeWeight = Math.max(0, (4.6 - kingDist) / 4.6) * (diff === 'easy' ? 1.5 : 2.1);
      if (kingDashing && aimedAtMe > 0.45) fleeWeight += 1.6;
      if (rescueTarget && cages.get(rescueTarget.participant.playerId)!.timer < 1.6) {
        fleeWeight *= 0.35; // desperate last-second rescue
      }
      mx += away.x * fleeWeight;
      mz += away.z * fleeWeight;
      const nearWallX = BOUND_X - Math.abs(pos.x) < 1.3;
      const nearWallZ = BOUND_Z - Math.abs(pos.z) < 1.3;
      if (nearWallX || nearWallZ) {
        // Tangential escape along the wall, away from the 王者 side.
        const tangentSign = Math.sign(away.x * away.z || 1);
        mx += -away.z * tangentSign * 0.9;
        mz += away.x * tangentSign * 0.9;
      }
    }

    // Separation from teammates (spread out, don't offer a double grab).
    for (const mate of challengerActors) {
      if (mate === actor || isCaged(mate)) continue;
      const d = pos.distanceTo(mate.group.position);
      if (d > 0.001 && d < 1.9) {
        const away = dirTo(mate.group.position.x, mate.group.position.z, pos.x, pos.z);
        mx += away.x * ((1.9 - d) / 1.9) * 0.8;
        mz += away.z * ((1.9 - d) / 1.9) * 0.8;
      }
    }

    const avoid = obstacleAvoidance(pos.x, pos.z, HEDGES, [FOUNTAIN]);
    mx += avoid.x;
    mz += avoid.z;
    const len = Math.hypot(mx, mz) || 1;
    const speedScale = aiSpeedFactor(actor);
    mx = (mx / len) * speedScale;
    mz = (mz / len) * speedScale;

    // Dash decisions: escape roll, or flank-stun the 王者.
    let wantDash = false;
    if (dashReady && !isCaged(actor)) {
      const away = dirTo(kingPos.x, kingPos.z, pos.x, pos.z);
      const kingHeadingX = Math.sin(kingActor.headingYaw);
      const kingHeadingZ = Math.cos(kingActor.headingYaw);
      const aimedAtMe = kingHeadingX * away.x + kingHeadingZ * away.z;
      if (kingDashing && kingDist < 2.9 && aimedAtMe > 0.5) {
        // Roll sideways+away through the grab (i-frames), reaction by level.
        const reactRate = diff === 'hard' ? 8.5 : diff === 'normal' ? 5.0 : 2.4;
        if (Math.random() < reactRate * dt) {
          wantDash = true;
          const side = Math.sign(away.x * kingHeadingZ - away.z * kingHeadingX || 1);
          mx = away.x * 0.75 + -away.z * side * 0.85;
          mz = away.z * 0.75 + away.x * side * 0.85;
        }
      } else if (
        diff !== 'easy' &&
        !kingDashing && !kingStunned && kingStunImmuneTimer <= 0 &&
        kingDist > 1.7 && kingDist < 3.5 &&
        kingTargetId !== pid && // he is busy chasing a teammate: 圍攻 him
        aimedAtMe < 0.15 // his back/side is to me
      ) {
        const flankRate = diff === 'hard' ? 1.5 : 0.8;
        if (Math.random() < flankRate * dt) {
          wantDash = true;
          const toKing = dirTo(pos.x, pos.z, kingPos.x + kingActor.vx * 0.18, kingPos.z + kingActor.vz * 0.18);
          mx = toKing.x;
          mz = toKing.z;
        }
      } else if (rescueTarget && kingDist > 3.4 && toGoal.d > 2.6 && diff === 'hard') {
        if (Math.random() < 1.2 * dt) wantDash = true; // hurry to the cage
      }
    }
    return { mx, mz, wantDash };
  }

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    callbacks.onHudUpdate({
      timeRemainingSec: 0,
      scores: { ...scores },
      eliminatedIds: challengerActors.filter(isCaged).map((a) => a.participant.playerId),
      statusTag: '時間到！王者追捕結束！',
      objectiveLabel: kingScoreLabel(participants, scores),
    });
    const results: MinigameScoreEntry[] = participants.map((p) => ({
      playerId: p.playerId,
      score: scores[p.playerId] ?? 0,
      tieBreaker:
        (captures[p.playerId] ?? 0) * 100 +
        (rescues[p.playerId] ?? 0) * 10 +
        (coinsCollected[p.playerId] ?? 0),
    }));
    callbacks.onFinish(results);
  }

  // Opening coins so the countdown scene already reads clearly.
  for (let i = 0; i < 4; i++) {
    const slot = coins.find((c) => !c.golden && !c.active);
    if (slot) placeCoin(slot);
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;

    // Camera: fixed wide shot, slight drift toward a lone human.
    let camX = 0;
    if (humanParticipants.length === 1) {
      const human = actors.find((a) => a.participant.controlType === 'human');
      if (human) camX = human.group.position.x * 0.14;
    }
    const shake = shakeTime > 0
      ? new THREE.Vector3((Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.14, 0)
      : new THREE.Vector3();
    if (shakeTime > 0) shakeTime -= dt;
    arena.camera.position.lerp(
      new THREE.Vector3(camX, 13.2, 13.0).add(shake),
      1 - Math.exp(-5 * dt),
    );
    arena.camera.lookAt(camX, 0.1, 0);

    // Ambient animation (runs during countdown too; no gameplay yet).
    crown.rotation.y = Math.sin(elapsed * 1.6) * 0.14;
    crown.position.y = 1.86 + Math.sin(elapsed * 2.4) * 0.03;
    fountainSpout.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.18);
    fountainWater.rotation.y = elapsed * 0.7;
    for (const coin of coins) {
      if (!coin.active) continue;
      if (coin.popTimer > 0) {
        coin.popTimer -= dt;
        const k = 1 - Math.max(0, coin.popTimer) / 0.25;
        coin.group.scale.setScalar(0.2 + 0.8 * k);
      }
      coin.group.rotation.y = elapsed * 3.2 + coin.id;
      coin.group.position.y = 0.62 + Math.sin(elapsed * 3 + coin.id * 1.7) * 0.09;
    }
    for (const cage of cages.values()) {
      if (cage.timer <= 0) continue;
      if (cage.dropTimer > 0) {
        cage.dropTimer -= dt;
        const k = 1 - Math.max(0, cage.dropTimer) / 0.32;
        cage.group.position.y = 2.6 * (1 - k * k);
      } else {
        cage.group.position.y = 0;
      }
      const frac = Math.max(0, cage.timer / CAGE_TIME);
      cage.barFill.scale.x = Math.max(0.001, frac);
      cage.barFill.position.x = -0.525 + frac * 0.525;
      cage.barGroup.quaternion.copy(arena.camera.quaternion);
    }

    if (!running) return;

    dt = Math.min(dt, timeLeft);
    timeLeft = Math.max(0, timeLeft - dt);
    if (statusTagTimer > 0) {
      statusTagTimer -= dt;
      if (statusTagTimer <= 0) statusTag = null;
    }
    if (kingStunImmuneTimer > 0) kingStunImmuneTimer -= dt;
    if (kingGrabTimer > 0) kingGrabTimer -= dt;
    for (const [key, t] of pairBounceCooldowns) {
      if (t - dt <= 0) pairBounceCooldowns.delete(key);
      else pairBounceCooldowns.set(key, t - dt);
    }

    // Coin spawning.
    coinSpawnTimer -= dt;
    const activeCoins = coins.filter((c) => c.active && !c.golden).length;
    if (coinSpawnTimer <= 0) {
      coinSpawnTimer = COIN_SPAWN_INTERVAL;
      if (activeCoins < COIN_MAX_ACTIVE && timeLeft > 2) {
        const slot = coins.find((c) => !c.golden && !c.active);
        if (slot) placeCoin(slot);
      }
    }
    if (!goldenCoin.active) {
      goldenSpawnTimer -= dt;
      if (goldenSpawnTimer <= 0 && timeLeft > 9) {
        placeCoin(goldenCoin);
        goldenCoin.lifeTimer = GOLDEN_COIN_LIFE;
        setStatus(`✨ 金色大金幣出現！挑戰者撿到 +${GOLDEN_COIN_POINTS}！`, 1.8);
        arena.spawnBurst(new THREE.Vector3(goldenCoin.x, 0.9, goldenCoin.z), '#FFC21F', 14);
        if (humanParticipants.length > 0) audioManager.play('star');
      }
    } else {
      goldenCoin.lifeTimer -= dt;
      if (goldenCoin.lifeTimer <= 0) {
        goldenCoin.active = false;
        goldenCoin.group.visible = false;
        goldenSpawnTimer = GOLDEN_COIN_INTERVAL + Math.random() * 3;
      }
    }

    // Cage timers: rescue window, then expiry sends them to their corner.
    for (const actor of challengerActors) {
      const cage = cages.get(actor.participant.playerId)!;
      if (cage.timer <= 0) continue;
      cage.timer -= dt;
      arena.setActorAnimation(actor, 'sad');
      feedback.update(actor, dt, 0.15, 1);
      if (cage.timer <= 0) {
        addScore(kingActor, CAGE_EXPIRE_POINTS);
        setStatus(
          `🔒 ${actor.participant.name} 沒被救出！王者 +${CAGE_EXPIRE_POINTS}，回角落重生`,
          1.8,
        );
        arena.spawnBurst(actor.group.position.clone().add(new THREE.Vector3(0, 0.8, 0)), SOLO_COLOR, 12);
        releaseFromCage(actor, true);
        invulnTimers[actor.participant.playerId] = 2;
        if (actor.participant.controlType === 'human') audioManager.play('fall');
      }
    }

    // ----- Movement & dash -----
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const king = isKing(actor);
      const isHuman = actor.participant.controlType === 'human';

      if (dashCooldowns[pid] > 0) {
        dashCooldowns[pid] -= dt;
        if (dashCooldowns[pid] <= 0 && !isCaged(actor)) {
          feedback.ready(actor);
          if (isHuman) audioManager.play('tap');
        }
      }
      if (dashActive[pid] > 0) dashActive[pid] -= dt;
      if (dashImmune[pid] > 0) dashImmune[pid] -= dt;
      if (invulnTimers[pid] > 0) invulnTimers[pid] -= dt;

      if (isCaged(actor)) continue; // frozen in the cage

      let mx = 0;
      let mz = 0;
      let wantDash = false;
      if (isHuman) {
        const input = humanInputs.get(pid) ?? { moveX: 0, moveY: 0, actionTriggerCount: 0 };
        const prevAct = lastActionCounts.get(pid) ?? 0;
        wantDash = input.actionTriggerCount > prevAct;
        lastActionCounts.set(pid, input.actionTriggerCount);
        mx = input.moveX;
        mz = input.moveY;
      } else if (king) {
        const ai = steerKingAi(dt);
        mx = ai.mx;
        mz = ai.mz;
        wantDash = ai.wantDash;
      } else {
        const ai = steerChallengerAi(actor, dt);
        mx = ai.mx;
        mz = ai.mz;
        wantDash = ai.wantDash;
      }

      if (isHuman && wantDash && (dashCooldowns[pid] > 0.16 || actor.stunTimer > 0.16)) {
        if (feedback.denied(actor)) audioManager.play('back');
        setStatus(
          actor.stunTimer > 0.16
            ? `${actor.participant.name} 被暈住了，稍等一下！`
            : `${king ? '撲抓' : '翻滾'}還沒好（${dashCooldowns[pid].toFixed(1)} 秒）！`,
          0.75,
        );
      }
      if (wantDash) dashBuffers[pid] = 0.14;
      else if (dashBuffers[pid] > 0) dashBuffers[pid] -= dt;

      if (actor.stunTimer > 0) {
        actor.stunTimer -= dt;
        if (actor.stunTimer <= 0 && king) kingStunImmuneTimer = KING_STUN_IMMUNE;
        actor.vx *= Math.exp(-3.2 * dt);
        actor.vz *= Math.exp(-3.2 * dt);
        arena.setActorAnimation(actor, 'surprise');
      } else {
        const len = Math.hypot(mx, mz);
        if (len > 0.08) {
          const nx = mx / Math.max(1, len);
          const nz = mz / Math.max(1, len);
          const against = actor.vx * nx + actor.vz * nz < 0 ? 1.6 : 1;
          const accel = king ? 30 : 26;
          actor.vx += nx * accel * against * dt;
          actor.vz += nz * accel * against * dt;
          if (dashActive[pid] <= 0) actor.headingYaw = Math.atan2(nx, nz);
        }
        const friction = dashActive[pid] > 0 ? 1.4 : 4.8;
        actor.vx *= Math.exp(-friction * dt);
        actor.vz *= Math.exp(-friction * dt);

        if (dashBuffers[pid] > 0 && dashCooldowns[pid] <= 0) {
          dashBuffers[pid] = 0;
          dashCooldowns[pid] = dashCooldownMax(actor);
          dashActive[pid] = king ? KING_DASH_TIME : CHALLENGER_DASH_TIME;
          if (king) kingGrabTimer = KING_DASH_TIME + GRAB_GRACE;
          else dashImmune[pid] = DASH_IMMUNE_TIME;
          trailTimers[pid] = 0;
          const dashYaw = len > 0.25 ? Math.atan2(mx, mz) : actor.headingYaw;
          actor.headingYaw = dashYaw;
          const dashSpeed = king ? KING_DASH_SPEED : CHALLENGER_DASH_SPEED;
          actor.vx = Math.sin(dashYaw) * dashSpeed;
          actor.vz = Math.cos(dashYaw) * dashSpeed;
          feedback.success(actor);
          arena.spawnBurst(
            actor.group.position.clone().add(new THREE.Vector3(0, 0.4, 0)),
            king ? SOLO_COLOR : actor.participant.colorHex,
            11,
          );
          if (isHuman) audioManager.play('boost');
        }
      }

      const maxSpd = dashActive[pid] > 0
        ? (king ? KING_DASH_SPEED : CHALLENGER_DASH_SPEED) + 0.4
        : king ? KING_SPEED : CHALLENGER_SPEED;
      const spd = Math.hypot(actor.vx, actor.vz);
      if (spd > maxSpd && actor.stunTimer <= 0) {
        actor.vx = (actor.vx / spd) * maxSpd;
        actor.vz = (actor.vz / spd) * maxSpd;
      }

      actor.group.position.x += actor.vx * dt;
      actor.group.position.z += actor.vz * dt;
      actor.group.position.x = THREE.MathUtils.clamp(actor.group.position.x, -BOUND_X, BOUND_X);
      actor.group.position.z = THREE.MathUtils.clamp(actor.group.position.z, -BOUND_Z, BOUND_Z);
      const bodyRadius = king ? 0.62 : 0.46;
      resolveRectObstacles(actor.group.position, bodyRadius, HEDGES);
      resolveCircleObstacle(actor.group.position, bodyRadius, FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.r);
      actor.group.position.y = 0.06;

      if (actor.stunTimer <= 0) {
        arena.setActorAnimation(actor, spd > 3.4 ? 'run' : spd > 0.45 ? 'walk' : 'idle');
      }
      if (dashActive[pid] > 0) {
        trailTimers[pid] -= dt;
        if (trailTimers[pid] <= 0) {
          trailTimers[pid] = 0.04;
          arena.spawnBurst(
            actor.group.position.clone().add(new THREE.Vector3(0, 0.35, 0)),
            king ? SOLO_COLOR : actor.participant.colorHex,
            3,
          );
        }
      }
      // Foot ring = dash cooldown meter; invulnerability pulses as base.
      const baseScale = (king ? KING_SCALE : 1) *
        (invulnTimers[pid] > 0 ? 1.25 + Math.sin(elapsed * 20) * 0.2 : 1);
      feedback.update(actor, dt, 1 - Math.max(0, dashCooldowns[pid]) / dashCooldownMax(actor), baseScale);
    }

    // ----- 王者 vs challenger contact: grab / flank stun / body push -----
    const kingPos = kingActor.group.position;
    const kingGrabbing = kingGrabTimer > 0 && kingActor.stunTimer <= 0;
    for (const actor of challengerActors) {
      if (isCaged(actor)) continue;
      const pid = actor.participant.playerId;
      const pos = actor.group.position;
      const dx = pos.x - kingPos.x;
      const dz = pos.z - kingPos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.001) continue;
      const nx = dx / d;
      const nz = dz / d;

      // Dash-grab capture (challenger roll i-frames / respawn invuln dodge it).
      if (
        kingGrabbing && d < GRAB_RADIUS &&
        invulnTimers[pid] <= 0 && dashImmune[pid] <= 0
      ) {
        captureChallenger(actor);
        continue;
      }

      // Challenger dash into the 王者: side/back stuns him, front bounces off.
      if (dashActive[pid] > 0 && d < 1.08 && dashActive[kingParticipant.playerId] <= 0) {
        const pairKey = `flank|${pid}`;
        if (!pairBounceCooldowns.has(pairKey)) {
          pairBounceCooldowns.set(pairKey, 0.5);
          const kingFacingX = Math.sin(kingActor.headingYaw);
          const kingFacingZ = Math.cos(kingActor.headingYaw);
          const fromFront = nx * kingFacingX + nz * kingFacingZ;
          dashActive[pid] = 0;
          if (fromFront < 0.25 && kingStunImmuneTimer <= 0 && kingActor.stunTimer <= 0) {
            kingActor.stunTimer = KING_STUN_TIME;
            kingActor.vx *= 0.25;
            kingActor.vz *= 0.25;
            addScore(actor, FLANK_POINTS);
            actor.vx = nx * 6.5;
            actor.vz = nz * 6.5;
            shakeTime = 0.12;
            feedback.success(actor);
            arena.spawnBurst(kingPos.clone().add(new THREE.Vector3(0, 1.7, 0)), '#FFD21F', 14);
            arena.emitEffect('mg-score', kingPos.clone().add(new THREE.Vector3(0, 1.2, 0)), actor.participant.colorHex);
            audioManager.play('confirm');
            setStatus(`💫 ${actor.participant.name} 偷襲暈王者 +${FLANK_POINTS}！快跑/快救人！`, 1.6);
          } else {
            actor.vx = nx * 7.5;
            actor.vz = nz * 7.5;
            arena.spawnBurst(pos.clone().add(new THREE.Vector3(0, 0.7, 0)), '#FFFFFF', 7);
            if (actor.participant.controlType === 'human') {
              audioManager.play('hit');
              setStatus(
                kingStunImmuneTimer > 0 || kingActor.stunTimer > 0
                  ? '王者剛被暈過，暫時免疫偷襲！'
                  : '正面撞王者沒用，要從側面或背後衝刺！',
                1.2,
              );
            }
          }
          continue;
        }
      }

      // Body separation: the bigger 王者 shoves challengers aside.
      const minDist = 0.62 + 0.46;
      if (d < minDist) {
        const overlap = minDist - d;
        pos.x += nx * overlap * 0.82;
        pos.z += nz * overlap * 0.82;
        kingPos.x -= nx * overlap * 0.18;
        kingPos.z -= nz * overlap * 0.18;
        pos.x = THREE.MathUtils.clamp(pos.x, -BOUND_X, BOUND_X);
        pos.z = THREE.MathUtils.clamp(pos.z, -BOUND_Z, BOUND_Z);
      }
    }

    // Challenger-challenger soft separation + rescues.
    for (let i = 0; i < challengerActors.length; i++) {
      const a = challengerActors[i];
      for (let j = i + 1; j < challengerActors.length; j++) {
        const b = challengerActors[j];
        if (isCaged(a) || isCaged(b)) continue;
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
    for (const caged of challengerActors) {
      if (!isCaged(caged)) continue;
      for (const rescuer of challengerActors) {
        if (rescuer === caged || isCaged(rescuer)) continue;
        const d = rescuer.group.position.distanceTo(caged.group.position);
        if (d > RESCUE_RADIUS) continue;
        addScore(rescuer, RESCUE_POINTS);
        rescues[rescuer.participant.playerId] += 1;
        releaseFromCage(caged, false);
        invulnTimers[caged.participant.playerId] = 1.6;
        feedback.success(rescuer);
        arena.spawnBurst(caged.group.position.clone().add(new THREE.Vector3(0, 0.9, 0)), TEAM_COLORS[1], 15);
        arena.emitEffect('sparkle', caged.group.position.clone().add(new THREE.Vector3(0, 1.0, 0)), rescuer.participant.colorHex);
        audioManager.play('score');
        setStatus(
          `🛟 ${rescuer.participant.name} 救出 ${caged.participant.name} +${RESCUE_POINTS}！`,
          1.7,
        );
        break;
      }
    }

    // ----- Coin pickup (challengers only) -----
    for (const coin of coins) {
      if (!coin.active) continue;
      let winner: MinigameActor | null = null;
      let winnerD = Infinity;
      for (const actor of challengerActors) {
        if (isCaged(actor)) continue;
        const d = Math.hypot(actor.group.position.x - coin.x, actor.group.position.z - coin.z);
        if (d < 0.88 && d < winnerD) {
          winnerD = d;
          winner = actor;
        }
      }
      if (!winner) continue;
      coin.active = false;
      coin.group.visible = false;
      const points = coin.golden ? GOLDEN_COIN_POINTS : COIN_POINTS;
      addScore(winner, points);
      coinsCollected[winner.participant.playerId] += 1;
      arena.spawnBurst(new THREE.Vector3(coin.x, 0.8, coin.z), '#FFD21F', coin.golden ? 16 : 8);
      if (coin.golden) {
        goldenSpawnTimer = GOLDEN_COIN_INTERVAL + Math.random() * 3;
        arena.emitEffect('coin-gain', new THREE.Vector3(coin.x, 1.0, coin.z), winner.participant.colorHex);
        setStatus(`🪙 ${winner.participant.name} 撿到金色大金幣 +${points}！`, 1.6);
        audioManager.play('coin');
      } else if (winner.participant.controlType === 'human') {
        audioManager.play('coin');
      }
    }

    if (elapsed - lastHudEmit > 0.1 || timeLeft <= 0) {
      lastHudEmit = elapsed;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        eliminatedIds: challengerActors.filter(isCaged).map((a) => a.participant.playerId),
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
        eliminatedIds: [],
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
