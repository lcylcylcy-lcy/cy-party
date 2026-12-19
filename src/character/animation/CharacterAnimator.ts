import * as THREE from 'three';
import type { CharacterAnimationId } from '../../core/types';
import type { CharacterJoints } from '../model/types';

interface PoseTarget {
  hipsPos: [number, number, number];
  hipsRot: [number, number, number];
  torsoRot: [number, number, number];
  headRot: [number, number, number];
  lShoulderRot: [number, number, number];
  lElbowRot: [number, number, number];
  rShoulderRot: [number, number, number];
  rElbowRot: [number, number, number];
  lHipRot: [number, number, number];
  lKneeRot: [number, number, number];
  lAnkleRot: [number, number, number];
  rHipRot: [number, number, number];
  rKneeRot: [number, number, number];
  rAnkleRot: [number, number, number];
  squashY: number;
}

const BASE_HIP_Y = 0.56;

const DEFAULT_ONE_SHOT_DURATIONS: Partial<Record<CharacterAnimationId, number>> = {
  land: 0.45,
  turn: 0.55,
  surprise: 0.85,
  'roll-dice': 0.9,
  'use-item': 1.05,
  shop: 1.15,
  teleport: 1.2,
  jump: 1.35,
  wave: 1.6,
  celebrate: 1.8,
  fall: 2.6,
};

function createDefaultPose(): PoseTarget {
  return {
    hipsPos: [0, BASE_HIP_Y, 0],
    hipsRot: [0, 0, 0],
    torsoRot: [0, 0, 0],
    headRot: [0, 0, 0],
    lShoulderRot: [0, 0, -0.24],
    lElbowRot: [-0.15, 0, 0],
    rShoulderRot: [0, 0, 0.24],
    rElbowRot: [-0.15, 0, 0],
    lHipRot: [0, 0, 0],
    lKneeRot: [0, 0, 0],
    lAnkleRot: [0, 0, 0],
    rHipRot: [0, 0, 0],
    rKneeRot: [0, 0, 0],
    rAnkleRot: [0, 0, 0],
    squashY: 1,
  };
}

export class CharacterAnimator {
  private joints: CharacterJoints;
  private currentAnimation: CharacterAnimationId = 'idle';
  private animTime = 0;
  private pose: PoseTarget = createDefaultPose();
  private oneShotRemaining = 0;
  private returnAnimation: CharacterAnimationId = 'idle';
  private currentSquashY = 1;

  constructor(joints: CharacterJoints) {
    this.joints = joints;
  }

  getAnimation(): CharacterAnimationId {
    return this.currentAnimation;
  }

  isOneShotPlaying(): boolean {
    return this.oneShotRemaining > 0;
  }

  setAnimation(animation: CharacterAnimationId): void {
    this.oneShotRemaining = 0;
    if (this.currentAnimation === animation) return;
    this.currentAnimation = animation;
    this.animTime = 0;
  }

  playOneShot(
    animation: CharacterAnimationId,
    durationSec?: number,
    returnTo: CharacterAnimationId = 'idle',
  ): void {
    this.currentAnimation = animation;
    this.animTime = 0;
    this.returnAnimation = returnTo;
    this.oneShotRemaining =
      durationSec ?? DEFAULT_ONE_SHOT_DURATIONS[animation] ?? 1.0;
  }

