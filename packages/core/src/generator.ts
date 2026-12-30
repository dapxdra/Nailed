import { secondsToTicks, type Balance } from './balance.ts';
import type { Rng } from './rng.ts';
import { chargePower, simulateFlight } from './trajectory.ts';
import type { Platform, Point } from './types.ts';

const MAX_ATTEMPTS = 40;

export function createFirstPlatform(balance: Balance): Platform {
  return { index: 0, left: 0, right: balance.startPlatformWidth, top: 0 };
}

/** How many different release ticks, within the required power range, land on `target`. */
export function countLandingTicks(
  start: Point,
  current: Platform,
  target: Platform,
  balance: Balance,
): number {
  const fullCharge = secondsToTicks(balance.chargeSeconds);
  let count = 0;
  for (let ticks = 0; ticks <= fullCharge; ticks++) {
    const power = chargePower(ticks, balance);
    if (power < balance.minRequiredPower || power > balance.maxRequiredPower) continue;
    if (simulateFlight(start, power, current, target, balance).kind === 'landed') count++;
  }
  return count;
}

export function platformWidth(index: number, balance: Balance): number {
  const progress = Math.min(1, index / Math.max(1, balance.widthShrinkPlatforms));
  return Math.round(
    balance.startPlatformWidth - (balance.startPlatformWidth - balance.minPlatformWidth) * progress,
  );
}

/**
 * The character jumps from wherever it landed, so both ends of the platform must work: the
 * left one is the longest jump and the right one the shortest. Not using the real landing
 * point keeps the platforms of a seed the same for every player.
 */
function fewestLandingTicks(from: Platform, target: Platform, balance: Balance): number {
  const longest = { x: from.left, y: from.top };
  const shortest = { x: from.right, y: from.top };
  return Math.min(
    countLandingTicks(longest, from, target, balance),
    countLandingTicks(shortest, from, target, balance),
  );
}

/** Tries random platforms until one can be reached. */
export function generatePlatform(previous: Platform, rng: Rng, balance: Balance): Platform {
  const index = previous.index + 1;
  const width = platformWidth(index, balance);
  let best: Platform | undefined;
  let bestTicks = -1;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const left = previous.right + rng.int(balance.minGap, balance.maxGap);
    const top = previous.top + rng.int(-balance.maxHeightDifference, balance.maxHeightDifference);
    const candidate: Platform = { index, left, right: left + width, top };
    const ticks = fewestLandingTicks(previous, candidate, balance);
    if (ticks >= balance.minLandingTicks) return candidate;
    if (ticks > bestTicks) {
      best = candidate;
      bestTicks = ticks;
    }
  }
  // Only happens with extreme values typed in the debug panel: keep the easiest one.
  if (!best) throw new Error('Platform generation made no attempts');
  return best;
}
