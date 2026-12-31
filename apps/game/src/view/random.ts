import { Rng } from '@nailed/core';

/** Repeatable randomness for decoration, so a platform always looks the same. */
export function decorationRng(id: number): Rng {
  return new Rng(Math.imul(id + 1, 0x9e3779b1));
}
