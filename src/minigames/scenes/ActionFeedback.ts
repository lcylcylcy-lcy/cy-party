import * as THREE from 'three';
import type { MinigameActor } from './MinigameArenaBase';

/**
 * Shared "action button" feedback for minigames: ring pulse on success,
 * squash-and-stretch on the character model, a foot ring that shrinks /
 * dims / greys while the action is unavailable (airborne, cooling down)
 * and refills as it becomes ready, plus a shaking grey ring when the
 * player presses too early. Visual only — no gameplay numbers live here.
 */

interface FeedbackState {
  baseColor: THREE.Color;
  pulse: number;
  denied: number;
  stretch: number;
  squash: number;
  deniedSoundCd: number;
}

const GREY = new THREE.Color('#8A93A6');
const tmpColor = new THREE.Color();

/** Seconds until a body at height `y` with vertical velocity `vy` lands. */
export function timeToLand(y: number, vy: number, gravity: number): number {
  const disc = vy * vy + 2 * gravity * Math.max(0, y);
  return (vy + Math.sqrt(disc)) / gravity;
}

/**
 * Readiness 0..1 for jump actions: 1 on the ground, near 0 right after
 * take-off, refilling as landing approaches so the ring reads as a
 * cooldown meter for the next jump.
 */
export function jumpReadiness(grounded: boolean, y: number, vy: number, gravity: number): number {
  if (grounded) return 1;
  return THREE.MathUtils.clamp(1 - timeToLand(y, vy, gravity) / 0.85, 0.05, 1);
}

export class ActionFeedback {
  private states = new Map<string, FeedbackState>();

  constructor(actors: MinigameActor[]) {
    for (const actor of actors) {
      const mat = actor.ringMesh.material as THREE.MeshBasicMaterial;
      this.states.set(actor.participant.playerId, {
        baseColor: mat.color.clone(),
        pulse: 0,
        denied: 0,
        stretch: 0,
        squash: 0,
        deniedSoundCd: 0,
      });
    }
  }

  private state(actor: MinigameActor): FeedbackState {
    return this.states.get(actor.participant.playerId)!;
  }

  /** Action fired: ring shockwave pulse + character stretch. */
  success(actor: MinigameActor): void {
    const s = this.state(actor);
    s.pulse = 0.32;
    s.stretch = 0.24;
    s.squash = 0;
  }

  /** Landing / cooldown finished: squash bounce + ready ring flash. */
  land(actor: MinigameActor): void {
    const s = this.state(actor);
    s.squash = 0.22;
    s.stretch = 0;
    s.pulse = Math.max(s.pulse, 0.28);
  }

  /** Cooldown just completed (non-jump actions): ready ring flash. */
  ready(actor: MinigameActor): void {
    const s = this.state(actor);
    s.pulse = Math.max(s.pulse, 0.3);
  }

  /**
   * Pressed while unavailable: ring shakes and flashes grey.
   * Returns true when the caller should also play the denied sound
   * (throttled so mashing the button doesn't machine-gun it).
   */
  denied(actor: MinigameActor): boolean {
    const s = this.state(actor);
    s.denied = 0.38;
    if (s.deniedSoundCd > 0) return false;
    s.deniedSoundCd = 0.28;
    return true;
  }

  /**
   * Advance timers and apply ring scale / opacity / colour / shake and
   * model squash-stretch. `ready01` is action readiness (1 = ready),
   * `baseScale` is whatever ring scale the scene already wants
   * (edge warning, invulnerability pulse, boost, ...).
   */
  update(actor: MinigameActor, dt: number, ready01: number, baseScale = 1): void {
    const s = this.state(actor);
    if (s.pulse > 0) s.pulse -= dt;
    if (s.denied > 0) s.denied -= dt;
    if (s.stretch > 0) s.stretch -= dt;
    if (s.squash > 0) s.squash -= dt;
    if (s.deniedSoundCd > 0) s.deniedSoundCd -= dt;

    const ready = THREE.MathUtils.clamp(ready01, 0, 1);
    const pulse = Math.max(0, s.pulse);
    const denied = Math.max(0, s.denied);

    // Ring: shrinks + dims + greys while unavailable, refills to full
    // size/colour when ready; success adds an expanding shockwave.
    actor.ringMesh.scale.setScalar(baseScale * (0.55 + 0.45 * ready) + pulse * 1.5);
    const mat = actor.ringMesh.material as THREE.MeshBasicMaterial;
    mat.opacity = Math.min(1, 0.32 + 0.6 * ready + pulse * 1.2);
    tmpColor.copy(s.baseColor).lerp(GREY, (1 - ready) * 0.65);
    if (denied > 0 && Math.sin(denied * 46) > 0) tmpColor.lerp(GREY, 0.85);
    mat.color.copy(tmpColor);
    actor.ringMesh.position.x =
      denied > 0 ? Math.sin(denied * 55) * 0.1 * (denied / 0.38) : 0;

    // Character squash-and-stretch (model root only; ring/skis unaffected).
    let scaleY = 1;
    let scaleXZ = 1;
    if (s.stretch > 0) {
      const k = Math.sin(Math.PI * (1 - s.stretch / 0.24));
      scaleY = 1 + 0.3 * k;
      scaleXZ = 1 - 0.14 * k;
    } else if (s.squash > 0) {
      const k = Math.sin(Math.PI * (1 - s.squash / 0.22));
      scaleY = 1 - 0.24 * k;
      scaleXZ = 1 + 0.16 * k;
    }
    actor.model.joints.root.scale.set(scaleXZ, scaleY, scaleXZ);
  }
}
