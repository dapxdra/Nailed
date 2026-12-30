/**
 * Every balance number of the game. Any change here that alters results must bump
 * RULES_VERSION and re-record the golden runs.
 *
 * Units: pixels, seconds, and fractions from 0 to 1.
 */
export const RULES_VERSION = 2;

export const TICKS_PER_SECOND = 60;

/** Launch angle of 60 degrees, precalculated: core must not use trigonometry. */
export const LAUNCH_DIRECTION_X = 0.5;
export const LAUNCH_DIRECTION_Y = 0.8660254037844386;

export interface Balance {
  gravity: number;
  minLaunchSpeed: number;
  maxLaunchSpeed: number;
  /** Time to charge from 0 to 100 %. It then goes back down at the same speed. */
  chargeSeconds: number;

  /** Distance between platforms, edge to edge. */
  minGap: number;
  maxGap: number;
  /** Largest height difference between consecutive platforms, up or down. */
  maxHeightDifference: number;
  startPlatformWidth: number;
  minPlatformWidth: number;
  /** Platforms it takes to shrink from the start width to the minimum width. */
  widthShrinkPlatforms: number;

  /** Every jump must be possible with a power in this range... */
  minRequiredPower: number;
  maxRequiredPower: number;
  /** ...releasing during at least this many different ticks. */
  minLandingTicks: number;

  /** First position, from the left edge. An accidental tap must not fall off. */
  startInset: number;
  /** Short recovery after landing. The next jump starts from the same spot. */
  landingSeconds: number;

  /** How far below the edge a hit still nails the pole. */
  nailDepth: number;
  /** Freeze on impact. The rescue clock starts after it. */
  impactPauseSeconds: number;
  rescueSeconds: number;
  rescueSecondsStep: number;
  minRescueSeconds: number;
  /** How far the pole slips during the rescue window. */
  nailSlipDistance: number;
  /** Time for the marker to go to the far end and back. */
  markerPeriodSeconds: number;
  greenZoneSize: number;
  /** The green zone starts at a random point in this range. */
  greenZoneMinStart: number;
  greenZoneMaxStart: number;
  rescueJumpSeconds: number;
  rescueJumpHeight: number;
  /** Where a rescue lands, measured from the left edge. */
  rescueLandingInset: number;

  /** Time from the start of a fall to game over. */
  fallSeconds: number;
}

export const DEFAULT_BALANCE: Readonly<Balance> = Object.freeze({
  gravity: 2400,
  minLaunchSpeed: 500,
  maxLaunchSpeed: 1300,
  chargeSeconds: 0.9,

  minGap: 180,
  maxGap: 520,
  maxHeightDifference: 120,
  startPlatformWidth: 180,
  minPlatformWidth: 70,
  widthShrinkPlatforms: 40,

  minRequiredPower: 0.2,
  maxRequiredPower: 0.9,
  minLandingTicks: 3,

  startInset: 60,
  landingSeconds: 0.1,

  nailDepth: 140,
  impactPauseSeconds: 0.12,
  rescueSeconds: 2,
  rescueSecondsStep: 0.3,
  minRescueSeconds: 0.8,
  nailSlipDistance: 40,
  markerPeriodSeconds: 1,
  greenZoneSize: 0.24,
  greenZoneMinStart: 0.35,
  greenZoneMaxStart: 0.7,
  rescueJumpSeconds: 0.35,
  rescueJumpHeight: 90,
  rescueLandingInset: 24,

  fallSeconds: 0.5,
});

/** Whole ticks for a duration, never less than one. */
export function secondsToTicks(seconds: number): number {
  return Math.max(1, Math.round(seconds * TICKS_PER_SECOND));
}