  update(delta: number): void {
    const dt = Math.min(Math.max(delta, 0), 0.05);
    this.animTime += dt;

    if (this.oneShotRemaining > 0) {
      this.oneShotRemaining -= dt;
      if (this.oneShotRemaining <= 0) {
        this.oneShotRemaining = 0;
        const nextAnim = this.returnAnimation;
        this.currentAnimation = nextAnim;
        this.animTime = 0;
      }
    }

    const target = this.computeTargetPose(this.currentAnimation, this.animTime);
    const dampLambda = this.getDampLambda(this.currentAnimation);

    this.dampTuple(this.joints.hips.position, target.hipsPos, dampLambda, dt);
    this.dampEuler(this.joints.hips.rotation, target.hipsRot, dampLambda, dt);
    this.dampEuler(this.joints.torso.rotation, target.torsoRot, dampLambda, dt);
    this.dampEuler(this.joints.head.rotation, target.headRot, dampLambda, dt);

    this.dampEuler(this.joints.leftShoulder.rotation, target.lShoulderRot, dampLambda, dt);
    this.dampEuler(this.joints.leftElbow.rotation, target.lElbowRot, dampLambda, dt);
    this.dampEuler(this.joints.rightShoulder.rotation, target.rShoulderRot, dampLambda, dt);
    this.dampEuler(this.joints.rightElbow.rotation, target.rElbowRot, dampLambda, dt);

    this.dampEuler(this.joints.leftHip.rotation, target.lHipRot, dampLambda, dt);
    this.dampEuler(this.joints.leftKnee.rotation, target.lKneeRot, dampLambda, dt);
    this.dampEuler(this.joints.leftAnkle.rotation, target.lAnkleRot, dampLambda, dt);

    this.dampEuler(this.joints.rightHip.rotation, target.rHipRot, dampLambda, dt);
    this.dampEuler(this.joints.rightKnee.rotation, target.rKneeRot, dampLambda, dt);
    this.dampEuler(this.joints.rightAnkle.rotation, target.rAnkleRot, dampLambda, dt);

    const clampedSy = THREE.MathUtils.clamp(target.squashY, 0.88, 1.12);
    this.currentSquashY = THREE.MathUtils.damp(this.currentSquashY, clampedSy, 13, dt);
    const sxz = 1 / Math.sqrt(Math.max(0.84, this.currentSquashY));
    this.joints.hips.scale.set(sxz, this.currentSquashY, sxz);
    this.joints.hips.position.y = target.hipsPos[1] * this.currentSquashY;
  }

  private getDampLambda(anim: CharacterAnimationId): number {
    switch (anim) {
      case 'fall':
      case 'jump':
      case 'land':
      case 'surprise':
      case 'roll-dice':
        return 19;
      case 'turn':
      case 'use-item':
      case 'teleport':
        return 17;
      case 'sad':
      case 'lose':
        return 11;
      default:
        return 15;
    }
  }

  private dampTuple(vec: THREE.Vector3, target: [number, number, number], lambda: number, dt: number): void {
    vec.x = THREE.MathUtils.damp(vec.x, target[0], lambda, dt);
    vec.y = THREE.MathUtils.damp(vec.y, target[1], lambda, dt);
    vec.z = THREE.MathUtils.damp(vec.z, target[2], lambda, dt);
  }

  private dampEuler(rot: THREE.Euler, target: [number, number, number], lambda: number, dt: number): void {
    rot.x = THREE.MathUtils.damp(rot.x, target[0], lambda, dt);
    rot.y = THREE.MathUtils.damp(rot.y, target[1], lambda, dt);
    rot.z = THREE.MathUtils.damp(rot.z, target[2], lambda, dt);
  }

