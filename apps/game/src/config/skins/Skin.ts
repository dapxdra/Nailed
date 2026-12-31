import { mixColors } from '../../view/colors.ts';
import { line, type Point, type Shape } from '../../view/shapes.ts';

/** Part of a pole painted with another color. `from` and `to` go from 0, the base, to 1, the tip. */
export interface PoleMark {
  readonly from: number;
  readonly to: number;
  readonly width: number;
  readonly color: number;
}

export interface Pole {
  readonly width: number;
  readonly color: number;
  readonly marks: readonly PoleMark[];
  /** Color of the leaf at the tip. */
  readonly leaf?: number;
}

/** How it sounds when it jumps, celebrates and panics. */
export interface Voice {
  readonly wave: OscillatorType;
  /** Frequency of a calm sound, in hertz. */
  readonly pitch: number;
  /** Seconds between the notes of a phrase. Zero makes a single slide. */
  readonly step: number;
}

export interface Face {
  readonly eyes: readonly Shape[];
  readonly mouth: readonly Shape[];
  /** Added to the calm face while charging. */
  readonly brows: readonly Shape[];
  /** Replaces the calm face when nailed and when falling. */
  readonly scared: readonly Shape[];
  /** To blink and to celebrate. */
  readonly closedEyes: {
    readonly centers: readonly Point[];
    readonly color: number;
    readonly size: number;
  };
}

/** Cloth or hair that follows the character and grows with every new platform. Sizes in pixels. */
export interface Trail {
  /** Where it hangs from, in the drawing of the body. */
  readonly anchor: Point;
  readonly width: number;
  readonly length: number;
  readonly maxLength: number;
  readonly color: number;
  readonly stripeColor: number;
  readonly stripeWidth: number;
  /** Distance to the first stripe. The next ones appear as it grows. */
  readonly firstStripe: number;
  readonly end: 'pennant' | 'round';
}

/**
 * A character with its pole and its sounds. It is only looks: the animation, the timing and the
 * rules are the same for all of them, and `core` does not know that they exist.
 * The drawings use the units of the design guide: the origin is the center of the body, looking to
 * the right, and the ground is at `GROUND`.
 */
export interface Skin {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly voice: Voice;
  /** From back to front. */
  readonly body: readonly Shape[];
  /** Light parts behind the body that swing around a point. */
  readonly loose?: { readonly shapes: readonly Shape[]; readonly pivot: Point };
  readonly face: Face;
  readonly arm: { readonly color: number; readonly width: number; readonly hand: number };
  readonly leg: { readonly color: number; readonly width: number; readonly hipY: number };
  /** Shoulder of the near arm, standing still. */
  readonly shoulder: Point;
  /** From the center to both shoulders when the arms go up. Only for the thin ones. */
  readonly shoulderReach?: number;
  /** Distance from the body to the wall, so nothing goes through it. */
  readonly reach: number;
  readonly pole: Pole;
  readonly trail: Trail;
}

export const GROUND = 70;

/** The knot of the scarf around the body. */
export function scarfBand(path: string, color: number): Shape[] {
  return [line(path, mixColors(color, 0x000000, 0.28), 15, true), line(path, color, 9)];
}

export function scarf(anchor: Point, color: number, stripeColor: number): Trail {
  return {
    anchor,
    width: 13,
    length: 42,
    maxLength: 218,
    color,
    stripeColor,
    stripeWidth: 5,
    firstStripe: 18,
    end: 'pennant',
  };
}
