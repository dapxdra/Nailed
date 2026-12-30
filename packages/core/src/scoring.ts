import type { Balance } from './balance.ts';
import type { Platform } from './types.ts';

export type LandingKind = 'landed' | 'perfect' | 'rescued' | 'hopped';

export interface Score {
  readonly points: number;
  readonly multiplier: number;
  /** Perfect landings in a row. */
  readonly streak: number;
  readonly bestStreak: number;
}

export const INITIAL_SCORE: Score = { points: 0, multiplier: 1, streak: 0, bestStreak: 0 };

/** Half of the central zone that counts as a perfect landing. */
export function perfectHalfWidth(platform: Platform, balance: Balance): number {
  const width = platform.right - platform.left;
  return Math.min(width, Math.max(balance.minPerfectZone, width * balance.perfectZoneFraction)) / 2;
}

/** `x` is measured on the platform at the moment of landing. */
export function isPerfect(x: number, platform: Platform, balance: Balance): boolean {
  const center = (platform.left + platform.right) / 2;
  return Math.abs(x - center) <= perfectHalfWidth(platform, balance);
}

export function applyLanding(score: Score, kind: LandingKind, balance: Balance): Score {
  switch (kind) {
    case 'landed':
      return { ...score, points: score.points + balance.landingPoints, multiplier: 1, streak: 0 };
    case 'perfect': {
      const streak = score.streak + 1;
      const raise = streak % balance.perfectsPerMultiplier === 0 ? 1 : 0;
      return {
        // The old multiplier: a raise only counts from the next jump.
        points: score.points + balance.perfectPoints * score.multiplier,
        multiplier: Math.min(balance.maxMultiplier, score.multiplier + raise),
        streak,
        bestStreak: Math.max(score.bestStreak, streak),
      };
    }
    case 'rescued':
      return { ...score, points: score.points + balance.rescuePoints, streak: 0 };
    case 'hopped':
      return { ...score, streak: 0 };
  }
}
