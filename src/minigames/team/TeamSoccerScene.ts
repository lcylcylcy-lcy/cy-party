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
  box,
  cloudRing,
  cone,
  cyl,
  flag,
  hills,
  ringTrim,
  sphere,
  star,
  tree,
} from '../scenes/DecorKit';

/**
 * 傳球射門大作戰 — a minigame designed from the ground up for 2v2.
 *
 * Contract: exactly 4 participants, teamIndex 0 (紅隊, defends the west
 * goal, attacks east) / 1 (藍隊, defends east, attacks west), two each.
 * The scene reports *personal* contribution points; the infrastructure
 * sums teammates into the team total, so scoring is split on purpose:
 *   - goal scorer +3, assister (pass received ≤4s before the goal) +2
 *   - successful tackle / interception / shot block +1 (5s credit cd)
 * A lone dribble goal is worth 3; a one-two finish is worth 5 to the
 * team, so involving your teammate literally pays more.
 *
 * One action button, context-sensitive:
 *   - holding the ball: stick toward the goal + press = shoot,
 *     stick anywhere else (or far from goal) + press = pass to teammate.
 *     The ground arrow previews which one will fire (gold = shot).
 *   - teammate holds it: press = call for the ball (AI teammate passes,
 *     a human teammate sees the callout + marker).
 *   - opponent holds it: press = slide tackle (whiff = brief stumble).
 *   - loose ball: press = short dash onto it.
 * Carrying slows you down, so solo dribbling through two defenders is
 * the worst option on the pitch — pass, move, get it back, shoot.
 */

const MATCH_DURATION = 45;
const BOUND_X = 7.9;
const BOUND_Z = 4.9;
const GOAL_X = 8.15;
const GOAL_HALF = 1.55;
const SHOOT_RANGE = 5.0;
const TACKLE_COOLDOWN = 1.45;
const CALL_COOLDOWN = 1.6;
const ASSIST_WINDOW = 4.0;
const DEFENSE_CREDIT_CD = 5.0;

// Both teammates spawn in front of their OWN goal (red west, blue east),
// one on each side of it. Spawning by joystick corner put a teammate next
// to the opponent's goal, so the opening pass was already a tap-in.
function spawnFor(participants: MinigameParticipant[]): Map<string, [number, number]> {
  const out = new Map<string, [number, number]>();
  for (const team of [0, 1] as const) {
    const members = participants.filter((p) => p.teamIndex === team);
    const usedZ = new Set<number>();
    members.forEach((p, i) => {
      // Keep the player's own half (bottom slots +Z, top slots -Z) when free.
      let z = p.slotIndex <= 1 ? 2.6 : -2.6;
      if (usedZ.has(z)) z = -z;
      if (usedZ.has(z)) z = i === 0 ? 2.6 : -2.6;
      usedZ.add(z);
      out.set(p.playerId, [(team === 0 ? -1 : 1) * 6.55, z]);
    });
  }
  return out;
}

type BallMode = 'owned' | 'pass' | 'shot' | 'loose' | 'dead';

interface AiBrain {
  decideTimer: number;
  supportSide: number;
}

