import {
  LAUNCH_DIRECTION_X,
  LAUNCH_DIRECTION_Y,
  TICKS_PER_SECOND,
  secondsToTicks,
  type Balance,
} from './balance.ts';
import type { Platform, Point } from './types.ts';

/** Start of a parabola. The position is always computed from here, so errors never add up. */
export interface Launch {
  readonly x: number;
  readonly y: number;
  readonly velocityX: number;
  readonly velocityY: number;
}

export type FlightOutcome =
  | { readonly kind: 'none' }
  | { readonly kind: 'landed'; readonly x: number }
  /** Too short: back on the platform it jumped from. */
  | { readonly kind: 'hopped'; readonly x: number }
  | { readonly kind: 'nailed'; readonly y: number }
  | { readonly kind: 'missed' };

const NONE: FlightOutcome = { kind: 'none' };
const MISSED: FlightOutcome = { kind: 'missed' };

/** Power after holding for `ticks`: up to 1, back down to 0, and up again. */
export function chargePower(ticks: number, balance: Balance): number {
  const full = secondsToTicks(balance.chargeSeconds);
  const phase = ticks % (full * 2);
  return (phase <= full ? phase : full * 2 - phase) / full;
}

export function createLaunch(from: Point, power: number, balance: Balance): Launch {
  const speed = balance.minLaunchSpeed + (balance.maxLaunchSpeed - balance.minLaunchSpeed) * power;
  return {
    x: from.x,
    y: from.y,
    velocityX: speed * LAUNCH_DIRECTION_X,
    velocityY: -speed * LAUNCH_DIRECTION_Y,
  };
}

export function positionAt(launch: Launch, tick: number, gravity: number): Point {
  const t = tick / TICKS_PER_SECOND;
  return {
    x: launch.x + launch.velocityX * t,
    y: launch.y + launch.velocityY * t + (gravity * t * t) / 2,
  };
}

/** Where the feet cross the height of the platform on the way down, if they do. */
function crossTop(from: Point, to: Point, platform: Platform): number | undefined {
  if (from.y > platform.top || to.y <= platform.top) return undefined;
  return from.x + ((to.x - from.x) * (platform.top - from.y)) / (to.y - from.y);
}

/** What happens to the character's feet when moving from one tick to the next. */
export function resolveStep(
  from: Point,
  to: Point,
  current: Platform,
  platform: Platform,
  nailDepth: number,
): FlightOutcome {
  const hopX = crossTop(from, to, current);
  if (hopX !== undefined && hopX <= current.right) return { kind: 'hopped', x: hopX };

  const x = crossTop(from, to, platform);
  if (x !== undefined) {
    if (x >= platform.left && x <= platform.right) return { kind: 'landed', x };
    if (x > platform.right) return MISSED;
  }
  if (from.x < platform.left && to.x >= platform.left) {
    const y = from.y + ((to.y - from.y) * (platform.left - from.x)) / (to.x - from.x);
    if (y > platform.top) {
      return y - platform.top <= nailDepth ? { kind: 'nailed', y } : MISSED;
    }
  }
  // Too low to reach the wall in time, and already on the way down.
  if (to.x < platform.left && to.y > from.y && to.y > platform.top + nailDepth) return MISSED;
  return NONE;
}

/** Safety limit: no jump lasts this long. */
const MAX_FLIGHT_TICKS = TICKS_PER_SECOND * 20;

/** Plays a whole flight with the same code as the real one. */
export function simulateFlight(
  from: Point,
  power: number,
  current: Platform,
  platform: Platform,
  balance: Balance,
): FlightOutcome {
  const launch = createLaunch(from, power, balance);
  let previous: Point = from;
  for (let tick = 1; tick <= MAX_FLIGHT_TICKS; tick++) {
    const position = positionAt(launch, tick, balance.gravity);
    const outcome = resolveStep(previous, position, current, platform, balance.nailDepth);
    if (outcome.kind !== 'none') return outcome;
    previous = position;
  }
  return MISSED;
}
