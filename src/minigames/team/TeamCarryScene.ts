import * as THREE from 'three';
import { audioManager } from '../../audio/AudioManager';
import type { GameSettings } from '../../core/types';
import type {
  MinigameControlInput,
  MinigameParticipant,
  MinigameSceneCallbacks,
  MinigameSceneHandle,
  MinigameSceneFactory,
} from '../core/types';
import { TEAM_COLORS } from '../core/teamMode';
import { ActionFeedback } from '../scenes/ActionFeedback';
import { MinigameArenaBase, type MinigameActor } from '../scenes/MinigameArenaBase';
import {
  balloon,
  barrel,
  box,
  cloudRing,
  cone,
  crate,
  cyl,
  flag,
  hills,
  mushroom,
  ringTrim,
  sphere,
  star,
  torus,
  tree,
} from '../scenes/DecorKit';

/**
 * 雙人搬運大作戰 — a minigame designed from the ground up for 2v2.
 *
 * Contract: exactly 4 participants, teamIndex 0 (紅隊, base west) /
 * 1 (藍隊, base east), two each. The scene reports *personal*
 * contribution points; the infrastructure sums teammates into the team
 * total, so scoring is split on purpose (see below).
 *
 * One heavy treasure at a time spawns mid-field. It is genuinely too
 * heavy for one player:
 *   - solo grab: you can only drag it at a crawl (0.55 u/s), tilted,
 *     and a solo delivery pays only half its value.
 *   - both teammates grab: it lifts, moves at full speed, and its
 *     velocity is the *average of both players' stick inputs* — push
 *     together and it flies (alignment bonus), push against each
 *     other and it stalls. Steering is a two-person job.
 *   - opponents dash-tackle a carrier to make the team drop it, then
 *     both of them grab it and haul it to their own base.
 *
 * Scoring (personal points, summed per team by the infrastructure):
 *   - delivery value (6 / 8 / 10 by treasure) split equally between
 *     everyone who carried ≥0.7s on that trip — normally both of you.
 *   - +1 each "默契獎勵" if the pair pushed in sync for ≥1.5s.
 *   - +1 to a tackler who makes the enemy drop the treasure.
 *
 * One action button: near the treasure = grab / join your teammate,
 * while carrying = let go, otherwise = dash (tackle if you hit an
 * enemy carrier).
 */

const MATCH_DURATION = 50;
const BOUND_X = 7.9;
const BOUND_Z = 4.9;
const BASE_X = 6.95;
const BASE_RADIUS = 1.5;
const GRAB_RANGE = 1.7;
const TETHER_BREAK = 2.75;
const DASH_COOLDOWN = 1.6;
const GRAB_COOLDOWN = 0.4;
const SOLO_DRAG_SPEED = 0.55;

// Spawn corners match joystick corners (camera looks from +Z, so screen
// bottom = +Z): P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right.
// Keyed by slotIndex, not by team — corner pads wear the team colour.
const SPAWN_BY_SLOT: [number, number][] = [
  [-6.7, 3.8],
  [6.7, 3.8],
  [-6.7, -3.8],
  [6.7, -3.8],
];

const OBSTACLES: { x: number; z: number; r: number }[] = [
  { x: -2.9, z: 0, r: 0.95 },
  { x: 2.9, z: 0, r: 0.95 },
  { x: 0, z: -3.45, r: 0.8 },
  { x: 0, z: 3.45, r: 0.8 },
  { x: -5.1, z: -2.9, r: 0.7 },
  { x: 5.1, z: 2.9, r: 0.7 },
];

interface TreasureKind {
  label: string;
  value: number;
  duoSpeed: number;
}

const TREASURES: TreasureKind[] = [
  { label: '巨型寶石', value: 6, duoSpeed: 4.35 },
  { label: '黃金保險箱', value: 8, duoSpeed: 4.0 },
  { label: '彩虹糖果塔', value: 10, duoSpeed: 3.65 },
];

