import { stageAt, type Balance } from '@nailed/core';
import { CANYON } from './canyon.ts';
import { CITY } from './city.ts';
import { JUNGLE } from './jungle.ts';
import type { Landscape } from './Landscape.ts';
import { MEADOW } from './meadow.ts';
import { SNOWY_MOUNTAIN } from './snowyMountain.ts';

/** One per stage, in order. To add a landscape, write its file and put it here. */
export const LANDSCAPES: readonly [Landscape, ...Landscape[]] = [
  MEADOW,
  CANYON,
  SNOWY_MOUNTAIN,
  JUNGLE,
  CITY,
];

/** After the last landscape they come back in the same order, changing every so many platforms. */
const ROTATION = 20;

/** Landscape of a platform. It only depends on how many the player has passed. */
export function landscapeAt(passed: number, balance: Balance): Landscape {
  const { index, from } = stageAt(passed, balance);
  const position =
    index < LANDSCAPES.length ? index : index + Math.floor((passed - from) / ROTATION);
  return LANDSCAPES[position % LANDSCAPES.length] ?? LANDSCAPES[0];
}
