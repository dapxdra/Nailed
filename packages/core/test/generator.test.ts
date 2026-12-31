import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BALANCE,
  Rng,
  countLandingTicks,
  createFirstPlatform,
  generatePlatform,
  isEasyJump,
  movePeriodTicks,
  type EffectKind,
  type Platform,
} from '../src/index.ts';

function generate(seed: number, count: number, start = 0, forced?: EffectKind[]): Platform[] {
  const rng = new Rng(seed);
  const platforms = [createFirstPlatform(DEFAULT_BALANCE, start)];
  for (let i = 0; i < count; i++) {
    const previous = platforms.at(-1);
    if (previous) platforms.push(generatePlatform(previous, rng, DEFAULT_BALANCE, forced));
  }
  return platforms;
}

/** Fewest good release ticks from several spots and, if it moves, at several moments. */
function hardestCase(from: Platform, to: Platform): number {
  const period = to.moveRange > 0 ? movePeriodTicks(to, DEFAULT_BALANCE) : 1;
  const ages = to.moveRange > 0 ? 12 : 1;
  let fewest = Infinity;
  for (let spot = 0; spot <= 4; spot++) {
    const start = { x: from.left + ((from.right - from.left) * spot) / 4, y: from.top };
    for (let i = 0; i < ages; i++) {
      const age = Math.floor((period * i) / ages);
      fewest = Math.min(fewest, countLandingTicks(start, from, to, DEFAULT_BALANCE, age));
    }
  }
  return fewest;
}

function check(platforms: Platform[]): number {
  const { minGap, maxGap, easyMaxGap, maxHeightDifference, easyMaxHeightDifference } =
    DEFAULT_BALANCE;
  let fewest = Infinity;
  for (let i = 1; i < platforms.length; i++) {
    const from = platforms[i - 1];
    const to = platforms[i];
    if (!from || !to) throw new Error('missing platform');
    const easy = isEasyJump(from.index, DEFAULT_BALANCE);
    const gap = to.left - from.right;
    const width = to.right - to.left;
    if (
      gap < minGap ||
      gap > (easy ? easyMaxGap : maxGap) ||
      Math.abs(to.top - from.top) > (easy ? easyMaxHeightDifference : maxHeightDifference) ||
      width < DEFAULT_BALANCE.minPlatformWidth ||
      width > DEFAULT_BALANCE.startPlatformWidth
    ) {
      expect.fail(`platform out of limits: ${JSON.stringify({ from, to })}`);
    }
    const ticks = hardestCase(from, to);
    if (ticks < 1) expect.fail(`unreachable platform: ${JSON.stringify({ from, to })}`);
    fewest = Math.min(fewest, ticks);
  }
  return fewest;
}

/** The thorough checks take some seconds, and more in a busy computer. */
const SLOW = 30_000;

describe('generator', () => {
  it.each([
    ['distances only', 0, 11],
    ['wind', 11, 15],
    ['ice', 26, 15],
    ['rain and wind', 41, 20],
    ['moving platforms', 61, 20],
    ['mixed effects', 81, 60],
  ])(
    'makes every platform reachable from any spot: %s',
    (_name, start, count) => {
      for (let seed = 0; seed * count < 1200; seed++) {
        expect(check(generate(seed, count, start))).toBeGreaterThanOrEqual(2);
      }
    },
    SLOW,
  );

  it(
    'also works with the widest platforms and the hardest pairs of effects',
    () => {
      for (const forced of [
        ['wind', 'moving'],
        ['wind', 'ice'],
        ['ice', 'moving'],
      ] as EffectKind[][]) {
        for (let seed = 0; seed < 60; seed++) {
          expect(check(generate(seed, 5, 0, forced))).toBeGreaterThanOrEqual(2);
        }
      }
    },
    SLOW,
  );

  it('gives the same platforms for the same seed, and others for another seed', () => {
    expect(generate(7, 80)).toEqual(generate(7, 80));
    expect(generate(7, 20)).not.toEqual(generate(8, 20));
  });

  it('shrinks platforms from the start width to the minimum', () => {
    const widths = generate(3, 60).map((p) => p.right - p.left);
    expect(widths[0]).toBe(180);
    expect(widths.at(-1)).toBe(70);
  });
});