export const createTeamCarryScene: MinigameSceneFactory = (options) => {
  const { container, settings, callbacks } = options;
  // Defensive normalisation: the contract guarantees 4 players with
  // teamIndex 0/1, but never crash the match if integration slips.
  const participants: MinigameParticipant[] = options.participants.map((p, i) => ({
    ...p,
    teamIndex: p.teamIndex ?? ((i < 2 ? 0 : 1) as 0 | 1),
    isSolo: false,
  }));

  const arena = new MinigameArenaBase({
    container,
    settings,
    skyTop: '#FF9A3D',
    skyBottom: '#FFF0D6',
    fogColor: '#FFD9A8',
    fov: 46,
  });

  const baseX = (team: 0 | 1): number => (team === 0 ? -BASE_X : BASE_X);
  const teamName = (team: 0 | 1): string => (team === 0 ? '紅隊' : '藍隊');

  // ---------- Plaza ----------
  const surround = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(30, 30, 0.4, 40)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#0E9BD8', roughness: 0.3 })),
  );
  surround.position.y = -1.15;
  arena.scene.add(surround);
  arena.scene.add(box(arena, BOUND_X * 2 + 2.6, 0.85, BOUND_Z * 2 + 2.2, '#8A5A33', 0, -0.48, 0, 0.85));
  const plaza = box(arena, BOUND_X * 2 + 1.6, 0.22, BOUND_Z * 2 + 1.6, '#F2D8A7', 0, -0.08, 0, 0.8);
  plaza.castShadow = false;
  arena.scene.add(plaza);
  // Checker tiles + team-tinted halves.
  for (let ix = 0; ix < 10; ix++) {
    for (let iz = 0; iz < 6; iz++) {
      if ((ix + iz) % 2 === 0) continue;
      const tile = box(
        arena, 1.72, 0.03, 1.72, '#EBC98F',
        -7.75 + ix * 1.72, 0.045, -4.3 + iz * 1.72, 0.85,
      );
      tile.castShadow = false;
      arena.scene.add(tile);
    }
  }
  for (const team of [0, 1] as const) {
    const tint = new THREE.Mesh(
      arena.trackGeometry(new THREE.BoxGeometry(BOUND_X, 0.02, BOUND_Z * 2 + 0.6)),
      arena.trackMaterial(new THREE.MeshBasicMaterial({
        color: TEAM_COLORS[team], transparent: true, opacity: 0.08, depthWrite: false,
      })),
    );
    tint.position.set(baseX(team) * 0.5, 0.065, 0);
    arena.scene.add(tint);
  }
  arena.scene.add(ringTrim(arena, 1.9, '#FFFFFF', 0.08, 0.08));
  arena.scene.add(cyl(arena, 0.5, 0.6, 0.1, '#FFD21F', 0, 0.08, 0, 18, 0.4));
  participants.forEach((p) => {
    const [sx, sz] = SPAWN_BY_SLOT[Math.min(Math.max(p.slotIndex, 0), 3)];
    const pad = cyl(arena, 0.85, 0.95, 0.06, TEAM_COLORS[p.teamIndex!], sx, 0.06, sz, 22, 0.5);
    pad.castShadow = false;
    arena.scene.add(pad);
  });

  // Obstacles to steer the heavy load around (collision circles above).
  const crateA = crate(arena, -2.9, 0, 1.5, 0.3);
  const crateB = crate(arena, 2.9, 0, 1.5, -0.25);
  arena.scene.add(crateA, crateB);
  arena.scene.add(barrel(arena, 0, -3.45, '#A9713D', 1.35));
  arena.scene.add(barrel(arena, 0, 3.45, '#8A5A33', 1.35));
  arena.scene.add(mushroom(arena, -5.1, -2.9, '#FF2E54', 1.25));
  arena.scene.add(mushroom(arena, 5.1, 2.9, '#2563EB', 1.25));
  arena.scene.add(tree(arena, -10.8, -4.2, '#2FA85C', 1.1));
  arena.scene.add(tree(arena, 10.8, -4.2, '#3DBE6C', 1.0));
  arena.scene.add(hills(arena, 27, '#7ED491', 6));
  arena.scene.add(balloon(arena, -9, 5.4, -8, '#FFD21F', 1.1));
  arena.scene.add(balloon(arena, 9, 5.8, -8, '#FF4D6D', 1.1));
  arena.scene.add(cloudRing(arena, 19, 6, 10));

  // ---------- Bases (vaults) ----------
  const baseRings: THREE.Mesh[] = [];
  const pileGems: THREE.Group[][] = [[], []];
  const deliveries: [number, number] = [0, 0];
  function buildBase(team: 0 | 1): void {
    const bx = baseX(team);
    const side = Math.sign(bx);
    const color = TEAM_COLORS[team];
    const pad = cyl(arena, BASE_RADIUS, BASE_RADIUS + 0.12, 0.09, color, bx, 0.07, 0, 28, 0.45);
    pad.castShadow = false;
    arena.scene.add(pad);
    const ringGeo = arena.trackGeometry(new THREE.RingGeometry(BASE_RADIUS - 0.16, BASE_RADIUS, 32));
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(
      ringGeo,
      arena.trackMaterial(new THREE.MeshBasicMaterial({
        color: '#FFFFFF', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false,
      })),
    );
    ring.position.set(bx, 0.13, 0);
    arena.scene.add(ring);
    baseRings[team] = ring;
    // Vault arch behind the pad.
    const vault = new THREE.Group();
    vault.add(box(arena, 0.5, 2.5, 0.5, '#5B6472', 0, 1.25, -1.55, 0.55));
    vault.add(box(arena, 0.5, 2.5, 0.5, '#5B6472', 0, 1.25, 1.55, 0.55));
    vault.add(box(arena, 0.55, 0.6, 3.6, color, 0, 2.75, 0, 0.45));
    vault.add(star(arena, -side * 0.34, 2.75, 0, 0.65, '#FFD21F'));
    vault.add(box(arena, 0.34, 1.9, 2.6, '#3A4356', side * 0.32, 0.95, 0, 0.5));
    const dial = cyl(arena, 0.42, 0.42, 0.16, '#FFD21F', side * 0.12, 1.15, 0, 18, 0.3);
    dial.rotation.z = Math.PI / 2;
    vault.add(dial);
    vault.position.set(bx + side * 1.05, 0.03, 0);
    arena.scene.add(vault);
    arena.scene.add(flag(arena, bx + side * 0.6, -2.35, color, 1.05));
    arena.scene.add(flag(arena, bx + side * 0.6, 2.35, color, 1.05));
    // Treasure pile that grows with each delivery.
    for (let i = 0; i < 8; i++) {
      const gem = new THREE.Group();
      const body = new THREE.Mesh(
        arena.trackGeometry(new THREE.OctahedronGeometry(0.34)),
        arena.trackMaterial(new THREE.MeshStandardMaterial({
          color: ['#00C2FF', '#FF4D6D', '#FFD21F', '#4AD968'][i % 4],
          roughness: 0.25, emissive: ['#00C2FF', '#FF4D6D', '#FFD21F', '#4AD968'][i % 4],
          emissiveIntensity: 0.35,
        })),
      );
      body.castShadow = true;
      gem.add(body);
      gem.position.set(
        bx + side * 0.55 + (i % 3 - 1) * 0.42,
        0.32 + Math.floor(i / 3) * 0.42,
        -1.05 + (i % 2) * 0.5 + Math.floor(i / 3) * 0.55,
      );
      gem.rotation.y = i * 0.8;
      gem.visible = false;
      arena.scene.add(gem);
      pileGems[team].push(gem);
    }
  }
  buildBase(0);
  buildBase(1);

  // ---------- Actors ----------
  const spawnCoords: [number, number, number][] = participants.map((p) => {
    const [sx, sz] = SPAWN_BY_SLOT[Math.min(Math.max(p.slotIndex, 0), 3)];
    return [sx, 0.06, sz];
  });
  const actors = arena.spawnActors(participants, spawnCoords, 0.92);
  const feedback = new ActionFeedback(actors);
  const actorById = new Map(actors.map((a) => [a.participant.playerId, a]));
  const teammateOf = (actor: MinigameActor): MinigameActor =>
    actors.find(
      (o) => o !== actor && o.participant.teamIndex === actor.participant.teamIndex,
    ) ?? actor;

  const markers = new Map<string, THREE.Group>();
  for (const actor of actors) {
    const marker = new THREE.Group();
    const chevron = cone(arena, 0.24, 0.42, TEAM_COLORS[actor.participant.teamIndex!], 0, 0, 0, 4);
    chevron.rotation.x = Math.PI;
    marker.add(chevron);
    marker.add(sphere(arena, 0.1, '#FFFFFF', 0, 0.3, 0, 0.35));
    marker.position.y = 2.25;
    actor.group.add(marker);
    markers.set(actor.participant.playerId, marker);
  }

  // ---------- Treasure ----------
  const treasure = new THREE.Group();
  // Pallet + side handles (the two grab points).
  treasure.add(box(arena, 1.5, 0.18, 1.5, '#9A6836', 0, 0.12, 0, 0.8));
  treasure.add(box(arena, 1.62, 0.1, 0.34, '#C68B4E', 0, 0.26, -0.58, 0.8));
  treasure.add(box(arena, 1.62, 0.1, 0.34, '#C68B4E', 0, 0.26, 0.58, 0.8));
  const handleGlows: THREE.Mesh[] = [];
  for (const hz of [-1.08, 1.08]) {
    const bar = cyl(arena, 0.06, 0.06, 1.15, '#FFD21F', 0, 0.62, hz, 10, 0.35);
    bar.rotation.z = Math.PI / 2;
    treasure.add(bar);
    for (const hx of [-0.5, 0.5]) {
      const post = cyl(arena, 0.045, 0.045, 0.72, '#5B6472', hx, 0.36, hz * 0.82, 8, 0.45);
      post.rotation.x = hz > 0 ? 0.42 : -0.42;
      treasure.add(post);
    }
    const glowGeo = arena.trackGeometry(new THREE.RingGeometry(0.5, 0.68, 22));
    glowGeo.rotateX(-Math.PI / 2);
    const glow = new THREE.Mesh(
      glowGeo,
      arena.trackMaterial(new THREE.MeshBasicMaterial({
        color: '#FFFFFF', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false,
      })),
    );
    glow.position.set(0, 0.06, hz);
    treasure.add(glow);
    handleGlows.push(glow);
  }
  // Variant bodies, toggled per spawn.
  const variantGroups: THREE.Group[] = [];
  {
    // Giant gem.
    const g = new THREE.Group();
    const gem = new THREE.Mesh(
      arena.trackGeometry(new THREE.OctahedronGeometry(0.78)),
      arena.trackMaterial(new THREE.MeshStandardMaterial({
        color: '#00C2FF', roughness: 0.18, emissive: '#0090D8', emissiveIntensity: 0.55,
      })),
    );
    gem.position.y = 1.05;
    gem.scale.y = 1.25;
    gem.castShadow = true;
    g.add(gem);
    g.add(torus(arena, 0.62, 0.09, '#FFD21F', 0, 0.42, 0));
    const ring = g.children[g.children.length - 1] as THREE.Mesh;
    ring.rotation.x = Math.PI / 2;
    variantGroups.push(g);
  }
  {
    // Golden safe.
    const g = new THREE.Group();
    g.add(box(arena, 1.25, 1.25, 1.25, '#F5B81F', 0, 0.92, 0, 0.35));
    g.add(box(arena, 1.02, 1.02, 0.12, '#FFD21F', 0, 0.92, 0.66, 0.3));
    const dial = cyl(arena, 0.3, 0.3, 0.18, '#5B6472', 0, 0.98, 0.76, 16, 0.35);
    dial.rotation.x = Math.PI / 2;
    g.add(dial);
    g.add(sphere(arena, 0.11, '#FF2E54', 0, 0.98, 0.88, 0.3));
    for (const [cx, cz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]] as const) {
      g.add(sphere(arena, 0.13, '#FFF3C4', cx, 1.58, cz, 0.3));
    }
    variantGroups.push(g);
  }
  {
    // Rainbow candy tower.
    const g = new THREE.Group();
    const layers: [number, string][] = [[0.72, '#FF4D6D'], [0.56, '#FFD21F'], [0.4, '#4AD968']];
    layers.forEach(([r, color], i) => {
      g.add(cyl(arena, r, r + 0.06, 0.42, color, 0, 0.52 + i * 0.42, 0, 18, 0.45));
    });
    g.add(sphere(arena, 0.24, '#FF2E54', 0, 1.95, 0, 0.3));
    g.add(star(arena, 0, 2.35, 0, 0.55, '#FFD21F'));
    variantGroups.push(g);
  }
  variantGroups.forEach((g, i) => {
    g.visible = i === 0;
    treasure.add(g);
  });
  const treasureShadow = new THREE.Mesh(
    arena.trackGeometry(new THREE.RingGeometry(0.85, 1.05, 26)),
    arena.trackMaterial(new THREE.MeshBasicMaterial({
      color: '#7C4A21', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false,
    })),
  );
  treasureShadow.rotation.x = -Math.PI / 2;
  treasureShadow.position.y = 0.05;
  arena.scene.add(treasureShadow);
  treasure.position.set(0, 0.06, 0);
  arena.scene.add(treasure);

  // Sync meter above the treasure: fills green when both carriers push
  // together, drains red when they fight each other.
  const syncBar = new THREE.Group();
  const syncBg = new THREE.Mesh(
    arena.trackGeometry(new THREE.BoxGeometry(1.5, 0.24, 0.05)),
    arena.trackMaterial(new THREE.MeshBasicMaterial({ color: '#172554', transparent: true, opacity: 0.75 })),
  );
  syncBar.add(syncBg);
  const syncFillMat = arena.trackMaterial(new THREE.MeshBasicMaterial({ color: '#4AD968' }));
  const syncFill = new THREE.Mesh(arena.trackGeometry(new THREE.BoxGeometry(1.38, 0.16, 0.06)), syncFillMat);
  syncFill.position.z = 0.01;
  syncBar.add(syncFill);
  syncBar.visible = false;
  arena.scene.add(syncBar);

  // ---------- Match state ----------
  const scores: Record<string, number> = {};
  const tieBreakers: Record<string, number> = {};
  const dashCd: Record<string, number> = {};
  const grabCd: Record<string, number> = {};
  const dashTimer: Record<string, number> = {};
  const dashDir = new Map<string, { x: number; z: number }>();
  const dashHitDone = new Set<string>();
  const carryTime: Record<string, number> = {};
  const currentInput = new Map<string, { mx: number; mz: number }>();
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    tieBreakers[p.playerId] = 0;
    dashCd[p.playerId] = 0;
    grabCd[p.playerId] = 0;
    dashTimer[p.playerId] = 0;
    carryTime[p.playerId] = 0;
    currentInput.set(p.playerId, { mx: 0, mz: 0 });
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    }
  });
  const humanParticipants = participants.filter((p) => p.controlType === 'human');
  const multiHumanMode = humanParticipants.length > 1;

  let running = false;
  let finished = false;
  let timeLeft = MATCH_DURATION;
  let lastHudEmit = 0;
  let statusTag: string | null = null;
  let statusTagTimer = 0;
  let shakeTime = 0;
  let waitCallCd = 0;

  let treasureIndex = 0;
  let treasureAlive = true;
  let respawnTimer = 0;
  let treasureVx = 0;
  let treasureVz = 0;
  let syncSeconds = 0;
  let alignmentNow = 0;
  const carriers = new Set<string>();
  // After a drop, the team that lost it can't instantly re-grab.
  let grabLockTeam: 0 | 1 | null = null;
  let grabLockTimer = 0;

  actors.forEach((actor, idx) => {
    const sp = spawnCoords[idx];
    actor.group.position.set(sp[0], sp[1], sp[2]);
    actor.headingYaw = Math.atan2(-sp[0], -sp[2]);
    arena.setActorAnimation(actor, 'idle');
  });
  arena.camera.position.set(0, 13.6, 13.4);
  arena.camera.lookAt(0, 0.2, 0);

  function setStatus(tag: string, seconds: number): void {
    statusTag = tag;
    statusTagTimer = seconds;
  }

  function carrierTeam(): 0 | 1 | null {
    for (const pid of carriers) {
      const team = actorById.get(pid)?.participant.teamIndex;
      if (team !== undefined) return team;
    }
    return null;
  }

  function spawnTreasure(first = false): void {
    treasureIndex = first ? 0 : (treasureIndex + 1) % TREASURES.length;
    variantGroups.forEach((g, i) => {
      g.visible = i === treasureIndex;
    });
    let x = 0;
    let z = 0;
    if (!first) {
      for (let attempt = 0; attempt < 12; attempt++) {
        x = (Math.random() * 2 - 1) * 2.1;
        z = (Math.random() * 2 - 1) * 2.4;
        if (OBSTACLES.every((o) => Math.hypot(x - o.x, z - o.z) > o.r + 1.3)) break;
      }
    }
    treasure.position.set(x, 0.06, z);
    treasure.rotation.set(0, Math.random() * Math.PI, 0);
    treasure.visible = true;
    treasureAlive = true;
    treasureVx = 0;
    treasureVz = 0;
    carriers.clear();
    syncSeconds = 0;
    participants.forEach((p) => {
      carryTime[p.playerId] = 0;
    });
    const kind = TREASURES[treasureIndex];
    setStatus(`💎 ${kind.label}出現！價值 ${kind.value} 分，兩人一起抬回基地`, 2.0);
    arena.spawnBurst(new THREE.Vector3(x, 1.2, z), '#FFD21F', 18);
    arena.emitEffect('sparkle', new THREE.Vector3(x, 1.2, z), '#FFD21F');
    if (humanParticipants.length > 0 && !first) audioManager.play('star');
  }

  function releaseCarrier(actor: MinigameActor, announce = false): void {
    if (!carriers.delete(actor.participant.playerId)) return;
    if (announce && actor.participant.controlType === 'human') {
      setStatus(`${actor.participant.name} 放下寶物`, 0.9);
    }
  }

  function tryGrab(actor: MinigameActor): void {
    const pid = actor.participant.playerId;
    const team = actor.participant.teamIndex!;
    const isHuman = actor.participant.controlType === 'human';
    if (!treasureAlive || grabCd[pid] > 0) return;
    if (grabLockTeam === team && grabLockTimer > 0) {
      if (isHuman && feedback.denied(actor)) audioManager.play('back');
      if (isHuman) setStatus('剛被撞掉，稍等一下再抬！', 0.8);
      return;
    }
    const heldBy = carrierTeam();
    if (heldBy !== null && heldBy !== team) return; // must tackle first
    if (carriers.size >= 2) return;
    carriers.add(pid);
    grabCd[pid] = GRAB_COOLDOWN;
    feedback.success(actor);
    arena.spawnBurst(
      treasure.position.clone().add(new THREE.Vector3(0, 0.9, 0)),
      TEAM_COLORS[team], 10,
    );
    if (carriers.size === 2) {
      const mate = teammateOf(actor);
      setStatus(`💪 ${mate.participant.name} + ${actor.participant.name} 雙人抬起！一起推向${teamName(team)}基地`, 1.8);
      arena.emitEffect('mg-score', treasure.position.clone().add(new THREE.Vector3(0, 1.2, 0)), TEAM_COLORS[team]);
      audioManager.play('item');
    } else {
      setStatus(`🏋️ ${actor.participant.name} 一個人抬不動…快叫隊友來一起抬！`, 1.6);
      if (isHuman) audioManager.play('tap');
    }
  }

  function doDash(actor: MinigameActor, mx: number, mz: number): void {
    const pid = actor.participant.playerId;
    const len = Math.hypot(mx, mz);
    let dx: number;
    let dz: number;
    if (len > 0.2) {
      dx = mx / len;
      dz = mz / len;
    } else {
      // Neutral stick: dash at the nearest enemy carrier, else forward.
      const target = actors
        .filter((o) => carriers.has(o.participant.playerId) &&
          o.participant.teamIndex !== actor.participant.teamIndex)
        .sort((a, b) =>
          a.group.position.distanceTo(actor.group.position) -
          b.group.position.distanceTo(actor.group.position))[0];
      if (target) {
        const ddx = target.group.position.x - actor.group.position.x;
        const ddz = target.group.position.z - actor.group.position.z;
        const d = Math.hypot(ddx, ddz) || 1;
        dx = ddx / d;
        dz = ddz / d;
      } else {
        dx = Math.sin(actor.headingYaw);
        dz = Math.cos(actor.headingYaw);
      }
    }
    dashCd[pid] = DASH_COOLDOWN;
    dashTimer[pid] = 0.26;
    dashDir.set(pid, { x: dx, z: dz });
    dashHitDone.delete(pid);
    actor.headingYaw = Math.atan2(dx, dz);
    feedback.success(actor);
    if (actor.participant.controlType === 'human') audioManager.play('boost');
  }

  function handleAction(actor: MinigameActor, mx: number, mz: number): void {
    const pid = actor.participant.playerId;
    const isHuman = actor.participant.controlType === 'human';
    if (!treasureAlive) return;
    if (actor.stunTimer > 0.12) {
      if (isHuman && feedback.denied(actor)) audioManager.play('back');
      if (isHuman) setStatus(`${actor.participant.name} 被撞倒了，稍等一下！`, 0.8);
      return;
    }
    if (carriers.has(pid)) {
      if (grabCd[pid] > 0) return;
      grabCd[pid] = GRAB_COOLDOWN;
      releaseCarrier(actor, true);
      feedback.success(actor);
      return;
    }
    const distTreasure = Math.hypot(
      treasure.position.x - actor.group.position.x,
      treasure.position.z - actor.group.position.z,
    );
    const heldBy = carrierTeam();
    const enemyHolds = heldBy !== null && heldBy !== actor.participant.teamIndex;
    if (distTreasure < GRAB_RANGE && !enemyHolds) {
      tryGrab(actor);
      return;
    }
    if (dashCd[pid] > 0) {
      if (isHuman && feedback.denied(actor)) audioManager.play('back');
      if (isHuman) setStatus(`衝刺冷卻中（${dashCd[pid].toFixed(1)} 秒）`, 0.7);
      return;
    }
    doDash(actor, mx, mz);
  }

  function deliver(team: 0 | 1): void {
    const kind = TREASURES[treasureIndex];
    const contributors = participants.filter(
      (p) => p.teamIndex === team && carryTime[p.playerId] >= 0.7,
    );
    const syncBonus = contributors.length >= 2 && syncSeconds >= 1.5;
    let detail = '';
    if (contributors.length >= 2) {
      const each = Math.floor(kind.value / 2);
      const remainder = kind.value - each * 2;
      contributors.forEach((p, i) => {
        scores[p.playerId] += each + (i === 0 ? remainder : 0) + (syncBonus ? 1 : 0);
        tieBreakers[p.playerId] += 100;
      });
      detail = contributors.map((p) => `${p.name} +${each + (syncBonus ? 1 : 0)}`).join('、');
      if (syncBonus) detail += '（含默契獎勵）';
    } else if (contributors.length === 1) {
      const half = Math.ceil(kind.value / 2);
      scores[contributors[0].playerId] += half;
      tieBreakers[contributors[0].playerId] += 50;
      detail = `${contributors[0].name} 一人拖回只拿一半 +${half}，下次找隊友一起抬！`;
    } else {
      // Rolled in with nobody credited (rare): split between the team.
      participants
        .filter((p) => p.teamIndex === team)
        .forEach((p) => {
          scores[p.playerId] += Math.floor(kind.value / 2);
        });
      detail = `${teamName(team)}各 +${Math.floor(kind.value / 2)}`;
    }
    deliveries[team] += 1;
    const pile = pileGems[team];
    const gem = pile[Math.min(deliveries[team] - 1, pile.length - 1)];
    if (gem) gem.visible = true;
    setStatus(`🏆 ${teamName(team)}搬回${kind.label}！${detail}`, 2.6);
    arena.spawnBurst(
      new THREE.Vector3(baseX(team), 1.2, 0), TEAM_COLORS[team], 28,
    );
    arena.spawnBurst(new THREE.Vector3(baseX(team), 1.8, 0), '#FFD21F', 18);
    arena.emitEffect('mg-score', new THREE.Vector3(baseX(team), 1.4, 0), TEAM_COLORS[team]);
    audioManager.play('score');
    if (humanParticipants.some((p) => p.teamIndex === team)) audioManager.play('star');
    shakeTime = 0.18;
    treasureAlive = false;
    treasure.visible = false;
    carriers.clear();
    respawnTimer = 1.4;
  }

  // ---------- AI ----------
  function steerAi(actor: MinigameActor, dt: number): { mx: number; mz: number; act: boolean } {
    const pid = actor.participant.playerId;
    const team = actor.participant.teamIndex!;
    const diff = actor.participant.aiDifficulty;
    const pos = actor.group.position;
    const mate = teammateOf(actor);
    const speedScale = diff === 'hard' ? 1 : diff === 'normal' ? 0.93 : 0.82;
    const heldBy = carrierTeam();
    const iCarry = carriers.has(pid);
    const mateCarries = carriers.has(mate.participant.playerId);

    const avoid = (mx: number, mz: number) => {
      let ax = mx;
      let az = mz;
      for (const o of OBSTACLES) {
        const dx = pos.x - o.x;
        const dz = pos.z - o.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.01 && d < o.r + 1.15) {
          const push = (o.r + 1.15 - d) / (o.r + 1.15);
          ax += (dx / d) * push * 1.1;
          az += (dz / d) * push * 1.1;
        }
      }
      return { mx: ax, mz: az };
    };
    const toward = (tx: number, tz: number, urgency = 1) => {
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const d = Math.hypot(dx, dz) || 1;
      const arrive = Math.min(1, d / 0.85);
      const v = avoid((dx / d) * speedScale * urgency * arrive, (dz / d) * speedScale * urgency * arrive);
      return { ...v, act: false };
    };

    if (!treasureAlive) {
      // Drift back toward mid-field for the next spawn.
      return toward(baseX(team) * 0.35, pos.z * 0.5, 0.7);
    }

    // Both of us carrying: haul to base. If my teammate is human, follow
    // their lead so our inputs align instead of fighting.
    if (iCarry && carriers.size === 2) {
      const bx = baseX(team);
      let dx = bx - treasure.position.x;
      let dz = 0 - treasure.position.z;
      const d = Math.hypot(dx, dz) || 1;
      dx /= d;
      dz /= d;
      if (mate.participant.controlType === 'human') {
        const mateInput = currentInput.get(mate.participant.playerId) ?? { mx: 0, mz: 0 };
        const mateLen = Math.hypot(mateInput.mx, mateInput.mz);
        if (mateLen > 0.25) {
          dx = dx * 0.55 + (mateInput.mx / mateLen) * 0.85;
          dz = dz * 0.55 + (mateInput.mz / mateLen) * 0.85;
          const l = Math.hypot(dx, dz) || 1;
          dx /= l;
          dz /= l;
        }
      }
      const v = avoid(dx * speedScale, dz * speedScale);
      return { ...v, act: false };
    }

    // I grabbed solo: hold position and wait for my teammate — dragging
    // it away alone is slower than waiting two seconds. (If my teammate
    // is clearly not coming because they're stunned far away, inch home.)
    if (iCarry && carriers.size === 1) {
      const mateDist = mate.group.position.distanceTo(pos);
      if (mateDist > 7 && mate.stunTimer <= 0) {
        const bx = baseX(team);
        const dx = bx - pos.x;
        const dz = -pos.z;
        const d = Math.hypot(dx, dz) || 1;
        return { mx: (dx / d) * 0.9, mz: (dz / d) * 0.9, act: false };
      }
      return { mx: 0, mz: 0, act: false };
    }

    // Teammate solo-carrying (or it's loose and our team can grab):
    // run to the free handle and join. Pick the side my teammate isn't on.
    if (heldBy === null || heldBy === team) {
      const mateSide = mateCarries
        ? Math.sign(mate.group.position.z - treasure.position.z) || 1
        : Math.sign(pos.z - treasure.position.z) || (actor.participant.slotIndex % 2 === 0 ? 1 : -1);
      const mySide = mateCarries ? -mateSide : mateSide;
      const tx = treasure.position.x;
      const tz = THREE.MathUtils.clamp(treasure.position.z + mySide * 1.12, -BOUND_Z + 0.5, BOUND_Z - 0.5);
      const distTreasure = Math.hypot(treasure.position.x - pos.x, treasure.position.z - pos.z);
      if (distTreasure < GRAB_RANGE - 0.12 && grabCd[pid] <= 0 &&
          !(grabLockTeam === team && grabLockTimer > 0)) {
        return { mx: 0, mz: 0, act: true };
      }
      return toward(tx, tz);
    }

    // Enemy carrying: nearest of us tackles, the other cuts off the
    // route to their base ready to grab the drop.
    const enemyCarriers = actors.filter(
      (o) => carriers.has(o.participant.playerId) && o.participant.teamIndex !== team,
    );
    const nearestCarrier = enemyCarriers
      .slice()
      .sort((a, b) =>
        a.group.position.distanceTo(pos) - b.group.position.distanceTo(pos))[0];
    const myDist = nearestCarrier ? nearestCarrier.group.position.distanceTo(pos) : 99;
    const mateDist = nearestCarrier ? nearestCarrier.group.position.distanceTo(mate.group.position) : 99;
    if (nearestCarrier && myDist <= mateDist + 0.4) {
      const lead = 0.2;
      const tx = nearestCarrier.group.position.x + nearestCarrier.vx * lead;
      const tz = nearestCarrier.group.position.z + nearestCarrier.vz * lead;
      const tackleRange = diff === 'hard' ? 1.85 : diff === 'normal' ? 1.65 : 1.4;
      const act = myDist < tackleRange && dashCd[pid] <= 0 &&
        Math.random() < (diff === 'hard' ? 3.4 : diff === 'normal' ? 2.4 : 1.4) * dt;
      return { ...toward(tx, tz), act };
    }
    const enemyBaseX = baseX((team === 0 ? 1 : 0) as 0 | 1);
    const tx = (treasure.position.x + enemyBaseX) / 2;
    const tz = treasure.position.z * 0.55;
    return toward(
      THREE.MathUtils.clamp(tx, -BOUND_X + 0.7, BOUND_X - 0.7),
      THREE.MathUtils.clamp(tz, -BOUND_Z + 0.7, BOUND_Z - 0.7),
      0.92,
    );
  }

  function finishMatch(): void {
    if (finished) return;
    finished = true;
    running = false;
    callbacks.onHudUpdate({ timeRemainingSec: 0, scores: { ...scores }, statusTag: '時間到！' });
    callbacks.onFinish(
      participants.map((p) => ({
        playerId: p.playerId,
        score: scores[p.playerId] ?? 0,
        tieBreaker: tieBreakers[p.playerId] ?? 0,
      })),
    );
  }

  function objective(): string {
    const kind = TREASURES[treasureIndex];
    if (timeLeft <= 6 && running) return '⏰ 最後機會！兩人一起抬回基地';
    if (humanParticipants.length === 1) {
      const me = actorById.get(humanParticipants[0].playerId)!;
      const mate = teammateOf(me);
      const heldBy = carrierTeam();
      if (carriers.has(me.participant.playerId) && carriers.size === 2) {
        return `💪 和${mate.participant.name}一起推向${teamName(me.participant.teamIndex!)}基地，方向一致更快`;
      }
      if (carriers.has(me.participant.playerId)) {
        return '🏋️ 一個人抬不動！等隊友來一起抬（或慢慢拖）';
      }
      if (carriers.has(mate.participant.playerId)) {
        return `🙋 ${mate.participant.name}在等你！跑過去按鈕一起抬`;
      }
      if (heldBy !== null && heldBy !== me.participant.teamIndex) {
        return '🛡️ 敵隊在搬！衝過去按鈕撞掉它';
      }
      return `💎 ${kind.label}（${kind.value} 分）：跑過去按鈕抬，和隊友一起搬`;
    }
    return '💎 2v2 雙人搬運：兩人一起抬才搬得快，撞掉敵隊的寶物';
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;

    const shake = shakeTime > 0
      ? new THREE.Vector3((Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.13, 0)
      : new THREE.Vector3();
    if (shakeTime > 0) shakeTime -= dt;
    arena.camera.position.lerp(
      new THREE.Vector3(0, multiHumanMode ? 14.2 : 13.6, multiHumanMode ? 13.9 : 13.4).add(shake),
      1 - Math.exp(-6 * dt),
    );
    arena.camera.lookAt(0, 0.2, 0);

    for (const actor of actors) {
      const marker = markers.get(actor.participant.playerId)!;
      marker.position.y = 2.25 + Math.sin(elapsed * 3.4 + actor.participant.slotIndex * 1.7) * 0.09;
      marker.rotation.y = elapsed * 1.6;
    }
    baseRings.forEach((ring, team) => {
      const s = 1 + Math.sin(elapsed * 3 + team * 1.4) * 0.04;
      ring.scale.set(s, s, 1);
    });
    // Handle glows: white = free to grab, team colour = waiting for the
    // second pair of hands, hidden once both are carrying.
    const heldByNow = carrierTeam();
    handleGlows.forEach((glow, i) => {
      const mat = glow.material as THREE.MeshBasicMaterial;
      glow.visible = treasureAlive && carriers.size < 2;
      mat.color.set(heldByNow !== null ? TEAM_COLORS[heldByNow] : '#FFFFFF');
      mat.opacity = 0.55 + Math.sin(elapsed * 6 + i * 2) * 0.3;
      const s = 1 + Math.sin(elapsed * 6 + i * 2) * 0.1;
      glow.scale.set(s, s, 1);
    });
    treasureShadow.position.set(treasure.position.x, 0.05, treasure.position.z);
    treasureShadow.visible = treasureAlive;

    if (!running) return;

    dt = Math.min(dt, timeLeft);
    timeLeft = Math.max(0, timeLeft - dt);
    if (statusTagTimer > 0) {
      statusTagTimer -= dt;
      if (statusTagTimer <= 0) statusTag = null;
    }
    if (grabLockTimer > 0) {
      grabLockTimer -= dt;
      if (grabLockTimer <= 0) grabLockTeam = null;
    }
    if (waitCallCd > 0) waitCallCd -= dt;
    if (!treasureAlive) {
      respawnTimer -= dt;
      if (respawnTimer <= 0 && timeLeft > 3) spawnTreasure();
    }

    // ----- Gather inputs & actions -----
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const isHuman = actor.participant.controlType === 'human';
      for (const cd of [dashCd, grabCd]) {
        if (cd[pid] > 0) cd[pid] -= dt;
      }
      let mx = 0;
      let mz = 0;
      let wantAct = false;
      if (isHuman) {
        const input = humanInputs.get(pid) ?? { moveX: 0, moveY: 0, actionTriggerCount: 0 };
        const prev = lastActionCounts.get(pid) ?? 0;
        wantAct = input.actionTriggerCount > prev;
        lastActionCounts.set(pid, input.actionTriggerCount);
        mx = input.moveX;
        mz = input.moveY;
      } else {
        const ai = steerAi(actor, dt);
        mx = ai.mx;
        mz = ai.mz;
        wantAct = ai.act;
      }
      currentInput.set(pid, { mx, mz });
      if (wantAct) handleAction(actor, mx, mz);
    }

    // A solo AI carrier calls its human teammate over (throttled).
    if (carriers.size === 1 && waitCallCd <= 0) {
      const solo = actorById.get([...carriers][0])!;
      const mate = teammateOf(solo);
      if (solo.participant.controlType !== 'human' && mate.participant.controlType === 'human') {
        waitCallCd = 3.2;
        setStatus(`🙋 ${solo.participant.name} 一個人抬不動，快來一起抬！`, 1.6);
        arena.spawnBurst(
          solo.group.position.clone().add(new THREE.Vector3(0, 1.9, 0)),
          TEAM_COLORS[solo.participant.teamIndex!], 8,
        );
      }
    }

    // ----- Treasure movement: average of both carriers' inputs -----
    const kind = TREASURES[treasureIndex];
    alignmentNow = 0;
    if (treasureAlive && carriers.size === 2) {
      const [a, b] = [...carriers].map((pid) => actorById.get(pid)!);
      const ia = currentInput.get(a.participant.playerId) ?? { mx: 0, mz: 0 };
      const ib = currentInput.get(b.participant.playerId) ?? { mx: 0, mz: 0 };
      const la = Math.hypot(ia.mx, ia.mz);
      const lb = Math.hypot(ib.mx, ib.mz);
      if (la > 0.2 && lb > 0.2) {
        alignmentNow = (ia.mx * ib.mx + ia.mz * ib.mz) / (la * lb);
        if (alignmentNow > 0.75) syncSeconds += dt;
      }
      // Average input: agreeing = full speed (+sync bonus), fighting = stall.
      const avgX = (ia.mx + ib.mx) / 2;
      const avgZ = (ia.mz + ib.mz) / 2;
      const avgLen = Math.hypot(avgX, avgZ);
      const syncBoost = alignmentNow > 0.75 ? 1.14 : 1;
      const speed = kind.duoSpeed * syncBoost;
      treasureVx = avgLen > 0.05 ? (avgX / Math.max(1, avgLen)) * speed * Math.min(1, avgLen) : 0;
      treasureVz = avgLen > 0.05 ? (avgZ / Math.max(1, avgLen)) * speed * Math.min(1, avgLen) : 0;
      if (alignmentNow > 0.85 && avgLen > 0.5 && Math.random() < 6 * dt) {
        arena.spawnBurst(
          treasure.position.clone().add(new THREE.Vector3(0, 1.5, 0)), '#4AD968', 3,
        );
      }
    } else if (treasureAlive && carriers.size === 1) {
      const solo = actorById.get([...carriers][0])!;
      const input = currentInput.get(solo.participant.playerId) ?? { mx: 0, mz: 0 };
      const len = Math.hypot(input.mx, input.mz);
      treasureVx = len > 0.08 ? (input.mx / Math.max(1, len)) * SOLO_DRAG_SPEED * Math.min(1, len) : 0;
      treasureVz = len > 0.08 ? (input.mz / Math.max(1, len)) * SOLO_DRAG_SPEED * Math.min(1, len) : 0;
      if (len > 0.3 && Math.random() < 5 * dt) {
        arena.spawnBurst(
          treasure.position.clone().add(new THREE.Vector3(0, 0.25, 0)), '#D8B98A', 3,
        );
      }
    } else {
      treasureVx = 0;
      treasureVz = 0;
    }

    if (treasureAlive) {
      treasure.position.x = THREE.MathUtils.clamp(
        treasure.position.x + treasureVx * dt, -BOUND_X + 0.4, BOUND_X - 0.4,
      );
      treasure.position.z = THREE.MathUtils.clamp(
        treasure.position.z + treasureVz * dt, -BOUND_Z + 0.4, BOUND_Z - 0.4,
      );
      for (const o of OBSTACLES) {
        const dx = treasure.position.x - o.x;
        const dz = treasure.position.z - o.z;
        const d = Math.hypot(dx, dz);
        const minD = o.r + 0.72;
        if (d > 0.001 && d < minD) {
          treasure.position.x = o.x + (dx / d) * minD;
          treasure.position.z = o.z + (dz / d) * minD;
        }
      }
      const tSpeed = Math.hypot(treasureVx, treasureVz);
      if (tSpeed > 0.2) {
        treasure.rotation.y = Math.atan2(treasureVx, treasureVz) + Math.PI / 2;
      }
      // Lift height: grounded / dragging tilt / duo carry bob.
      const targetY = carriers.size === 2 ? 0.52 : carriers.size === 1 ? 0.14 : 0.06;
      treasure.position.y = THREE.MathUtils.damp(
        treasure.position.y,
        targetY + (carriers.size === 2 ? Math.sin(elapsed * 7) * 0.05 : 0),
        10, dt,
      );
      treasure.rotation.z = carriers.size === 1
        ? Math.sin(elapsed * 5.2) * 0.13
        : THREE.MathUtils.damp(treasure.rotation.z, 0, 10, dt);
      treasure.rotation.x = carriers.size === 1
        ? Math.cos(elapsed * 4.4) * 0.09
        : THREE.MathUtils.damp(treasure.rotation.x, 0, 10, dt);
      for (const pid of carriers) carryTime[pid] += dt;

      // Delivery check.
      const team = carrierTeam();
      if (team !== null && carriers.size >= 1) {
        const dBase = Math.hypot(treasure.position.x - baseX(team), treasure.position.z);
        if (dBase < BASE_RADIUS) deliver(team);
      }
    }

    // Sync meter follows the treasure while a pair carries it.
    syncBar.visible = treasureAlive && carriers.size === 2;
    if (syncBar.visible) {
      syncBar.position.copy(treasure.position).add(new THREE.Vector3(0, 2.85, 0));
      syncBar.quaternion.copy(arena.camera.quaternion);
      const frac = THREE.MathUtils.clamp((alignmentNow + 1) / 2, 0.04, 1);
      syncFill.scale.x = frac;
      syncFill.position.x = -0.69 + frac * 0.69;
      syncFillMat.color.set(alignmentNow > 0.75 ? '#4AD968' : alignmentNow > 0.2 ? '#FFD21F' : '#FF2E54');
    }

    // ----- Actor movement -----
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const isHuman = actor.participant.controlType === 'human';
      const input = currentInput.get(pid) ?? { mx: 0, mz: 0 };
      if (actor.stunTimer > 0) {
        actor.stunTimer -= dt;
        if (carriers.has(pid)) releaseCarrier(actor);
      }
      const carrying = carriers.has(pid);
      const dashing = dashTimer[pid] > 0;
      if (dashing) dashTimer[pid] -= dt;

      let targetVx = 0;
      let targetVz = 0;
      if (dashing) {
        const dir = dashDir.get(pid) ?? { x: 0, z: 1 };
        targetVx = dir.x * 10.5;
        targetVz = dir.z * 10.5;
        arena.spawnBurst(
          actor.group.position.clone().add(new THREE.Vector3(0, 0.22, 0)),
          TEAM_COLORS[actor.participant.teamIndex!], 2,
        );
      } else if (actor.stunTimer <= 0) {
        const moveLen = Math.hypot(input.mx, input.mz);
        if (carrying) {
          // Walk with the load: follow treasure velocity plus a tether
          // spring keeping you at your handle. Your stick still steers
          // the treasure itself (averaged with your teammate's).
          const dx = actor.group.position.x - treasure.position.x;
          const dz = actor.group.position.z - treasure.position.z;
          const d = Math.hypot(dx, dz) || 1;
          const ringX = treasure.position.x + (dx / d) * 1.18;
          const ringZ = treasure.position.z + (dz / d) * 1.18;
          targetVx = treasureVx + (ringX - actor.group.position.x) * 4.2;
          targetVz = treasureVz + (ringZ - actor.group.position.z) * 4.2;
          if (moveLen > 0.15) actor.headingYaw = Math.atan2(input.mx, input.mz);
          else actor.headingYaw = Math.atan2(-dx, -dz);
          if (d > TETHER_BREAK) {
            releaseCarrier(actor);
            if (isHuman) {
              feedback.denied(actor);
              setStatus('離寶物太遠，脫手了！', 1.0);
            }
          }
        } else {
          const speed = 5.9;
          if (moveLen > 0.08) {
            const scale = (speed * Math.min(1, moveLen)) / Math.max(1, moveLen);
            targetVx = input.mx * scale;
            targetVz = input.mz * scale;
            actor.headingYaw = Math.atan2(targetVx, targetVz);
          }
        }
      }
      actor.vx = THREE.MathUtils.damp(actor.vx, targetVx, dashing ? 26 : 12, dt);
      actor.vz = THREE.MathUtils.damp(actor.vz, targetVz, dashing ? 26 : 12, dt);
      actor.group.position.x = THREE.MathUtils.clamp(
        actor.group.position.x + actor.vx * dt, -BOUND_X, BOUND_X,
      );
      actor.group.position.z = THREE.MathUtils.clamp(
        actor.group.position.z + actor.vz * dt, -BOUND_Z, BOUND_Z,
      );
      for (const o of OBSTACLES) {
        const dx = actor.group.position.x - o.x;
        const dz = actor.group.position.z - o.z;
        const d = Math.hypot(dx, dz);
        const minD = o.r + 0.42;
        if (d > 0.001 && d < minD) {
          actor.group.position.x = o.x + (dx / d) * minD;
          actor.group.position.z = o.z + (dz / d) * minD;
        }
      }
      actor.group.position.y = 0.06;
      const spd = Math.hypot(actor.vx, actor.vz);
      if (actor.stunTimer > 0.12) arena.setActorAnimation(actor, 'fall');
      else arena.setActorAnimation(actor, spd > 3.4 ? 'run' : spd > 0.45 ? 'walk' : 'idle');

      const distTreasure = Math.hypot(
        treasure.position.x - actor.group.position.x,
        treasure.position.z - actor.group.position.z,
      );
      const ready01 = carrying || (treasureAlive && distTreasure < GRAB_RANGE &&
        carrierTeam() !== (actor.participant.teamIndex === 0 ? 1 : 0))
        ? 1
        : 1 - Math.max(0, dashCd[pid]) / DASH_COOLDOWN;
      feedback.update(actor, dt, ready01, carrying ? 1.3 : isHuman ? 1.12 : 0.95);
    }

    // Soft separation (carriers at opposite handles rarely touch).
    for (let i = 0; i < actors.length; i++) {
      for (let j = i + 1; j < actors.length; j++) {
        const a = actors[i].group.position;
        const b = actors[j].group.position;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 0.82) {
          const push = (0.82 - d) * 0.5;
          a.x -= (dx / d) * push;
          a.z -= (dz / d) * push;
          b.x += (dx / d) * push;
          b.z += (dz / d) * push;
        }
      }
    }

    // ----- Tackle contact: dash into an enemy carrier = drop it -----
    if (treasureAlive && carriers.size > 0) {
      for (const actor of actors) {
        const pid = actor.participant.playerId;
        if (dashTimer[pid] <= 0 || dashHitDone.has(pid)) continue;
        if (carriers.has(pid)) continue;
        const victim = actors.find(
          (o) => carriers.has(o.participant.playerId) &&
            o.participant.teamIndex !== actor.participant.teamIndex &&
            o.group.position.distanceTo(actor.group.position) < 1.05,
        );
        if (!victim) continue;
        dashHitDone.add(pid);
        const victimTeam = victim.participant.teamIndex!;
        victim.stunTimer = Math.max(victim.stunTimer, 1.15);
        // The whole team drops it; they can't re-grab for a moment, so
        // the tackler's pair gets first hands on it.
        carriers.clear();
        grabLockTeam = victimTeam;
        grabLockTimer = 0.95;
        scores[pid] += 1;
        tieBreakers[pid] += 10;
        setStatus(`💥 ${actor.participant.name} 撞掉寶物！${teamName(actor.participant.teamIndex!)} +1，快兩人一起抬走`, 1.9);
        arena.spawnBurst(
          treasure.position.clone().add(new THREE.Vector3(0, 0.9, 0)), '#FFFFFF', 16,
        );
        arena.emitEffect('mg-score', treasure.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
          TEAM_COLORS[actor.participant.teamIndex!]);
        shakeTime = 0.14;
        audioManager.play('hit');
        break;
      }
    }

    if (elapsed - lastHudEmit > 0.1 || timeLeft <= 0) {
      lastHudEmit = elapsed;
      callbacks.onHudUpdate({
        timeRemainingSec: Math.ceil(timeLeft),
        scores: { ...scores },
        statusTag,
        objectiveLabel: objective(),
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
      spawnTreasure(true);
      callbacks.onHudUpdate({
        timeRemainingSec: MATCH_DURATION,
        scores: { ...scores },
        statusTag: '💎 2v2 雙人搬運！紅隊基地在左，藍隊基地在右，兩人一起抬',
        objectiveLabel: objective(),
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
};
