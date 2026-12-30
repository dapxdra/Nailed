import { secondsToTicks, type Balance } from './balance.ts';
import { NO_EFFECTS, chooseEffects, isEasyJump } from './difficulty.ts';
import { movePeriodTicks } from './effects.ts';
import type { Rng } from './rng.ts';
import { chargePower, simulateFlight } from './trajectory.ts';
import type { EffectKind, Platform, Point } from './types.ts';

/** Attempts with the whole range of distances... */
const FREE_ATTEMPTS = 20;
/** ...and then, bringing the platform closer each time. */
const CLOSER_ATTEMPTS = 12;
/** Moments of the movement of a platform in which the jump must be possible. */
const MOVE_SAMPLES = 8;

export function createFirstPlatform(balance: Balance, index = 0): Platform {
  return { index, left: 0, right: balance.startPlatformWidth, top: 0, ...NO_EFFECTS };
}

/**
 * How many different release ticks, within the required power range, land on `target` and
 * stay on it. `platformTicks` is the age of the target when the button is pressed.
 */
export function countLandingTicks(
  start: Point,
  current: Platform,
  target: Platform,
  balance: Balance,
  platformTicks = 0,
  stopAt = Infinity,
): number {
  const fullCharge = secondsToTicks(balance.chargeSeconds);
  const slide = target.icy ? balance.iceSlideDistance : 0;
  let count = 0;
  for (let ticks = 0; ticks <= fullCharge && count < stopAt; ticks++) {
    const power = chargePower(ticks, balance);
    if (power < balance.minRequiredPower || power > balance.maxRequiredPower) continue;
    const outcome = simulateFlight(start, power, current, target, balance, platformTicks + ticks);
    if (outcome.kind === 'landed' && outcome.x + slide <= target.right) count++;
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
 * left one is the longest jump and the right one the shortest. If the target moves, it must
 * work whenever the player starts to charge.
 */
function fewestLandingTicks(from: Platform, target: Platform, balance: Balance): number {
  const samples = target.moveRange > 0 ? MOVE_SAMPLES : 1;
  const period = target.moveRange > 0 ? movePeriodTicks(target, balance) : 0;
  let fewest = balance.minLandingTicks;
  for (const x of [from.left, from.right]) {
    for (let i = 0; i < samples && fewest > 0; i++) {
      const age = Math.floor((period * i) / samples);
      const start = { x, y: from.top };
      fewest = Math.min(fewest, countLandingTicks(start, from, target, balance, age, fewest));
    }
  }
  return fewest;
}

/**
 * Tries random platforms until one can be reached.
 *
 * It works as if `previous` was at the origin. A moving platform stops wherever the player
 * landed, and this way that never changes the rest of the platforms of a seed.
 */
export function generatePlatform(
  previous: Platform,
  rng: Rng,
  balance: Balance,
  forced?: readonly EffectKind[],
): Platform {
  const index = previous.index + 1;
  const width = platformWidth(index, balance);
  const effects = chooseEffects(previous.index, rng, balance, forced);
  const easy = isEasyJump(previous.index, balance);
  const maxGap = Math.max(balance.minGap, easy ? balance.easyMaxGap : balance.maxGap);
  const maxHeight = easy ? balance.easyMaxHeightDifference : balance.maxHeightDifference;
  const origin: Platform = {
    ...previous,
    left: 0,
    right: previous.right - previous.left,
    top: 0,
  };

  let best: Platform | undefined;
  let bestTicks = -1;
  for (let attempt = 0; attempt < FREE_ATTEMPTS + CLOSER_ATTEMPTS; attempt++) {
    const closer = Math.max(0, attempt + 1 - FREE_ATTEMPTS) / CLOSER_ATTEMPTS;
    const height = Math.floor(maxHeight * (1 - closer));
    const farthest = Math.floor(balance.minGap + (maxGap - balance.minGap) * (1 - closer));
    const left = origin.right + rng.int(balance.minGap, farthest);
    const top = rng.int(-height, height);
    const candidate: Platform = { index, left, right: left + width, top, ...effects };
    const ticks = fewestLandingTicks(origin, candidate, balance);
    if (ticks > bestTicks) {
      best = candidate;
      bestTicks = ticks;
    }
    if (ticks >= balance.minLandingTicks) break;
  }
  // Without enough ticks, only possible with extreme values typed in the debug panel, it
  // keeps the easiest attempt.
  if (!best) throw new Error('Platform generation made no attempts');
  return {
    ...best,
    left: best.left + previous.left,
    right: best.right + previous.left,
    top: best.top + previous.top,
  };
}