export const createTeamSoccerScene: MinigameSceneFactory = (options) => {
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
    skyTop: '#2D9CFF',
    skyBottom: '#FFF3C4',
    fogColor: '#A5E3FF',
    fov: 46,
  });

  const attackDir = (team: 0 | 1): number => (team === 0 ? 1 : -1);
  const teamName = (team: 0 | 1): string => (team === 0 ? '紅隊' : '藍隊');

  // ---------- Pitch ----------
  const surround = new THREE.Mesh(
    arena.trackGeometry(new THREE.CylinderGeometry(30, 30, 0.4, 40)),
    arena.trackMaterial(new THREE.MeshStandardMaterial({ color: '#17A8E8', roughness: 0.3 })),
  );
  surround.position.y = -1.15;
  arena.scene.add(surround);
  arena.scene.add(box(arena, BOUND_X * 2 + 2.6, 0.85, BOUND_Z * 2 + 2.2, '#9A6836', 0, -0.48, 0, 0.85));
  const pitch = box(arena, BOUND_X * 2 + 1.6, 0.22, BOUND_Z * 2 + 1.6, '#35B558', 0, -0.08, 0, 0.7);
  pitch.castShadow = false;
  arena.scene.add(pitch);
  // Mow stripes along Z, tinted halves so each side reads as a team's turf.
  const stripeCount = 10;
  const stripeW = (BOUND_X * 2 + 1.6) / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    if (i % 2 === 0) continue;
    const stripe = box(
      arena, stripeW, 0.03, BOUND_Z * 2 + 1.6, '#46CC66',
      -BOUND_X - 0.8 + stripeW * (i + 0.5), 0.045, 0, 0.7,
    );
    stripe.castShadow = false;
    arena.scene.add(stripe);
  }
  for (const team of [0, 1] as const) {
    const tint = new THREE.Mesh(
      arena.trackGeometry(new THREE.BoxGeometry(BOUND_X, 0.02, BOUND_Z * 2 + 0.6)),
      arena.trackMaterial(new THREE.MeshBasicMaterial({
        color: TEAM_COLORS[team], transparent: true, opacity: 0.07, depthWrite: false,
      })),
    );
    tint.position.set(attackDir(team) * -BOUND_X * 0.5, 0.065, 0);
    arena.scene.add(tint);
  }
  // Lines: boundary, halfway, centre circle, penalty boxes.
  const line = (w: number, d: number, x: number, z: number) => {
    const m = box(arena, w, 0.03, d, '#FFFFFF', x, 0.07, z, 0.6);
    m.castShadow = false;
    arena.scene.add(m);
  };
  line(BOUND_X * 2, 0.14, 0, -BOUND_Z);
  line(BOUND_X * 2, 0.14, 0, BOUND_Z);
  line(0.14, BOUND_Z * 2, -BOUND_X, 0);
  line(0.14, BOUND_Z * 2, BOUND_X, 0);
  line(0.14, BOUND_Z * 2, 0, 0);
  arena.scene.add(ringTrim(arena, 1.55, '#FFFFFF', 0.08, 0.07));
  arena.scene.add(cyl(arena, 0.16, 0.16, 0.04, '#FFFFFF', 0, 0.08, 0, 14));
  for (const side of [-1, 1]) {
    line(0.13, 5.6, side * (BOUND_X - 2.3), 0);
    line(2.3, 0.13, side * (BOUND_X - 1.15), -2.8);
    line(2.3, 0.13, side * (BOUND_X - 1.15), 2.8);
    line(0.13, 3.4, side * (BOUND_X - 0.95), 0);
    line(0.95, 0.13, side * (BOUND_X - 0.48), -1.7);
    line(0.95, 0.13, side * (BOUND_X - 0.48), 1.7);
  }
  // Low advertising boards on the far side + team-colour corner pads.
  const boardColors = ['#FF2E54', '#FFD21F', '#2563EB', '#FF8A3D', '#A855F7'];
  for (let i = 0; i < 9; i++) {
    arena.scene.add(box(
      arena, 1.9, 0.62, 0.18, boardColors[i % boardColors.length],
      -8 + i * 2, 0.31, -BOUND_Z - 0.85, 0.55,
    ));
  }
  const spawnById = spawnFor(participants);
  participants.forEach((p) => {
    const [sx, sz] = spawnById.get(p.playerId)!;
    const pad = cyl(arena, 0.85, 0.95, 0.06, TEAM_COLORS[p.teamIndex!], sx, 0.06, sz, 22, 0.5);
    pad.castShadow = false;
    arena.scene.add(pad);
  });

  // ---------- Goals ----------
  const goalGlows: THREE.Mesh[] = [];
  function buildGoal(team: 0 | 1): void {
    const side = -attackDir(team); // red goal west, blue goal east
    const gx = side * GOAL_X;
    const color = TEAM_COLORS[team];
    const g = new THREE.Group();
    for (const pz of [-GOAL_HALF, GOAL_HALF]) {
      g.add(cyl(arena, 0.11, 0.11, 1.7, '#FFFFFF', 0, 0.85, pz, 12, 0.35));
      g.add(sphere(arena, 0.16, color, 0, 1.78, pz, 0.35));
      // Back frame posts.
      g.add(cyl(arena, 0.06, 0.06, 1.25, '#E8E8F0', side * 0.95, 0.62, pz, 8, 0.5));
      const topBar = cyl(arena, 0.05, 0.05, 1.0, '#E8E8F0', side * 0.48, 1.62, pz, 8, 0.5);
      topBar.rotation.z = Math.PI / 2;
      g.add(topBar);
    }
    const crossbar = cyl(arena, 0.11, 0.11, GOAL_HALF * 2 + 0.22, '#FFFFFF', 0, 1.7, 0, 12, 0.35);
    crossbar.rotation.x = Math.PI / 2;
    g.add(crossbar);
    // Net: translucent shell + back panel.
    const netMat = arena.trackMaterial(new THREE.MeshBasicMaterial({
      color: '#FFFFFF', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false,
    }));
    const netBack = new THREE.Mesh(
      arena.trackGeometry(new THREE.BoxGeometry(0.04, 1.6, GOAL_HALF * 2)), netMat,
    );
    netBack.position.set(side * 0.95, 0.82, 0);
    g.add(netBack);
    const netTop = new THREE.Mesh(
      arena.trackGeometry(new THREE.BoxGeometry(0.95, 0.04, GOAL_HALF * 2)), netMat,
    );
    netTop.position.set(side * 0.48, 1.64, 0);
    g.add(netTop);
    for (const pz of [-GOAL_HALF, GOAL_HALF]) {
      const netSide = new THREE.Mesh(
        arena.trackGeometry(new THREE.BoxGeometry(0.95, 1.6, 0.04)), netMat,
      );
      netSide.position.set(side * 0.48, 0.82, pz);
      g.add(netSide);
    }
    // Team banner + flags behind the goal.
    g.add(box(arena, 0.16, 0.55, GOAL_HALF * 2 + 0.7, color, side * 1.05, 2.05, 0, 0.45));
    g.add(star(arena, side * 0.92, 2.05, 0, 0.5, '#FFFFFF'));
    g.position.set(gx, 0.03, 0);
    arena.scene.add(g);
    arena.scene.add(flag(arena, gx + side * 1.5, -GOAL_HALF - 0.9, color, 1.05));
    arena.scene.add(flag(arena, gx + side * 1.5, GOAL_HALF + 0.9, color, 1.05));
    // Pulsing glow strip in the goal mouth (brightens when a shot is on).
    const glow = new THREE.Mesh(
      arena.trackGeometry(new THREE.BoxGeometry(0.1, 0.06, GOAL_HALF * 2)),
      arena.trackMaterial(new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.55, depthWrite: false,
      })),
    );
    glow.position.set(gx - side * 0.35, 0.09, 0);
    arena.scene.add(glow);
    goalGlows[team] = glow;
  }
  buildGoal(0);
  buildGoal(1);

  // Floodlights, stands, scenery (front kept open for the camera).
  for (const [fx, fz] of [[-9.6, -6.4], [9.6, -6.4]] as const) {
    const tower = new THREE.Group();
    tower.add(cyl(arena, 0.09, 0.13, 4.4, '#3A4356', 0, 2.2, 0, 8, 0.5));
    tower.add(box(arena, 1.15, 0.7, 0.18, '#3A4356', 0, 4.6, 0, 0.5));
    for (const lx of [-0.36, 0, 0.36]) {
      for (const ly of [4.42, 4.78]) {
        tower.add(sphere(arena, 0.13, '#FFF6C9', lx, ly, 0.14, 0.25));
      }
    }
    tower.position.set(fx, 0, fz);
    tower.rotation.y = Math.atan2(-fx, -fz);
    arena.scene.add(tower);
  }
  const crowdColors = ['#FF4D6D', '#FFD21F', '#00C2FF', '#4AD968', '#FF8A3D', '#F9A8D4'];
  for (let t = 0; t < 3; t++) {
    arena.scene.add(box(arena, 16, 1.1 + t * 0.7, 1.4, ['#1D4ED8', '#0E7490', '#6D28D9'][t], 0, -0.4 + t * 0.35, -9.6 - t * 1.4, 0.8));
  }
  for (let i = 0; i < 14; i++) {
    const t = i % 3;
    const fan = sphere(
      arena, 0.3, crowdColors[i % crowdColors.length],
      -7 + Math.floor(i / 3) * 3.1 + t * 0.8, 0.45 + t * 0.72, -9.6 - t * 1.4, 0.7,
    );
    fan.scale.y = 1.4;
    arena.scene.add(fan);
  }
  arena.scene.add(tree(arena, -11.5, -3.5, '#2FA85C', 1.1));
  arena.scene.add(tree(arena, 11.5, -3.5, '#3DBE6C', 1.0));
  arena.scene.add(hills(arena, 27, '#6FD68A', 6));
  arena.scene.add(balloon(arena, -9, 5.2, -8, '#FF4D6D', 1.1));
  arena.scene.add(balloon(arena, 9, 5.6, -8, '#00C2FF', 1.1));
  arena.scene.add(cloudRing(arena, 19, 6, 10));

  // ---------- Actors ----------
  const spawnCoords: [number, number, number][] = participants.map((p) => {
    const [sx, sz] = spawnById.get(p.playerId)!;
    return [sx, 0.06, sz];
  });
  const actors = arena.spawnActors(participants, spawnCoords, 0.92);
  const feedback = new ActionFeedback(actors);
  const actorById = new Map(actors.map((a) => [a.participant.playerId, a]));
  const teammateOf = (actor: MinigameActor): MinigameActor =>
    actors.find(
      (o) => o !== actor && o.participant.teamIndex === actor.participant.teamIndex,
    ) ?? actor;

  // Overhead team markers (bobbing chevron in team colour) so teammates
  // are readable even when bodies overlap; ring already wears team colour.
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

  // ---------- Ball ----------
  const ball = new THREE.Group();
  ball.add(sphere(arena, 0.34, '#FFFFFF', 0, 0, 0, 0.35));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const patch = sphere(arena, 0.13, '#232A36', Math.cos(a) * 0.27, Math.sin(a * 2) * 0.14, Math.sin(a) * 0.27, 0.45);
    patch.scale.set(1, 0.55, 1);
    ball.add(patch);
  }
  const ballRing = new THREE.Mesh(
    arena.trackGeometry(new THREE.RingGeometry(0.42, 0.56, 24)),
    arena.trackMaterial(new THREE.MeshBasicMaterial({
      color: '#FFD21F', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false,
    })),
  );
  ballRing.rotation.x = -Math.PI / 2;
  ballRing.position.y = -0.3;
  ball.add(ballRing);
  ball.position.set(-1.35, 0.4, 0);
  arena.scene.add(ball);

  // Aim arrow previewing pass (team colour, toward teammate) vs shot
  // (gold, toward goal) for whoever holds the ball.
  const aimArrow = new THREE.Group();
  const aimMat = arena.trackMaterial(new THREE.MeshBasicMaterial({
    color: '#FFD21F', transparent: true, opacity: 0.85, depthWrite: false,
  }));
  const aimShaft = new THREE.Mesh(arena.trackGeometry(new THREE.BoxGeometry(0.22, 0.05, 1.15)), aimMat);
  aimShaft.position.z = 0.85;
  const aimHead = new THREE.Mesh(arena.trackGeometry(new THREE.ConeGeometry(0.34, 0.62, 4)), aimMat);
  aimHead.rotation.x = Math.PI / 2;
  aimHead.position.z = 1.7;
  aimArrow.add(aimShaft, aimHead);
  aimArrow.position.y = 0.1;
  aimArrow.visible = false;
  arena.scene.add(aimArrow);

  // "Pass to me" target ring under the teammate / caller.
  const targetRing = new THREE.Mesh(
    arena.trackGeometry(new THREE.RingGeometry(0.62, 0.8, 26)),
    arena.trackMaterial(new THREE.MeshBasicMaterial({
      color: '#FFFFFF', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false,
    })),
  );
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.09;
  targetRing.visible = false;
  arena.scene.add(targetRing);

  // ---------- Match state ----------
  const scores: Record<string, number> = {};
  const tieBreakers: Record<string, number> = {};
  const tackleCd: Record<string, number> = {};
  const callCd: Record<string, number> = {};
  const defenseCreditCd: Record<string, number> = {};
  const pickupLock: Record<string, number> = {};
  const dashTimer: Record<string, number> = {};
  const dashDir = new Map<string, { x: number; z: number }>();
  const dashHitDone = new Set<string>();
  const humanInputs = new Map<string, MinigameControlInput>();
  const lastActionCounts = new Map<string, number>();
  const aiBrains = new Map<string, AiBrain>();

  participants.forEach((p) => {
    scores[p.playerId] = 0;
    tieBreakers[p.playerId] = 0;
    tackleCd[p.playerId] = 0;
    callCd[p.playerId] = 0;
    defenseCreditCd[p.playerId] = 0;
    pickupLock[p.playerId] = 0;
    dashTimer[p.playerId] = 0;
    if (p.controlType === 'human') {
      humanInputs.set(p.playerId, { moveX: 0, moveY: 0, actionTriggerCount: 0 });
      lastActionCounts.set(p.playerId, 0);
    } else {
      aiBrains.set(p.playerId, { decideTimer: Math.random() * 0.4, supportSide: Math.random() < 0.5 ? -1 : 1 });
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

  let ballMode: BallMode = 'loose';
  let ballVx = 0;
  let ballVz = 0;
  let ballOwnerId: string | null = null;
  let passFromId: string | null = null;
  let passToId: string | null = null;
  let passTargetX = 0;
  let passTargetZ = 0;
  let shotById: string | null = null;
  let assistFromId: string | null = null;
  let assistTimer = 0;
  let lastAttackTouchId: string | null = null;
  let resetTimer = 0;
  let kickoffTeam: 0 | 1 = 0;
  let callFromId: string | null = null;
  let callTimer = 0;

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

  function owner(): MinigameActor | null {
    return ballOwnerId ? actorById.get(ballOwnerId) ?? null : null;
  }

  function creditDefense(actor: MinigameActor, verb: string): void {
    const pid = actor.participant.playerId;
    if (defenseCreditCd[pid] > 0) return;
    defenseCreditCd[pid] = DEFENSE_CREDIT_CD;
    scores[pid] += 1;
    tieBreakers[pid] += 10;
    setStatus(`🛡️ ${actor.participant.name} ${verb}！${teamName(actor.participant.teamIndex!)} +1`, 1.5);
  }

  function gainPossession(actor: MinigameActor, viaPassFrom: string | null): void {
    ballMode = 'owned';
    ballOwnerId = actor.participant.playerId;
    ballVx = 0;
    ballVz = 0;
    lastAttackTouchId = actor.participant.playerId;
    if (viaPassFrom && viaPassFrom !== actor.participant.playerId) {
      const passer = actorById.get(viaPassFrom);
      if (passer && passer.participant.teamIndex === actor.participant.teamIndex) {
        assistFromId = viaPassFrom;
        assistTimer = ASSIST_WINDOW;
      } else {
        assistFromId = null;
        assistTimer = 0;
      }
    } else if (!viaPassFrom) {
      assistFromId = null;
      assistTimer = 0;
    }
    passFromId = null;
    passToId = null;
    shotById = null;
    if (callFromId === actor.participant.playerId) callFromId = null;
  }

  function doPass(actor: MinigameActor): void {
    const mate = teammateOf(actor);
    const from = actor.group.position;
    const to = mate.group.position;
    const dist = Math.hypot(to.x - from.x, to.z - from.z);
    const speed = THREE.MathUtils.clamp(6.5 + dist * 0.85, 8, 11.5);
    const lead = Math.min(0.55, dist / speed) * 0.8;
    passTargetX = THREE.MathUtils.clamp(to.x + mate.vx * lead, -BOUND_X, BOUND_X);
    passTargetZ = THREE.MathUtils.clamp(to.z + mate.vz * lead, -BOUND_Z, BOUND_Z);
    const dx = passTargetX - from.x;
    const dz = passTargetZ - from.z;
    const d = Math.hypot(dx, dz) || 1;
    ballMode = 'pass';
    ballOwnerId = null;
    passFromId = actor.participant.playerId;
    passToId = mate.participant.playerId;
    ball.position.set(from.x + (dx / d) * 0.6, 0.4, from.z + (dz / d) * 0.6);
    ballVx = (dx / d) * speed;
    ballVz = (dz / d) * speed;
    pickupLock[actor.participant.playerId] = 0.45;
    actor.headingYaw = Math.atan2(dx, dz);
    feedback.success(actor);
    arena.spawnBurst(ball.position.clone(), TEAM_COLORS[actor.participant.teamIndex!], 7);
    if (actor.participant.controlType === 'human') audioManager.play('tap');
  }

  function doShoot(actor: MinigameActor, stickZ: number): void {
    const team = actor.participant.teamIndex!;
    const dir = attackDir(team);
    const diff = actor.participant.aiDifficulty;
    const aimError = actor.participant.controlType === 'human'
      ? 0
      : (Math.random() * 2 - 1) * (diff === 'hard' ? 0.35 : diff === 'normal' ? 0.7 : 1.15);
    const aimZ = THREE.MathUtils.clamp(
      actor.group.position.z * 0.45 + stickZ * 1.9 + aimError, -GOAL_HALF + 0.25, GOAL_HALF - 0.25,
    );
    const gx = dir * (GOAL_X + 0.4);
    const dx = gx - actor.group.position.x;
    const dz = aimZ - actor.group.position.z;
    const d = Math.hypot(dx, dz) || 1;
    const speed = 13.5;
    ballMode = 'shot';
    ballOwnerId = null;
    shotById = actor.participant.playerId;
    lastAttackTouchId = actor.participant.playerId;
    ball.position.set(
      actor.group.position.x + (dx / d) * 0.65, 0.42, actor.group.position.z + (dz / d) * 0.65,
    );
    ballVx = (dx / d) * speed;
    ballVz = (dz / d) * speed;
    pickupLock[actor.participant.playerId] = 0.6;
    actor.headingYaw = Math.atan2(dx, dz);
    feedback.success(actor);
    arena.spawnBurst(ball.position.clone(), '#FFD21F', 12);
    arena.emitEffect('sparkle', ball.position.clone(), '#FFD21F');
    setStatus(`💥 ${actor.participant.name} 射門！`, 1.1);
    audioManager.play('boost');
  }

  function doDash(actor: MinigameActor, mx: number, mz: number): void {
    const pid = actor.participant.playerId;
    const len = Math.hypot(mx, mz);
    const dx = len > 0.2 ? mx / len : Math.sin(actor.headingYaw);
    const dz = len > 0.2 ? mz / len : Math.cos(actor.headingYaw);
    dashTimer[pid] = 0.26;
    dashDir.set(pid, { x: dx, z: dz });
    dashHitDone.delete(pid);
    actor.headingYaw = Math.atan2(dx, dz);
    feedback.success(actor);
    if (actor.participant.controlType === 'human') audioManager.play('boost');
  }

  /** Would pressing the button right now shoot (vs pass) for this carrier? */
  function wouldShoot(actor: MinigameActor, stickX: number, stickZ: number): boolean {
    const team = actor.participant.teamIndex!;
    const distGoal = Math.abs(attackDir(team) * GOAL_X - actor.group.position.x);
    if (distGoal > SHOOT_RANGE) return false;
    const len = Math.hypot(stickX, stickZ);
    if (len <= 0.25) return distGoal < 3.7;
    return stickX * attackDir(team) / len > 0.42;
  }

  function handleAction(actor: MinigameActor, mx: number, mz: number): void {
    const pid = actor.participant.playerId;
    const isHuman = actor.participant.controlType === 'human';
    if (resetTimer > 0) return;
    if (actor.stunTimer > 0.12) {
      if (isHuman && feedback.denied(actor)) audioManager.play('back');
      if (isHuman) setStatus(`${actor.participant.name} 被鏟倒了，稍等一下！`, 0.8);
      return;
    }
    const holder = owner();
    if (holder === actor) {
      if (wouldShoot(actor, mx, mz)) doShoot(actor, mz);
      else doPass(actor);
      return;
    }
    if (holder && holder.participant.teamIndex === actor.participant.teamIndex) {
      // Call for the ball.
      if (callCd[pid] > 0) {
        if (isHuman && feedback.denied(actor)) audioManager.play('back');
        return;
      }
      callCd[pid] = CALL_COOLDOWN;
      callFromId = pid;
      callTimer = 1.6;
      feedback.success(actor);
      arena.spawnBurst(
        actor.group.position.clone().add(new THREE.Vector3(0, 1.9, 0)),
        TEAM_COLORS[actor.participant.teamIndex!], 8,
      );
      setStatus(`🙋 ${actor.participant.name} 要球！傳給隊友吧`, 1.2);
      if (isHuman) audioManager.play('switch');
      // An AI carrier answers the call almost immediately.
      if (holder.participant.controlType !== 'human') {
        const brain = aiBrains.get(holder.participant.playerId);
        if (brain) brain.decideTimer = Math.min(brain.decideTimer, 0.22);
      }
      return;
    }
    // Opponent holds it (or it's loose): slide tackle / dash onto it.
    if (tackleCd[pid] > 0) {
      if (isHuman && feedback.denied(actor)) audioManager.play('back');
      if (isHuman) setStatus(`滑鏟冷卻中（${tackleCd[pid].toFixed(1)} 秒）`, 0.7);
      return;
    }
    tackleCd[pid] = TACKLE_COOLDOWN;
    // Dash toward the ball if the stick is neutral, else stick direction.
    if (Math.hypot(mx, mz) <= 0.2) {
      const dx = ball.position.x - actor.group.position.x;
      const dz = ball.position.z - actor.group.position.z;
      const d = Math.hypot(dx, dz) || 1;
      doDash(actor, dx / d, dz / d);
    } else {
      doDash(actor, mx, mz);
    }
  }

  function scoreGoal(scoringTeam: 0 | 1): void {
    const scorerId =
      (shotById && actorById.get(shotById)?.participant.teamIndex === scoringTeam
        ? shotById
        : lastAttackTouchId && actorById.get(lastAttackTouchId)?.participant.teamIndex === scoringTeam
          ? lastAttackTouchId
          : actors
              .filter((a) => a.participant.teamIndex === scoringTeam)
              .sort((a, b) =>
                a.group.position.distanceTo(ball.position) - b.group.position.distanceTo(ball.position),
              )[0]?.participant.playerId) ?? null;
    let assistText = '';
    if (scorerId) {
      scores[scorerId] += 3;
      tieBreakers[scorerId] += 100;
      const scorer = actorById.get(scorerId)!;
      if (
        assistFromId && assistTimer > 0 && assistFromId !== scorerId &&
        actorById.get(assistFromId)?.participant.teamIndex === scoringTeam
      ) {
        scores[assistFromId] += 2;
        tieBreakers[assistFromId] += 60;
        assistText = `（${actorById.get(assistFromId)!.participant.name} 助攻 +2）`;
      }
      setStatus(`⚽ ${teamName(scoringTeam)}進球！${scorer.participant.name} +3${assistText}`, 2.4);
    } else {
      setStatus(`⚽ ${teamName(scoringTeam)}進球！`, 2.4);
    }
    ballMode = 'dead';
    ballOwnerId = null;
    ballVx = 0;
    ballVz = 0;
    assistFromId = null;
    assistTimer = 0;
    shotById = null;
    kickoffTeam = (scoringTeam === 0 ? 1 : 0) as 0 | 1;
    resetTimer = 1.6;
    shakeTime = 0.22;
    arena.spawnBurst(ball.position.clone().add(new THREE.Vector3(0, 0.6, 0)), TEAM_COLORS[scoringTeam], 26);
    arena.spawnBurst(ball.position.clone().add(new THREE.Vector3(0, 1.1, 0)), '#FFD21F', 18);
    arena.emitEffect('mg-score', ball.position.clone().add(new THREE.Vector3(0, 0.8, 0)), TEAM_COLORS[scoringTeam]);
    audioManager.play('score');
    if (humanParticipants.some((p) => p.teamIndex === scoringTeam)) audioManager.play('star');
  }

  // Kickoff ball sits loose at centre, nudged toward the kickoff team's
  // own half — nobody starts holding it, so no instant pass-and-score.
  function placeKickoffBall(team: 0 | 1): void {
    ballMode = 'loose';
    ballOwnerId = null;
    passFromId = null;
    passToId = null;
    shotById = null;
    assistFromId = null;
    assistTimer = 0;
    ballVx = 0;
    ballVz = 0;
    ball.position.set(-attackDir(team) * 1.35, 0.4, 0);
  }

  function resetKickoff(): void {
    actors.forEach((actor, idx) => {
      const sp = spawnCoords[idx];
      actor.group.position.set(sp[0], sp[1], sp[2]);
      actor.vx = 0;
      actor.vz = 0;
      actor.stunTimer = 0;
      actor.headingYaw = Math.atan2(-sp[0], -sp[2]);
    });
    placeKickoffBall(kickoffTeam);
    setStatus(`⚽ ${teamName(kickoffTeam)}開球，衝去拿球！`, 1.4);
  }

  // ---------- AI ----------
  function steerAi(actor: MinigameActor, dt: number): { mx: number; mz: number; act: boolean } {
    const pid = actor.participant.playerId;
    const team = actor.participant.teamIndex!;
    const diff = actor.participant.aiDifficulty;
    const brain = aiBrains.get(pid)!;
    const pos = actor.group.position;
    const holder = owner();
    const mate = teammateOf(actor);
    const speedScale = diff === 'hard' ? 1 : diff === 'normal' ? 0.93 : 0.82;
    brain.decideTimer -= dt;

    const toward = (tx: number, tz: number, urgency = 1) => {
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const d = Math.hypot(dx, dz) || 1;
      const arrive = Math.min(1, d / 0.9);
      return { mx: (dx / d) * speedScale * urgency * arrive, mz: (dz / d) * speedScale * urgency * arrive, act: false };
    };

    if (resetTimer > 0) return { mx: 0, mz: 0, act: false };

    // I have the ball: dribble, pass under pressure / to a freer teammate,
    // shoot in range. Answering a teammate's call beats everything.
    if (holder === actor) {
      const dir = attackDir(team);
      const goalX = dir * GOAL_X;
      const distGoal = Math.abs(goalX - pos.x);
      const nearestOpp = actors
        .filter((o) => o.participant.teamIndex !== team)
        .sort((a, b) =>
          a.group.position.distanceTo(pos) - b.group.position.distanceTo(pos))[0];
      const oppDist = nearestOpp ? nearestOpp.group.position.distanceTo(pos) : 99;
      const mateDist = mate.group.position.distanceTo(pos);
      const mateForward = (mate.group.position.x - pos.x) * dir;
      if (brain.decideTimer <= 0) {
        brain.decideTimer = diff === 'hard' ? 0.32 : diff === 'normal' ? 0.5 : 0.75;
        const called = callFromId === mate.participant.playerId;
        const shootRange = diff === 'hard' ? 4.7 : diff === 'normal' ? 4.2 : 3.6;
        if (called && mateDist > 1.6) {
          callFromId = null;
          return { mx: -dir, mz: 0, act: true }; // stick away from goal = pass
        }
        if (distGoal < shootRange && Math.abs(pos.z) < 3.6 && oppDist > 0.9) {
          return { mx: dir, mz: THREE.MathUtils.clamp(-pos.z * 0.22, -0.7, 0.7), act: true };
        }
        const pressured = oppDist < (diff === 'hard' ? 2.1 : 1.7);
        const mateOpen = mateForward > 0.8 && mateDist > 2.2;
        if ((pressured && mateDist > 1.8) || (mateOpen && Math.random() < (diff === 'hard' ? 0.55 : 0.3))) {
          return { mx: -dir, mz: Math.sign(mate.group.position.z - pos.z) * 0.4, act: true };
        }
      }
      // Dribble toward goal, veering away from the nearest defender.
      let tx = goalX;
      let tz = THREE.MathUtils.clamp(pos.z * 0.45, -1.6, 1.6);
      if (nearestOpp && oppDist < 2.6) {
        const awayZ = Math.sign(pos.z - nearestOpp.group.position.z) || brain.supportSide;
        tz = THREE.MathUtils.clamp(pos.z + awayZ * 1.9, -BOUND_Z + 0.6, BOUND_Z - 0.6);
        tx = pos.x + dir * 2.4;
      }
      return toward(tx, tz);
    }

    // Teammate has it: make a run into open space ahead of the ball so
    // there is always a pass on; occasionally call for it when wide open.
    if (holder && holder.participant.teamIndex === team) {
      const dir = attackDir(team);
      if (brain.decideTimer <= 0) {
        brain.decideTimer = 0.6;
        brain.supportSide = holder.group.position.z > 0.6 ? -1 : holder.group.position.z < -0.6 ? 1 : brain.supportSide;
        const openSpace = actors
          .filter((o) => o.participant.teamIndex !== team)
          .every((o) => o.group.position.distanceTo(pos) > 2.4);
        const forward = (pos.x - holder.group.position.x) * dir > 0.5;
        if (openSpace && forward && callCd[pid] <= 0 && Math.random() < 0.5) {
          return { mx: 0, mz: 0, act: true };
        }
      }
      const tx = THREE.MathUtils.clamp(holder.group.position.x + dir * 3.1, -BOUND_X + 0.7, BOUND_X - 0.7);
      const tz = THREE.MathUtils.clamp(brain.supportSide * 2.9, -BOUND_Z + 0.7, BOUND_Z - 0.7);
      if (Math.hypot(tx - pos.x, tz - pos.z) < 0.7) {
        // Hold the lane, drifting slowly toward goal to stay an option.
        return toward(pos.x + dir * 0.8, tz, 0.45);
      }
      return toward(tx, tz);
    }

    // Ball in flight / loose.
    if (ballMode === 'pass' && passToId === pid) {
      return toward(passTargetX, passTargetZ);
    }
    if (ballMode !== 'owned') {
      const myDist = Math.hypot(ball.position.x - pos.x, ball.position.z - pos.z);
      const mateDist = Math.hypot(ball.position.x - mate.group.position.x, ball.position.z - mate.group.position.z);
      if (ballMode === 'shot' && Math.sign(ballVx) === -attackDir(team)) {
        // Shot coming at our goal: get goal-side and block the lane.
        const gx = -attackDir(team) * (BOUND_X - 0.55);
        return toward(gx, THREE.MathUtils.clamp(ball.position.z + ballVz * 0.25, -GOAL_HALF, GOAL_HALF));
      }
      if (myDist <= mateDist + 0.4) {
        // Chase the intercept point, dash when close on higher difficulties.
        const lead = Math.min(0.4, myDist / 7);
        const act = myDist > 1.1 && myDist < 2.3 && tackleCd[pid] <= 0 &&
          diff !== 'easy' && Math.random() < 1.6 * dt;
        return { ...toward(ball.position.x + ballVx * lead, ball.position.z + ballVz * lead), act };
      }
      // Mate is chasing: take the support / cover spot.
      const dir = attackDir(team);
      return toward(
        THREE.MathUtils.clamp(ball.position.x + dir * 1.6, -BOUND_X + 0.8, BOUND_X - 0.8),
        THREE.MathUtils.clamp(-ball.position.z * 0.6, -3, 3),
        0.8,
      );
    }

    // Defending: nearest presses the carrier and tackles in range, the
    // other guards goal-side and marks the free opponent.
    const carrier = holder!;
    const myDist = carrier.group.position.distanceTo(pos);
    const mateDist = carrier.group.position.distanceTo(mate.group.position);
    if (myDist <= mateDist + 0.3) {
      const lead = 0.22;
      const tx = carrier.group.position.x + carrier.vx * lead;
      const tz = carrier.group.position.z + carrier.vz * lead;
      const tackleRange = diff === 'hard' ? 1.65 : diff === 'normal' ? 1.5 : 1.3;
      const act = myDist < tackleRange && tackleCd[pid] <= 0 &&
        Math.random() < (diff === 'hard' ? 3.2 : diff === 'normal' ? 2.2 : 1.3) * dt;
      return { ...toward(tx, tz), act };
    }
    const freeOpp = teammateOf(carrier);
    const ownGoalX = -attackDir(team) * BOUND_X;
    const tx = (freeOpp.group.position.x + ownGoalX) / 2;
    const tz = freeOpp.group.position.z * 0.62;
    return toward(
      THREE.MathUtils.clamp(tx, -BOUND_X + 0.6, BOUND_X - 0.6),
      THREE.MathUtils.clamp(tz, -BOUND_Z + 0.6, BOUND_Z - 0.6),
      0.9,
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
    if (timeLeft <= 6 && running) return '⏰ 最後機會！傳給隊友射門，助攻也算分';
    if (humanParticipants.length === 1) {
      const me = actorById.get(humanParticipants[0].playerId)!;
      const holder = owner();
      if (holder === me) return '⚽ 你持球：推向球門按鈕射門，推向隊友按鈕傳球';
      if (holder && holder.participant.teamIndex === me.participant.teamIndex) {
        return '🙋 隊友持球：跑出空檔，按鈕要球';
      }
      if (holder) return '🛡️ 敵隊持球：靠近按鈕滑鏟搶球，守住球門';
      return '⚽ 球是自由的：衝過去搶球';
    }
    return '⚽ 2v2 傳球射門：進球 +3、助攻 +2、搶斷 +1';
  }

  arena.startLoop((elapsed, dt) => {
    if (finished) return;

    const shake = shakeTime > 0
      ? new THREE.Vector3((Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.14, 0)
      : new THREE.Vector3();
    if (shakeTime > 0) shakeTime -= dt;
    arena.camera.position.lerp(
      new THREE.Vector3(0, multiHumanMode ? 14.2 : 13.6, multiHumanMode ? 13.9 : 13.4).add(shake),
      1 - Math.exp(-6 * dt),
    );
    arena.camera.lookAt(0, 0.2, 0);

    // Ambient: marker bob, goal glow pulse, ball ring spin.
    for (const actor of actors) {
      const marker = markers.get(actor.participant.playerId)!;
      marker.position.y = 2.25 + Math.sin(elapsed * 3.4 + actor.participant.slotIndex * 1.7) * 0.09;
      marker.rotation.y = elapsed * 1.6;
    }
    goalGlows.forEach((glow, team) => {
      const mat = glow.material as THREE.MeshBasicMaterial;
      const threat = ballMode === 'shot' && Math.sign(ballVx) === attackDir(team as 0 | 1) ? 0.35 : 0;
      mat.opacity = 0.45 + Math.sin(elapsed * 4) * 0.15 + threat;
    });
    ballRing.rotation.z = elapsed * 2.2;

    if (!running) return;

    dt = Math.min(dt, timeLeft);
    timeLeft = Math.max(0, timeLeft - dt);
    if (statusTagTimer > 0) {
      statusTagTimer -= dt;
      if (statusTagTimer <= 0) statusTag = null;
    }
    if (assistTimer > 0) {
      assistTimer -= dt;
      if (assistTimer <= 0) assistFromId = null;
    }
    if (callTimer > 0) {
      callTimer -= dt;
      if (callTimer <= 0) callFromId = null;
    }
    if (resetTimer > 0) {
      resetTimer -= dt;
      if (resetTimer <= 0 && timeLeft > 0) resetKickoff();
    }

    // ----- Movement & actions -----
    for (const actor of actors) {
      const pid = actor.participant.playerId;
      const isHuman = actor.participant.controlType === 'human';
      for (const cd of [tackleCd, callCd, defenseCreditCd, pickupLock]) {
        if (cd[pid] > 0) cd[pid] -= dt;
      }
      const prevTackleCd = tackleCd[pid];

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
      } else if (resetTimer <= 0) {
        const ai = steerAi(actor, dt);
        mx = ai.mx;
        mz = ai.mz;
        wantAct = ai.act;
      }
      if (wantAct) handleAction(actor, mx, mz);
      if (isHuman && prevTackleCd > 0 && tackleCd[pid] <= 0) {
        feedback.ready(actor);
        audioManager.play('tap');
      }

      if (actor.stunTimer > 0) actor.stunTimer -= dt;
      const holder = owner();
      const carrying = holder === actor;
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
        if (dashTimer[pid] <= 0 && !dashHitDone.has(pid) && holder &&
            holder.participant.teamIndex !== actor.participant.teamIndex) {
          // Whiffed tackle: brief stumble so spamming the button costs.
          actor.stunTimer = Math.max(actor.stunTimer, 0.34);
          if (isHuman) {
            feedback.denied(actor);
            setStatus('滑鏟撲空！', 0.7);
          }
        }
      } else if (actor.stunTimer <= 0 && resetTimer <= 0) {
        const moveLen = Math.hypot(mx, mz);
        // Carrying slows you: dribbling through both defenders is slow,
        // passing is fast. That asymmetry is the whole game.
        const speed = carrying ? 4.85 : 5.85;
        if (moveLen > 0.08) {
          const scale = (speed * Math.min(1, moveLen)) / Math.max(1, moveLen);
          targetVx = mx * scale;
          targetVz = mz * scale;
          actor.headingYaw = Math.atan2(targetVx, targetVz);
        }
      }
      const dampLambda = dashing ? 26 : 12;
      actor.vx = THREE.MathUtils.damp(actor.vx, targetVx, dampLambda, dt);
      actor.vz = THREE.MathUtils.damp(actor.vz, targetVz, dampLambda, dt);
      actor.group.position.x = THREE.MathUtils.clamp(
        actor.group.position.x + actor.vx * dt, -BOUND_X, BOUND_X,
      );
      actor.group.position.z = THREE.MathUtils.clamp(
        actor.group.position.z + actor.vz * dt, -BOUND_Z, BOUND_Z,
      );
      actor.group.position.y = 0.06;

      const spd = Math.hypot(actor.vx, actor.vz);
      if (actor.stunTimer > 0.12) arena.setActorAnimation(actor, 'fall');
      else arena.setActorAnimation(actor, spd > 3.4 ? 'run' : spd > 0.45 ? 'walk' : 'idle');

      const ready01 = holder === actor || (holder && holder.participant.teamIndex === actor.participant.teamIndex)
        ? 1
        : 1 - Math.max(0, tackleCd[pid]) / TACKLE_COOLDOWN;
      feedback.update(actor, dt, ready01, carrying ? 1.3 : isHuman ? 1.12 : 0.95);
    }

    // Soft separation so bodies don't stack (tackle contact handled below).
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

    // ----- Tackle contact -----
    const holderNow = owner();
    if (holderNow && resetTimer <= 0) {
      for (const actor of actors) {
        if (actor === holderNow) continue;
        if (actor.participant.teamIndex === holderNow.participant.teamIndex) continue;
        const pid = actor.participant.playerId;
        if (dashTimer[pid] <= 0 || dashHitDone.has(pid)) continue;
        const d = actor.group.position.distanceTo(holderNow.group.position);
        if (d < 1.05) {
          dashHitDone.add(pid);
          const victim = holderNow;
          victim.stunTimer = Math.max(victim.stunTimer, 0.55);
          pickupLock[victim.participant.playerId] = 1.0;
          gainPossession(actor, null);
          creditDefense(actor, '滑鏟搶斷');
          arena.spawnBurst(
            victim.group.position.clone().add(new THREE.Vector3(0, 0.6, 0)), '#FFFFFF', 12,
          );
          arena.emitEffect('mg-score', actor.group.position.clone().add(new THREE.Vector3(0, 0.8, 0)),
            TEAM_COLORS[actor.participant.teamIndex!]);
          audioManager.play('hit');
          break;
        }
      }
    }

    // ----- Ball physics -----
    if (ballMode === 'owned') {
      const holder = owner()!;
      const fx = Math.sin(holder.headingYaw);
      const fz = Math.cos(holder.headingYaw);
      ball.position.set(
        THREE.MathUtils.clamp(holder.group.position.x + fx * 0.72, -BOUND_X - 0.2, BOUND_X + 0.2),
        0.4 + Math.abs(Math.sin(elapsed * 9)) * 0.05,
        THREE.MathUtils.clamp(holder.group.position.z + fz * 0.72, -BOUND_Z, BOUND_Z),
      );
      ball.rotation.x += Math.hypot(holder.vx, holder.vz) * dt * 2.4;
      (ballRing.material as THREE.MeshBasicMaterial).color.set(TEAM_COLORS[holder.participant.teamIndex!]);
    } else if (ballMode !== 'dead') {
      ball.position.x += ballVx * dt;
      ball.position.z += ballVz * dt;
      ball.position.y = 0.4;
      ball.rotation.x += Math.hypot(ballVx, ballVz) * dt * 2.2;
      ball.rotation.z -= ballVx * dt * 1.4;
      (ballRing.material as THREE.MeshBasicMaterial).color.set('#FFD21F');

      // Goal / wall resolution on the goal lines.
      if (Math.abs(ball.position.x) > GOAL_X - 0.1 && Math.abs(ball.position.z) < GOAL_HALF) {
        scoreGoal(ball.position.x > 0 ? 0 : 1);
      } else {
        if (ball.position.x > BOUND_X + 0.25) {
          ball.position.x = BOUND_X + 0.25;
          ballVx = -Math.abs(ballVx) * 0.55;
          if (ballMode === 'shot') ballMode = 'loose';
        } else if (ball.position.x < -BOUND_X - 0.25) {
          ball.position.x = -BOUND_X - 0.25;
          ballVx = Math.abs(ballVx) * 0.55;
          if (ballMode === 'shot') ballMode = 'loose';
        }
        if (ball.position.z > BOUND_Z + 0.2) {
          ball.position.z = BOUND_Z + 0.2;
          ballVz = -Math.abs(ballVz) * 0.55;
        } else if (ball.position.z < -BOUND_Z - 0.2) {
          ball.position.z = -BOUND_Z - 0.2;
          ballVz = Math.abs(ballVz) * 0.55;
        }
      }

      if (ballMode === 'pass') {
        const remaining = Math.hypot(passTargetX - ball.position.x, passTargetZ - ball.position.z);
        if (remaining < 0.35) {
          // Nobody met it: rolls loose past the target.
          ballMode = 'loose';
          ballVx *= 0.45;
          ballVz *= 0.45;
        }
      }
      if (ballMode === 'loose') {
        const friction = Math.exp(-1.7 * dt);
        ballVx *= friction;
        ballVz *= friction;
      }

      // Catches / interceptions / blocks / loose pickups. (resetTimer
      // guards the goal frame, where scoreGoal just set the ball dead.)
      if (resetTimer <= 0) {
        for (const actor of actors) {
          const pid = actor.participant.playerId;
          if (actor.stunTimer > 0.12 || pickupLock[pid] > 0) continue;
          const d = Math.hypot(
            ball.position.x - actor.group.position.x,
            ball.position.z - actor.group.position.z,
          );
          if (ballMode === 'pass') {
            const passerTeam = passFromId ? actorById.get(passFromId)?.participant.teamIndex : undefined;
            if (pid === passToId && d < 0.98) {
              gainPossession(actor, passFromId);
              arena.spawnBurst(ball.position.clone(), TEAM_COLORS[actor.participant.teamIndex!], 8);
              if (actor.participant.controlType === 'human') audioManager.play('item');
              break;
            }
            if (actor.participant.teamIndex !== passerTeam && d < 0.62) {
              const from = passFromId;
              gainPossession(actor, null);
              creditDefense(actor, '攔截傳球');
              arena.spawnBurst(ball.position.clone(), '#FFFFFF', 10);
              audioManager.play('hit');
              void from;
              break;
            }
            if (actor.participant.teamIndex === passerTeam && pid !== passFromId && d < 0.7) {
              gainPossession(actor, passFromId);
              break;
            }
          } else if (ballMode === 'shot') {
            const shooterTeam = shotById ? actorById.get(shotById)?.participant.teamIndex : undefined;
            if (actor.participant.teamIndex !== shooterTeam && d < 0.66) {
              // Blocked: deflect loose away from goal, blocker credited.
              creditDefense(actor, '擋下射門');
              ballMode = 'loose';
              shotById = null;
              const away = -Math.sign(ballVx) || 1;
              ballVx = away * (2.6 + Math.random() * 1.6);
              ballVz = (Math.random() * 2 - 1) * 3.4;
              actor.stunTimer = Math.max(actor.stunTimer, 0.28);
              arena.spawnBurst(ball.position.clone(), '#FFFFFF', 14);
              arena.emitEffect('sparkle', ball.position.clone(), '#FFFFFF');
              setStatus(`🧱 ${actor.participant.name} 擋下射門！`, 1.4);
              audioManager.play('hit');
              break;
            }
          } else if (ballMode === 'loose' && d < 0.78) {
            gainPossession(actor, null);
            arena.spawnBurst(ball.position.clone(), TEAM_COLORS[actor.participant.teamIndex!], 7);
            if (actor.participant.controlType === 'human') audioManager.play('item');
            break;
          }
        }
      }
    }

    // ----- Aim arrow + pass target ring -----
    const holder = owner();
    if (holder && resetTimer <= 0) {
      const isHuman = holder.participant.controlType === 'human';
      const input = isHuman ? humanInputs.get(holder.participant.playerId) : undefined;
      const shooting = wouldShoot(holder, input?.moveX ?? 0, input?.moveY ?? 0);
      const mate = teammateOf(holder);
      const tx = shooting ? attackDir(holder.participant.teamIndex!) * GOAL_X : mate.group.position.x;
      const tz = shooting ? 0 : mate.group.position.z;
      const dx = tx - holder.group.position.x;
      const dz = tz - holder.group.position.z;
      aimArrow.visible = true;
      aimArrow.position.set(holder.group.position.x, 0.1, holder.group.position.z);
      aimArrow.rotation.y = Math.atan2(dx, dz);
      const pulse = 1 + Math.sin(elapsed * 7) * 0.08;
      aimArrow.scale.set(pulse, 1, shooting ? 1.35 : Math.min(1.6, Math.hypot(dx, dz) / 3.2));
      aimMat.color.set(shooting ? '#FFD21F' : TEAM_COLORS[holder.participant.teamIndex!]);
      targetRing.visible = !shooting;
      targetRing.position.set(mate.group.position.x, 0.09, mate.group.position.z);
      (targetRing.material as THREE.MeshBasicMaterial).color.set(
        TEAM_COLORS[holder.participant.teamIndex!],
      );
      const ringScale = 1 + Math.sin(elapsed * 6) * 0.12;
      targetRing.scale.set(ringScale, ringScale, 1);
    } else if (callFromId && actorById.get(callFromId)) {
      const caller = actorById.get(callFromId)!;
      aimArrow.visible = false;
      targetRing.visible = true;
      targetRing.position.set(caller.group.position.x, 0.09, caller.group.position.z);
      (targetRing.material as THREE.MeshBasicMaterial).color.set('#FFFFFF');
    } else {
      aimArrow.visible = false;
      targetRing.visible = false;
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
      kickoffTeam = 0;
      placeKickoffBall(kickoffTeam);
      callbacks.onHudUpdate({
        timeRemainingSec: MATCH_DURATION,
        scores: { ...scores },
        statusTag: '⚽ 2v2 傳球射門！紅隊攻右邊藍門，藍隊攻左邊紅門',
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
