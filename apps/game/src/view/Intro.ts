import { NO_EFFECTS, type Platform, type Point } from '@nailed/core';
import { ACCESSIBILITY } from '../config/accessibility.ts';
import type { CharacterState } from './CharacterView.ts';
import { exerciseAt } from './warmUp.ts';

/** From the platform where it warms up to the first one of the run. */
const DISTANCE = 600;
const HEIGHT = 30;
export const HOME_WIDTH = 280;
const CHARGE_SECONDS = 0.28;
const FLIGHT_SECONDS = 0.75;

export type IntroEvent = 'launched' | 'landed';

/**
 * The character warming up at home, and its jump to the first platform. It is only looks: the
 * simulation of the run waits, without a single tick, until it lands.
 */
export class Intro {
  readonly platform: Platform;
  /** Where it warms up. */
  readonly home: Readonly<Point>;
  /** Where it lands. */
  readonly target: Readonly<Point>;
  readonly #gravity: number;
  #time = 0;
  /** Seconds since the player started the run. */
  #leap: number | undefined;

  constructor(target: Readonly<Point>, gravity: number) {
    this.target = { ...target };
    this.home = { x: target.x - DISTANCE, y: target.y - HEIGHT };
    this.#gravity = gravity;
    const left = this.home.x - HOME_WIDTH / 2;
    this.platform = {
      index: 0,
      left,
      right: left + HOME_WIDTH,
      top: this.home.y,
      ...NO_EFFECTS,
    };
  }

  get isLeaping(): boolean {
    return this.#leap !== undefined;
  }

  /** Where the feet are. */
  get position(): Readonly<Point> {
    const seconds = this.#flightSeconds;
    if (seconds <= 0) return this.home;
    const speed = -HEIGHT / FLIGHT_SECONDS + (this.#gravity * FLIGHT_SECONDS) / 2;
    return {
      x: this.home.x + (DISTANCE * seconds) / FLIGHT_SECONDS,
      y: this.home.y - speed * seconds + (this.#gravity * seconds ** 2) / 2,
    };
  }

  /** How far the camera is, from 0 at home to 1 in the run. */
  get travel(): number {
    const t = this.#flightSeconds / FLIGHT_SECONDS;
    return t * t * (3 - 2 * t);
  }

  get state(): CharacterState {
    const { platform } = this;
    const state = {
      phaseTicks: 0,
      power: 0,
      currentPlatform: platform,
      nextPlatform: { ...platform, left: this.target.x, right: this.target.x + HOME_WIDTH },
    };
    if (this.#leap === undefined) {
      if (ACCESSIBILITY.reduceMotion) return { ...state, phase: 'idle' };
      return { ...state, phase: 'idle', exercise: exerciseAt(this.#time) };
    }
    if (this.#leap >= CHARGE_SECONDS) return { ...state, phase: 'flying' };
    return { ...state, phase: 'charging', power: (this.#leap / CHARGE_SECONDS) ** 0.6 };
  }

  leap(): void {
    this.#leap ??= 0;
  }

  /** After `landed` there is nothing left to show. */
  update(deltaSeconds: number): readonly IntroEvent[] {
    this.#time += deltaSeconds;
    if (this.#leap === undefined) return [];
    const before = this.#leap;
    this.#leap += deltaSeconds;
    const events: IntroEvent[] = [];
    const passed = (moment: number) => before < moment && (this.#leap ?? 0) >= moment;
    if (passed(CHARGE_SECONDS)) events.push('launched');
    if (passed(CHARGE_SECONDS + FLIGHT_SECONDS)) events.push('landed');
    return events;
  }

  get #flightSeconds(): number {
    const seconds = (this.#leap ?? 0) - CHARGE_SECONDS;
    return Math.min(FLIGHT_SECONDS, Math.max(0, seconds));
  }
}
