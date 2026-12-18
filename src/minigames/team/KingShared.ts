import * as THREE from 'three';
import { computeTeamTotals, SOLO_COLOR } from '../core/teamMode';
import type { MinigameParticipant } from '../core/types';
import type { MinigameActor, MinigameArenaBase } from '../scenes/MinigameArenaBase';
import { box, cone, cyl, sphere } from '../scenes/DecorKit';

/**
 * Shared helpers for the dedicated 1v3 「王者」 scenes (KingHunt / KingStomp).
 *
 * Contract (see core/teamMode.ts): exactly 4 participants, the 王者 is
 * teamIndex 0 + isSolo, the other three are teamIndex 1 challengers.
 * Scenes report individual scores; settlement multiplies the 王者 by
 * SOLO_SCORE_MULTIPLIER (×2) and sums the three challengers, so each
 * scene's scoring pace is tuned around that (see per-scene comments).
 */

/** 王者 body scale multiplier on top of the scene's base actor scale. */
export const KING_SCALE = 1.35;

/**
 * Joystick-corner signs by slotIndex (camera looks from +Z, so screen
 * bottom = +Z): P1 bottom-left, P2 bottom-right, P3 top-left, P4 top-right.
 */
export const CORNER_SIGNS: [number, number][] = [
  [-1, 1],
  [1, 1],
  [-1, -1],
  [1, -1],
];

export function cornerSpawn(
  slotIndex: number,
  radiusX: number,
  radiusZ: number,
  y = 0.06,
): [number, number, number] {
  const [sx, sz] = CORNER_SIGNS[Math.min(Math.max(slotIndex, 0), 3)];
  return [sx * radiusX, y, sz * radiusZ];
}

export function isKingParticipant(p: MinigameParticipant): boolean {
  return p.teamIndex === 0 && !!p.isSolo;
}

/**
 * Resolve roles defensively: contract guarantees one isSolo 王者, but if
 * integration ever hands over a malformed roster the scene still plays
 * (first solo / team-0 / first participant becomes the 王者).
 */
export function resolveKing(participants: MinigameParticipant[]): MinigameParticipant {
  return (
    participants.find(isKingParticipant) ??
    participants.find((p) => p.isSolo) ??
    participants.find((p) => p.teamIndex === 0) ??
    participants[0]
  );
}

/** HUD objective line: live team totals with the 王者 ×2 already applied. */
export function kingScoreLabel(
  participants: MinigameParticipant[],
  scores: Record<string, number>,
): string {
  const [king, challengers] = computeTeamTotals(participants, scores);
  return `👑王者 ${king} vs 挑戰者 ${challengers}`;
}

/** Opening status tag, phrased for whoever the (first) human is playing. */
export function kingIntroTag(
  participants: MinigameParticipant[],
  king: MinigameParticipant,
  kingText: string,
  challengerText: string,
  spectateText: string,
): string {
  const humans = participants.filter((p) => p.controlType === 'human');
  if (humans.length === 1) {
    return humans[0].playerId === king.playerId ? kingText : challengerText;
  }
  return spectateText;
}

/**
 * 王者 regalia: 1.35× body, gold crown with gems, red cape and gold
 * shoulder pads. Call after spawnActors; `baseScale` is the scale the
 * scene passed to spawnActors. Returns the crown group (for idle bobbing).
 */
