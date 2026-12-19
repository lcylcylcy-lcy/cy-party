import { CharacterAnimator } from '../character/animation/CharacterAnimator';
import { ANIMATION_LIST } from '../core/constants';
import type { CharacterAnimationId } from '../core/types';

export { CharacterAnimator };

export const WARDROBE_PREVIEW_ANIMATIONS: CharacterAnimationId[] = [
  'idle',
  'wave',
  'jump',
  'celebrate',
  'win',
  'roll-dice',
  'use-item',
  'shop',
  'teleport',
  'surprise',
  'sad',
  'fall',
];

export const ANIMATION_DURATION_MAP: Record<CharacterAnimationId, number> = {
  idle: 0,
  walk: 0,
  run: 0,
  jump: 1.35,
  land: 0.45,
  turn: 0.55,
  wave: 1.6,
  celebrate: 1.8,
  surprise: 0.85,
  sad: 1.6,
  win: 2.2,
  lose: 2.0,
  'roll-dice': 0.9,
  'use-item': 1.05,
  shop: 1.15,
  teleport: 1.2,
  fall: 2.6,
  sit: 0,
};

export class AnimationManager {
  static getMeta(id: CharacterAnimationId) {
    return ANIMATION_LIST.find((item) => item.id === id) ?? ANIMATION_LIST[0];
  }

  static triggerContextAnimation(
    animator: CharacterAnimator | null | undefined,
    animation: CharacterAnimationId,
    options?: { oneShot?: boolean; durationSec?: number; returnTo?: CharacterAnimationId },
  ): void {
    if (!animator) return;
    const oneShot = options?.oneShot ?? !AnimationManager.getMeta(animation).loop;
    if (oneShot) {
      animator.playOneShot(
        animation,
        options?.durationSec ?? (ANIMATION_DURATION_MAP[animation] || 1.0),
        options?.returnTo ?? 'idle',
      );
    } else {
      animator.setAnimation(animation);
    }
  }
}
