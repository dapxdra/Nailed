import { TICKS_PER_SECOND, secondsToTicks, type Balance } from './balance.ts';
import type { Platform } from './types.ts';

/**
 * How far a moving platform is from its home, `ticks` after it appeared. It goes from side
 * to side at a constant speed, starting to the right.
 */
export function platformOffset(platform: Platform, ticks: number, balance: Balance): number {
  const range = platform.moveRange;
  if (range <= 0) return 0;
  const period = movePeriodTicks(platform, balance);
  const distance = ((ticks % period) * 4 * range) / period;
  if (distance <= range) return distance;
  if (distance <= range * 3) return range * 2 - distance;
  return distance - range * 4;
}

export function movePeriodTicks(platform: Platform, balance: Balance): number {
  return Math.max(
    4,
    Math.round((4 * platform.moveRange * TICKS_PER_SECOND) / balance.platformMoveSpeed),
  );
}

/** A copy that stays still, `offset` pixels away from home. */
export function stopPlatform(platform: Platform, offset: number): Platform {
  return {
    ...platform,
    left: platform.left + offset,
    right: platform.right + offset,
    moveRange: 0,
  };
}

/** How far the character has slid on the ice, slowing down until it stops. */
export function iceSlide(ticks: number, balance: Balance): number {
  const left = 1 - Math.min(1, ticks / secondsToTicks(balance.iceSlideSeconds));
  return balance.iceSlideDistance * (1 - left * left);
}

/** Time to press after getting nailed. Rain applies after the minimum. */
export function rescueWindowSeconds(
  consecutiveRescues: number,
  rain: boolean,
  balance: Balance,
): number {
  const seconds = Math.max(
    balance.minRescueSeconds,
    balance.rescueSeconds - balance.rescueSecondsStep * consecutiveRescues,
  );
  return rain ? seconds * balance.rainRescueFactor : seconds;
}