export function applyKingRegalia(
  arena: MinigameArenaBase,
  actor: MinigameActor,
  baseScale: number,
): THREE.Group {
  actor.group.scale.setScalar(baseScale * KING_SCALE);

  const crown = new THREE.Group();
  crown.add(cyl(arena, 0.34, 0.4, 0.24, SOLO_COLOR, 0, 0, 0, 12, 0.28));
  crown.add(cyl(arena, 0.42, 0.42, 0.09, '#FFD21F', 0, -0.14, 0, 12, 0.28));
  const gemColors = ['#FF2E54', '#2563EB', '#22C55E', '#A855F7', '#FF2E54'];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    crown.add(
      cone(arena, 0.1, 0.34, '#FFD21F', Math.cos(a) * 0.31, 0.27, Math.sin(a) * 0.31, 6),
    );
    crown.add(
      sphere(arena, 0.07, gemColors[i], Math.cos(a) * 0.38, -0.02, Math.sin(a) * 0.38, 0.25),
    );
  }
  crown.position.set(0, 1.86, 0);
  crown.rotation.z = 0.1;
  actor.group.add(crown);

  // Cape behind the torso (-Z local) with a gold hem; shoulder pads.
  const cape = box(arena, 0.78, 1.05, 0.09, '#B91C1C', 0, 0.95, -0.34, 0.7);
  cape.rotation.x = 0.16;
  actor.group.add(cape);
  const hem = box(arena, 0.8, 0.13, 0.1, '#FFD21F', 0, 0.46, -0.42, 0.4);
  hem.rotation.x = 0.16;
  actor.group.add(hem);
  for (const sx of [-0.52, 0.52]) {
    const pad = sphere(arena, 0.24, SOLO_COLOR, sx, 1.32, 0, 0.35);
    pad.scale.y = 0.72;
    actor.group.add(pad);
  }
  return crown;
}

/** Axis-aligned rectangular obstacle (hedges, crates) for push-out collision. */
export interface RectObstacle {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
}

/** Push a circle (actor at pos, given radius) out of every rect obstacle. */
export function resolveRectObstacles(
  pos: THREE.Vector3,
  radius: number,
  obstacles: RectObstacle[],
): void {
  for (const o of obstacles) {
    const dx = pos.x - o.x;
    const dz = pos.z - o.z;
    const px = o.halfW + radius - Math.abs(dx);
    const pz = o.halfD + radius - Math.abs(dz);
    if (px <= 0 || pz <= 0) continue;
    if (px < pz) pos.x = o.x + Math.sign(dx || 1) * (o.halfW + radius);
    else pos.z = o.z + Math.sign(dz || 1) * (o.halfD + radius);
  }
}

/** Push a circle out of a round obstacle (fountain, tower base). */
export function resolveCircleObstacle(
  pos: THREE.Vector3,
  radius: number,
  ox: number,
  oz: number,
  obstacleRadius: number,
): void {
  const dx = pos.x - ox;
  const dz = pos.z - oz;
  const minDist = obstacleRadius + radius;
  const d = Math.hypot(dx, dz);
  if (d > 0.001 && d < minDist) {
    pos.x = ox + (dx / d) * minDist;
    pos.z = oz + (dz / d) * minDist;
  }
}

/**
 * Steering repulsion away from obstacles so AI paths around hedges /
 * fountains instead of grinding into them. Returns an unnormalized
 * vector to add to the desired move direction.
 */
export function obstacleAvoidance(
  x: number,
  z: number,
  obstacles: RectObstacle[],
  circles: { x: number; z: number; r: number }[],
  margin = 1.15,
): { x: number; z: number } {
  let ax = 0;
  let az = 0;
  for (const o of obstacles) {
    const dx = x - o.x;
    const dz = z - o.z;
    const reachX = o.halfW + margin;
    const reachZ = o.halfD + margin;
    if (Math.abs(dx) < reachX && Math.abs(dz) < reachZ) {
      // Push out along the shallower axis, harder the deeper inside.
      const px = reachX - Math.abs(dx);
      const pz = reachZ - Math.abs(dz);
      if (px < pz) ax += Math.sign(dx || 1) * (px / margin) * 1.6;
      else az += Math.sign(dz || 1) * (pz / margin) * 1.6;
    }
  }
  for (const c of circles) {
    const dx = x - c.x;
    const dz = z - c.z;
    const d = Math.hypot(dx, dz);
    const reach = c.r + margin;
    if (d > 0.001 && d < reach) {
      const strength = ((reach - d) / margin) * 1.8;
      ax += (dx / d) * strength;
      az += (dz / d) * strength;
    }
  }
  return { x: ax, z: az };
}

/** Normalized direction from (x,z) toward (tx,tz); zero when on top of it. */
export function dirTo(
  x: number,
  z: number,
  tx: number,
  tz: number,
): { x: number; z: number; d: number } {
  const dx = tx - x;
  const dz = tz - z;
  const d = Math.hypot(dx, dz);
  if (d < 0.001) return { x: 0, z: 0, d };
  return { x: dx / d, z: dz / d, d };
}