  private computeTargetPose(anim: CharacterAnimationId, t: number): PoseTarget {
    const p = this.pose;
    p.hipsPos[0] = 0;
    p.hipsPos[1] = BASE_HIP_Y;
    p.hipsPos[2] = 0;
    p.hipsRot[0] = 0;
    p.hipsRot[1] = 0;
    p.hipsRot[2] = 0;
    p.torsoRot[0] = 0;
    p.torsoRot[1] = 0;
    p.torsoRot[2] = 0;
    p.headRot[0] = 0;
    p.headRot[1] = 0;
    p.headRot[2] = 0;
    p.lShoulderRot[0] = 0;
    p.lShoulderRot[1] = 0;
    p.lShoulderRot[2] = -0.24;
    p.lElbowRot[0] = -0.15;
    p.lElbowRot[1] = 0;
    p.lElbowRot[2] = 0;
    p.rShoulderRot[0] = 0;
    p.rShoulderRot[1] = 0;
    p.rShoulderRot[2] = 0.24;
    p.rElbowRot[0] = -0.15;
    p.rElbowRot[1] = 0;
    p.rElbowRot[2] = 0;
    p.lHipRot[0] = 0;
    p.lHipRot[1] = 0;
    p.lHipRot[2] = 0;
    p.lKneeRot[0] = 0;
    p.lKneeRot[1] = 0;
    p.lKneeRot[2] = 0;
    p.lAnkleRot[0] = 0;
    p.lAnkleRot[1] = 0;
    p.lAnkleRot[2] = 0;
    p.rHipRot[0] = 0;
    p.rHipRot[1] = 0;
    p.rHipRot[2] = 0;
    p.rKneeRot[0] = 0;
    p.rKneeRot[1] = 0;
    p.rKneeRot[2] = 0;
    p.rAnkleRot[0] = 0;
    p.rAnkleRot[1] = 0;
    p.rAnkleRot[2] = 0;
    p.squashY = 1;

    switch (anim) {
      case 'idle': {
        const breath = Math.sin(t * 2.35);
        const sway = Math.sin(t * 1.1);
        // Subtle periodic look-around / shoulder stretch every ~8 seconds
        const glanceCycle = (t % 8.0) / 8.0;
        const glanceWindow =
          glanceCycle > 0.62 && glanceCycle < 0.86
            ? Math.sin(((glanceCycle - 0.62) / 0.24) * Math.PI)
            : 0;

        p.hipsPos[1] = BASE_HIP_Y + breath * 0.015 + glanceWindow * 0.012;
        p.hipsPos[0] = sway * 0.016;
        p.hipsRot[2] = sway * 0.025;
        p.torsoRot[0] = 0.03 + breath * 0.024 - glanceWindow * 0.04;
        p.torsoRot[1] = sway * 0.04 + glanceWindow * 0.14;
        p.headRot[0] = -0.02 + Math.sin(t * 1.8) * 0.035 - glanceWindow * 0.06;
        p.headRot[1] = Math.sin(t * 0.85) * 0.11 + glanceWindow * 0.24;
        p.headRot[2] = sway * 0.045;
        p.lShoulderRot[0] = Math.sin(t * 2.35 + 0.5) * 0.05;
        p.lShoulderRot[2] = -0.26 - breath * 0.03 - glanceWindow * 0.08;
        p.rShoulderRot[0] = -Math.sin(t * 2.35 + 0.5) * 0.05;
        p.rShoulderRot[2] = 0.26 + breath * 0.03 + glanceWindow * 0.08;
        p.lElbowRot[0] = -0.22 - glanceWindow * 0.08;
        p.rElbowRot[0] = -0.22 - glanceWindow * 0.08;
        break;
      }

      case 'sit': {
        // Seated on a chair/sofa: hips lowered onto the seat, thighs
        // forward, shins hanging with a gentle alternating foot swing,
        // hands resting toward the knees.
        const breath = Math.sin(t * 2.1);
        const swing = Math.sin(t * 1.7);
        p.hipsPos[1] = 0.37 + breath * 0.006;
        p.hipsRot[2] = Math.sin(t * 0.9) * 0.02;
        p.torsoRot[0] = 0.06 + breath * 0.02;
        p.torsoRot[1] = Math.sin(t * 0.7) * 0.05;
        p.headRot[0] = -0.03 + Math.sin(t * 1.6) * 0.03;
        p.headRot[1] = Math.sin(t * 0.8) * 0.14;
        p.lShoulderRot[0] = -0.52;
        p.lShoulderRot[2] = -0.3;
        p.lElbowRot[0] = -0.35;
        p.rShoulderRot[0] = -0.52;
        p.rShoulderRot[2] = 0.3;
        p.rElbowRot[0] = -0.35;
        p.lHipRot[0] = -1.32;
        p.lHipRot[2] = -0.07;
        p.lKneeRot[0] = 1.28 + swing * 0.14;
        p.lAnkleRot[0] = -0.1 - swing * 0.1;
        p.rHipRot[0] = -1.32;
        p.rHipRot[2] = 0.07;
        p.rKneeRot[0] = 1.28 - swing * 0.14;
        p.rAnkleRot[0] = -0.1 + swing * 0.1;
        break;
      }

      case 'walk': {
        const w = t * 6.4;
        const swing = Math.sin(w);
        const stepLiftL = Math.max(0, Math.sin(w));
        const stepLiftR = Math.max(0, -Math.sin(w));
        const bob = Math.abs(Math.sin(w)) * 0.045;

        p.hipsPos[1] = BASE_HIP_Y + bob - 0.02;
        p.hipsRot[1] = swing * 0.09;
        p.hipsRot[2] = swing * 0.045;
        p.torsoRot[0] = 0.08;
        p.torsoRot[1] = -swing * 0.11;
        p.headRot[0] = -0.04 + Math.sin(w * 2) * 0.025;
        p.headRot[1] = swing * 0.05;

        p.lShoulderRot[0] = -swing * 0.62;
        p.lShoulderRot[2] = -0.25;
        p.lElbowRot[0] = -0.35 - Math.max(0, -swing) * 0.25;

        p.rShoulderRot[0] = swing * 0.62;
        p.rShoulderRot[2] = 0.25;
        p.rElbowRot[0] = -0.35 - Math.max(0, swing) * 0.25;

        p.lHipRot[0] = swing * 0.58;
        p.lKneeRot[0] = stepLiftL * 0.72 + 0.1;
        p.lAnkleRot[0] = -swing * 0.22;

        p.rHipRot[0] = -swing * 0.58;
        p.rKneeRot[0] = stepLiftR * 0.72 + 0.1;
        p.rAnkleRot[0] = swing * 0.22;
        break;
      }

      case 'run': {
        const r = t * 11.0;
        const swing = Math.sin(r);
        const liftL = Math.max(0, Math.sin(r));
        const liftR = Math.max(0, -Math.sin(r));
        const bounce = Math.abs(Math.sin(r)) * 0.09;

        p.hipsPos[1] = BASE_HIP_Y + bounce - 0.03;
        p.hipsRot[1] = swing * 0.14;
        p.hipsRot[2] = swing * 0.05;
        p.torsoRot[0] = 0.24;
        p.torsoRot[1] = -swing * 0.18;
        p.headRot[0] = -0.14 + Math.sin(r * 2) * 0.04;

        p.lShoulderRot[0] = -swing * 1.05;
        p.lShoulderRot[2] = -0.28;
        p.lElbowRot[0] = -1.05;

        p.rShoulderRot[0] = swing * 1.05;
        p.rShoulderRot[2] = 0.28;
        p.rElbowRot[0] = -1.05;

        p.lHipRot[0] = swing * 0.92;
        p.lKneeRot[0] = liftL * 1.15 + 0.18;
        p.lAnkleRot[0] = -swing * 0.35;

        p.rHipRot[0] = -swing * 0.92;
        p.rKneeRot[0] = liftR * 1.15 + 0.18;
        p.rAnkleRot[0] = swing * 0.35;
        break;
      }

      case 'jump': {
        const cycle = (t % 1.45) / 1.45;
        if (cycle < 0.2) {
          const c = Math.sin((cycle / 0.2) * Math.PI * 0.5);
          p.hipsPos[1] = BASE_HIP_Y - 0.11 * c;
          p.torsoRot[0] = 0.22 * c;
          p.lHipRot[0] = -0.45 * c;
          p.lKneeRot[0] = 0.85 * c;
          p.lAnkleRot[0] = -0.4 * c;
          p.rHipRot[0] = -0.45 * c;
          p.rKneeRot[0] = 0.85 * c;
          p.rAnkleRot[0] = -0.4 * c;
          p.lShoulderRot[0] = 0.45 * c;
          p.lShoulderRot[2] = -0.3;
          p.rShoulderRot[0] = 0.45 * c;
          p.rShoulderRot[2] = 0.3;
          p.squashY = 1 - 0.12 * c;
        } else if (cycle < 0.72) {
          const air = (cycle - 0.2) / 0.52;
          const arc = Math.sin(air * Math.PI);
          p.hipsPos[1] = BASE_HIP_Y + arc * 0.78;
          p.torsoRot[0] = -0.1 * arc;
          p.headRot[0] = -0.15 * arc;
          p.lShoulderRot[0] = -0.25;
          p.lShoulderRot[2] = -0.35 - arc * 2.05;
          p.rShoulderRot[0] = -0.25;
          p.rShoulderRot[2] = 0.35 + arc * 2.05;
          p.lElbowRot[0] = -0.35;
          p.rElbowRot[0] = -0.35;
          p.lHipRot[0] = -0.52 * arc;
          p.lKneeRot[0] = 0.88 * arc;
          p.rHipRot[0] = -0.42 * arc;
          p.rKneeRot[0] = 0.72 * arc;
          p.squashY = 1 + 0.08 * arc;
        } else {
          const land = (cycle - 0.72) / 0.28;
          const absorb = Math.sin(land * Math.PI);
          p.hipsPos[1] = BASE_HIP_Y - 0.1 * absorb;
          p.torsoRot[0] = 0.18 * absorb;
          p.lHipRot[0] = -0.36 * absorb;
          p.lKneeRot[0] = 0.72 * absorb;
          p.lAnkleRot[0] = -0.36 * absorb;
          p.rHipRot[0] = -0.36 * absorb;
          p.rKneeRot[0] = 0.72 * absorb;
          p.rAnkleRot[0] = -0.36 * absorb;
          p.squashY = 1 - 0.11 * absorb;
        }
        break;
      }

      case 'land': {
        const progress = Math.min(1, t / 0.45);
        const absorb = Math.sin(progress * Math.PI);
        p.hipsPos[1] = BASE_HIP_Y - 0.13 * absorb;
        p.torsoRot[0] = 0.22 * absorb;
        p.headRot[0] = -0.1 * absorb;
        p.lShoulderRot[2] = -0.35 - 0.35 * absorb;
        p.rShoulderRot[2] = 0.35 + 0.35 * absorb;
        p.lElbowRot[0] = -0.45 * absorb;
        p.rElbowRot[0] = -0.45 * absorb;
        p.lHipRot[0] = -0.42 * absorb;
        p.lKneeRot[0] = 0.84 * absorb;
        p.lAnkleRot[0] = -0.42 * absorb;
        p.rHipRot[0] = -0.42 * absorb;
        p.rKneeRot[0] = 0.84 * absorb;
        p.rAnkleRot[0] = -0.42 * absorb;
        p.squashY = 1 - 0.12 * absorb;
        break;
      }

      case 'turn': {
        const progress = (t % 0.55) / 0.55;
        const twist = Math.sin(progress * Math.PI * 2);
        const step = Math.max(0, Math.sin(progress * Math.PI * 2));
        p.hipsPos[1] = BASE_HIP_Y + Math.abs(twist) * 0.04;
        p.hipsRot[1] = twist * 0.45;
        p.torsoRot[1] = twist * 0.25;
        p.headRot[1] = twist * 0.35;
        p.lShoulderRot[0] = -twist * 0.42;
        p.rShoulderRot[0] = twist * 0.42;
        p.lShoulderRot[2] = -0.38;
        p.rShoulderRot[2] = 0.38;
        p.lHipRot[0] = step * 0.36;
        p.lKneeRot[0] = step * 0.55;
        p.rHipRot[0] = Math.max(0, -twist) * 0.36;
        p.rKneeRot[0] = Math.max(0, -twist) * 0.55;
        break;
      }

      case 'wave': {
        const waveOsc = Math.sin(t * 7.5);
        const bodyBob = Math.sin(t * 3.75) * 0.025;
        p.hipsPos[1] = BASE_HIP_Y + bodyBob;
        p.hipsRot[2] = -0.05;
        p.torsoRot[2] = -0.08;
        p.torsoRot[1] = -0.1;
        p.headRot[2] = 0.1 + Math.sin(t * 3.75) * 0.04;
        p.headRot[1] = 0.1;

        p.rShoulderRot[0] = -0.25;
        p.rShoulderRot[2] = 2.42 + waveOsc * 0.26;
        p.rElbowRot[0] = -0.28;
        p.rElbowRot[2] = waveOsc * 0.34;

        p.lShoulderRot[0] = 0.12;
        p.lShoulderRot[2] = -0.36;
        p.lElbowRot[0] = -0.45;
        break;
      }

      case 'celebrate': {
        const beat = t * 7.2;
        const hop = Math.abs(Math.sin(beat));
        const sway = Math.sin(beat * 0.5);

        p.hipsPos[1] = BASE_HIP_Y + hop * 0.28 - 0.03;
        p.hipsRot[1] = sway * 0.25;
        p.torsoRot[2] = sway * 0.12;
        p.torsoRot[0] = -0.08 * hop;
        p.headRot[0] = -0.14 * hop;
        p.headRot[2] = -sway * 0.1;

        p.lShoulderRot[0] = -0.2;
        p.lShoulderRot[2] = -2.35 - Math.sin(beat) * 0.24;
        p.lElbowRot[0] = -0.35;

        p.rShoulderRot[0] = -0.2;
        p.rShoulderRot[2] = 2.35 + Math.sin(beat) * 0.24;
        p.rElbowRot[0] = -0.35;

        p.lHipRot[0] = -0.25 * hop;
        p.lKneeRot[0] = 0.45 * hop;
        p.rHipRot[0] = -0.25 * hop;
        p.rKneeRot[0] = 0.45 * hop;
        p.squashY = 0.94 + hop * 0.12;
        break;
      }

      case 'surprise': {
        const progress = Math.min(1, t / 0.85);
        const pop = progress < 0.35
          ? Math.sin((progress / 0.35) * Math.PI)
          : Math.sin(((1 - progress) / 0.65) * Math.PI * 0.5) * 0.25;
        const tremor = Math.sin(t * 28) * Math.max(0, 1 - progress) * 0.04;

        p.hipsPos[1] = BASE_HIP_Y + pop * 0.26;
        p.torsoRot[0] = -0.14 * pop;
        p.torsoRot[2] = tremor;
        p.headRot[0] = -0.22 * pop;
        p.headRot[2] = tremor * 1.5;
        p.lShoulderRot[0] = -0.45 * pop;
        p.lShoulderRot[2] = -0.3 - 1.55 * pop;
        p.rShoulderRot[0] = -0.45 * pop;
        p.rShoulderRot[2] = 0.3 + 1.55 * pop;
        p.lElbowRot[0] = -0.35;
        p.rElbowRot[0] = -0.35;
        p.lHipRot[0] = -0.22 * pop;
        p.lKneeRot[0] = 0.45 * pop;
        p.rHipRot[0] = -0.22 * pop;
        p.rKneeRot[0] = 0.45 * pop;
        p.squashY = 1 + pop * 0.1;
        break;
      }

      case 'sad': {
        const sigh = Math.sin(t * 2.1);
        const shake = Math.sin(t * 1.45);
        p.hipsPos[1] = BASE_HIP_Y - 0.06 + sigh * 0.015;
        p.torsoRot[0] = 0.24 + sigh * 0.04;
        p.headRot[0] = 0.26 + sigh * 0.04;
        p.headRot[1] = shake * 0.16;
        p.lShoulderRot[0] = 0.2;
        p.lShoulderRot[2] = -0.14;
        p.lElbowRot[0] = -0.35;
        p.rShoulderRot[0] = 0.2;
        p.rShoulderRot[2] = 0.14;
        p.rElbowRot[0] = -0.35;
        p.lHipRot[0] = -0.12;
        p.lKneeRot[0] = 0.24;
        p.lAnkleRot[0] = -0.12;
        p.rHipRot[0] = -0.12;
        p.rKneeRot[0] = 0.24;
        p.rAnkleRot[0] = -0.12;
        p.squashY = 0.96 - sigh * 0.02;
        break;
      }

      case 'win': {
        const beat = t * 6.0;
        const bounce = Math.abs(Math.sin(beat));
        const pump = Math.sin(beat);
        p.hipsPos[1] = BASE_HIP_Y + bounce * 0.22;
        p.hipsRot[1] = Math.sin(beat * 0.5) * 0.2;
        p.torsoRot[0] = -0.1;
        p.torsoRot[2] = Math.sin(beat * 0.5) * 0.08;
        p.headRot[0] = -0.16;
        p.headRot[1] = Math.sin(beat * 0.5) * 0.12;

        p.lShoulderRot[0] = -0.35;
        p.lShoulderRot[2] = -2.45 - pump * 0.18;
        p.lElbowRot[0] = -0.25;

        p.rShoulderRot[0] = -0.35;
        p.rShoulderRot[2] = 2.45 + pump * 0.18;
        p.rElbowRot[0] = -0.25;

        p.lHipRot[0] = -0.18 * bounce;
        p.lKneeRot[0] = 0.36 * bounce;
        p.rHipRot[0] = -0.18 * bounce;
        p.rKneeRot[0] = 0.36 * bounce;
        p.squashY = 0.96 + bounce * 0.11;
        break;
      }

      case 'lose': {
        const sway = Math.sin(t * 2.4);
        p.hipsPos[1] = BASE_HIP_Y - 0.11 + Math.sin(t * 3.0) * 0.015;
        p.torsoRot[0] = 0.32;
        p.torsoRot[2] = sway * 0.06;
        p.headRot[0] = 0.3 + Math.sin(t * 3.0) * 0.04;
        p.headRot[1] = sway * 0.18;

        // Hands raised toward sides of head in playful defeat
        p.lShoulderRot[0] = -0.6;
        p.lShoulderRot[2] = -0.95;
        p.lElbowRot[0] = -1.35;

        p.rShoulderRot[0] = -0.6;
        p.rShoulderRot[2] = 0.95;
        p.rElbowRot[0] = -1.35;

        p.lHipRot[0] = -0.26;
        p.lKneeRot[0] = 0.52;
        p.lAnkleRot[0] = -0.26;
        p.rHipRot[0] = -0.26;
        p.rKneeRot[0] = 0.52;
        p.rAnkleRot[0] = -0.26;
        p.squashY = 0.94;
        break;
      }

      case 'roll-dice': {
        const cycle = (t % 0.9) / 0.9;
        if (cycle < 0.25) {
          // Anticipation crouch
          const c = Math.sin((cycle / 0.25) * Math.PI * 0.5);
          p.hipsPos[1] = BASE_HIP_Y - 0.12 * c;
          p.torsoRot[0] = 0.25 * c;
          p.lHipRot[0] = -0.45 * c;
          p.lKneeRot[0] = 0.9 * c;
          p.lAnkleRot[0] = -0.45 * c;
          p.rHipRot[0] = -0.45 * c;
          p.rKneeRot[0] = 0.9 * c;
          p.rAnkleRot[0] = -0.45 * c;
          p.rShoulderRot[0] = 0.35 * c;
          p.squashY = 1 - 0.12 * c;
        } else if (cycle < 0.72) {
          // Upward punch at floating 3D die
          const air = (cycle - 0.25) / 0.47;
          const arc = Math.sin(air * Math.PI);
          p.hipsPos[1] = BASE_HIP_Y + arc * 0.65;
          p.torsoRot[0] = -0.14 * arc;
          p.torsoRot[1] = -0.25 * arc;
          p.headRot[0] = -0.24 * arc;
          p.rShoulderRot[0] = -0.3;
          p.rShoulderRot[2] = 0.4 + arc * 2.25;
          p.rElbowRot[0] = -0.2;
          p.lShoulderRot[0] = 0.25;
          p.lShoulderRot[2] = -0.45 - arc * 0.55;
          p.lHipRot[0] = -0.4 * arc;
          p.lKneeRot[0] = 0.7 * arc;
          p.rHipRot[0] = -0.25 * arc;
          p.rKneeRot[0] = 0.45 * arc;
          p.squashY = 1 + 0.09 * arc;
        } else {
          // Soft landing follow-through
          const land = (cycle - 0.72) / 0.28;
          const absorb = Math.sin(land * Math.PI);
          p.hipsPos[1] = BASE_HIP_Y - 0.09 * absorb;
          p.torsoRot[0] = 0.15 * absorb;
          p.lHipRot[0] = -0.3 * absorb;
          p.lKneeRot[0] = 0.6 * absorb;
          p.lAnkleRot[0] = -0.3 * absorb;
          p.rHipRot[0] = -0.3 * absorb;
          p.rKneeRot[0] = 0.6 * absorb;
          p.rAnkleRot[0] = -0.3 * absorb;
          p.squashY = 1 - 0.1 * absorb;
        }
        break;
      }

      case 'use-item': {
        const cycle = (t % 1.05) / 1.05;
        const arc = Math.sin(cycle * Math.PI);
        p.hipsPos[1] = BASE_HIP_Y + arc * 0.16;
        p.hipsRot[1] = Math.sin(cycle * Math.PI) * 0.18;
        p.torsoRot[0] = -0.1 * arc;
        p.torsoRot[1] = -0.22 * arc;
        p.headRot[0] = -0.14 * arc;

        // Right arm presents item skyward
        p.rShoulderRot[0] = -0.65 * arc;
        p.rShoulderRot[2] = 0.35 + arc * 2.05;
        p.rElbowRot[0] = -0.35;

        // Left arm balances hero pose
        p.lShoulderRot[0] = 0.25 * arc;
        p.lShoulderRot[2] = -0.3 - arc * 0.85;
        p.lElbowRot[0] = -0.5;
        p.squashY = 1 + 0.06 * arc;
        break;
      }

      case 'shop': {
        const clap = Math.abs(Math.sin(t * 7.5));
        const sway = Math.sin(t * 3.75);
        p.hipsPos[1] = BASE_HIP_Y + clap * 0.07;
        p.torsoRot[1] = sway * 0.14;
        p.headRot[2] = sway * 0.09;
        p.headRot[1] = sway * 0.12;

        // Playful double-hand clap in front of chest
        p.lShoulderRot[0] = -0.75;
        p.lShoulderRot[2] = -0.15 + clap * 0.35;
        p.lElbowRot[0] = -0.85;

        p.rShoulderRot[0] = -0.75;
        p.rShoulderRot[2] = 0.15 - clap * 0.35;
        p.rElbowRot[0] = -0.85;
        p.squashY = 0.98 + clap * 0.05;
        break;
      }

      case 'teleport': {
        const cycle = (t % 1.2) / 1.2;
        const arc = Math.sin(cycle * Math.PI);
        p.hipsPos[1] = BASE_HIP_Y + arc * 0.52;
        p.hipsRot[1] = cycle * Math.PI * 2;
        p.torsoRot[0] = -0.08 * arc;
        p.headRot[0] = -0.12 * arc;
        p.lShoulderRot[2] = -0.3 - arc * 1.9;
        p.rShoulderRot[2] = 0.3 + arc * 1.9;
        p.lElbowRot[0] = -0.25;
        p.rElbowRot[0] = -0.25;
        p.lHipRot[0] = -0.18 * arc;
        p.lKneeRot[0] = 0.36 * arc;
        p.rHipRot[0] = -0.18 * arc;
        p.rKneeRot[0] = 0.36 * arc;
        p.squashY = 1 + arc * 0.12;
        break;
      }

      case 'fall': {
        const cycle = (t % 2.8) / 2.8;
        if (cycle < 0.18) {
          const k = cycle / 0.18;
          p.hipsPos[1] = BASE_HIP_Y + Math.sin(k * Math.PI) * 0.12;
          p.hipsRot[0] = -0.35 * k;
          p.torsoRot[0] = -0.25 * k;
          p.lShoulderRot[2] = -0.4 - k * 1.4;
          p.rShoulderRot[2] = 0.4 + k * 1.4;
          p.lHipRot[0] = -0.6 * k;
          p.rHipRot[0] = 0.3 * k;
        } else if (cycle < 0.36) {
          const d = (cycle - 0.18) / 0.18;
          const ease = 1 - Math.pow(1 - d, 3);
          p.hipsPos[1] = THREE.MathUtils.lerp(BASE_HIP_Y, 0.25, ease);
          p.hipsPos[2] = -0.25 * ease;
          p.hipsRot[0] = THREE.MathUtils.lerp(-0.35, -1.38, ease);
          p.torsoRot[0] = 0.18 * ease;
          p.headRot[0] = 0.28 * ease;
          p.lShoulderRot[2] = -1.65;
          p.rShoulderRot[2] = 1.65;
          p.lHipRot[0] = -0.35 * ease;
          p.lKneeRot[0] = 0.6 * ease;
          p.rHipRot[0] = -0.5 * ease;
          p.rKneeRot[0] = 0.8 * ease;
          p.squashY = 1 - 0.08 * Math.sin(d * Math.PI);
        } else if (cycle < 0.72) {
          const w = (cycle - 0.36) * 18;
          p.hipsPos[1] = 0.25;
          p.hipsPos[2] = -0.25;
          p.hipsRot[0] = -1.38;
          p.torsoRot[0] = 0.18;
          p.headRot[0] = 0.28;
          p.headRot[1] = Math.sin(w) * 0.24;
          p.lShoulderRot[2] = -1.45 - Math.sin(w) * 0.15;
          p.rShoulderRot[2] = 1.45 + Math.sin(w) * 0.15;
          p.lHipRot[0] = -0.3 + Math.sin(w) * 0.18;
          p.lKneeRot[0] = 0.65;
          p.rHipRot[0] = -0.45 - Math.sin(w) * 0.18;
          p.rKneeRot[0] = 0.75;
        } else {
          const r = (cycle - 0.72) / 0.28;
          const ease = r * r * (3 - 2 * r);
          p.hipsPos[1] = THREE.MathUtils.lerp(0.25, BASE_HIP_Y, ease);
          p.hipsPos[2] = THREE.MathUtils.lerp(-0.25, 0, ease);
          p.hipsRot[0] = THREE.MathUtils.lerp(-1.38, 0, ease);
          p.torsoRot[0] = THREE.MathUtils.lerp(0.18, 0, ease);
          p.headRot[0] = THREE.MathUtils.lerp(0.28, 0, ease);
          p.lShoulderRot[2] = THREE.MathUtils.lerp(-1.45, -0.24, ease);
          p.rShoulderRot[2] = THREE.MathUtils.lerp(1.45, 0.24, ease);
          p.lHipRot[0] = THREE.MathUtils.lerp(-0.35, 0, ease);
          p.lKneeRot[0] = THREE.MathUtils.lerp(0.65, 0, ease);
          p.rHipRot[0] = THREE.MathUtils.lerp(-0.45, 0, ease);
          p.rKneeRot[0] = THREE.MathUtils.lerp(0.75, 0, ease);
        }
        break;
      }
    }

    return p;
  }
}
