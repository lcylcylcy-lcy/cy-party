import type * as THREE from 'three';
import type { PlayerCosmetics } from '../../players/types';

export interface CharacterJoints {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  leftHand: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  rightHand: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  rightAnkle: THREE.Group;
}

export interface CharacterAttachmentSockets {
  hat: THREE.Group;
  face: THREE.Group;
  neck: THREE.Group;
  back: THREE.Group;
  waist: THREE.Group;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  leftFoot: THREE.Group;
  rightFoot: THREE.Group;
}

export interface CharacterModelInstance {
  joints: CharacterJoints;
  sockets: CharacterAttachmentSockets;
  applyCosmetics: (cosmetics: PlayerCosmetics, accentHex: string) => void;
  setWardrobeScarfColor: (hex: string | null) => void;
  setHighlightRingColor: (hex: string) => void;
  dispose: () => void;
}
