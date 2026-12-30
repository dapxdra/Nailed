export type Phase =
  'idle' | 'charging' | 'flying' | 'landed' | 'nailed' | 'rescuing' | 'falling' | 'gameOver';

/** `cancel` drops the current press without jumping: a pause or an interrupted touch. */
export type InputAction = 'press' | 'release' | 'cancel';

/** World coordinates: x grows to the right and y grows downwards, like the screen. */
export interface Point {
  x: number;
  y: number;
}

export type EffectKind = 'wind' | 'ice' | 'rain' | 'moving';

/** Conditions of the jump towards a platform. They never change once it appears. */
export interface PlatformEffects {
  /** Horizontal acceleration during the flight. Positive pushes to the right. */
  readonly wind: number;
  readonly icy: boolean;
  readonly rain: boolean;
  /** How far it moves to each side of its home. Zero if it does not move. */
  readonly moveRange: number;
}

/** A platform is a pillar: its top is at `top` and its side goes down forever. */
export interface Platform extends PlatformEffects {
  readonly index: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

export interface NailState {
  /** Point of the wall where the pole went in. */
  readonly x: number;
  readonly y: number;
  /** Green zone, from 0 to 1 along the indicator. */
  readonly greenStart: number;
  readonly greenEnd: number;
  readonly impactTicks: number;
  readonly windowTicks: number;
}

export type SimulationEvent =
  | 'chargeStarted'
  | 'chargeCancelled'
  | 'launched'
  | 'landed'
  | 'perfect'
  /** Landed on the same platform it jumped from. */
  | 'hopped'
  | 'nailed'
  | 'rescueStarted'
  | 'rescued'
  | 'rescueFailed'
  /** Slid off the edge of an icy platform. */
  | 'slipped'
  | 'fell'
  | 'gameOver';
