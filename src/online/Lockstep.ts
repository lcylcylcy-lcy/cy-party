/**
 * Equal-experience online sync ("lockstep-lite").
 *
 * Problem before: the host applied its own input instantly and guests'
 * input only after a broker round-trip, then host position snapshots
 * yanked guests back (rollback) and effects differed per device.
 *
 * Now every device — host included — runs the SAME full local simulation:
 *  - same seed => same spawns/AI/particles/effects (seeded Math.random
 *    swapped in only while scene code runs),
 *  - fixed 60Hz simulation step (frame-rate independent),
 *  - every player's input (host's too) is scheduled to apply at
 *    sentAt + INPUT_DELAY_MS on every device, so nobody is ahead.
 * The host only coordinates start and validates the final result.
 * Position snapshots are no longer applied (no rollback); they remain
 * only as a desync safety net for extreme divergence.
 */

export const INPUT_DELAY_MS = 180;

let rngState = 1;
let simRandomActive = false;
const nativeRandom = Math.random;

/** Reset the shared simulation RNG. Same seed on every device. */
export function seedSimRandom(seed: number): void {
  rngState = (seed >>> 0) || 1;
}

function simRandom(): number {
  // mulberry32
  rngState = (rngState + 0x6d2b79f5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Run scene/simulation code with the seeded RNG so every device draws
 * the identical random sequence (spawns, AI choices, particles). */
export function withSimRandom<T>(fn: () => T): T {
  if (!simRandomActive) return fn();
  Math.random = simRandom;
  try {
    return fn();
  } finally {
    Math.random = nativeRandom;
  }
}

export function setSimRandomActive(active: boolean): void {
  simRandomActive = active;
  if (!active) Math.random = nativeRandom;
}

/** Schedule fn to run at sentAt + INPUT_DELAY_MS (clamped to now..delay).
 * Used for EVERY player's input on EVERY device, host included. */
export function scheduleInput(sentAt: number, fn: () => void): void {
  const wait = Math.min(INPUT_DELAY_MS, Math.max(0, sentAt + INPUT_DELAY_MS - Date.now()));
  if (wait <= 0) fn();
  else window.setTimeout(fn, wait);
}
