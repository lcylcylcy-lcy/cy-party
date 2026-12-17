import * as THREE from 'three';
import { getCameraShakeScale, type CameraShakeLevel } from '../settings/GraphicsSettings';

export type CeremonyCameraStage = 'wide' | 'mid' | 'champion';

export interface CameraTargetState {
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
}

export class CameraTransitionManager {
  private currentPos = new THREE.Vector3();
  private currentLook = new THREE.Vector3();
  private targetPos = new THREE.Vector3();
  private targetLook = new THREE.Vector3();
  private shakeLevel: CameraShakeLevel = 'normal';
  private shakeTimeLeft = 0;
  private shakeDuration = 0.001;
  private shakeMagnitude = 0;
  private shakeOffset = new THREE.Vector3();
  private initialized = false;

  setShakeLevel(level: CameraShakeLevel): void {
    this.shakeLevel = level;
  }

  snap(pos: THREE.Vector3, lookAt: THREE.Vector3): void {
    this.currentPos.copy(pos);
    this.currentLook.copy(lookAt);
    this.targetPos.copy(pos);
    this.targetLook.copy(lookAt);
    this.shakeOffset.set(0, 0, 0);
    this.initialized = true;
  }

  setTarget(pos: THREE.Vector3, lookAt: THREE.Vector3): void {
    if (!this.initialized) {
      this.snap(pos, lookAt);
      return;
    }
    this.targetPos.copy(pos);
    this.targetLook.copy(lookAt);
  }

  triggerShake(magnitude = 0.35, durationSec = 0.32): void {
    const scale = getCameraShakeScale(this.shakeLevel);
    if (scale <= 0) return;
    this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude * scale);
    this.shakeDuration = Math.max(durationSec, 0.05);
    this.shakeTimeLeft = this.shakeDuration;
  }

  update(
    camera: THREE.PerspectiveCamera,
    dt: number,
    lambda = 6.2,
    applyLookAt = true,
  ): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    if (!this.initialized) {
      this.snap(camera.position, new THREE.Vector3(0, 0, 0));
    }

    this.currentPos.x = THREE.MathUtils.damp(this.currentPos.x, this.targetPos.x, lambda, safeDt);
    this.currentPos.y = THREE.MathUtils.damp(this.currentPos.y, this.targetPos.y, lambda, safeDt);
    this.currentPos.z = THREE.MathUtils.damp(this.currentPos.z, this.targetPos.z, lambda, safeDt);

    this.currentLook.x = THREE.MathUtils.damp(this.currentLook.x, this.targetLook.x, lambda + 1.2, safeDt);
    this.currentLook.y = THREE.MathUtils.damp(this.currentLook.y, this.targetLook.y, lambda + 1.2, safeDt);
    this.currentLook.z = THREE.MathUtils.damp(this.currentLook.z, this.targetLook.z, lambda + 1.2, safeDt);

    if (this.shakeTimeLeft > 0) {
      this.shakeTimeLeft = Math.max(0, this.shakeTimeLeft - safeDt);
      const decay = this.shakeTimeLeft / this.shakeDuration;
      const amp = this.shakeMagnitude * decay;
      const phase = this.shakeTimeLeft * 46;
      this.shakeOffset.set(
        Math.sin(phase) * amp,
        Math.cos(phase * 1.37) * amp * 0.72,
        Math.sin(phase * 0.83) * amp * 0.6,
      );
      if (this.shakeTimeLeft <= 0) {
        this.shakeMagnitude = 0;
        this.shakeOffset.set(0, 0, 0);
      }
    }

    camera.position.copy(this.currentPos).add(this.shakeOffset);
    if (applyLookAt) {
      camera.lookAt(
        this.currentLook.x + this.shakeOffset.x * 0.35,
        this.currentLook.y + this.shakeOffset.y * 0.35,
        this.currentLook.z,
      );
    }
  }

  static computeCeremonyPose(
    stage: CeremonyCameraStage,
    anchor: THREE.Vector3,
    championOffset = new THREE.Vector3(0, 1.35, 0),
  ): CameraTargetState {
    switch (stage) {
      case 'wide':
        return {
          position: new THREE.Vector3(anchor.x + 1.2, anchor.y + 5.8, anchor.z + 13.5),
          lookAt: new THREE.Vector3(anchor.x, anchor.y + 1.5, anchor.z),
        };
      case 'mid':
        return {
          position: new THREE.Vector3(anchor.x - 1.4, anchor.y + 3.4, anchor.z + 8.6),
          lookAt: new THREE.Vector3(anchor.x, anchor.y + 1.45, anchor.z),
        };
      case 'champion':
        return {
          position: new THREE.Vector3(
            anchor.x + championOffset.x + 0.65,
            anchor.y + championOffset.y + 1.2,
            anchor.z + championOffset.z + 4.9,
          ),
          lookAt: new THREE.Vector3(
            anchor.x + championOffset.x,
            anchor.y + championOffset.y + 0.35,
            anchor.z + championOffset.z,
          ),
        };
    }
  }
}
