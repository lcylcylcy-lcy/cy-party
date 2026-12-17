export type EffectId =
  | 'coin-gain'
  | 'coin-loss'
  | 'star-gain'
  | 'item-use'
  | 'teleport'
  | 'event-trigger'
  | 'dice-stop'
  | 'mg-score'
  | 'mg-combo'
  | 'mg-eliminate'
  | 'victory'
  | 'firework'
  | 'confetti'
  | 'sparkle';

export interface EffectPreset {
  id: EffectId;
  count: number;
  colors: number[];
  speedMin: number;
  speedMax: number;
  upwardBias: number;
  gravity: number;
  lifetimeMin: number;
  lifetimeMax: number;
  sizeMin: number;
  sizeMax: number;
  spreadRadius: number;
  spinSpeed: number;
  flattenY?: boolean;
}

export const EFFECT_REGISTRY: Record<EffectId, EffectPreset> = {
  'coin-gain': {
    id: 'coin-gain',
    count: 16,
    colors: [0xffd23f, 0xffb703, 0xfff3b0],
    speedMin: 2.8,
    speedMax: 5.5,
    upwardBias: 3.8,
    gravity: 11.5,
    lifetimeMin: 0.45,
    lifetimeMax: 0.78,
    sizeMin: 0.75,
    sizeMax: 1.25,
    spreadRadius: 0.35,
    spinSpeed: 8,
  },
  'coin-loss': {
    id: 'coin-loss',
    count: 14,
    colors: [0x94a3b8, 0xfb7185, 0x64748b],
    speedMin: 1.8,
    speedMax: 3.6,
    upwardBias: 1.6,
    gravity: 14.0,
    lifetimeMin: 0.4,
    lifetimeMax: 0.68,
    sizeMin: 0.65,
    sizeMax: 1.05,
    spreadRadius: 0.35,
    spinSpeed: 5,
  },
  'star-gain': {
    id: 'star-gain',
    count: 34,
    colors: [0xffe066, 0xffd166, 0xfff8d6, 0x7dd3fc, 0xff6b8b],
    speedMin: 3.8,
    speedMax: 7.4,
    upwardBias: 4.8,
    gravity: 9.2,
    lifetimeMin: 0.65,
    lifetimeMax: 1.15,
    sizeMin: 0.9,
    sizeMax: 1.65,
    spreadRadius: 0.55,
    spinSpeed: 10,
  },
  'item-use': {
    id: 'item-use',
    count: 22,
    colors: [0x38bdf8, 0xa855f7, 0xfde047, 0xffffff],
    speedMin: 2.4,
    speedMax: 5.2,
    upwardBias: 3.5,
    gravity: 6.5,
    lifetimeMin: 0.45,
    lifetimeMax: 0.85,
    sizeMin: 0.8,
    sizeMax: 1.35,
    spreadRadius: 0.45,
    spinSpeed: 9,
  },
  teleport: {
    id: 'teleport',
    count: 28,
    colors: [0x38bdf8, 0x818cf8, 0xc084fc, 0xe0f2fe],
    speedMin: 2.0,
    speedMax: 4.6,
    upwardBias: 5.2,
    gravity: 2.5,
    lifetimeMin: 0.55,
    lifetimeMax: 0.95,
    sizeMin: 0.75,
    sizeMax: 1.35,
    spreadRadius: 0.65,
    spinSpeed: 12,
  },
  'event-trigger': {
    id: 'event-trigger',
    count: 24,
    colors: [0xf43f5e, 0xf59e0b, 0x38bdf8, 0xa855f7],
    speedMin: 3.0,
    speedMax: 6.0,
    upwardBias: 4.0,
    gravity: 9.8,
    lifetimeMin: 0.5,
    lifetimeMax: 0.9,
    sizeMin: 0.85,
    sizeMax: 1.4,
    spreadRadius: 0.5,
    spinSpeed: 9,
  },
  'dice-stop': {
    id: 'dice-stop',
    count: 14,
    colors: [0xffffff, 0xfde047, 0x38bdf8],
    speedMin: 2.5,
    speedMax: 4.8,
    upwardBias: 2.2,
    gravity: 9.0,
    lifetimeMin: 0.35,
    lifetimeMax: 0.6,
    sizeMin: 0.65,
    sizeMax: 1.1,
    spreadRadius: 0.3,
    spinSpeed: 10,
  },
  'mg-score': {
    id: 'mg-score',
    count: 14,
    colors: [0xfde047, 0x34d399, 0xffffff],
    speedMin: 2.4,
    speedMax: 4.6,
    upwardBias: 3.2,
    gravity: 9.5,
    lifetimeMin: 0.35,
    lifetimeMax: 0.62,
    sizeMin: 0.7,
    sizeMax: 1.15,
    spreadRadius: 0.35,
    spinSpeed: 9,
  },
  'mg-combo': {
    id: 'mg-combo',
    count: 20,
    colors: [0xff6b8b, 0xffd166, 0x38bdf8, 0x4ade80],
    speedMin: 3.2,
    speedMax: 6.2,
    upwardBias: 4.2,
    gravity: 8.5,
    lifetimeMin: 0.45,
    lifetimeMax: 0.82,
    sizeMin: 0.85,
    sizeMax: 1.4,
    spreadRadius: 0.45,
    spinSpeed: 11,
  },
  'mg-eliminate': {
    id: 'mg-eliminate',
    count: 24,
    colors: [0xf43f5e, 0xfb923c, 0xfef08a, 0x94a3b8],
    speedMin: 3.5,
    speedMax: 6.8,
    upwardBias: 3.8,
    gravity: 12.0,
    lifetimeMin: 0.48,
    lifetimeMax: 0.85,
    sizeMin: 0.9,
    sizeMax: 1.5,
    spreadRadius: 0.55,
    spinSpeed: 10,
  },
  victory: {
    id: 'victory',
    count: 40,
    colors: [0xffd23f, 0xff4d6d, 0x38bdf8, 0x34d399, 0xa855f7, 0xffffff],
    speedMin: 4.0,
    speedMax: 8.2,
    upwardBias: 6.2,
    gravity: 8.2,
    lifetimeMin: 0.85,
    lifetimeMax: 1.45,
    sizeMin: 0.9,
    sizeMax: 1.65,
    spreadRadius: 0.9,
    spinSpeed: 12,
    flattenY: true,
  },
  firework: {
    id: 'firework',
    count: 36,
    colors: [0xff4d6d, 0xffd23f, 0x38bdf8, 0xc084fc, 0x4ade80, 0xffffff],
    speedMin: 4.5,
    speedMax: 8.8,
    upwardBias: 1.5,
    gravity: 6.2,
    lifetimeMin: 0.75,
    lifetimeMax: 1.35,
    sizeMin: 0.85,
    sizeMax: 1.55,
    spreadRadius: 0.25,
    spinSpeed: 7,
  },
  confetti: {
    id: 'confetti',
    count: 28,
    colors: [0xff4d6d, 0xffd23f, 0x38bdf8, 0x34d399, 0xf472b6, 0xfacc15],
    speedMin: 1.6,
    speedMax: 4.2,
    upwardBias: 3.4,
    gravity: 4.2,
    lifetimeMin: 1.1,
    lifetimeMax: 1.85,
    sizeMin: 0.75,
    sizeMax: 1.25,
    spreadRadius: 2.4,
    spinSpeed: 14,
    flattenY: true,
  },
  sparkle: {
    id: 'sparkle',
    count: 14,
    colors: [0xffffff, 0xfde047, 0x7dd3fc],
    speedMin: 1.5,
    speedMax: 3.2,
    upwardBias: 2.4,
    gravity: 3.0,
    lifetimeMin: 0.4,
    lifetimeMax: 0.75,
    sizeMin: 0.6,
    sizeMax: 1.05,
    spreadRadius: 0.45,
    spinSpeed: 8,
  },
};
